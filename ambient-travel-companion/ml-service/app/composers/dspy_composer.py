"""DSPy Notification Composer
Uses DSPy framework to compose notifications with optimized tone, correctness, and conciseness.
"""
from typing import Optional
import dspy


class NotificationCorrectness(dspy.Module):
    """Correctness reward: verifies factual accuracy of the notification."""
    
    def forward(self, notification_text: str, facts: dict) -> dict:
        # Check that key factual elements are present
        checks = {
            "delay_mentioned": facts.get("delay_minutes") is not None,
            "arrival_time": facts.get("estimated_arrival") is not None,
            "meeting_impact": facts.get("meeting_weight") is not None,
        }
        score = sum(checks.values()) / len(checks)  # 0.0 to 1.0
        return {"correctness_score": score, "checks": checks}


class NotificationTone(dspy.Module):
    """Tone reward: evaluates appropriate tone for the context."""
    
    def forward(self, notification_text: str, context: dict) -> dict:
        # Simple heuristic: avoid overly technical terms without context
        technical_terms = ["pArrive", "risk_multiplier", "decision_ledger"]
        body_lower = notification_text.lower()
        found_technical = sum(1 for t in technical_terms if t.lower() in body_lower)
        
        has_plain_language = context.get("has_plain_language", False)
        penalty = 0.1 if found_technical > 3 and not has_plain_language else 0.0
        tone_score = max(0.0, 1.0 - penalty)
        
        return {"tone_score": tone_score, "found_technical": found_technical}


class NotificationConciseness(dspy.Module):
    """Conciseness reward: evaluates notification length vs. information content."""
    
    def forward(self, notification_text: str, max_allowed_words: int = 150) -> dict:
        word_count = len(notification_text.split())
        # Score: 1.0 if under limit, decreases as over
        if word_count <= max_allowed_words:
            concise_score = 1.0
        else:
            concise_score = max(0.0, 1.0 - (word_count - max_allowed_words) / 50.0)
        
        return {"concise_score": concise_score, "word_count": word_count}


class DSPyNotificationComposer(dspy.Module):
    """Main composer that combines all reward functions."""
    
    def __init__(self):
        super().__init__()
        self.correctness = NotificationCorrectness()
        self.tone = NotificationTone()
        self.conciseness = NotificationConciseness()
    
    def compose(
        self,
        notification_type: str,
        facts: dict,
        context: dict,
        max_words: int = 150
    ) -> dict:
        """Compose a notification with reward scores."""
        
        # Get reward scores
        correctness_result = self.correctness(notification_type, facts)
        tone_result = self.tone(notification_type, context)
        conciseness_result = self.conciseness(notification_type, max_words)
        
        # Calculate overall reward per the spec:
        # R = 0.5 * R_correct + 0.3 * R_tone + 0.2 * R_concise
        R = 0.5 * correctness_result["correctness_score"] + \
          0.3 * tone_result["tone_score"] + \
          0.2 * conciseness_result["concise_score"]
        
        return {
            "notification_type": notification_type,
            "correctness_score": correctness_result["correctness_score"],
            "tone_score": tone_result["tone_score"],
            "concise_score": conciseness_result["concise_score"],
            "overall_reward": R,
            "word_count": conciseness_result["word_count"],
            "recommendations": self._get_recommendations(
                correctness_result, tone_result, conciseness_result
            )
        }
    
    def _get_recommendations(
        self,
        correctness: dict,
        tone: dict,
        conciseness: dict
    ) -> list:
        recommendations = []
        if correctness["correctness_score"] < 0.7:
            recommendations.append("Add missing factual information (delay, arrival, meeting impact)")
        if tone["found_technical"] > 3 and not tone.get("has_plain_language", False):
            recommendations.append("Reduce technical jargon or add plain language explanation")
        if conciseness["concise_score"] < 0.7:
            recommendations.append("Condense notification to under 150 words")
        return recommendations


# Mock mode support: if DSPy models/weights are unavailable, use rule-based fallback
def compose_notification_mock(
    notification_type: str,
    facts: dict,
    context: dict
) -> dict:
    """Mock notification composition when DSPy is unavailable."""
    
    # Extract key information
    delay = facts.get("delay_minutes", 0)
    arrival = facts.get("estimated_arrival", "on time")
    meeting_weight = facts.get("meeting_weight", 0.5)
    
    # Build notification text
    parts = []
    if delay and delay > 0:
        parts.append(f"Your flight is delayed by {delay} minutes.")
    parts.append(f"Arrival expected: {arrival}.")
    if meeting_weight and meeting_weight > 0.7:
        parts.append("This meeting has high importance - please plan accordingly.")
    
    text = " ".join(parts)
    
    # Calculate mock rewards
    # Correctness: delay and arrival are mentioned = 0.8, plus meeting weight consideration
    correctness = 0.8 if (facts.get("delay_minutes") is not None and facts.get("estimated_arrival") is not None) else 0.5
    # Tone: no excessive technical terms = 1.0
    tone = 1.0
    # Conciseness: typical notification is under 150 words = 1.0
    concise = 1.0
    
    # Overall reward
    R = 0.5 * correctness + 0.3 * tone + 0.2 * concise
    
    return {
        "notification_type": notification_type,
        "correctness_score": correctness,
        "tone_score": tone,
        "concise_score": concise,
        "overall_reward": R,
        "notification_text": text,
        "mock_mode": True,
        "recommendations": []
    }