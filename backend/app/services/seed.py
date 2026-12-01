"""Realistic sample data seeder for development and testing."""
import logging
import os
from datetime import date, timedelta
from typing import Dict, List

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config.database import persist_mock_snapshot
from app.models.constants import DEFAULT_REWARD_RULES
from app.services.rewards import compute_badges
from app.utils.security import hash_password
from app.utils.serializers import utc_now

logger = logging.getLogger(__name__)

DEMO_SEED_PASSWORD = os.getenv("DEMO_SEED_PASSWORD", "DemoPass@123")


async def seed_database(db: AsyncIOMotorDatabase, force: bool = False) -> Dict[str, int]:
    """Seed realistic sample data if the database is empty (or force=True)."""
    existing_users = await db.users.count_documents({})
    if existing_users > 0 and not force:
        logger.info("Database already contains %d users; skipping seed.", existing_users)
        return {"skipped": True, "users": existing_users}

    if force:
        for col in (
            "users",
            "addresses",
            "workers",
            "vehicles",
            "routes",
            "pickups",
            "complaints",
            "waste_classifications",
            "notifications",
            "rewards",
            "reward_rules",
            "collection_history",
        ):
            await db[col].delete_many({})

    now = utc_now()
    pw_hash = hash_password(DEMO_SEED_PASSWORD)

    # 1. Reward rules
    await db.reward_rules.insert_one({"_id": "default", **DEFAULT_REWARD_RULES, "updated_at": now})

    # 2. Admin user
    admin_id = ObjectId()
    await db.users.insert_one(
        {
            "_id": admin_id,
            "full_name": "Municipal Chief Admin",
            "email": "admin@smartwaste.com",
            "phone": "+91-98000-10001",
            "password_hash": pw_hash,
            "role": "admin",
            "address": "Municipal Corporation HQ, MG Road",
            "area": "Central Zone",
            "is_active": True,
            "reward_points": 0,
            "badges": [],
            "avatar_url": "",
            "created_at": now - timedelta(days=60),
            "updated_at": now,
        }
    )

    # 3. 10 Sample Citizens
    citizen_specs = [
        ("Aarav Sharma", "citizen@smartwaste.com", "+91-98111-20001", "14 Green Park Avenue, Indiranagar", "Indiranagar", 12.9784, 77.6408, 340),
        ("Priya Nair", "priya.nair@example.com", "+91-98111-20002", "22 Lotus Residency, Koramangala", "Koramangala", 12.9352, 77.6245, 220),
        ("Rohan Verma", "rohan.verma@example.com", "+91-98111-20003", "8 Oakwood Street, Jayanagar", "Jayanagar", 12.9308, 77.5838, 185),
        ("Meera Krishnan", "meera.k@example.com", "+91-98111-20004", "105 Lakeview Apartments, HSR Layout", "HSR Layout", 12.9121, 77.6446, 480),
        ("Vikram Patel", "vikram.patel@example.com", "+91-98111-20005", "45 Cedar Lane, Whitefield", "Whitefield", 12.9698, 77.7499, 130),
        ("Ananya Das", "ananya.das@example.com", "+91-98111-20006", "7B Metro Enclave, Malleswaram", "Malleswaram", 13.0031, 77.5643, 620),
        ("Karthik Rao", "karthik.rao@example.com", "+91-98111-20007", "33 Maple Residency, Central Zone", "Central Zone", 12.9716, 77.5946, 95),
        ("Sneha Iyer", "sneha.iyer@example.com", "+91-98111-20008", "19 Banyan Grove, Indiranagar", "Indiranagar", 12.9752, 77.6380, 275),
        ("Arjun Mehta", "arjun.mehta@example.com", "+91-98111-20009", "88 Palm Heights, Koramangala", "Koramangala", 12.9390, 77.6288, 160),
        ("Divya Menon", "divya.menon@example.com", "+91-98111-20010", "51 Sunbeam Villa, Jayanagar", "Jayanagar", 12.9255, 77.5912, 75),
    ]

    citizen_ids: List[ObjectId] = []
    for idx, (name, email, phone, addr, area, lat, lng, pts) in enumerate(citizen_specs):
        cid = ObjectId()
        citizen_ids.append(cid)
        await db.users.insert_one(
            {
                "_id": cid,
                "full_name": name,
                "email": email,
                "phone": phone,
                "password_hash": pw_hash,
                "role": "citizen",
                "address": addr,
                "area": area,
                "is_active": True,
                "reward_points": pts,
                "badges": compute_badges(pts),
                "avatar_url": "",
                "created_at": now - timedelta(days=45 - idx),
                "updated_at": now,
            }
        )
        await db.addresses.insert_one(
            {
                "_id": ObjectId(),
                "user_id": cid,
                "label": "Home",
                "street": addr,
                "area": area,
                "city": "Bengaluru Smart City",
                "postal_code": f"5600{10 + idx:02d}",
                "lat": lat,
                "lng": lng,
                "is_default": True,
                "created_at": now,
                "updated_at": now,
            }
        )

    # 4. 5 Collection Workers + 5 Vehicles
    worker_specs = [
        ("Rajesh Kumar", "worker@smartwaste.com", "+91-99000-30001", "EMP-101", "Indiranagar", "On Shift", "KA-01-SW-1001", "Electric Compactor", 3500, "On Route", 12.9760, 77.6360),
        ("Suresh Gowda", "suresh.worker@smartwaste.com", "+91-99000-30002", "EMP-102", "Koramangala", "On Shift", "KA-01-SW-1002", "Hydraulic Tipper", 2500, "Active", 12.9362, 77.6200),
        ("Manjunath B", "manjunath.worker@smartwaste.com", "+91-99000-30003", "EMP-103", "Jayanagar", "Available", "KA-01-SW-1003", "Segregated Mini-Truck", 1800, "Active", 12.9295, 77.5855),
        ("Imran Pasha", "imran.worker@smartwaste.com", "+91-99000-30004", "EMP-104", "HSR Layout", "On Shift", "KA-01-SW-1004", "Compactor Truck", 4000, "On Route", 12.9140, 77.6410),
        ("Lakshmi Devi", "lakshmi.worker@smartwaste.com", "+91-99000-30005", "EMP-105", "Central Zone", "Available", "KA-01-SW-1005", "E-Waste & Hazard Van", 1500, "Idle", 12.9716, 77.5946),
    ]

    worker_user_ids: List[ObjectId] = []
    worker_doc_ids: List[ObjectId] = []
    vehicle_ids: List[ObjectId] = []

    for idx, (name, email, phone, emp_id, zone, avail, reg, vtype, cap, vstatus, lat, lng) in enumerate(worker_specs):
        w_uid = ObjectId()
        w_doc_id = ObjectId()
        v_id = ObjectId()
        worker_user_ids.append(w_uid)
        worker_doc_ids.append(w_doc_id)
        vehicle_ids.append(v_id)

        await db.users.insert_one(
            {
                "_id": w_uid,
                "full_name": name,
                "email": email,
                "phone": phone,
                "password_hash": pw_hash,
                "role": "worker",
                "address": f"Zone Depot - {zone}",
                "area": zone,
                "is_active": True,
                "reward_points": 0,
                "badges": [],
                "avatar_url": "",
                "created_at": now - timedelta(days=50),
                "updated_at": now,
            }
        )
        await db.vehicles.insert_one(
            {
                "_id": v_id,
                "registration_number": reg,
                "vehicle_type": vtype,
                "capacity_kg": cap,
                "assigned_driver_id": w_uid,
                "status": vstatus,
                "current_lat": lat,
                "current_lng": lng,
                "gps_mode": "simulated" if vstatus == "On Route" else "offline",
                "last_location_updated_at": now - timedelta(minutes=idx * 4),
                "created_at": now - timedelta(days=50),
                "updated_at": now,
            }
        )
        await db.workers.insert_one(
            {
                "_id": w_doc_id,
                "user_id": w_uid,
                "employee_id": emp_id,
                "assigned_vehicle_id": v_id,
                "availability_status": avail,
                "zone": zone,
                "shift_active": avail == "On Shift",
                "total_completed": 14 + idx * 3,
                "created_at": now - timedelta(days=50),
                "updated_at": now,
            }
        )

    # 5. 5 Sample Collection Routes
    route_specs = [
        (
            "Indiranagar Green Corridor",
            "Indiranagar",
            worker_user_ids[0],
            vehicle_ids[0],
            [
                {"name": "100ft Rd Depot", "address": "Indiranagar Depot", "lat": 12.9740, "lng": 77.6400, "order": 1},
                {"name": "Green Park Ave", "address": "14 Green Park Avenue", "lat": 12.9784, "lng": 77.6408, "order": 2},
                {"name": "Banyan Grove", "address": "19 Banyan Grove", "lat": 12.9752, "lng": 77.6380, "order": 3},
                {"name": "CMH Transfer Point", "address": "CMH Road Junction", "lat": 12.9795, "lng": 77.6335, "order": 4},
            ],
        ),
        (
            "Koramangala South Loop",
            "Koramangala",
            worker_user_ids[1],
            vehicle_ids[1],
            [
                {"name": "Sony Signal Hub", "address": "Koramangala 4th Block", "lat": 12.9365, "lng": 77.6265, "order": 1},
                {"name": "Lotus Residency", "address": "22 Lotus Residency", "lat": 12.9352, "lng": 77.6245, "order": 2},
                {"name": "Palm Heights", "address": "88 Palm Heights", "lat": 12.9390, "lng": 77.6288, "order": 3},
            ],
        ),
        (
            "Jayanagar Heritage Circuit",
            "Jayanagar",
            worker_user_ids[2],
            vehicle_ids[2],
            [
                {"name": "4th Block Complex", "address": "Jayanagar 4th Block", "lat": 12.9295, "lng": 77.5840, "order": 1},
                {"name": "Oakwood Street", "address": "8 Oakwood Street", "lat": 12.9308, "lng": 77.5838, "order": 2},
                {"name": "Sunbeam Villa", "address": "51 Sunbeam Villa", "lat": 12.9255, "lng": 77.5912, "order": 3},
            ],
        ),
        (
            "HSR Eco Sector Route",
            "HSR Layout",
            worker_user_ids[3],
            vehicle_ids[3],
            [
                {"name": "BDA Complex", "address": "HSR Sector 2", "lat": 12.9110, "lng": 77.6385, "order": 1},
                {"name": "Lakeview Apartments", "address": "105 Lakeview Apartments", "lat": 12.9121, "lng": 77.6446, "order": 2},
                {"name": "Agara Lake Point", "address": "Agara Junction", "lat": 12.9210, "lng": 77.6420, "order": 3},
            ],
        ),
        (
            "Central Civic & E-Waste Line",
            "Central Zone",
            worker_user_ids[4],
            vehicle_ids[4],
            [
                {"name": "Municipal HQ", "address": "MG Road HQ", "lat": 12.9716, "lng": 77.5946, "order": 1},
                {"name": "Cubbon Park Gate", "address": "Kasturba Road", "lat": 12.9756, "lng": 77.5929, "order": 2},
                {"name": "Malleswaram Drop Point", "address": "7B Metro Enclave", "lat": 13.0031, "lng": 77.5643, "order": 3},
            ],
        ),
    ]

    for rname, rzone, w_uid, v_id, wps in route_specs:
        await db.routes.insert_one(
            {
                "_id": ObjectId(),
                "name": rname,
                "zone": rzone,
                "assigned_worker_id": w_uid,
                "assigned_vehicle_id": v_id,
                "waypoints": wps,
                "status": "Active",
                "created_at": now - timedelta(days=30),
                "updated_at": now,
            }
        )

    # 6. 20 Sample Pickup Requests + Collection History + Rewards
    today = date.today()
    pickup_templates = [
        (0, "Plastic Waste", "07:00 AM - 09:00 AM", 0, "Worker On The Way", 6.5, 0),
        (0, "Wet Waste", "09:00 AM - 11:00 AM", 1, "Assigned", 8.0, 0),
        (0, "Electronic Waste", "11:00 AM - 01:00 PM", 2, "Requested", 4.2, 0),
        (0, "Paper Waste", "07:00 AM - 09:00 AM", -2, "Completed", 5.5, 0),
        (0, "Metal Waste", "02:00 PM - 04:00 PM", -5, "Completed", 7.0, 0),
        (1, "Wet Waste", "07:00 AM - 09:00 AM", 0, "Assigned", 9.5, 1),
        (1, "Plastic Waste", "09:00 AM - 11:00 AM", -1, "Completed", 4.8, 1),
        (2, "Dry Waste", "11:00 AM - 01:00 PM", 1, "Approved", 6.0, 2),
        (2, "Glass Waste", "02:00 PM - 04:00 PM", -3, "Completed", 5.0, 2),
        (3, "Electronic Waste", "09:00 AM - 11:00 AM", 0, "Worker On The Way", 3.5, 3),
        (3, "Plastic Waste", "04:00 PM - 06:00 PM", -4, "Completed", 11.2, 3),
        (4, "Hazardous Waste", "11:00 AM - 01:00 PM", 2, "Requested", 2.8, 4),
        (4, "Paper Waste", "07:00 AM - 09:00 AM", -6, "Completed", 8.4, 0),
        (5, "Wet Waste", "07:00 AM - 09:00 AM", -1, "Completed", 10.0, 4),
        (5, "Plastic Waste", "09:00 AM - 11:00 AM", -7, "Completed", 7.5, 4),
        (6, "Dry Waste", "02:00 PM - 04:00 PM", -2, "Missed", 4.0, 4),
        (7, "Glass Waste", "11:00 AM - 01:00 PM", 0, "Collected", 5.2, 0),
        (8, "Metal Waste", "04:00 PM - 06:00 PM", 3, "Requested", 6.4, 1),
        (9, "Wet Waste", "07:00 AM - 09:00 AM", -3, "Cancelled", 4.5, 2),
        (9, "Paper Waste", "09:00 AM - 11:00 AM", -8, "Completed", 6.8, 2),
    ]

    pickup_ids: List[ObjectId] = []
    for i, (c_idx, cat, slot, day_offset, pstatus, weight, w_idx) in enumerate(pickup_templates, start=1):
        pid = ObjectId()
        pickup_ids.append(pid)
        c_spec = citizen_specs[c_idx]
        cid = citizen_ids[c_idx]
        s_date = (today + timedelta(days=day_offset)).isoformat()
        assigned_w = worker_user_ids[w_idx] if pstatus not in ("Requested", "Cancelled") else None
        assigned_v = vehicle_ids[w_idx] if assigned_w else None
        created_ts = now - timedelta(days=max(1, abs(day_offset) + 2))

        await db.pickups.insert_one(
            {
                "_id": pid,
                "pickup_code": f"PKP-2026-{i:04d}",
                "citizen_id": cid,
                "scheduled_date": s_date,
                "time_slot": slot,
                "address": c_spec[3],
                "area": c_spec[4],
                "lat": c_spec[5],
                "lng": c_spec[6],
                "waste_category": cat,
                "instructions": "Segregated in color-coded bin at main gate",
                "image_url": None,
                "status": pstatus,
                "assigned_worker_id": assigned_w,
                "assigned_vehicle_id": assigned_v,
                "estimated_weight_kg": weight,
                "collection_notes": "Collected cleanly and weighed at truck" if pstatus in ("Completed", "Collected") else "",
                "collection_image_url": None,
                "points_awarded": pstatus == "Completed",
                "created_at": created_ts,
                "updated_at": now,
            }
        )

        if pstatus == "Completed":
            completed_ts = now + timedelta(days=day_offset)
            await db.collection_history.insert_one(
                {
                    "_id": ObjectId(),
                    "pickup_id": pid,
                    "worker_id": assigned_w,
                    "vehicle_id": assigned_v,
                    "citizen_id": cid,
                    "waste_category": cat,
                    "estimated_weight_kg": weight,
                    "area": c_spec[4],
                    "notes": "Verified segregation at pickup point",
                    "image_url": None,
                    "completed_at": completed_ts,
                    "created_at": completed_ts,
                    "updated_at": completed_ts,
                }
            )
            await db.rewards.insert_one(
                {
                    "_id": ObjectId(),
                    "user_id": cid,
                    "points": 40,
                    "action_type": "pickup_completed",
                    "reference_id": str(pid),
                    "description": f"Completed segregated {cat} pickup PKP-2026-{i:04d}",
                    "created_at": completed_ts,
                    "updated_at": completed_ts,
                }
            )

    # 7. 5 Sample Complaints
    complaint_specs = [
        (0, pickup_ids[15], "Scheduled pickup was missed", "33 Maple Residency, Central Zone", "Morning truck did not arrive during 02:00 PM - 04:00 PM window.", "Assigned", worker_user_ids[4], "Reassigned to Central backup vehicle."),
        (1, None, "Garbage collection point is overflowing", "22 Lotus Residency, Koramangala", "Corner community smart bin is full after weekend event.", "Under Review", None, "Inspection scheduled with zone supervisor."),
        (2, None, "Garbage was not completely collected", "8 Oakwood Street, Jayanagar", "Dry waste bags left near secondary gate.", "Resolved", worker_user_ids[2], "Afternoon sweep cleared remaining bags."),
        (6, pickup_ids[15], "Garbage vehicle did not arrive", "33 Maple Residency, Central Zone", "Waiting since 2 PM for dry waste pickup.", "Submitted", None, ""),
        (4, None, "Other waste-related problem", "45 Cedar Lane, Whitefield", "Requesting additional hazardous waste drop box signage.", "Rejected", None, "Duplicate of civic request #CW-204 already approved."),
    ]

    for idx, (c_idx, p_id, cat, addr, desc, cstatus, w_uid, notes) in enumerate(complaint_specs, start=1):
        await db.complaints.insert_one(
            {
                "_id": ObjectId(),
                "complaint_code": f"CMP-2026-{idx:04d}",
                "citizen_id": citizen_ids[c_idx],
                "pickup_id": p_id,
                "category": cat,
                "address": addr,
                "description": desc,
                "image_url": None,
                "status": cstatus,
                "assigned_worker_id": w_uid,
                "resolution_notes": notes,
                "submitted_at": now - timedelta(days=idx),
                "created_at": now - timedelta(days=idx),
                "updated_at": now,
            }
        )

    # 8. Sample Waste Classifications
    await db.waste_classifications.insert_one(
        {
            "_id": ObjectId(),
            "user_id": citizen_ids[0],
            "image_url": "",
            "predicted_category": "Plastic Waste",
            "confidence": 0.84,
            "explanation": "Polymer items such as PET bottles, HDPE containers, tubs, or clean plastic packaging. (Demo classification sample)",
            "disposal_instructions": "Rinse out food or liquid residue, flatten bottles to save space, and place in the blue recycling bin.",
            "recyclable": True,
            "is_demo": True,
            "model_name": "DEMO FALLBACK (No Trained Model Configured)",
            "corrected_category": None,
            "created_at": now - timedelta(days=2),
            "updated_at": now - timedelta(days=2),
        }
    )

    # 9. Sample Notifications
    sample_notifs = [
        (citizen_ids[0], "Vehicle On The Way", "Truck KA-01-SW-1001 driven by Rajesh Kumar is en route for PKP-2026-0001.", "pickup", str(pickup_ids[0]), False),
        (citizen_ids[0], "Pickup Assigned", "Worker Suresh Gowda has been assigned to your Wet Waste pickup PKP-2026-0002.", "pickup", str(pickup_ids[1]), False),
        (citizen_ids[0], "+40 Recycling Points Earned", "Completed segregated Paper Waste pickup PKP-2026-0004.", "reward", str(pickup_ids[3]), True),
        (worker_user_ids[0], "New Pickup Assigned", "PKP-2026-0001 (Plastic Waste) at 14 Green Park Avenue is assigned to your route.", "assignment", str(pickup_ids[0]), False),
        (worker_user_ids[0], "Route Updated", "Indiranagar Green Corridor has 4 active stops for today's shift.", "route", None, True),
        (worker_user_ids[4], "Complaint Assigned", "CMP-2026-0001 assigned for follow-up at 33 Maple Residency.", "complaint", None, False),
    ]
    for uid, title, msg, ntype, rel_id, is_read in sample_notifs:
        await db.notifications.insert_one(
            {
                "_id": ObjectId(),
                "user_id": uid,
                "title": title,
                "message": msg,
                "type": ntype,
                "related_id": rel_id,
                "is_read": is_read,
                "created_at": now - timedelta(hours=2),
                "updated_at": now - timedelta(hours=2),
            }
        )

    await persist_mock_snapshot()
    logger.info("Database seeded successfully.")
    return {
        "skipped": False,
        "citizens": len(citizen_ids),
        "workers": len(worker_user_ids),
        "vehicles": len(vehicle_ids),
        "routes": len(route_specs),
        "pickups": len(pickup_templates),
        "complaints": len(complaint_specs),
    }
