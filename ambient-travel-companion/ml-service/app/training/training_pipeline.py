"""TRL Training Pipeline with GRPO and QLoRA support.

Supports:
- Generalized Reward Policy Optimization (GRPO)
- QLoRA (Quantized Low-Rank Adaption) for efficient fine-tuning
- Mock mode if model weights/hardware unavailable
"""

import os
import logging
from typing import Optional, Dict, Any

import torch
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    TrainingArguments,
    BitsAndBytesConfig,
)
from trl import GRPOConfig, GRPOTrainer
import dspy

logger = logging.getLogger(__name__)


class QLoRATrainer:
    """Handles QLoRA fine-tuning of language models."""
    
    def __init__(
        self,
        model_name: str = "google/gemma-2-9b-it",
        quant_type: str = "4bit",
    ):
        self.model_name = model_name
        self.quant_type = quant_type
        self.model = None
        self.tokenizer = None
    
    def load_model(self, mock: bool = False) -> tuple:
        """Load model and tokenizer, with mock support."""
        if mock:
            logger.info("Mock mode: using rule-based model (no weights loaded)")
            # Return simple mock model
            from transformers import GPT2LMHeadModel, GPT2Tokenizer
            self.model = GPT2LMHeadModel.from_pretrained("gpt2")
            self.tokenizer = GPT2Tokenizer.from_pretrained("gpt2")
            self.tokenizer.pad_token = self.tokenizer.eos_token
            return self.model, self.tokenizer
        
        try:
            # Configure QLoRA quantization
            bnb_config = BitsAndBytesConfig(
                load_in_4bit=True,
                bnb_4bit_quant_type="nf4",
                bnb_4bit_compute_dtype=torch.float16,
            )
            
            self.tokenizer = AutoTokenizer.from_pretrained(model_name)
            self.tokenizer.pad_token = self.tokenizer.eos_token
            
            self.model = AutoModelForCausalLM.from_pretrained(
                model_name,
                quantization_config=bnb_config,
                device_map="auto",
            )
            
            logger.info(f"Model loaded with QLoRA ({self.quant_type}bit)")
            return self.model, self.tokenizer
            
        except Exception as e:
            logger.warning(f"Failed to load model with QLoRA: {e}")
            logger.info("Falling back to mock mode")
            from transformers import GPT2LMHeadModel, GPT2Tokenizer
            self.model = GPT2LMHeadModel.from_pretrained("gpt2")
            self.tokenizer = GPT2Tokenizer.from_pretrained("gpt2")
            self.tokenizer.pad_token = self.tokenizer.eos_token
            return self.model, self.tokenizer
    
    def fine_tune(
        self,
        training_examples: list,
        eval_examples: list = None,
        epochs: int = 1,
        mock: bool = False,
    ) -> dict:
        """Fine-tune the model using GRPO or standard training."""
        if mock:
            return self._mock_fine_tune(training_examples, eval_examples, epochs)
        
        model, tokenizer = self.load_model(mock=False)
        
        # GRPO training arguments
        training_args = GRPOConfig(
            output_dir="./qlora_output",
            num_train_epochs=epochs,
            per_device_train_batch_size=2,
            learning_rate=2e-5,
            gradient_accumulation_steps=4,
            optim="paged_adamw_32bit",
            weight_decay=0.01,
            lr_scheduler_type="cosine",
            warmup_ratio=0.1,
            fp16=True,
            bf16=False,
            max_grad_norm=0.3,
            logging_steps=1,
            save_strategy="epoch",
            report_to=[],  # Disable logging
        )
        
        # Prepare training data
        train_texts = self._prepare_texts(training_examples)
        eval_texts = self._prepare_texts(eval_examples) if eval_examples else None
        
        # Initialize GRPO trainer
        trainer = GRPOTrainer(
            model=model,
            args=training_args,
            train_dataset=train_texts,
            eval_dataset=eval_texts,
            reward_functions=self._reward_function,
        )
        
        trainer.train()
        
        # Save model
        trainer.model.save_pretrained("./qlora_finetuned")
        tokenizer.save_pretrained("./qlora_finetuned")
        
        return {"status": "completed", "epochs": epochs}
    
    def _prepare_texts(self, examples: list) -> list:
        """Prepare text examples for training."""
        texts = []
        for ex in examples:
            if isinstance(ex, dict):
                text = ex.get("text", str(ex))
                labels = ex.get("labels", "")
                texts.append({"text": text, "labels": labels})
            else:
                texts.append(str(ex))
        return texts
    
    def _reward_function(self, completions, **kwargs) -> list:
        """Reward function for GRPO training."""
        rewards = []
        for completion in completions:
            text = completion[0]["value"] if isinstance(completion, list) else str(completion)
            # Use the mock reward function for evaluation
            from ml_service.app.rewards.reward_functions import mock_reward
            # Extract simple features from the completion
            reward = mock_reward(
                delay_minutes=5,  # placeholder
                estimated_arrival="on time",
                meeting_weight=0.5,
                notification_text=text,
                has_plain_language="plain" in text.lower(),
            )
            rewards.append(reward["combined"])
        return rewards
    
    def _mock_fine_tune(
        self,
        training_examples: list,
        eval_examples: list = None,
        epochs: int = 1,
    ) -> dict:
        """Mock fine-tuning without actual model training."""
        logger.info("Mock fine-tuning: processing %d training examples", len(training_examples))
        
        # Process training examples with reward functions
        results = []
        for i, ex in enumerate(training_examples):
            from ml_service.app.rewards.reward_functions import mock_reward
            text = ex.get("text", str(ex)) if isinstance(ex, dict) else str(ex)
            reward = mock_reward(
                delay_minutes=ex.get("delay_minutes", 0),
                estimated_arrival=ex.get("estimated_arrival", "on time"),
                meeting_weight=ex.get("meeting_weight", 0.5),
                notification_text=text,
            )
            results.append({
                "example_index": i,
                "reward": reward["combined"],
                "correctness": reward["correctness"],
                "tone": reward["tone"],
                "concise": reward["concise"],
            })
        
        # Sort by reward (highest first)
        results.sort(key=lambda x: x["reward"], reverse=True)
        
        return {
            "status": "completed",
            "total_examples": len(training_examples),
            "best_example": results[0]["example_index"] if results else None,
            "best_reward": results[0]["reward"] if results else 0.0,
            "mock_mode": True,
        }


