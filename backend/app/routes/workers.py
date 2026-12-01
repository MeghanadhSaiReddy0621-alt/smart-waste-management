from datetime import date
from typing import Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import require_worker
from app.routes.pickups import _enrich_pickups
from app.schemas.worker import VehicleIssueReportRequest, WorkerPickupStatusUpdateRequest
from app.services.notifications import create_notification
from app.services.rewards import award_points, get_reward_rules
from app.utils.serializers import parse_object_id, serialize_doc, serialize_docs, utc_now

router = APIRouter(prefix="/workers", tags=["Workers"])


@router.get("/dashboard")
async def worker_dashboard(current_user: dict = Depends(require_worker)):
    db = get_database()
    uid = current_user["_id"]
    worker_doc = await db.workers.find_one({"user_id": uid})

    vehicle = None
    if worker_doc and worker_doc.get("assigned_vehicle_id"):
        vehicle = await db.vehicles.find_one({"_id": worker_doc["assigned_vehicle_id"]})
    if not vehicle:
        vehicle = await db.vehicles.find_one({"assigned_driver_id": uid})

    routes = await db.routes.find({"assigned_worker_id": uid}).to_list(length=20)
    pickups = await db.pickups.find({"assigned_worker_id": uid}).sort("scheduled_date", 1).to_list(length=200)
    enriched_pickups = await _enrich_pickups(db, pickups)

    today_str = date.today().isoformat()
    todays_pickups = [p for p in enriched_pickups if p.get("scheduled_date") == today_str]
    completed_count = sum(1 for p in pickups if p.get("status") in ("Completed", "Collected"))
    pending_count = sum(1 for p in pickups if p.get("status") in ("Approved", "Assigned", "Worker On The Way"))

    assigned_complaints = await db.complaints.find({"assigned_worker_id": uid}).sort("created_at", -1).to_list(length=50)

    return {
        "worker": serialize_doc(worker_doc) if worker_doc else {"user_id": str(uid), "zone": current_user.get("area", "Central Zone")},
        "vehicle": serialize_doc(vehicle),
        "routes": serialize_docs(routes),
        "stats": {
            "total_assigned": len(pickups),
            "completed_pickups": completed_count,
            "pending_pickups": pending_count,
            "todays_count": len(todays_pickups),
            "assigned_complaints": len(assigned_complaints),
        },
        "todays_schedule": todays_pickups if todays_pickups else enriched_pickups[:8],
        "complaints": serialize_docs(assigned_complaints),
    }


@router.get("/pickups")
async def worker_pickups(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: dict = Depends(require_worker),
):
    db = get_database()
    query = {"assigned_worker_id": current_user["_id"]}
    if status_filter and status_filter != "All":
        query["status"] = status_filter
    docs = await db.pickups.find(query).sort("scheduled_date", 1).to_list(length=200)
    items = await _enrich_pickups(db, docs)
    return {"pickups": items}


