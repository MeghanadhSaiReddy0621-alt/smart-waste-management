from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import get_current_user
from app.models.constants import DEFAULT_CITY_CENTER
from app.schemas.auth import CitizenRegisterRequest, LoginRequest
from app.services.notifications import create_notification
from app.utils.security import create_access_token, hash_password, verify_password
from app.utils.serializers import serialize_doc, utc_now

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_citizen(payload: CitizenRegisterRequest):
    db = get_database()
    email = payload.email.lower().strip()

    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    now = utc_now()
    user_id = ObjectId()
    user_doc = {
        "_id": user_id,
        "full_name": payload.full_name.strip(),
        "email": email,
        "phone": payload.phone.strip(),
        "password_hash": hash_password(payload.password),
        "role": "citizen",
        "address": payload.address.strip(),
        "area": (payload.area or "Central Zone").strip(),
        "is_active": True,
        "reward_points": 0,
        "badges": [],
        "avatar_url": "",
        "created_at": now,
        "updated_at": now,
    }

    try:
        await db.users.insert_one(user_doc)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    await db.addresses.insert_one(
        {
            "_id": ObjectId(),
            "user_id": user_id,
            "label": "Home",
            "street": payload.address.strip(),
            "area": (payload.area or "Central Zone").strip(),
            "city": "Smart City",
            "postal_code": "560001",
            "lat": DEFAULT_CITY_CENTER["lat"],
            "lng": DEFAULT_CITY_CENTER["lng"],
            "is_default": True,
            "created_at": now,
            "updated_at": now,
        }
    )

    await create_notification(
        db,
        user_id=user_id,
        title="Welcome to EcoTrack Smart Waste",
        message="Your citizen account is active. Schedule segregated waste pickups and earn recycling points!",
        notif_type="welcome",
    )
    await persist_mock_snapshot()

    token = create_access_token({"sub": str(user_id), "role": "citizen", "email": email})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": serialize_doc(user_doc, exclude=["password_hash"]),
    }


@router.post("/login")
async def login(payload: LoginRequest):
    db = get_database()
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})

    if not user or not verify_password(payload.password, user.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact the municipal administrator.",
        )

    token = create_access_token(
        {"sub": str(user["_id"]), "role": user["role"], "email": user["email"]}
    )

    user_data = serialize_doc(user, exclude=["password_hash"])
    if user["role"] == "worker":
        worker = await db.workers.find_one({"user_id": user["_id"]})
        if worker:
            user_data["worker_profile"] = serialize_doc(worker)

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user_data,
    }


@router.get("/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    user_data = serialize_doc(current_user, exclude=["password_hash"])
    if current_user.get("role") == "worker":
        db = get_database()
        worker = await db.workers.find_one({"user_id": current_user["_id"]})
        if worker:
            user_data["worker_profile"] = serialize_doc(worker)
    return {"user": user_data}


@router.post("/logout")
async def logout(current_user: dict = Depends(get_current_user)):
    return {"message": "Logged out successfully"}
