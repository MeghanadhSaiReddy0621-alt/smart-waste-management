import uuid
from typing import Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import get_current_user
from app.schemas.complaint import ComplaintCreateRequest
from app.services.notifications import create_notification
from app.utils.serializers import parse_object_id, serialize_doc, serialize_docs, utc_now

router = APIRouter(prefix="/complaints", tags=["Complaints"])


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_complaint(
    payload: ComplaintCreateRequest,
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    pickup_oid = None
    if payload.pickup_id:
        raw_pid = payload.pickup_id.strip()
        if ObjectId.is_valid(raw_pid):
            pickup_doc = await db.pickups.find_one({"_id": ObjectId(raw_pid)})
        else:
            pickup_doc = await db.pickups.find_one({"pickup_code": raw_pid.upper()})
        if not pickup_doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Referenced Pickup ID was not found",
            )
        pickup_oid = pickup_doc["_id"]

    now = utc_now()
    cid = ObjectId()
    complaint_code = f"CMP-{now.year}-{uuid.uuid4().hex[:6].upper()}"
    doc = {
        "_id": cid,
        "complaint_code": complaint_code,
        "citizen_id": current_user["_id"],
        "pickup_id": pickup_oid,
        "category": payload.category,
        "address": payload.address.strip(),
        "description": payload.description.strip(),
        "image_url": payload.image_url,
        "status": "Submitted",
        "assigned_worker_id": None,
        "resolution_notes": "",
        "submitted_at": now,
        "created_at": now,
        "updated_at": now,
    }
    await db.complaints.insert_one(doc)

    await create_notification(
        db,
        user_id=current_user["_id"],
        title="Complaint Submitted",
        message=f"Complaint {complaint_code} ({payload.category}) has been logged for municipal review.",
        notif_type="complaint",
        related_id=str(cid),
    )
    await persist_mock_snapshot()
    return {"complaint": serialize_doc(doc)}


@router.get("")
async def list_complaints(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    query = {}
    role = current_user.get("role")
    if role == "citizen":
        query["citizen_id"] = current_user["_id"]
    elif role == "worker":
        query["assigned_worker_id"] = current_user["_id"]

    if status_filter and status_filter != "All":
        query["status"] = status_filter

    docs = await db.complaints.find(query).sort("created_at", -1).to_list(length=200)
    return {"complaints": serialize_docs(docs)}


@router.get("/{complaint_id}")
async def get_complaint(
    complaint_id: str,
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    oid = parse_object_id(complaint_id, "complaint_id")
    doc = await db.complaints.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    role = current_user.get("role")
    if role == "citizen" and doc["citizen_id"] != current_user["_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    if role == "worker" and doc.get("assigned_worker_id") != current_user["_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    return {"complaint": serialize_doc(doc)}
