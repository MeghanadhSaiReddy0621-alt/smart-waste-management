from typing import Optional
from pydantic import BaseModel, Field, field_validator

from app.models.constants import COMPLAINT_CATEGORIES


class ComplaintCreateRequest(BaseModel):
    category: str
    pickup_id: Optional[str] = None
    address: str = Field(..., min_length=5, max_length=300)
    description: str = Field(..., min_length=10, max_length=1000)
    image_url: Optional[str] = Field(default=None, max_length=500)

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        if v not in COMPLAINT_CATEGORIES:
            raise ValueError(f"Invalid complaint category. Choose one of: {', '.join(COMPLAINT_CATEGORIES)}")
        return v
