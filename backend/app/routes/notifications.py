from fastapi import APIRouter, Depends, HTTPException, status

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import get_current_user
from app.utils.serializers import parse_object_id, serialize_doc, serialize_docs, utc_now

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("")
async def list_notifications(current_user: dict = Depends(get_current_user)):
    db = get_database()
    docs = (
        await db.notifications.find({"user_id": current_user["_id"]})
        .sort("created_at", -1)
        .limit(60)
        .to_list(length=60)
    )
    unread_count = await db.notifications.count_documents(
        {"user_id": current_user["_id"], "is_read": False}
    )
    return {"notifications": serialize_docs(docs), "unread_count": unread_count}


@router.put("/read-all")
async def mark_all_notifications_read(current_user: dict = Depends(get_current_user)):
    db = get_database()
    await db.notifications.update_many(
        {"user_id": current_user["_id"], "is_read": False},
        {"$set": {"is_read": True, "updated_at": utc_now()}},
    )
    await persist_mock_snapshot()
    return {"message": "All notifications marked as read"}


@router.put("/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    oid = parse_object_id(notification_id, "notification_id")
    doc = await db.notifications.find_one({"_id": oid, "user_id": current_user["_id"]})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")

    await db.notifications.update_one(
        {"_id": oid},
        {"$set": {"is_read": True, "updated_at": utc_now()}},
    )
    updated = await db.notifications.find_one({"_id": oid})
    await persist_mock_snapshot()
    return {"notification": serialize_doc(updated)}
