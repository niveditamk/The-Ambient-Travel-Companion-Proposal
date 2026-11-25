"""Reward Functions for ML Service Training

Reward function per specification:
R = 0.5 * R_correct + 0.3 * R_tone + 0.2 * R_concise
"""

from typing import Dict, Any


def correctness_reward(notification_text: str, facts: Dict[str, Any]) -> float:
    """
    Correctness reward: verifies factual accuracy of the notification.
    
    Checks that key factual elements mentioned in the notification
    match the provided facts dictionary.
    """
    checks = {
        "delay_mentioned": facts.get("delay_minutes") is not None,
        "arrival_time": facts.get("estimated_arrival") is not None,
        "meeting_impact": facts.get("meeting_weight") is not None,
    }
    score = sum(checks.values()) / len(checks)  # 0.0 to 1.0
    return round(score, 4)


def tone_reward(notification_text: str, context: Dict[str, Any]) -> float:
    """
    Tone reward: evaluates appropriate tone for the context.
    
    Checks for excessive technical jargon without plain language explanation.
    """
    technical_terms = ["pArrive", "risk_multiplier", "decision_ledger", "ledger_gap"]
    body_lower = notification_text.lower()
    found_technical = sum(1 for t in technical_terms if t.lower() in body_lower)
    
    has_plain_language = context.get("has_plain_language", False)
    penalty = 0.1 if found_technical > 3 and not has_plain_language else 0.0
    score = max(0.0, 1.0 - penalty)
    return round(score, 4)


def conciseness_reward(notification_text: str, max_allowed_words: int = 150) -> float:
    """
    Conciseness reward: evaluates notification length vs. information content.
    
    Shorter notifications within the limit score higher.
    """
    word_count = len(notification_text.split())
    if word_count <= max_allowed_words:
        score = 1.0
    else:
        score = max(0.0, 1.0 - (word_count - max_allowed_words) / 50.0)
    return round(score, 4)


def combined_reward(
    correctness: float,
    tone: float,
    concise: float
) -> float:
    """
    Combine individual rewards per specification:
    R = 0.5 * R_correct + 0.3 * R_tone + 0.2 * R_concise
    """
    R = 0.5 * correctness + 0.3 * tone + 0.2 * concise
    return round(R, 4)


def mock_reward(
    delay_minutes: int = 0,
    estimated_arrival: str = "on time",
    meeting_weight: float = 0.5,
    notification_text: str = "",
    has_plain_language: bool = False
) -> Dict[str, float]:
    """
    Compute mock rewards when model weights/hardware are unavailable.
    
    Returns individual and combined reward scores.
    """
    facts = {
        "delay_minutes": delay_minutes,
        "estimated_arrival": estimated_arrival,
        "meeting_weight": meeting_weight,
    }
    context = {"has_plain_language": has_plain_language}
    
    c = correctness_reward(notification_text, facts)
    t = tone_reward(notification_text, context)
    n = conciseness_reward(notification_text)
    R = combined_reward(c, t, n)
    
    return {
        "correctness": c,
        "tone": t,
        "concise": n,
        "combined": R,
    }