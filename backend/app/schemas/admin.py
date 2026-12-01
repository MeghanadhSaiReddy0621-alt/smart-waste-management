from typing import Optional
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.constants import (
    COMPLAINT_STATUSES,
    PICKUP_STATUSES,
    VEHICLE_STATUSES,
    WORKER_AVAILABILITY,
)


class AdminUserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=100)
    phone: Optional[str] = Field(None, min_length=7, max_length=20)
    address: Optional[str] = Field(None, min_length=4, max_length=300)
    area: Optional[str] = Field(None, max_length=100)
    is_active: Optional[bool] = None


class AdminWorkerCreateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    phone: str = Field(..., min_length=7, max_length=20)
    password: str = Field(..., min_length=6, max_length=128)
    employee_id: str = Field(..., min_length=3, max_length=30)
    zone: str = Field(default="Central Zone", max_length=100)
    assigned_vehicle_id: Optional[str] = None
    availability_status: str = Field(default="Available")

    @field_validator("availability_status")
    @classmethod
    def validate_avail(cls, v: str) -> str:
        if v not in WORKER_AVAILABILITY:
            raise ValueError(f"Invalid availability status: {', '.join(WORKER_AVAILABILITY)}")
        return v


class AdminWorkerUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=100)
    phone: Optional[str] = Field(None, min_length=7, max_length=20)
    zone: Optional[str] = Field(None, max_length=100)
    assigned_vehicle_id: Optional[str] = None
    availability_status: Optional[str] = None
    is_active: Optional[bool] = None

    @field_validator("availability_status")
    @classmethod
    def validate_avail(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in WORKER_AVAILABILITY:
            raise ValueError(f"Invalid availability status: {', '.join(WORKER_AVAILABILITY)}")
        return v


class AdminVehicleCreateRequest(BaseModel):
    registration_number: str = Field(..., min_length=4, max_length=30)
    vehicle_type: str = Field(default="Compactor Truck", max_length=60)
    capacity_kg: float = Field(..., gt=0, le=50000)
    assigned_driver_id: Optional[str] = None
    status: str = Field(default="Active")
    current_lat: Optional[float] = Field(default=12.9716, ge=-90, le=90)
    current_lng: Optional[float] = Field(default=77.5946, ge=-180, le=180)

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        if v not in VEHICLE_STATUSES:
            raise ValueError(f"Invalid vehicle status: {', '.join(VEHICLE_STATUSES)}")
        return v


class AdminVehicleUpdateRequest(BaseModel):
    registration_number: Optional[str] = Field(None, min_length=4, max_length=30)
    vehicle_type: Optional[str] = Field(None, max_length=60)
    capacity_kg: Optional[float] = Field(None, gt=0, le=50000)
    assigned_driver_id: Optional[str] = None
    status: Optional[str] = None
    current_lat: Optional[float] = Field(None, ge=-90, le=90)
    current_lng: Optional[float] = Field(None, ge=-180, le=180)
    gps_mode: Optional[str] = None

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in VEHICLE_STATUSES:
            raise ValueError(f"Invalid vehicle status: {', '.join(VEHICLE_STATUSES)}")
        return v


class AdminPickupUpdateRequest(BaseModel):
    status: Optional[str] = None
    assigned_worker_id: Optional[str] = None
    assigned_vehicle_id: Optional[str] = None
    admin_notes: Optional[str] = Field(default=None, max_length=500)

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in PICKUP_STATUSES:
            raise ValueError(f"Invalid pickup status: {', '.join(PICKUP_STATUSES)}")
        return v


class AdminComplaintUpdateRequest(BaseModel):
    status: Optional[str] = None
    assigned_worker_id: Optional[str] = None
    resolution_notes: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in COMPLAINT_STATUSES:
            raise ValueError(f"Invalid complaint status: {', '.join(COMPLAINT_STATUSES)}")
        return v


class RewardRulesUpdateRequest(BaseModel):
    pickup_completed_base: int = Field(..., ge=0, le=500)
    segregated_recyclable_bonus: int = Field(..., ge=0, le=500)
    plastic_waste_bonus: int = Field(..., ge=0, le=500)
    ewaste_bonus: int = Field(..., ge=0, le=500)
    classification_verified: int = Field(..., ge=0, le=100)
    campaign_participation: int = Field(..., ge=0, le=1000)
