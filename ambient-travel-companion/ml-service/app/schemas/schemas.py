"""Pydantic schemas for ML service inputs/outputs."""

from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, validator


# Notification input schema
class NotificationInput(BaseModel):
    """Schema for notification composition input."""
    trip_id: str = Field(..., description=" associated trip ID")
    notification_type: str = Field(..., description="Type of notification (delay, cancellation, etc.)")
    facts: Dict[str, Any] = Field(..., description="Key factual information")
    context: Dict[str, Any] = Field(
        default_factory=dict, 
        description="Additional context (has_plain_language, etc.)"
    )
    max_words: int = Field(default=150, description="Maximum allowed notification length")
    
    @validator("notification_type")
    def validate_notification_type(cls, v):
        allowed = ["delay", "cancellation", "rebooking", "reschedule", "general"]
        if v not in allowed:
            raise ValueError(f"notification_type must be one of {allowed}")
        return v
    
    @validator("max_words")
    def validate_max_words(cls, v):
        if v < 10:
            raise ValueError("max_words must be at least 10")
        return v


# Reward input schema
class RewardInput(BaseModel):
    """Schema for reward function input."""
    notification_text: str = Field(..., description="The notification text to evaluate")
    delay_minutes: Optional[int] = Field(default=None, description="Delay in minutes")
    estimated_arrival: Optional[str] = Field(
        default=None, description="Estimated arrival time/string"
    )
    meeting_weight: Optional[float] = Field(
        default=None, ge=0.0, le=1.0, description="Meeting importance weight"
    )
    has_plain_language: bool = Field(
        default=False, description="Whether plain language is used"
    )
    
    @validator("meeting_weight")
    def validate_meeting_weight(cls, v):
        if v is not None and (v < 0.0 or v > 1.0):
            raise ValueError("meeting_weight must be between 0.0 and 1.0")
        return v


# Training example schema
class TrainingExample(BaseModel):
    """Schema for a training example."""
    text: str = Field(..., description="Notification text")
    delay_minutes: Optional[int] = Field(default=None, description="Delay in minutes")
    estimated_arrival: Optional[str] = Field(
        default=None, description="Estimated arrival time"
    )
    meeting_weight: Optional[float] = Field(
        default=None, ge=0.0, le=1.0, description="Meeting importance"
    )
    has_plain_language: bool = Field(
        default=False, description="Whether plain language is used"
    )
    target_delay: Optional[bool] = Field(
        default=None, description="Whether delay exceeds threshold"
    )


# Evaluation schema
class EvaluationResult(BaseModel):
    """Schema for evaluation results."""
    brier_score: float = Field(..., ge=0.0, le=1.0)
    calibration_error: float = Field(..., ge=0.0, le=1.0)
    baseline_brier: float = Field(..., ge=0.0, le=1.0)
    improvement_percent: float = Field(..., ge=-50.0, le=100.0)
    total_samples: int
    model_better: bool


# Service health schema
class HealthCheck(BaseModel):
    """Schema for service health check."""
    status: str = Field(default="healthy")
    mock_mode: bool = Field(default=False)
    model_loaded: bool = Field(default=False)
    version: str = Field(default="0.1.0")