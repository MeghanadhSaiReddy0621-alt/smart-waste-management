from typing import Optional
from pydantic import BaseModel, Field


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=100)
    phone: Optional[str] = Field(None, min_length=7, max_length=20)
    address: Optional[str] = Field(None, min_length=5, max_length=300)
    area: Optional[str] = Field(None, max_length=100)
    avatar_url: Optional[str] = Field(None, max_length=500)
    fcm_token: Optional[str] = Field(None, max_length=500)
    expo_push_token: Optional[str] = Field(None, max_length=500)


class AddressCreateRequest(BaseModel):
    label: str = Field(..., min_length=2, max_length=50)
    street: str = Field(..., min_length=4, max_length=250)
    area: str = Field(..., min_length=2, max_length=100)
    city: str = Field(default="Smart City", max_length=100)
    postal_code: str = Field(default="560001", max_length=20)
    lat: Optional[float] = None
    lng: Optional[float] = None
    is_default: bool = False
