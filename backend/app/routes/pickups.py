import uuid
from typing import Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import get_current_user
from app.models.constants import CANCELLABLE_PICKUP_STATUSES, DEFAULT_CITY_CENTER
from app.schemas.pickup import PickupCreateRequest, PickupUpdateRequest
from app.services.notifications import create_notification
from app.utils.serializers import parse_object_id, serialize_doc, serialize_docs, utc_now

router = APIRouter(prefix="/pickups", tags=["Pickups"])


async def _enrich_pickups(db, docs):
    items = serialize_docs(docs)
    if not items:
        return items

    worker_ids = {ObjectId(i["assigned_worker_id"]) for i in items if i.get("assigned_worker_id") and ObjectId.is_valid(i["assigned_worker_id"])}
    vehicle_ids = {ObjectId(i["assigned_vehicle_id"]) for i in items if i.get("assigned_vehicle_id") and ObjectId.is_valid(i["assigned_vehicle_id"])}
    citizen_ids = {ObjectId(i["citizen_id"]) for i in items if i.get("citizen_id") and ObjectId.is_valid(i["citizen_id"])}

    users_map = {}
    if worker_ids or citizen_ids:
        async for u in db.users.find({"_id": {"$in": list(worker_ids | citizen_ids)}}, {"full_name": 1, "phone": 1, "email": 1}):
            users_map[str(u["_id"])] = u

    vehicles_map = {}
    if vehicle_ids:
        async for v in db.vehicles.find({"_id": {"$in": list(vehicle_ids)}}, {"registration_number": 1, "vehicle_type": 1, "status": 1}):
            vehicles_map[str(v["_id"])] = v

    for item in items:
        c = users_map.get(item.get("citizen_id"))
        if c:
            item["citizen_name"] = c["full_name"]
            item["citizen_phone"] = c.get("phone", "")
        w = users_map.get(item.get("assigned_worker_id"))
        if w:
            item["worker_name"] = w["full_name"]
            item["worker_phone"] = w.get("phone", "")
        v = vehicles_map.get(item.get("assigned_vehicle_id"))
        if v:
            item["vehicle_registration"] = v["registration_number"]
            item["vehicle_type"] = v.get("vehicle_type", "")
            item["vehicle_status"] = v.get("status", "")
    return items


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_pickup(
    payload: PickupCreateRequest,
    current_user: dict = Depends(get_current_user),
):
    if current_user.get("role") not in ("citizen", "admin"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only citizens or admins can schedule pickups")

    db = get_database()
    s_date = payload.scheduled_date.isoformat()
    norm_addr = payload.address.strip()

    # Prevent duplicate active bookings for same citizen/date/slot/category/address
    duplicate = await db.pickups.find_one(
        {
            "citizen_id": current_user["_id"],
            "scheduled_date": s_date,
            "time_slot": payload.time_slot,
            "waste_category": payload.waste_category,
            "address": norm_addr,
            "status": {"$nin": ["Cancelled", "Completed", "Missed"]},
        }
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A matching active pickup ({duplicate['pickup_code']}) is already scheduled for this date, time slot, and waste category.",
        )

    now = utc_now()
    pid = ObjectId()
    pickup_code = f"PKP-{now.year}-{uuid.uuid4().hex[:6].upper()}"

    doc = {
        "_id": pid,
        "pickup_code": pickup_code,
        "citizen_id": current_user["_id"],
        "scheduled_date": s_date,
        "time_slot": payload.time_slot,
        "address": norm_addr,
        "area": payload.area.strip(),
        "lat": payload.lat if payload.lat is not None else DEFAULT_CITY_CENTER["lat"],
        "lng": payload.lng if payload.lng is not None else DEFAULT_CITY_CENTER["lng"],
        "waste_category": payload.waste_category,
        "instructions": (payload.instructions or "").strip(),
        "image_url": payload.image_url,
        "status": "Requested",
        "assigned_worker_id": None,
        "assigned_vehicle_id": None,
        "estimated_weight_kg": payload.estimated_weight_kg or 5.0,
        "collection_notes": "",
        "collection_image_url": None,
        "points_awarded": False,
        "created_at": now,
        "updated_at": now,
    }
    await db.pickups.insert_one(doc)

    await create_notification(
        db,
        user_id=current_user["_id"],
        title="Pickup Request Submitted",
        message=f"Pickup {pickup_code} ({payload.waste_category}) scheduled for {s_date} ({payload.time_slot}).",
        notif_type="pickup",
        related_id=str(pid),
    )
    await persist_mock_snapshot()
    return {"pickup": serialize_doc(doc), "message": f"Pickup {pickup_code} scheduled successfully"}


@router.get("")
async def list_pickups(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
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

    total = await db.pickups.count_documents(query)
    skip = (page - 1) * limit
    docs = await db.pickups.find(query).sort("created_at", -1).skip(skip).limit(limit).to_list(length=limit)
    items = await _enrich_pickups(db, docs)

    return {
        "pickups": items,
        "pagination": {
            "total": total,
            "page": page,
            "limit": limit,
            "pages": max(1, (total + limit - 1) // limit),
        },
    }


@router.get("/{pickup_id}")
async def get_pickup(
    pickup_id: str,
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    oid = parse_object_id(pickup_id, "pickup_id")
    doc = await db.pickups.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pickup not found")

    role = current_user.get("role")
    if role == "citizen" and doc["citizen_id"] != current_user["_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    if role == "worker" and doc.get("assigned_worker_id") != current_user["_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    enriched = await _enrich_pickups(db, [doc])
    return {"pickup": enriched[0]}


@router.put("/{pickup_id}")
async def update_pickup(
    pickup_id: str,
    payload: PickupUpdateRequest,
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    oid = parse_object_id(pickup_id, "pickup_id")
    doc = await db.pickups.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pickup not found")

    if current_user.get("role") == "citizen" and doc["citizen_id"] != current_user["_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    if doc["status"] not in CANCELLABLE_PICKUP_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot modify pickup while status is '{doc['status']}'",
        )

    updates = {}
    if payload.scheduled_date is not None:
        updates["scheduled_date"] = payload.scheduled_date.isoformat()
    if payload.time_slot is not None:
        updates["time_slot"] = payload.time_slot
    if payload.address is not None:
        updates["address"] = payload.address.strip()
    if payload.instructions is not None:
        updates["instructions"] = payload.instructions.strip()

    if not updates:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No updates provided")

    updates["updated_at"] = utc_now()
    await db.pickups.update_one({"_id": oid}, {"$set": updates})
    updated = await db.pickups.find_one({"_id": oid})
    await persist_mock_snapshot()
    return {"pickup": serialize_doc(updated)}


@router.delete("/{pickup_id}")
async def cancel_pickup(
    pickup_id: str,
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    oid = parse_object_id(pickup_id, "pickup_id")
    doc = await db.pickups.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pickup not found")

    if current_user.get("role") == "citizen" and doc["citizen_id"] != current_user["_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    if doc["status"] not in CANCELLABLE_PICKUP_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Pickup with status '{doc['status']}' can no longer be cancelled",
        )

    now = utc_now()
    await db.pickups.update_one(
        {"_id": oid},
        {"$set": {"status": "Cancelled", "updated_at": now}},
    )
    await create_notification(
        db,
        user_id=doc["citizen_id"],
        title="Pickup Cancelled",
        message=f"Pickup {doc['pickup_code']} has been cancelled.",
        notif_type="pickup",
        related_id=str(oid),
    )
    await persist_mock_snapshot()
    return {"message": f"Pickup {doc['pickup_code']} cancelled", "status": "Cancelled"}
