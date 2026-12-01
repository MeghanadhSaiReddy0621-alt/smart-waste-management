from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import get_current_user, require_citizen
from app.models.constants import DEFAULT_CITY_CENTER
from app.schemas.user import AddressCreateRequest, ProfileUpdateRequest
from app.utils.serializers import parse_object_id, serialize_doc, serialize_docs, utc_now

router = APIRouter(prefix="/users", tags=["Users & Citizens"])


@router.get("/profile")
async def get_profile(current_user: dict = Depends(get_current_user)):
    db = get_database()
    addresses = await db.addresses.find({"user_id": current_user["_id"]}).to_list(length=20)
    return {
        "user": serialize_doc(current_user, exclude=["password_hash"]),
        "addresses": serialize_docs(addresses),
    }


@router.put("/profile")
async def update_profile(
    payload: ProfileUpdateRequest,
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    updates = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if not updates:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No valid fields provided to update")

    updates["updated_at"] = utc_now()
    await db.users.update_one({"_id": current_user["_id"]}, {"$set": updates})
    updated = await db.users.find_one({"_id": current_user["_id"]})
    await persist_mock_snapshot()
    return {"user": serialize_doc(updated, exclude=["password_hash"])}


@router.get("/addresses")
async def list_addresses(current_user: dict = Depends(get_current_user)):
    db = get_database()
    docs = await db.addresses.find({"user_id": current_user["_id"]}).to_list(length=50)
    return {"addresses": serialize_docs(docs)}


@router.post("/addresses", status_code=status.HTTP_201_CREATED)
async def add_address(
    payload: AddressCreateRequest,
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    now = utc_now()
    if payload.is_default:
        await db.addresses.update_many(
            {"user_id": current_user["_id"]}, {"$set": {"is_default": False}}
        )
    doc = {
        "_id": ObjectId(),
        "user_id": current_user["_id"],
        "label": payload.label.strip(),
        "street": payload.street.strip(),
        "area": payload.area.strip(),
        "city": payload.city.strip(),
        "postal_code": payload.postal_code.strip(),
        "lat": payload.lat if payload.lat is not None else DEFAULT_CITY_CENTER["lat"],
        "lng": payload.lng if payload.lng is not None else DEFAULT_CITY_CENTER["lng"],
        "is_default": payload.is_default,
        "created_at": now,
        "updated_at": now,
    }
    await db.addresses.insert_one(doc)
    await persist_mock_snapshot()
    return {"address": serialize_doc(doc)}


@router.delete("/addresses/{address_id}")
async def delete_address(
    address_id: str,
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    oid = parse_object_id(address_id, "address_id")
    res = await db.addresses.delete_one({"_id": oid, "user_id": current_user["_id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found")
    await persist_mock_snapshot()
    return {"message": "Address removed"}


@router.get("/citizen-dashboard")
async def get_citizen_dashboard(current_user: dict = Depends(require_citizen)):
    db = get_database()
    uid = current_user["_id"]

    pickups = await db.pickups.find({"citizen_id": uid}).sort("created_at", -1).to_list(length=200)
    complaints = await db.complaints.find({"citizen_id": uid}).sort("created_at", -1).to_list(length=50)
    notifications = (
        await db.notifications.find({"user_id": uid}).sort("created_at", -1).to_list(length=8)
    )
    unread_count = await db.notifications.count_documents({"user_id": uid, "is_read": False})

    upcoming_statuses = {"Requested", "Approved", "Assigned", "Worker On The Way"}
    pending_statuses = {"Requested", "Approved", "Assigned"}
    upcoming = [p for p in pickups if p.get("status") in upcoming_statuses]
    upcoming_sorted = sorted(upcoming, key=lambda x: x.get("scheduled_date", "9999-99-99"))

    completed_count = sum(1 for p in pickups if p.get("status") in ("Completed", "Collected"))
    pending_count = sum(1 for p in pickups if p.get("status") in pending_statuses)
    missed_complaints = sum(
        1
        for c in complaints
        if "missed" in c.get("category", "").lower() or "did not arrive" in c.get("category", "").lower()
    )

    next_pickup = serialize_doc(upcoming_sorted[0]) if upcoming_sorted else None
    if next_pickup and next_pickup.get("assigned_worker_id"):
        w = await db.users.find_one({"_id": ObjectId(next_pickup["assigned_worker_id"])}, {"full_name": 1, "phone": 1})
        if w:
            next_pickup["worker_name"] = w["full_name"]
            next_pickup["worker_phone"] = w.get("phone", "")
    if next_pickup and next_pickup.get("assigned_vehicle_id"):
        v = await db.vehicles.find_one({"_id": ObjectId(next_pickup["assigned_vehicle_id"])}, {"registration_number": 1, "status": 1})
        if v:
            next_pickup["vehicle_registration"] = v["registration_number"]
            next_pickup["vehicle_status"] = v.get("status", "")

    return {
        "stats": {
            "total_pickups": len(pickups),
            "upcoming_pickups": len(upcoming),
            "completed_pickups": completed_count,
            "pending_pickups": pending_count,
            "reward_points": int(current_user.get("reward_points", 0)),
            "missed_pickup_complaints": missed_complaints,
            "total_complaints": len(complaints),
            "unread_notifications": unread_count,
        },
        "upcoming_pickup": next_pickup,
        "recent_pickups": serialize_docs(pickups[:6]),
        "notifications": serialize_docs(notifications),
    }
