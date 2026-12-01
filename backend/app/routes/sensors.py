import uuid
from typing import Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import get_current_user, require_admin
from app.models.constants import DEFAULT_CITY_CENTER
from app.services.notifications import create_notification
from app.services.realtime import ws_manager
from app.utils.serializers import parse_object_id, serialize_doc, serialize_docs, utc_now

router = APIRouter(prefix="/sensors", tags=["IoT Smart Bin Sensors"])


class SensorTelemetryRequest(BaseModel):
    bin_code: str = Field(..., min_length=2, max_length=40)
    fill_level_percent: float = Field(..., ge=0, le=100)
    battery_percent: Optional[float] = Field(default=100.0, ge=0, le=100)
    temperature_c: Optional[float] = Field(default=28.0, ge=-20, le=120)


class SmartBinCreateRequest(BaseModel):
    bin_code: str = Field(..., min_length=2, max_length=40)
    location_name: str = Field(..., min_length=2, max_length=120)
    address: str = Field(..., min_length=4, max_length=250)
    area: str = Field(default="Central Zone", max_length=100)
    waste_category: str = Field(default="Dry Waste")
    threshold_percent: float = Field(default=80.0, ge=20, le=100)
    lat: Optional[float] = None
    lng: Optional[float] = None


@router.post("/telemetry")
async def ingest_sensor_telemetry(payload: SensorTelemetryRequest):
    """Receive fill-level telemetry from an IoT ultrasonic/weight bin sensor (e.g. ESP32/Arduino)."""
    db = get_database()
    code = payload.bin_code.strip().upper()
    bin_doc = await db.smart_bins.find_one({"bin_code": code})
    if not bin_doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Smart bin '{code}' is not registered. Register it in Admin -> Smart Bins first.",
        )

    now = utc_now()
    threshold = float(bin_doc.get("threshold_percent", 80.0))
    is_full = payload.fill_level_percent >= threshold

    updates = {
        "fill_level_percent": round(payload.fill_level_percent, 1),
        "battery_percent": payload.battery_percent,
        "temperature_c": payload.temperature_c,
        "last_reading_at": now,
        "updated_at": now,
    }

    auto_pickup_code = None
    if is_full:
        updates["status"] = "Full"

        # Create an automatic pickup request if one is not already active for this bin
        existing_pickup = None
        if bin_doc.get("auto_pickup_id"):
            existing_pickup = await db.pickups.find_one(
                {
                    "_id": bin_doc["auto_pickup_id"],
                    "status": {"$nin": ["Completed", "Collected", "Cancelled"]},
                }
            )

        if not existing_pickup:
            admins = await db.users.find({"role": "admin"}).to_list(length=20)
            requester_id = admins[0]["_id"] if admins else ObjectId()
            pid = ObjectId()
            auto_pickup_code = f"BIN-{now.year}-{uuid.uuid4().hex[:5].upper()}"

            await db.pickups.insert_one(
                {
                    "_id": pid,
                    "pickup_code": auto_pickup_code,
                    "citizen_id": requester_id,
                    "scheduled_date": now.date().isoformat(),
                    "time_slot": "07:00 AM - 09:00 AM",
                    "address": bin_doc["address"],
                    "area": bin_doc.get("area", "Central Zone"),
                    "lat": bin_doc.get("lat", DEFAULT_CITY_CENTER["lat"]),
                    "lng": bin_doc.get("lng", DEFAULT_CITY_CENTER["lng"]),
                    "waste_category": bin_doc.get("waste_category", "Dry Waste"),
                    "instructions": f"Auto-triggered by Smart Bin Sensor {code} at {payload.fill_level_percent:.0f}% capacity.",
                    "image_url": None,
                    "status": "Requested",
                    "assigned_worker_id": None,
                    "assigned_vehicle_id": None,
                    "estimated_weight_kg": 25.0,
                    "collection_notes": "",
                    "collection_image_url": None,
                    "points_awarded": False,
                    "created_at": now,
                    "updated_at": now,
                }
            )
            updates["auto_pickup_id"] = pid
            updates["auto_pickup_code"] = auto_pickup_code
            updates["status"] = "Pickup Dispatched"

            for adm in admins:
                await create_notification(
                    db,
                    user_id=adm["_id"],
                    title=f"Smart Bin Full: {code} ({payload.fill_level_percent:.0f}%)",
                    message=f"Bin at {bin_doc['location_name']} ({bin_doc['address']}) is filled. Auto-pickup {auto_pickup_code} created for dispatch.",
                    notif_type="alert",
                    related_id=str(pid),
                )

            await ws_manager.broadcast(
                "smart_bin_alert",
                {
                    "bin_code": code,
                    "fill_level_percent": payload.fill_level_percent,
                    "pickup_code": auto_pickup_code,
                    "address": bin_doc["address"],
                },
            )
    else:
        updates["status"] = "Normal"

    await db.smart_bins.update_one({"_id": bin_doc["_id"]}, {"$set": updates})
    updated = await db.smart_bins.find_one({"_id": bin_doc["_id"]})
    await persist_mock_snapshot()
    return {
        "bin": serialize_doc(updated),
        "alert_triggered": is_full,
        "auto_pickup_code": auto_pickup_code,
    }


@router.get("/bins")
async def list_smart_bins(current_user: dict = Depends(get_current_user)):
    db = get_database()
    docs = await db.smart_bins.find({}).sort("bin_code", 1).to_list(length=200)
    return {"bins": serialize_docs(docs)}


@router.post("/bins", status_code=status.HTTP_201_CREATED)
async def create_smart_bin(
    payload: SmartBinCreateRequest,
    current_user: dict = Depends(require_admin),
):
    db = get_database()
    now = utc_now()
    doc = {
        "_id": ObjectId(),
        "bin_code": payload.bin_code.strip().upper(),
        "location_name": payload.location_name.strip(),
        "address": payload.address.strip(),
        "area": payload.area.strip(),
        "waste_category": payload.waste_category,
        "threshold_percent": payload.threshold_percent,
        "fill_level_percent": 0.0,
        "battery_percent": 100.0,
        "temperature_c": 27.0,
        "status": "Normal",
        "auto_pickup_id": None,
        "auto_pickup_code": None,
        "lat": payload.lat if payload.lat is not None else DEFAULT_CITY_CENTER["lat"],
        "lng": payload.lng if payload.lng is not None else DEFAULT_CITY_CENTER["lng"],
        "last_reading_at": now,
        "created_at": now,
        "updated_at": now,
    }
    try:
        await db.smart_bins.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Bin code already exists")
    await persist_mock_snapshot()
    return {"bin": serialize_doc(doc)}


@router.delete("/bins/{bin_id}")
async def delete_smart_bin(bin_id: str, current_user: dict = Depends(require_admin)):
    db = get_database()
    oid = parse_object_id(bin_id, "bin_id")
    res = await db.smart_bins.delete_one({"_id": oid})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Smart bin not found")
    await persist_mock_snapshot()
    return {"message": "Smart bin deleted"}
