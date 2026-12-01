import csv
import io
from collections import defaultdict
from datetime import timedelta
from typing import Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pymongo.errors import DuplicateKeyError

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import require_admin
from app.routes.pickups import _enrich_pickups
from app.schemas.admin import (
    AdminComplaintUpdateRequest,
    AdminPickupUpdateRequest,
    AdminUserUpdateRequest,
    AdminVehicleCreateRequest,
    AdminVehicleUpdateRequest,
    AdminWorkerCreateRequest,
    AdminWorkerUpdateRequest,
    RewardRulesUpdateRequest,
)
from app.schemas.vehicle import RouteCreateRequest
from app.services.notifications import create_notification
from app.services.rewards import award_points, get_reward_rules
from app.utils.security import hash_password
from app.utils.serializers import parse_object_id, serialize_doc, serialize_docs, utc_now

router = APIRouter(prefix="/admin", tags=["Municipal Admin"])


@router.get("/dashboard")
async def admin_dashboard(current_user: dict = Depends(require_admin)):
    db = get_database()
    total_citizens = await db.users.count_documents({"role": "citizen"})
    total_workers = await db.users.count_documents({"role": "worker"})
    total_vehicles = await db.vehicles.count_documents({})
    total_pickups = await db.pickups.count_documents({})
    completed_pickups = await db.pickups.count_documents({"status": {"$in": ["Completed", "Collected"]}})
    pending_pickups = await db.pickups.count_documents({"status": {"$in": ["Requested", "Approved", "Assigned", "Worker On The Way"]}})
    missed_pickups = await db.pickups.count_documents({"status": "Missed"})
    open_complaints = await db.complaints.count_documents({"status": {"$in": ["Submitted", "Under Review", "Assigned"]}})

    history_docs = await db.collection_history.find({}).to_list(length=5000)
    total_waste_kg = round(sum(float(h.get("estimated_weight_kg", 0)) for h in history_docs), 1)

    return {
        "stats": {
            "total_citizens": total_citizens,
            "total_workers": total_workers,
            "total_vehicles": total_vehicles,
            "total_pickups": total_pickups,
            "completed_pickups": completed_pickups,
            "pending_pickups": pending_pickups,
            "missed_pickups": missed_pickups,
            "open_complaints": open_complaints,
            "total_waste_collected_kg": total_waste_kg,
        }
    }


