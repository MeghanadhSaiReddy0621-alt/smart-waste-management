from pydantic import BaseModel, Field, field_validator

from app.models.constants import WASTE_CATEGORIES


class ClassificationCorrectionRequest(BaseModel):
    corrected_category: str = Field(...)
    notes: str = Field(default="", max_length=300)

    @field_validator("corrected_category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        if v not in WASTE_CATEGORIES:
            raise ValueError(f"Invalid category. Choose one of: {', '.join(WASTE_CATEGORIES)}")
        return v
