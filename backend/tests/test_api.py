from datetime import date, timedelta
from io import BytesIO

import pytest
from PIL import Image


def _make_test_png(color=(30, 160, 60)) -> bytes:
    buf = BytesIO()
    Image.new("RGB", (64, 64), color=color).save(buf, format="PNG")
    return buf.getvalue()


async def _login(client, email: str, password: str = "DemoPass@123"):
    res = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()


@pytest.mark.asyncio
async def test_health_and_demo_logins(test_client):
    health = await test_client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    for email, role in [
        ("citizen@smartwaste.com", "citizen"),
        ("worker@smartwaste.com", "worker"),
        ("admin@smartwaste.com", "admin"),
    ]:
        data = await _login(test_client, email)
        assert data["user"]["role"] == role
        assert "access_token" in data


@pytest.mark.asyncio
async def test_citizen_registration_and_rbac_security(test_client):
    reg_payload = {
        "full_name": "Test Citizen",
        "email": "new.citizen@example.com",
        "phone": "+91-90000-11111",
        "password": "Password123",
        "confirm_password": "Password123",
        "address": "12 Eco Lane, Indiranagar",
        "area": "Indiranagar",
    }
    res = await test_client.post("/api/auth/register", json=reg_payload)
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Citizen cannot access admin or worker endpoints
    assert (await test_client.get("/api/admin/dashboard", headers=headers)).status_code == 403
    assert (await test_client.get("/api/workers/dashboard", headers=headers)).status_code == 403
    # Unauthenticated request rejected
    assert (await test_client.get("/api/users/citizen-dashboard")).status_code == 401


@pytest.mark.asyncio
async def test_pickup_lifecycle_duplicate_guard_and_cancellation(test_client):
    cit_auth = await _login(test_client, "citizen@smartwaste.com")
    cit_headers = {"Authorization": f"Bearer {cit_auth['access_token']}"}
    adm_auth = await _login(test_client, "admin@smartwaste.com")
    adm_headers = {"Authorization": f"Bearer {adm_auth['access_token']}"}
    wrk_auth = await _login(test_client, "worker@smartwaste.com")
    wrk_headers = {"Authorization": f"Bearer {wrk_auth['access_token']}"}

    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    yesterday = (date.today() - timedelta(days=1)).isoformat()

    # Past date rejected
    past_res = await test_client.post(
        "/api/pickups",
        headers=cit_headers,
        json={
            "scheduled_date": yesterday,
            "time_slot": "09:00 AM - 11:00 AM",
            "address": "14 Green Park Avenue",
            "area": "Indiranagar",
            "waste_category": "Plastic Waste",
        },
    )
    assert past_res.status_code == 422

    # Valid booking
    create_payload = {
        "scheduled_date": tomorrow,
        "time_slot": "04:00 PM - 06:00 PM",
        "address": "14 Green Park Avenue, Indiranagar",
        "area": "Indiranagar",
        "waste_category": "Plastic Waste",
        "instructions": "Clean PET bottles",
    }
    res1 = await test_client.post("/api/pickups", headers=cit_headers, json=create_payload)
    assert res1.status_code == 201, res1.text
    pickup_id = res1.json()["pickup"]["id"]

    # Duplicate booking blocked
    res_dup = await test_client.post("/api/pickups", headers=cit_headers, json=create_payload)
    assert res_dup.status_code == 409

    # Create a second booking and cancel it
    create_payload_2 = {**create_payload, "waste_category": "Glass Waste"}
    res2 = await test_client.post("/api/pickups", headers=cit_headers, json=create_payload_2)
    assert res2.status_code == 201
    cancel_id = res2.json()["pickup"]["id"]
    del_res = await test_client.delete(f"/api/pickups/{cancel_id}", headers=cit_headers)
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "Cancelled"

    # Admin assigns worker & vehicle to first pickup
    workers = (await test_client.get("/api/admin/workers", headers=adm_headers)).json()["workers"]
    vehicles = (await test_client.get("/api/admin/vehicles", headers=adm_headers)).json()["vehicles"]
    target_worker = next(w for w in workers if w["email"] == "worker@smartwaste.com")
    target_vehicle = vehicles[0]

    assign_res = await test_client.put(
        f"/api/admin/pickups/{pickup_id}",
        headers=adm_headers,
        json={
            "status": "Assigned",
            "assigned_worker_id": target_worker["user_id"],
            "assigned_vehicle_id": target_vehicle["id"],
        },
    )
    assert assign_res.status_code == 200
    assert assign_res.json()["pickup"]["status"] == "Assigned"

    # Worker marks pickup Completed -> points awarded once
    pts_before = (await test_client.get("/api/rewards", headers=cit_headers)).json()["total_points"]
    comp_res = await test_client.put(
        f"/api/workers/pickups/{pickup_id}/status",
        headers=wrk_headers,
        json={"status": "Completed", "collection_notes": "All sorted", "estimated_weight_kg": 7.5},
    )
    assert comp_res.status_code == 200, comp_res.text
    assert comp_res.json()["pickup"]["status"] == "Completed"
    pts_after = (await test_client.get("/api/rewards", headers=cit_headers)).json()["total_points"]
    assert pts_after > pts_before

    # Re-completing does NOT award duplicate points
    await test_client.put(
        f"/api/workers/pickups/{pickup_id}/status",
        headers=wrk_headers,
        json={"status": "Completed"},
    )
    pts_repeat = (await test_client.get("/api/rewards", headers=cit_headers)).json()["total_points"]
    assert pts_repeat == pts_after


