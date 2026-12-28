"""Deterministic fallback used when the optional Gemma provider is offline."""

from typing import Any, Mapping


def compose_fallback_notification(context: Mapping[str, Any]) -> str:
    """Create a concise, factual notification without relying on an LLM."""
    delay = context.get("delay_minutes")
    arrival = context.get("estimated_arrival")
    action = context.get("recommended_action", "We are monitoring the trip and will update you.")
    facts = []
    if delay is not None:
        facts.append(f"Your flight is delayed by {delay} minutes.")
    if arrival:
        facts.append(f"Estimated arrival: {arrival}.")
    facts.append(str(action))
    return " ".join(facts)
