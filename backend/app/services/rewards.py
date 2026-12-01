import logging
from typing import Any, Dict, List

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from app.models.constants import BADGE_THRESHOLDS, DEFAULT_REWARD_RULES
from app.services.notifications import create_notification
from app.utils.serializers import utc_now

logger = logging.getLogger(__name__)


async def get_reward_rules(db: AsyncIOMotorDatabase) -> Dict[str, int]:
    doc = await db.reward_rules.find_one({"_id": "default"})
    if not doc:
        rules = dict(DEFAULT_REWARD_RULES)
        await db.reward_rules.insert_one({"_id": "default", **rules, "updated_at": utc_now()})
        return rules
    return {k: int(doc.get(k, DEFAULT_REWARD_RULES[k])) for k in DEFAULT_REWARD_RULES}


def compute_badges(total_points: int) -> List[str]:
    return [b["name"] for b in BADGE_THRESHOLDS if total_points >= b["min_points"]]


async def award_points(
    db: AsyncIOMotorDatabase,
    user_id: ObjectId,
    points: int,
    action_type: str,
    reference_id: str,
    description: str,
) -> Dict[str, Any]:
    """Award recycling points idempotently (never twice for the same user + action_type + reference_id)."""
    if points <= 0:
        return {"awarded": False, "reason": "Points must be positive"}

    now = utc_now()
    entry = {
        "user_id": user_id,
        "points": int(points),
        "action_type": action_type,
        "reference_id": str(reference_id),
        "description": description,
        "created_at": now,
        "updated_at": now,
    }

    try:
        res = await db.rewards.insert_one(entry)
    except DuplicateKeyError:
        logger.info("Duplicate reward prevented: user=%s action=%s ref=%s", user_id, action_type, reference_id)
        return {"awarded": False, "reason": "Reward already granted for this activity"}

    user = await db.users.find_one({"_id": user_id})
    if not user:
        return {"awarded": False, "reason": "User not found"}

    new_total = int(user.get("reward_points", 0)) + int(points)
    badges = compute_badges(new_total)
    await db.users.update_one(
        {"_id": user_id},
        {"$set": {"reward_points": new_total, "badges": badges, "updated_at": now}},
    )

    await create_notification(
        db,
        user_id=user_id,
        title=f"+{points} Recycling Points Earned",
        message=f"{description}. Your total balance is now {new_total} points.",
        notif_type="reward",
        related_id=str(res.inserted_id),
    )
    return {"awarded": True, "points": points, "total_points": new_total, "badges": badges}