@router.get("/analytics")
async def admin_analytics(current_user: dict = Depends(require_admin)):
    db = get_database()
    pickups = await db.pickups.find({}).to_list(length=2000)
    history = await db.collection_history.find({}).to_list(length=2000)
    workers = await db.users.find({"role": "worker"}, {"full_name": 1}).to_list(length=200)
    worker_names = {str(w["_id"]): w["full_name"] for w in workers}

    # 1. Waste category distribution (kg + count)
    cat_map = defaultdict(lambda: {"count": 0, "kg": 0.0})
    for p in pickups:
        cat = p.get("waste_category", "Dry Waste")
        cat_map[cat]["count"] += 1
        cat_map[cat]["kg"] += float(p.get("estimated_weight_kg", 5.0))
    category_distribution = [
        {"category": k, "count": v["count"], "kg": round(v["kg"], 1)} for k, v in cat_map.items()
    ]

    # 2. Area-wise waste collection
    area_map = defaultdict(lambda: {"pickups": 0, "kg": 0.0})
    for p in pickups:
        area = p.get("area", "Central Zone")
        area_map[area]["pickups"] += 1
        if p.get("status") in ("Completed", "Collected"):
            area_map[area]["kg"] += float(p.get("estimated_weight_kg", 5.0))
    area_wise = [
        {"area": k, "pickups": v["pickups"], "kg": round(v["kg"], 1)} for k, v in area_map.items()
    ]

    # 3. Completed vs Pending breakdown
    status_counts = defaultdict(int)
    for p in pickups:
        status_counts[p.get("status", "Requested")] += 1
    completed_vs_pending = [
        {"name": "Completed", "value": status_counts["Completed"] + status_counts["Collected"]},
        {"name": "Pending", "value": status_counts["Requested"] + status_counts["Approved"] + status_counts["Assigned"] + status_counts["Worker On The Way"]},
        {"name": "Missed", "value": status_counts["Missed"]},
        {"name": "Cancelled", "value": status_counts["Cancelled"]},
    ]

    # 4. Daily waste collection (last 7 days)
    now = utc_now().date()
    daily_map = {(now - timedelta(days=i)).isoformat(): 0.0 for i in range(6, -1, -1)}
    for h in history:
        dt = h.get("completed_at")
        if dt:
            d_str = dt.date().isoformat() if hasattr(dt, "date") else str(dt)[:10]
            if d_str in daily_map:
                daily_map[d_str] += float(h.get("estimated_weight_kg", 0))
    daily_collection = [{"date": k[5:], "full_date": k, "kg": round(v, 1)} for k, v in daily_map.items()]

    # 5. Weekly pickup statistics (4 recent weeks)
    weekly_map = {"Week 1": {"completed": 0, "pending": 0}, "Week 2": {"completed": 0, "pending": 0}, "Week 3": {"completed": 0, "pending": 0}, "This Week": {"completed": 0, "pending": 0}}
    for p in pickups:
        c_at = p.get("created_at")
        days_ago = (utc_now().date() - c_at.date()).days if hasattr(c_at, "date") else 0
        if days_ago <= 7:
            bucket = "This Week"
        elif days_ago <= 14:
            bucket = "Week 3"
        elif days_ago <= 21:
            bucket = "Week 2"
        else:
            bucket = "Week 1"
        if p.get("status") in ("Completed", "Collected"):
            weekly_map[bucket]["completed"] += 1
        elif p.get("status") not in ("Cancelled",):
            weekly_map[bucket]["pending"] += 1
    weekly_stats = [{"week": k, **v} for k, v in weekly_map.items()]

    # 6. Monthly waste collection (by month label)
    monthly_map = defaultdict(float)
    for h in history:
        dt = h.get("completed_at")
        month_key = dt.strftime("%b %Y") if hasattr(dt, "strftime") else "Current"
        monthly_map[month_key] += float(h.get("estimated_weight_kg", 0))
    monthly_collection = [{"month": k, "kg": round(v, 1)} for k, v in monthly_map.items()]
    if not monthly_collection:
        monthly_collection = [{"month": now.strftime("%b %Y"), "kg": 0.0}]

    # 7. Worker performance
    worker_perf_map = defaultdict(lambda: {"assigned": 0, "completed": 0, "kg": 0.0})
    for p in pickups:
        wid = str(p.get("assigned_worker_id")) if p.get("assigned_worker_id") else None
        if wid and wid in worker_names:
            worker_perf_map[wid]["assigned"] += 1
            if p.get("status") in ("Completed", "Collected"):
                worker_perf_map[wid]["completed"] += 1
                worker_perf_map[wid]["kg"] += float(p.get("estimated_weight_kg", 5.0))
    worker_performance = [
        {
            "worker_id": wid,
            "name": worker_names.get(wid, "Worker"),
            "assigned": vals["assigned"],
            "completed": vals["completed"],
            "kg": round(vals["kg"], 1),
        }
        for wid, vals in worker_perf_map.items()
    ]

    return {
        "daily_collection": daily_collection,
        "weekly_stats": weekly_stats,
        "monthly_collection": monthly_collection,
        "category_distribution": category_distribution,
        "completed_vs_pending": completed_vs_pending,
        "area_wise": area_wise,
        "worker_performance": worker_performance,
    }