@pytest.mark.asyncio
async def test_complaint_classification_and_admin_analytics(test_client):
    cit_auth = await _login(test_client, "citizen@smartwaste.com")
    cit_headers = {"Authorization": f"Bearer {cit_auth['access_token']}"}
    adm_auth = await _login(test_client, "admin@smartwaste.com")
    adm_headers = {"Authorization": f"Bearer {adm_auth['access_token']}"}

    # Complaint submission + admin resolution
    cmp_res = await test_client.post(
        "/api/complaints",
        headers=cit_headers,
        json={
            "category": "Garbage collection point is overflowing",
            "address": "14 Green Park Avenue, Indiranagar",
            "description": "Smart bin at street corner is overflowing since morning.",
        },
    )
    assert cmp_res.status_code == 201, cmp_res.text
    cmp_id = cmp_res.json()["complaint"]["id"]

    upd_cmp = await test_client.put(
        f"/api/admin/complaints/{cmp_id}",
        headers=adm_headers,
        json={"status": "Resolved", "resolution_notes": "Cleared by emergency dispatch team."},
    )
    assert upd_cmp.status_code == 200
    assert upd_cmp.json()["complaint"]["status"] == "Resolved"

    # Waste image classification + correction
    png_bytes = _make_test_png((40, 180, 70))
    cls_res = await test_client.post(
        "/api/classification/predict",
        headers=cit_headers,
        files={"file": ("organic_peel.png", png_bytes, "image/png")},
    )
    assert cls_res.status_code == 200, cls_res.text
    cls_data = cls_res.json()["classification"]
    assert cls_data["is_demo"] is True
    assert cls_data["predicted_category"] == "Wet Waste"

    corr_res = await test_client.put(
        f"/api/classification/{cls_data['id']}/correct",
        headers=cit_headers,
        json={"corrected_category": "Dry Waste", "notes": "Actually wrapped dry item"},
    )
    assert corr_res.status_code == 200
    assert corr_res.json()["classification"]["corrected_category"] == "Dry Waste"

    # Notifications read flow
    notifs = (await test_client.get("/api/notifications", headers=cit_headers)).json()["notifications"]
    assert len(notifs) > 0
    read_res = await test_client.put(f"/api/notifications/{notifs[0]['id']}/read", headers=cit_headers)
    assert read_res.status_code == 200
    assert read_res.json()["notification"]["is_read"] is True

    # Admin analytics & CSV export
    analytics = await test_client.get("/api/admin/analytics", headers=adm_headers)
    assert analytics.status_code == 200
    assert "daily_collection" in analytics.json()
    csv_res = await test_client.get("/api/admin/reports/export?report_type=pickups", headers=adm_headers)
    assert csv_res.status_code == 200
    assert "Pickup Code" in csv_res.text
