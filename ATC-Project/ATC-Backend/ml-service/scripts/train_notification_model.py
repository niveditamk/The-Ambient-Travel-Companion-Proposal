"""CLI runner for training ATC notification LoRA models (dev CPU LoRA or GPU Gemma-2 QLoRA/GRPO)."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.training.dev_trainer import train_dev_lora_model  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Train ATC Notification Model")
    parser.add_argument("--dataset", default="data/training/notifications_dev.jsonl")
    parser.add_argument("--output", default="data/checkpoints/cli-dev-run")
    parser.add_argument("--epochs", type=int, default=2)
    parser.add_argument("--method", choices=["dev_lora", "grpo_qlora"], default="dev_lora")
    args = parser.parse_args()

    dataset_path = (ROOT / args.dataset).resolve()
    checkpoint_dir = (ROOT / args.output).resolve()

    if args.method == "dev_lora":
        summary = train_dev_lora_model(dataset_path, checkpoint_dir, epochs=args.epochs)
        print(json.dumps(summary, indent=2))
    else:
        from main import TrainingRequest, run_real_training, training_jobs

        job_id = "cli-grpo-job"
        req = TrainingRequest(dataset_path=Path(args.dataset).name, epochs=args.epochs, method="grpo_qlora")
        training_jobs[job_id] = {"id": job_id, "status": "QUEUED"}
        run_real_training(job_id, req)
        print(json.dumps(training_jobs[job_id], indent=2))


if __name__ == "__main__":
    main()
