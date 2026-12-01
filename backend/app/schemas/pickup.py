from datetime import date
from typing import Optional
from pydantic import BaseModel, Field, field_validator

from app.models.constants import TIME_SLOTS, WASTE_CATEGORIES


class PickupCreateRequest(BaseModel):
    scheduled_date: date
    time_slot: str
    address: str = Field(..., min_length=5, max_length=300)
    area: str = Field(default="Central Zone", max_length=100)
    waste_category: str
    instructions: Optional[str] = Field(default="", max_length=500)
    image_url: Optional[str] = Field(default=None, max_length=500)
    lat: Optional[float] = None
    lng: Optional[float] = None
    estimated_weight_kg: Optional[float] = Field(default=5.0, ge=0.1, le=5000)

    @field_validator("scheduled_date")
    @classmethod
    def validate_not_past(cls, v: date) -> date:
        if v < date.today():
            raise ValueError("Pickup date cannot be in the past")
        return v

    @field_validator("time_slot")
    @classmethod
    def validate_time_slot(cls, v: str) -> str:
        if v not in TIME_SLOTS:
            raise ValueError(f"Invalid time slot. Choose one of: {', '.join(TIME_SLOTS)}")
        return v

    @field_validator("waste_category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        if v not in WASTE_CATEGORIES:
            raise ValueError(f"Invalid waste category. Choose one of: {', '.join(WASTE_CATEGORIES)}")
        return v


class PickupUpdateRequest(BaseModel):
    scheduled_date: Optional[date] = None
    time_slot: Optional[str] = None
    address: Optional[str] = Field(None, min_length=5, max_length=300)
    instructions: Optional[str] = Field(None, max_length=500)

    @field_validator("scheduled_date")
    @classmethod
    def validate_not_past(cls, v: Optional[date]) -> Optional[date]:
        if v is not None and v < date.today():
            raise ValueError("Pickup date cannot be in the past")
        return v

    @field_validator("time_slot")
    @classmethod
    def validate_time_slot(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in TIME_SLOTS:
            raise ValueError("Invalid time slot")
        return v