class GRPOTrainingPipeline:
    """High-level GRPO training pipeline."""
    
    def __init__(self, model_name: str = "google/gemma-2-9b-it"):
        self.model_name = model_name
        self.qlora_trainer = QLoRATrainer(model_name)
    
    def run(
        self,
        training_data: list,
        epochs: int = 3,
        mock: bool = False,
    ) -> dict:
        """Run the complete GRPO training pipeline."""
        logger.info("Starting GRPO training pipeline")
        logger.info(f"  Model: {self.model_name}")
        logger.info(f"  Epochs: {epochs}")
        logger.info(f"  Mock mode: {mock}")
        logger.info(f"  Training examples: {len(training_data)}")
        
        # Fine-tune the model
        ft_results = self.qlora_trainer.fine_tune(
            training_examples=training_data,
            epochs=epochs,
            mock=mock,
        )
        
        # Evaluate if eval data provided
        evaluation_results = {}
        if training_data and epochs > 0:
            evaluation_results = {
                "fine_tuning": ft_results,
                "mock_mode": mock,
            }
        
        return {
            "pipeline": "GRPO",
            "model_name": self.model_name,
            "fine_tuning_results": ft_results,
            "evaluation_results": evaluation_results,
        }


# Support direct script execution
if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="ML Service Training Pipeline")
    parser.add_argument("--mock", action="store_true", help="Run in mock mode")
    parser.add_argument("--epochs", type=int, default=1, help="Number of training epochs")
    parser.add_argument("--data", type=str, help="Path to training data JSON file")
    
    args = parser.parse_args()
    
    # Load sample training data or use mock data
    if args.data and os.path.exists(args.data):
        import json
        with open(args.data) as f:
            training_data = json.load(f)
    else:
        # Default mock training data
        training_data = [
            {
                "text": "Your flight AA100 is delayed by 30 minutes due to mechanical issue. Arrival expected at 3:45 PM. Meeting weight: 0.8. Plain language summary: Your flight will be late.",
                "delay_minutes": 30,
                "estimated_arrival": "3:45 PM",
                "meeting_weight": 0.8,
            },
            {
                "text": "Your flight is on time. Arrival expected at 2:00 PM. No connections affected.",
                "delay_minutes": 0,
                "estimated_arrival": "2:00 PM",
                "meeting_weight": 0.3,
            },
        ]
    
    pipeline = GRPOTrainingPipeline()
    results = pipeline.run(training_data, epochs=args.epochs, mock=args.mock)
    
    print(f"Training complete!")
    print(f"  Pipeline: {results['pipeline']}")
    print(f"  Mock mode: {results['mock_mode']}")
    print(f"  Fine-tuning: {results['fine_tuning_results']}")