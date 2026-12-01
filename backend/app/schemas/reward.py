from pydantic import BaseModel, Field


class CampaignClaimRequest(BaseModel):
    campaign_code: str = Field(..., min_length=3, max_length=50)
    description: str = Field(default="Community recycling drive participation", max_length=250)
