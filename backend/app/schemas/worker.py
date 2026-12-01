from typing import Optional
from pydantic import BaseModel, Field, field_validator


class WorkerPickupStatusUpdateRequest(BaseModel):
    status: str
    collection_notes: Optional[str] = Field(default="", max_length=500)
    collection_image_url: Optional[str] = Field(default=None, max_length=500)
    estimated_weight_kg: Optional[float] = Field(default=None, ge=0.1, le=5000)

    @field_validator("status")
    @classmethod
    def validate_worker_status(cls, v: str) -> str:
        allowed = ("Worker On The Way", "Collected", "Completed", "Missed")
        if v not in allowed:
            raise ValueError(f"Worker can set status to: {', '.join(allowed)}")
        return v


class VehicleIssueReportRequest(BaseModel):
    vehicle_id: Optional[str] = None
    issue_type: str = Field(..., min_length=3, max_length=100)
    description: str = Field(..., min_length=5, max_length=500)