@router.put("/pickups/{pickup_id}/status")
async def update_worker_pickup_status(
    pickup_id: str,
    payload: WorkerPickupStatusUpdateRequest,
    current_user: dict = Depends(require_worker),
):
    db = get_database()
    oid = parse_object_id(pickup_id, "pickup_id")
    pickup = await db.pickups.find_one({"_id": oid})
    if not pickup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pickup not found")

    if pickup.get("assigned_worker_id") != current_user["_id"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This pickup is not assigned to you",
        )

    now = utc_now()
    updates = {
        "status": payload.status,
        "updated_at": now,
    }
    if payload.collection_notes is not None:
        updates["collection_notes"] = payload.collection_notes.strip()
    if payload.collection_image_url is not None:
        updates["collection_image_url"] = payload.collection_image_url
    if payload.estimated_weight_kg is not None:
        updates["estimated_weight_kg"] = payload.estimated_weight_kg

    if payload.status == "Completed" and not pickup.get("points_awarded"):
        updates["points_awarded"] = True

    await db.pickups.update_one({"_id": oid}, {"$set": updates})

    # Update assigned vehicle status when worker starts heading out
    if payload.status == "Worker On The Way" and pickup.get("assigned_vehicle_id"):
        await db.vehicles.update_one(
            {"_id": pickup["assigned_vehicle_id"]},
            {"$set": {"status": "On Route", "updated_at": now}},
        )

    # Notify citizen of real-time progress
    status_messages = {
        "Worker On The Way": f"Collection worker {current_user['full_name']} is on the way for pickup {pickup['pickup_code']}.",
        "Collected": f"Waste for pickup {pickup['pickup_code']} has been collected.",
        "Completed": f"Pickup {pickup['pickup_code']} is completed! Thank you for keeping the city clean.",
        "Missed": f"Pickup {pickup['pickup_code']} was marked as missed. Please check notes or contact support.",
    }
    await create_notification(
        db,
        user_id=pickup["citizen_id"],
        title=f"Pickup {payload.status}",
        message=status_messages[payload.status],
        notif_type="pickup",
        related_id=str(oid),
    )

    # Record collection_history and award recycling points on Completed
    if payload.status == "Completed":
        existing_hist = await db.collection_history.find_one({"pickup_id": oid})
        weight = payload.estimated_weight_kg or pickup.get("estimated_weight_kg", 5.0)
        if not existing_hist:
            await db.collection_history.insert_one(
                {
                    "_id": ObjectId(),
                    "pickup_id": oid,
                    "worker_id": current_user["_id"],
                    "vehicle_id": pickup.get("assigned_vehicle_id"),
                    "citizen_id": pickup["citizen_id"],
                    "waste_category": pickup["waste_category"],
                    "estimated_weight_kg": weight,
                    "area": pickup.get("area", "Central Zone"),
                    "notes": (payload.collection_notes or "").strip(),
                    "image_url": payload.collection_image_url,
                    "completed_at": now,
                    "created_at": now,
                    "updated_at": now,
                }
            )
            await db.workers.update_one(
                {"user_id": current_user["_id"]},
                {"$inc": {"total_completed": 1}, "$set": {"updated_at": now}},
            )

        rules = await get_reward_rules(db)
        pts = rules["pickup_completed_base"]
        cat = pickup.get("waste_category", "")
        if cat in ("Dry Waste", "Paper Waste", "Metal Waste", "Glass Waste"):
            pts += rules["segregated_recyclable_bonus"]
        elif cat == "Plastic Waste":
            pts += rules["plastic_waste_bonus"]
        elif cat == "Electronic Waste":
            pts += rules["ewaste_bonus"]

        await award_points(
            db,
            user_id=pickup["citizen_id"],
            points=pts,
            action_type="pickup_completed",
            reference_id=str(oid),
            description=f"Completed {cat} pickup {pickup['pickup_code']}",
        )

    updated = await db.pickups.find_one({"_id": oid})
    await persist_mock_snapshot()
    enriched = await _enrich_pickups(db, [updated])
    return {"pickup": enriched[0]}


@router.post("/vehicle-issue")
async def report_vehicle_issue(
    payload: VehicleIssueReportRequest,
    current_user: dict = Depends(require_worker),
):
    db = get_database()
    worker_doc = await db.workers.find_one({"user_id": current_user["_id"]})
    vehicle_oid = None
    if payload.vehicle_id:
        vehicle_oid = parse_object_id(payload.vehicle_id, "vehicle_id")
    elif worker_doc and worker_doc.get("assigned_vehicle_id"):
        vehicle_oid = worker_doc["assigned_vehicle_id"]

    if not vehicle_oid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No vehicle assigned or specified")

    vehicle = await db.vehicles.find_one({"_id": vehicle_oid})
    if not vehicle:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found")

    now = utc_now()
    issue_record = {
        "issue_type": payload.issue_type.strip(),
        "description": payload.description.strip(),
        "reported_by": current_user["full_name"],
        "reported_at": now.isoformat(),
    }
    await db.vehicles.update_one(
        {"_id": vehicle_oid},
        {"$set": {"issue_report": issue_record, "status": "Maintenance", "updated_at": now}},
    )

    admins = await db.users.find({"role": "admin"}).to_list(length=20)
    for adm in admins:
        await create_notification(
            db,
            user_id=adm["_id"],
            title=f"Vehicle Issue: {vehicle['registration_number']}",
            message=f"{current_user['full_name']} reported '{payload.issue_type}': {payload.description}",
            notif_type="alert",
            related_id=str(vehicle_oid),
        )

    await persist_mock_snapshot()
    return {"message": "Vehicle issue reported to municipal dispatch", "issue": issue_record}


@router.put("/shift")
async def toggle_shift(
    active: bool,
    current_user: dict = Depends(require_worker),
):
    db = get_database()
    now = utc_now()
    avail = "On Shift" if active else "Available"
    await db.workers.update_one(
        {"user_id": current_user["_id"]},
        {"$set": {"shift_active": active, "availability_status": avail, "updated_at": now}},
    )
    await persist_mock_snapshot()
    return {"shift_active": active, "availability_status": avail}
