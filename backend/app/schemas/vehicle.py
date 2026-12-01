from typing import List, Optional
from pydantic import BaseModel, Field, field_validator

from app.models.constants import VEHICLE_STATUSES


class VehicleLocationUpdateRequest(BaseModel):
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)
    gps_mode: str = Field(default="live")
    status: Optional[str] = None

    @field_validator("gps_mode")
    @classmethod
    def validate_gps_mode(cls, v: str) -> str:
        if v not in ("live", "simulated", "offline"):
            raise ValueError("gps_mode must be 'live', 'simulated', or 'offline'")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in VEHICLE_STATUSES:
            raise ValueError(f"Invalid vehicle status. Choose from: {', '.join(VEHICLE_STATUSES)}")
        return v


class WaypointSchema(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    address: str = Field(..., min_length=2, max_length=250)
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)
    order: int = Field(default=1, ge=1)


class RouteCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    zone: str = Field(..., min_length=2, max_length=100)
    assigned_worker_id: Optional[str] = None
    assigned_vehicle_id: Optional[str] = None
    waypoints: List[WaypointSchema] = Field(default_factory=list)
    status: str = Field(default="Active")
