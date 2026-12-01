from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import get_current_user
from app.schemas.vehicle import VehicleLocationUpdateRequest
from app.utils.serializers import parse_object_id, serialize_doc, serialize_docs, utc_now

router = APIRouter(tags=["Vehicles & Routes"])


async def _enrich_vehicles(db, vehicles):
    items = serialize_docs(vehicles)
    driver_ids = {
        ObjectId(v["assigned_driver_id"])
        for v in items
        if v.get("assigned_driver_id") and ObjectId.is_valid(v["assigned_driver_id"])
    }
    drivers_map = {}
    if driver_ids:
        async for u in db.users.find({"_id": {"$in": list(driver_ids)}}, {"full_name": 1, "phone": 1}):
            drivers_map[str(u["_id"])] = u

    routes = await db.routes.find({}).to_list(length=100)
    routes_by_vehicle = {str(r.get("assigned_vehicle_id")): serialize_doc(r) for r in routes if r.get("assigned_vehicle_id")}

    for item in items:
        d = drivers_map.get(item.get("assigned_driver_id"))
        item["driver_name"] = d["full_name"] if d else "Unassigned"
        item["driver_phone"] = d.get("phone", "") if d else ""
        item["route"] = routes_by_vehicle.get(item["id"])
    return items


@router.get("/vehicles")
async def list_vehicles(current_user: dict = Depends(get_current_user)):
    db = get_database()
    docs = await db.vehicles.find({}).sort("registration_number", 1).to_list(length=100)
    items = await _enrich_vehicles(db, docs)

    # Also return active pickups relevant to the user for map context
    pickup_query = {"status": {"$in": ["Approved", "Assigned", "Worker On The Way"]}}
    if current_user.get("role") == "citizen":
        pickup_query["citizen_id"] = current_user["_id"]
    elif current_user.get("role") == "worker":
        pickup_query["assigned_worker_id"] = current_user["_id"]

    active_pickups = await db.pickups.find(pickup_query).to_list(length=100)
    return {
        "vehicles": items,
        "assigned_pickups": serialize_docs(active_pickups),
    }


@router.get("/vehicles/{vehicle_id}")
async def get_vehicle(vehicle_id: str, current_user: dict = Depends(get_current_user)):
    db = get_database()
    oid = parse_object_id(vehicle_id, "vehicle_id")
    doc = await db.vehicles.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found")
    items = await _enrich_vehicles(db, [doc])
    return {"vehicle": items[0]}


@router.post("/vehicles/{vehicle_id}/location")
async def update_vehicle_location(
    vehicle_id: str,
    payload: VehicleLocationUpdateRequest,
    current_user: dict = Depends(get_current_user),
):
    role = current_user.get("role")
    if role not in ("worker", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only assigned workers or administrators can update vehicle GPS location",
        )

    db = get_database()
    oid = parse_object_id(vehicle_id, "vehicle_id")
    vehicle = await db.vehicles.find_one({"_id": oid})
    if not vehicle:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found")

    if role == "worker" and vehicle.get("assigned_driver_id") != current_user["_id"]:
        # Also allow if worker profile lists this vehicle
        worker_doc = await db.workers.find_one({"user_id": current_user["_id"]})
        if not worker_doc or worker_doc.get("assigned_vehicle_id") != oid:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not assigned to this vehicle",
            )

    now = utc_now()
    updates = {
        "current_lat": payload.lat,
        "current_lng": payload.lng,
        "gps_mode": payload.gps_mode,
        "last_location_updated_at": now,
        "updated_at": now,
    }
    if payload.status:
        updates["status"] = payload.status
    elif payload.gps_mode == "live":
        updates["status"] = "On Route"

    await db.vehicles.update_one({"_id": oid}, {"$set": updates})
    updated = await db.vehicles.find_one({"_id": oid})
    await persist_mock_snapshot()
    items = await _enrich_vehicles(db, [updated])
    return {"vehicle": items[0]}


@router.get("/routes")
async def list_routes(current_user: dict = Depends(get_current_user)):
    db = get_database()
    query = {}
    if current_user.get("role") == "worker":
        query["assigned_worker_id"] = current_user["_id"]
    docs = await db.routes.find(query).to_list(length=100)
    return {"routes": serialize_docs(docs)}