@router.get("/users")
async def admin_list_users(
    search: Optional[str] = Query(default=None),
    role: Optional[str] = Query(default="citizen"),
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    query = {}
    if role and role != "all":
        query["role"] = role
    if search:
        rx = {"$regex": search.strip(), "$options": "i"}
        query["$or"] = [{"full_name": rx}, {"email": rx}, {"area": rx}, {"phone": rx}]
    docs = await db.users.find(query).sort("created_at", -1).to_list(length=500)
    return {"users": serialize_docs(docs, exclude=["password_hash"])}


@router.put("/users/{user_id}")
async def admin_update_user(
    user_id: str,
    payload: AdminUserUpdateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    oid = parse_object_id(user_id, "user_id")
    updates = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if not updates:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields to update")
    updates["updated_at"] = utc_now()
    res = await db.users.update_one({"_id": oid}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    updated = await db.users.find_one({"_id": oid})
    await persist_mock_snapshot()
    return {"user": serialize_doc(updated, exclude=["password_hash"])}


@router.get("/workers")
async def admin_list_workers(current_user: dict = Depends(require_admin)):
    db = get_database()
    worker_docs = await db.workers.find({}).to_list(length=200)
    user_ids = [w["user_id"] for w in worker_docs]
    users_map = {}
    async for u in db.users.find({"_id": {"$in": user_ids}}):
        users_map[str(u["_id"])] = u

    vehicles = await db.vehicles.find({}).to_list(length=200)
    veh_map = {str(v["_id"]): v for v in vehicles}

    results = []
    for w in worker_docs:
        item = serialize_doc(w)
        u = users_map.get(str(w["user_id"]))
        if u:
            item["full_name"] = u["full_name"]
            item["email"] = u["email"]
            item["phone"] = u["phone"]
            item["is_active"] = u.get("is_active", True)
        v = veh_map.get(str(w.get("assigned_vehicle_id")))
        item["vehicle_registration"] = v["registration_number"] if v else None
        results.append(item)
    return {"workers": results}


@router.post("/workers", status_code=status.HTTP_201_CREATED)
async def admin_create_worker(
    payload: AdminWorkerCreateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    email = payload.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")
    if await db.workers.find_one({"employee_id": payload.employee_id.strip()}):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Employee ID already exists")

    vehicle_oid = None
    if payload.assigned_vehicle_id:
        vehicle_oid = parse_object_id(payload.assigned_vehicle_id, "assigned_vehicle_id")
        if not await db.vehicles.find_one({"_id": vehicle_oid}):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assigned vehicle not found")

    now = utc_now()
    uid = ObjectId()
    wid = ObjectId()
    await db.users.insert_one(
        {
            "_id": uid,
            "full_name": payload.full_name.strip(),
            "email": email,
            "phone": payload.phone.strip(),
            "password_hash": hash_password(payload.password),
            "role": "worker",
            "address": f"Zone Depot - {payload.zone.strip()}",
            "area": payload.zone.strip(),
            "is_active": True,
            "reward_points": 0,
            "badges": [],
            "avatar_url": "",
            "created_at": now,
            "updated_at": now,
        }
    )
    worker_doc = {
        "_id": wid,
        "user_id": uid,
        "employee_id": payload.employee_id.strip(),
        "assigned_vehicle_id": vehicle_oid,
        "availability_status": payload.availability_status,
        "zone": payload.zone.strip(),
        "shift_active": payload.availability_status == "On Shift",
        "total_completed": 0,
        "created_at": now,
        "updated_at": now,
    }
    await db.workers.insert_one(worker_doc)
    if vehicle_oid:
        await db.vehicles.update_one({"_id": vehicle_oid}, {"$set": {"assigned_driver_id": uid, "updated_at": now}})

    await persist_mock_snapshot()
    res = serialize_doc(worker_doc)
    res.update({"full_name": payload.full_name.strip(), "email": email, "phone": payload.phone.strip(), "is_active": True})
    return {"worker": res}


@router.put("/workers/{worker_id}")
async def admin_update_worker(
    worker_id: str,
    payload: AdminWorkerUpdateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    oid = parse_object_id(worker_id, "worker_id")
    worker_doc = await db.workers.find_one({"_id": oid})
    if not worker_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Worker not found")

    now = utc_now()
    user_updates = {}
    worker_updates = {}
    if payload.full_name is not None:
        user_updates["full_name"] = payload.full_name.strip()
    if payload.phone is not None:
        user_updates["phone"] = payload.phone.strip()
    if payload.is_active is not None:
        user_updates["is_active"] = payload.is_active
    if payload.zone is not None:
        worker_updates["zone"] = payload.zone.strip()
        user_updates["area"] = payload.zone.strip()
    if payload.availability_status is not None:
        worker_updates["availability_status"] = payload.availability_status
        worker_updates["shift_active"] = payload.availability_status == "On Shift"

    if payload.assigned_vehicle_id is not None:
        if payload.assigned_vehicle_id == "":
            worker_updates["assigned_vehicle_id"] = None
        else:
            v_oid = parse_object_id(payload.assigned_vehicle_id, "assigned_vehicle_id")
            if not await db.vehicles.find_one({"_id": v_oid}):
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found")
            worker_updates["assigned_vehicle_id"] = v_oid
            await db.vehicles.update_one({"_id": v_oid}, {"$set": {"assigned_driver_id": worker_doc["user_id"], "updated_at": now}})

    if user_updates:
        user_updates["updated_at"] = now
        await db.users.update_one({"_id": worker_doc["user_id"]}, {"$set": user_updates})
    if worker_updates:
        worker_updates["updated_at"] = now
        await db.workers.update_one({"_id": oid}, {"$set": worker_updates})

    await persist_mock_snapshot()
    return {"message": "Worker updated"}


@router.get("/vehicles")
async def admin_list_vehicles(current_user: dict = Depends(require_admin)):
    db = get_database()
    docs = await db.vehicles.find({}).sort("registration_number", 1).to_list(length=200)
    items = serialize_docs(docs)
    drivers = await db.users.find({"role": "worker"}, {"full_name": 1}).to_list(length=200)
    d_map = {str(d["_id"]): d["full_name"] for d in drivers}
    for it in items:
        it["driver_name"] = d_map.get(it.get("assigned_driver_id"), "Unassigned")
    return {"vehicles": items}


@router.post("/vehicles", status_code=status.HTTP_201_CREATED)
async def admin_create_vehicle(
    payload: AdminVehicleCreateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    driver_oid = None
    if payload.assigned_driver_id:
        driver_oid = parse_object_id(payload.assigned_driver_id, "assigned_driver_id")
        if not await db.users.find_one({"_id": driver_oid, "role": "worker"}):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Worker driver not found")

    now = utc_now()
    doc = {
        "_id": ObjectId(),
        "registration_number": payload.registration_number.upper().strip(),
        "vehicle_type": payload.vehicle_type.strip(),
        "capacity_kg": payload.capacity_kg,
        "assigned_driver_id": driver_oid,
        "status": payload.status,
        "current_lat": payload.current_lat,
        "current_lng": payload.current_lng,
        "gps_mode": "offline",
        "last_location_updated_at": now,
        "created_at": now,
        "updated_at": now,
    }
    try:
        await db.vehicles.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Registration number already exists")

    if driver_oid:
        await db.workers.update_one({"user_id": driver_oid}, {"$set": {"assigned_vehicle_id": doc["_id"], "updated_at": now}})

    await persist_mock_snapshot()
    return {"vehicle": serialize_doc(doc)}


@router.put("/vehicles/{vehicle_id}")
async def admin_update_vehicle(
    vehicle_id: str,
    payload: AdminVehicleUpdateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    oid = parse_object_id(vehicle_id, "vehicle_id")
    updates = {}
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        if k == "assigned_driver_id":
            if v:
                d_oid = parse_object_id(v, "assigned_driver_id")
                if not await db.users.find_one({"_id": d_oid, "role": "worker"}):
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Worker driver not found")
                updates["assigned_driver_id"] = d_oid
                await db.workers.update_one({"user_id": d_oid}, {"$set": {"assigned_vehicle_id": oid}})
            else:
                updates["assigned_driver_id"] = None
        elif v is not None:
            updates[k] = v.upper().strip() if k == "registration_number" else v

    if not updates:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No updates provided")

    updates["updated_at"] = utc_now()
    res = await db.vehicles.update_one({"_id": oid}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found")
    updated = await db.vehicles.find_one({"_id": oid})
    await persist_mock_snapshot()
    return {"vehicle": serialize_doc(updated)}


@router.get("/routes")
async def admin_list_routes(current_user: dict = Depends(require_admin)):
    db = get_database()
    docs = await db.routes.find({}).sort("created_at", -1).to_list(length=100)
    return {"routes": serialize_docs(docs)}


@router.post("/routes", status_code=status.HTTP_201_CREATED)
async def admin_create_route(
    payload: RouteCreateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    w_oid = parse_object_id(payload.assigned_worker_id, "assigned_worker_id") if payload.assigned_worker_id else None
    v_oid = parse_object_id(payload.assigned_vehicle_id, "assigned_vehicle_id") if payload.assigned_vehicle_id else None

    now = utc_now()
    doc = {
        "_id": ObjectId(),
        "name": payload.name.strip(),
        "zone": payload.zone.strip(),
        "assigned_worker_id": w_oid,
        "assigned_vehicle_id": v_oid,
        "waypoints": [wp.model_dump() for wp in payload.waypoints],
        "status": payload.status,
        "created_at": now,
        "updated_at": now,
    }
    await db.routes.insert_one(doc)
    if w_oid:
        await create_notification(
            db,
            user_id=w_oid,
            title="New Collection Route Assigned",
            message=f"Route '{payload.name}' ({payload.zone}) has been assigned to you.",
            notif_type="route",
            related_id=str(doc["_id"]),
        )
    await persist_mock_snapshot()
    return {"route": serialize_doc(doc)}


@router.put("/routes/{route_id}")
async def admin_update_route(
    route_id: str,
    payload: RouteCreateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    oid = parse_object_id(route_id, "route_id")
    w_oid = parse_object_id(payload.assigned_worker_id, "assigned_worker_id") if payload.assigned_worker_id else None
    v_oid = parse_object_id(payload.assigned_vehicle_id, "assigned_vehicle_id") if payload.assigned_vehicle_id else None

    now = utc_now()
    res = await db.routes.update_one(
        {"_id": oid},
        {
            "$set": {
                "name": payload.name.strip(),
                "zone": payload.zone.strip(),
                "assigned_worker_id": w_oid,
                "assigned_vehicle_id": v_oid,
                "waypoints": [wp.model_dump() for wp in payload.waypoints],
                "status": payload.status,
                "updated_at": now,
            }
        },
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Route not found")
    if w_oid:
        await create_notification(
            db,
            user_id=w_oid,
            title="Route Updated",
            message=f"Collection route '{payload.name}' has been updated by admin.",
            notif_type="route",
            related_id=str(oid),
        )
    updated = await db.routes.find_one({"_id": oid})
    await persist_mock_snapshot()
    return {"route": serialize_doc(updated)}


@router.delete("/routes/{route_id}")
async def admin_delete_route(route_id: str, current_user: dict = Depends(require_admin)):
    db = get_database()
    oid = parse_object_id(route_id, "route_id")
    res = await db.routes.delete_one({"_id": oid})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Route not found")
    await persist_mock_snapshot()
    return {"message": "Route deleted"}


@router.get("/pickups")
async def admin_list_pickups(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    query = {}
    if status_filter and status_filter != "All":
        query["status"] = status_filter
    total = await db.pickups.count_documents(query)
    docs = await db.pickups.find(query).sort("created_at", -1).skip((page - 1) * limit).limit(limit).to_list(length=limit)
    items = await _enrich_pickups(db, docs)
    return {"pickups": items, "total": total}


@router.put("/pickups/{pickup_id}")
async def admin_update_pickup(
    pickup_id: str,
    payload: AdminPickupUpdateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    oid = parse_object_id(pickup_id, "pickup_id")
    pickup = await db.pickups.find_one({"_id": oid})
    if not pickup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pickup not found")

    now = utc_now()
    updates = {"updated_at": now}
    assigned_worker_oid = pickup.get("assigned_worker_id")
    if payload.assigned_worker_id is not None:
        if payload.assigned_worker_id == "":
            updates["assigned_worker_id"] = None
            assigned_worker_oid = None
        else:
            w_oid = parse_object_id(payload.assigned_worker_id, "assigned_worker_id")
            if not await db.users.find_one({"_id": w_oid, "role": "worker"}):
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Worker user not found")
            updates["assigned_worker_id"] = w_oid
            assigned_worker_oid = w_oid

    if payload.assigned_vehicle_id is not None:
        if payload.assigned_vehicle_id == "":
            updates["assigned_vehicle_id"] = None
        else:
            v_oid = parse_object_id(payload.assigned_vehicle_id, "assigned_vehicle_id")
            if not await db.vehicles.find_one({"_id": v_oid}):
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found")
            updates["assigned_vehicle_id"] = v_oid

    new_status = payload.status
    if not new_status and payload.assigned_worker_id and pickup.get("status") in ("Requested", "Approved"):
        new_status = "Assigned"
    if new_status:
        updates["status"] = new_status
    if payload.admin_notes is not None:
        updates["admin_notes"] = payload.admin_notes.strip()

    await db.pickups.update_one({"_id": oid}, {"$set": updates})

    # Notifications
    if new_status:
        await create_notification(
            db,
            user_id=pickup["citizen_id"],
            title=f"Pickup {new_status}",
            message=f"Your pickup {pickup['pickup_code']} status is now '{new_status}'.",
            notif_type="pickup",
            related_id=str(oid),
        )
    if payload.assigned_worker_id and assigned_worker_oid:
        await create_notification(
            db,
            user_id=assigned_worker_oid,
            title="New Pickup Assigned",
            message=f"Pickup {pickup['pickup_code']} ({pickup['waste_category']}) at {pickup['address']} is assigned to you.",
            notif_type="assignment",
            related_id=str(oid),
        )

    if new_status == "Completed" and not pickup.get("points_awarded"):
        rules = await get_reward_rules(db)
        await db.pickups.update_one({"_id": oid}, {"$set": {"points_awarded": True}})
        await award_points(
            db,
            user_id=pickup["citizen_id"],
            points=rules["pickup_completed_base"],
            action_type="pickup_completed",
            reference_id=str(oid),
            description=f"Completed pickup {pickup['pickup_code']}",
        )

    updated = await db.pickups.find_one({"_id": oid})
    await persist_mock_snapshot()
    enriched = await _enrich_pickups(db, [updated])
    return {"pickup": enriched[0]}


@router.get("/complaints")
async def admin_list_complaints(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    query = {}
    if status_filter and status_filter != "All":
        query["status"] = status_filter
    docs = await db.complaints.find(query).sort("created_at", -1).to_list(length=300)
    items = serialize_docs(docs)

    user_ids = {
        ObjectId(c[f])
        for c in items
        for f in ("citizen_id", "assigned_worker_id")
        if c.get(f) and ObjectId.is_valid(c[f])
    }
    u_map = {}
    if user_ids:
        async for u in db.users.find({"_id": {"$in": list(user_ids)}}, {"full_name": 1, "email": 1}):
            u_map[str(u["_id"])] = u["full_name"]
    for it in items:
        it["citizen_name"] = u_map.get(it.get("citizen_id"), "Citizen")
        it["worker_name"] = u_map.get(it.get("assigned_worker_id"), None)
    return {"complaints": items}


@router.put("/complaints/{complaint_id}")
async def admin_update_complaint(
    complaint_id: str,
    payload: AdminComplaintUpdateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    oid = parse_object_id(complaint_id, "complaint_id")
    comp = await db.complaints.find_one({"_id": oid})
    if not comp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    now = utc_now()
    updates = {"updated_at": now}
    worker_oid = None
    if payload.assigned_worker_id is not None:
        if payload.assigned_worker_id == "":
            updates["assigned_worker_id"] = None
        else:
            worker_oid = parse_object_id(payload.assigned_worker_id, "assigned_worker_id")
            if not await db.users.find_one({"_id": worker_oid, "role": "worker"}):
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Worker not found")
            updates["assigned_worker_id"] = worker_oid
    if payload.status:
        updates["status"] = payload.status
    elif worker_oid and comp.get("status") in ("Submitted", "Under Review"):
        updates["status"] = "Assigned"
    if payload.resolution_notes is not None:
        updates["resolution_notes"] = payload.resolution_notes.strip()

    await db.complaints.update_one({"_id": oid}, {"$set": updates})

    await create_notification(
        db,
        user_id=comp["citizen_id"],
        title="Complaint Status Updated",
        message=f"Complaint {comp['complaint_code']} is now '{updates.get('status', comp['status'])}'.",
        notif_type="complaint",
        related_id=str(oid),
    )
    if worker_oid:
        await create_notification(
            db,
            user_id=worker_oid,
            title="Complaint Assigned",
            message=f"Complaint {comp['complaint_code']} at {comp['address']} has been assigned to you.",
            notif_type="complaint",
            related_id=str(oid),
        )

    updated = await db.complaints.find_one({"_id": oid})
    await persist_mock_snapshot()
    return {"complaint": serialize_doc(updated)}


@router.get("/reports/export")
async def export_reports_csv(
    report_type: str = Query(default="pickups", pattern="^(pickups|daily|weekly|monthly|category|worker_performance)$"),
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    output = io.StringIO()
    writer = csv.writer(output)

    if report_type in ("pickups", "daily", "weekly", "monthly"):
        docs = await db.pickups.find({}).sort("created_at", -1).to_list(length=2000)
        writer.writerow(["Pickup Code", "Scheduled Date", "Time Slot", "Area", "Category", "Status", "Weight (kg)", "Address"])
        for d in docs:
            writer.writerow([
                d.get("pickup_code", ""),
                d.get("scheduled_date", ""),
                d.get("time_slot", ""),
                d.get("area", ""),
                d.get("waste_category", ""),
                d.get("status", ""),
                d.get("estimated_weight_kg", 0),
                d.get("address", ""),
            ])
    elif report_type == "category":
        docs = await db.pickups.find({}).to_list(length=2000)
        agg = defaultdict(lambda: [0, 0.0])
        for d in docs:
            cat = d.get("waste_category", "Unknown")
            agg[cat][0] += 1
            agg[cat][1] += float(d.get("estimated_weight_kg", 0))
        writer.writerow(["Waste Category", "Total Requests", "Estimated Weight (kg)"])
        for cat, vals in agg.items():
            writer.writerow([cat, vals[0], round(vals[1], 2)])
    else:
        analytics = await admin_analytics(current_user)
        writer.writerow(["Worker Name", "Assigned Pickups", "Completed Pickups", "Total Collected (kg)"])
        for row in analytics["worker_performance"]:
            writer.writerow([row["name"], row["assigned"], row["completed"], row["kg"]])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=smart_waste_{report_type}_report.csv"},
    )


@router.get("/reward-rules")
async def admin_get_reward_rules(current_user: dict = Depends(require_admin)):
    db = get_database()
    rules = await get_reward_rules(db)
    return {"rules": rules}


@router.put("/reward-rules")
async def admin_update_reward_rules(
    payload: RewardRulesUpdateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    data = payload.model_dump()
    await db.reward_rules.update_one(
        {"_id": "default"},
        {"$set": {**data, "updated_at": utc_now()}},
        upsert=True,
    )
    await persist_mock_snapshot()
    return {"rules": data}
