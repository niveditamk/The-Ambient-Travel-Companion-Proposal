"""Minimal local smoke test for deterministic fallback composition."""

from app.agents.notification_agent import compose_fallback_notification


if __name__ == "__main__":
    print(compose_fallback_notification({"delay_minutes": 30, "estimated_arrival": "18:40"}))
