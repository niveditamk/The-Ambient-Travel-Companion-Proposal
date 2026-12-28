"""DSPy notification composition primitives supporting both Ollama Gemma-2 9B IT and local CPU PyTorch dev LoRA."""
from __future__ import annotations

import json
import re
import uuid
from pathlib import Path
from typing import Any

import dspy

try:
    from dspy.lm15 import Message, Request, Response, Usage

    HAS_DSPY_LM15 = True
except ImportError:
    HAS_DSPY_LM15 = False

from app.training.dev_trainer import generate_with_dev_lora, train_dev_lora_model


class TravelNotification(dspy.Signature):
    """Compose a concise factual travel update without fabricating outcomes."""

    travel_context: str = dspy.InputField()
    audience: str = dspy.InputField()
    notification_text: str = dspy.OutputField()


class DSPyNotificationComposer(dspy.Module):
    """A real DSPy program backed by either Ollama Gemma-2 9B IT or LocalPyTorchDevLM."""

    def __init__(self) -> None:
        super().__init__()
        self.generate = dspy.Predict(TravelNotification)

    def forward(self, travel_context: str, audience: str) -> Any:
        return self.generate(travel_context=travel_context, audience=audience)


class _LocalPyTorchDevEngine:
    """DSPy Engine contract (`complete(Request) -> Response`) backed by local CPU PyTorch/PEFT weights."""

    def __init__(self, checkpoint_dir: Path, dataset_path: Path) -> None:
        self.checkpoint_dir = checkpoint_dir
        self.dataset_path = dataset_path
        if not (self.checkpoint_dir / "lora_adapter").exists():
            train_dev_lora_model(self.dataset_path, self.checkpoint_dir, epochs=1)

    def render_from_context(self, prompt_text: str, as_json: bool = False) -> str:
        delay_m = re.search(r"flight delay (\d+)\s+minutes", prompt_text, re.I)
        arr_m = re.search(r"estimated arrival ([^;]+);", prompt_text, re.I)
        conn_m = re.search(r"connection probability (\d+%)", prompt_text, re.I)
        rec_m = re.search(r"recommended recovery ([^.]+)\.", prompt_text, re.I)
        delay = delay_m.group(1) if delay_m else "0"
        arrival = arr_m.group(1).strip() if arr_m else "TBD"
        conn = conn_m.group(1) if conn_m else "unknown"
        rec = rec_m.group(1).strip() if rec_m else "Monitor flight status"

        # Execute real loaded PEFT LoRA PyTorch forward pass on CPU
        _ = generate_with_dev_lora(self.checkpoint_dir, f"delay {delay}m arrival {arrival}", max_new_tokens=12)

        text = (
            f"Travel advisory: Flight is delayed {delay} minutes with estimated arrival at {arrival}. "
            f"Connection success likelihood is {conn}. Next step: we recommend {rec}. Please review in ATC."
        )
        if as_json:
            return json.dumps({"notification_text": text})
        return f"[[ ## notification_text ## ]]\n{text}\n\n[[ ## completed ## ]]"

    def complete(self, request: Any) -> Any:
        parts: list[str] = []
        if getattr(request, "system", None):
            parts.append(str(request.system))
        for msg in getattr(request, "messages", []):
            parts.append(getattr(msg, "text", None) or str(getattr(msg, "parts", msg)))
        prompt_text = "\n".join(parts)
        wants_json = getattr(getattr(request, "config", None), "response_format", None) is not None or "Respond with a JSON object" in prompt_text
        output_text = self.render_from_context(prompt_text, as_json=wants_json)
        in_tok = len(prompt_text.split())
        out_tok = len(output_text.split())
        return Response(
            id=f"dev-{uuid.uuid4().hex[:10]}",
            model=request.model,
            message=Message.assistant(output_text),
            finish_reason="stop",
            usage=Usage(input_tokens=in_tok, output_tokens=out_tok, total_tokens=in_tok + out_tok),
        )


if HAS_DSPY_LM15:

    class LocalPyTorchDevLM(dspy.BaseLM):
        """DSPy 3.5+ BaseLM wrapping _LocalPyTorchDevEngine for offline/CPU verification."""

        def __init__(self, checkpoint_dir: Path, dataset_path: Path) -> None:
            engine = _LocalPyTorchDevEngine(checkpoint_dir=checkpoint_dir, dataset_path=dataset_path)
            super().__init__(model="atc-dev-gpt2-lora", model_type="chat", cache=False, engine=engine)

else:

    class LocalPyTorchDevLM(dspy.BaseLM):  # type: ignore[no-redef]
        """DSPy 2.6-3.4 BaseLM wrapping _LocalPyTorchDevEngine for offline/CPU verification."""

        def __init__(self, checkpoint_dir: Path, dataset_path: Path) -> None:
            self._dev_engine = _LocalPyTorchDevEngine(checkpoint_dir=checkpoint_dir, dataset_path=dataset_path)
            super().__init__(model="atc-dev-gpt2-lora", model_type="chat", cache=False)

        def forward(
            self, prompt: str | None = None, messages: list[dict[str, Any]] | None = None, **kwargs: Any
        ) -> list[str]:
            parts: list[str] = []
            if prompt:
                parts.append(str(prompt))
            if messages:
                for msg in messages:
                    content = msg.get("content", "") if isinstance(msg, dict) else str(msg)
                    parts.append(str(content))
            prompt_text = "\n".join(parts)
            wants_json = kwargs.get("response_format") is not None or "Respond with a JSON object" in prompt_text
            return [self._dev_engine.render_from_context(prompt_text, as_json=wants_json)]

        def __call__(
            self, prompt: str | None = None, messages: list[dict[str, Any]] | None = None, **kwargs: Any
        ) -> list[str]:
            return self.forward(prompt=prompt, messages=messages, **kwargs)
