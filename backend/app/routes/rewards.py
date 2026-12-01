from fastapi import APIRouter, Depends, HTTPException, status

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import get_current_user
from app.models.constants import BADGE_THRESHOLDS
from app.schemas.reward import CampaignClaimRequest
from app.services.rewards import award_points, compute_badges, get_reward_rules
from app.utils.serializers import serialize_docs

router = APIRouter(prefix="/rewards", tags=["Rewards"])


@router.get("")
async def get_rewards_summary(current_user: dict = Depends(get_current_user)):
    db = get_database()
    total_points = int(current_user.get("reward_points", 0))
    badges = compute_badges(total_points)
    rules = await get_reward_rules(db)
    next_badge = next((b for b in BADGE_THRESHOLDS if total_points < b["min_points"]), None)
    return {
        "total_points": total_points,
        "badges": badges,
        "all_badges": BADGE_THRESHOLDS,
        "next_badge": next_badge,
        "rules": rules,
    }


@router.get("/history")
async def get_rewards_history(current_user: dict = Depends(get_current_user)):
    db = get_database()
    docs = (
        await db.rewards.find({"user_id": current_user["_id"]})
        .sort("created_at", -1)
        .limit(100)
        .to_list(length=100)
    )
    return {"history": serialize_docs(docs)}


@router.get("/leaderboard")
async def get_leaderboard(current_user: dict = Depends(get_current_user)):
    db = get_database()
    docs = (
        await db.users.find(
            {"role": "citizen", "is_active": True},
            {"full_name": 1, "area": 1, "reward_points": 1, "badges": 1},
        )
        .sort("reward_points", -1)
        .limit(15)
        .to_list(length=15)
    )
    leaderboard = []
    for idx, d in enumerate(docs, start=1):
        leaderboard.append(
            {
                "rank": idx,
                "id": str(d["_id"]),
                "full_name": d["full_name"],
                "area": d.get("area", "Central Zone"),
                "reward_points": int(d.get("reward_points", 0)),
                "badges": d.get("badges", []),
                "is_current_user": d["_id"] == current_user["_id"],
            }
        )
    return {"leaderboard": leaderboard}


@router.post("/claim-campaign")
async def claim_campaign_reward(
    payload: CampaignClaimRequest,
    current_user: dict = Depends(get_current_user),
):
    if current_user.get("role") != "citizen":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only citizens can claim campaign rewards")

    approved_campaigns = {
        "CLEAN-CITY-2026": "2026 Municipal Clean-Up Drive",
        "EWASTE-DRIVE": "City E-Waste Recycling Weekend",
        "PLASTIC-FREE-WARD": "Plastic-Free Ward Initiative",
    }
    code = payload.campaign_code.strip().upper()
    if code not in approved_campaigns:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid or inactive recycling campaign code")

    db = get_database()
    rules = await get_reward_rules(db)
    res = await award_points(
        db,
        user_id=current_user["_id"],
        points=rules["campaign_participation"],
        action_type="campaign_participation",
        reference_id=code,
        description=f"Participated in {approved_campaigns[code]}",
    )
    if not res.get("awarded"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=res.get("reason", "Already claimed"))

    await persist_mock_snapshot()
    return res
