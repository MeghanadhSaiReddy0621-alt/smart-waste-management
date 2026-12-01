import logging
from pathlib import Path
from typing import Optional

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config.settings import settings
from app.utils.serializers import utc_now

logger = logging.getLogger(__name__)

_firebase_initialized = False


def _try_init_firebase() -> bool:
    global _firebase_initialized
    if _firebase_initialized:
        return True
    cred_path = settings.FIREBASE_CREDENTIALS_PATH
    if not cred_path or not Path(cred_path).exists():
        return False
    try:
        import firebase_admin
        from firebase_admin import credentials

        if not firebase_admin._apps:
            cred = credentials.Certificate(cred_path)
            firebase_admin.initialize_app(cred)
        _firebase_initialized = True
        return True
    except Exception as exc:
        logger.warning("Firebase Admin init failed (in-app notifications still active): %s", exc)
        return False


async def create_notification(
    db: AsyncIOMotorDatabase,
    user_id: ObjectId,
    title: str,
    message: str,
    notif_type: str = "info",
    related_id: Optional[str] = None,
) -> dict:
    """Persist an in-app notification and optionally dispatch an FCM push notification."""
    now = utc_now()
    doc = {
        "user_id": user_id,
        "title": title,
        "message": message,
        "type": notif_type,
        "related_id": related_id,
        "is_read": False,
        "created_at": now,
        "updated_at": now,
    }
    res = await db.notifications.insert_one(doc)
    doc["_id"] = res.inserted_id

    # Optional Expo Push Notification dispatch (for Android/iOS mobile app)
    try:
        user = await db.users.find_one({"_id": user_id}, {"fcm_token": 1, "expo_push_token": 1})
        expo_token = user.get("expo_push_token") if user else None
        if expo_token and expo_token.startswith("ExponentPushToken"):
            import httpx

            async with httpx.AsyncClient(timeout=5.0) as client:
                await client.post(
                    "https://exp.host/--/api/v2/push/send",
                    json={
                        "to": expo_token,
                        "sound": "default",
                        "title": title,
                        "body": message,
                        "data": {"type": notif_type, "related_id": related_id},
                    },
                )
    except Exception as exc:
        logger.warning("Expo push failed for user %s: %s", user_id, exc)

    # Optional Firebase Cloud Messaging dispatch
    if _try_init_firebase():
        try:
            user = await db.users.find_one({"_id": user_id}, {"fcm_token": 1})
            fcm_token = user.get("fcm_token") if user else None
            if fcm_token:
                from firebase_admin import messaging

                fcm_msg = messaging.Message(
                    notification=messaging.Notification(title=title, body=message),
                    token=fcm_token,
                )
                messaging.send(fcm_msg)
        except Exception as exc:
            logger.warning("FCM push failed for user %s: %s", user_id, exc)

    return doc
