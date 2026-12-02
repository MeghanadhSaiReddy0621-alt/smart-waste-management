import json
import logging
from datetime import datetime
from typing import Any, Dict, Optional
from urllib.parse import quote_plus, unquote_plus

from bson import ObjectId
import certifi
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING

from app.config.settings import settings

logger = logging.getLogger(__name__)

_client: Optional[Any] = None
_db: Optional[AsyncIOMotorDatabase] = None
_using_mock_db: bool = False


class MockJSONEncoder(json.JSONEncoder):
    def default(self, obj: Any) -> Any:
        if isinstance(obj, ObjectId):
            return {"$oid": str(obj)}
        if isinstance(obj, datetime):
            return {"$date": obj.isoformat()}
        return super().default(obj)


def _decode_hook(obj: dict) -> Any:
    if "$oid" in obj and len(obj) == 1:
        return ObjectId(obj["$oid"])
    if "$date" in obj and len(obj) == 1:
        return datetime.fromisoformat(obj["$date"])
    return obj


def _escape_mongo_uri(uri: str) -> str:
    """Safely RFC-3986 escape username/password in mongodb:// or mongodb+srv:// URIs."""
    if "://" not in uri or "@" not in uri:
        return uri
    scheme, rest = uri.split("://", 1)
    creds, host_part = rest.rsplit("@", 1)
    if ":" not in creds:
        return uri
    user, pwd = creds.split(":", 1)
    return f"{scheme}://{quote_plus(unquote_plus(user))}:{quote_plus(unquote_plus(pwd))}@{host_part}"


async def connect_to_mongo() -> AsyncIOMotorDatabase:
    """Connect to MongoDB via Motor, with optional dev-only mock fallback."""
    global _client, _db, _using_mock_db

    if _db is not None:
        return _db

    try:
        client_kwargs: Dict[str, Any] = {
            "serverSelectionTimeoutMS": 10000,
            "connectTimeoutMS": 10000,
        }
        if settings.MONGODB_URI.startswith("mongodb+srv://") or "tls=true" in settings.MONGODB_URI.lower():
            client_kwargs["tlsCAFile"] = certifi.where()

        safe_uri = _escape_mongo_uri(settings.MONGODB_URI)
        client = AsyncIOMotorClient(
            safe_uri,
            **client_kwargs,
        )
        await client.admin.command("ping")
        _client = client
        _db = client[settings.MONGODB_DB_NAME]
        _using_mock_db = False
        logger.info("Connected to MongoDB at %s (db=%s)", settings.MONGODB_URI, settings.MONGODB_DB_NAME)
    except Exception as exc:
        if not settings.ALLOW_MOCK_DB_FALLBACK:
            logger.error("Failed to connect to MongoDB and ALLOW_MOCK_DB_FALLBACK=false: %s", exc)
            raise

        from mongomock_motor import AsyncMongoMockClient

        logger.warning(
            "MongoDB unreachable (%s). Using mongomock-motor local dev store (snapshot=%s).",
            exc,
            settings.snapshot_path,
        )
        _client = AsyncMongoMockClient()
        _db = _client[settings.MONGODB_DB_NAME]
        _using_mock_db = True
        await _load_mock_snapshot()

    await ensure_indexes(_db)
    return _db


async def close_mongo_connection() -> None:
    global _client, _db
    if _using_mock_db and _db is not None:
        await persist_mock_snapshot()
    if _client is not None and hasattr(_client, "close"):
        _client.close()
    _client = None
    _db = None


def get_database() -> AsyncIOMotorDatabase:
    if _db is None:
        raise RuntimeError("Database is not initialized. Call connect_to_mongo() first.")
    return _db


def is_using_mock_db() -> bool:
    return _using_mock_db


async def _load_mock_snapshot() -> None:
    if not _using_mock_db or _db is None:
        return
    path = settings.snapshot_path
    if not path.exists():
        return
    try:
        raw = path.read_text(encoding="utf-8")
        data = json.loads(raw, object_hook=_decode_hook)
        for col_name, docs in data.items():
            if docs:
                await _db[col_name].insert_many(docs)
        logger.info("Loaded mock DB snapshot from %s", path)
    except Exception as exc:
        logger.warning("Could not load mock DB snapshot: %s", exc)


async def persist_mock_snapshot() -> None:
    if not _using_mock_db or _db is None:
        return
    try:
        collections = await _db.list_collection_names()
        snapshot = {}
        for col_name in collections:
            docs = await _db[col_name].find({}).to_list(length=None)
            snapshot[col_name] = docs
        settings.snapshot_path.write_text(
            json.dumps(snapshot, cls=MockJSONEncoder, indent=2),
            encoding="utf-8",
        )
    except Exception as exc:
        logger.warning("Could not persist mock DB snapshot: %s", exc)


async def ensure_indexes(db: AsyncIOMotorDatabase) -> None:
    """Create indexes and constraints across all collections."""
    await db.users.create_index([("email", ASCENDING)], unique=True)
    await db.users.create_index([("role", ASCENDING)])

    await db.addresses.create_index([("user_id", ASCENDING)])

    await db.workers.create_index([("user_id", ASCENDING)], unique=True)
    await db.workers.create_index([("employee_id", ASCENDING)], unique=True)

    await db.vehicles.create_index([("registration_number", ASCENDING)], unique=True)
    await db.vehicles.create_index([("assigned_driver_id", ASCENDING)])

    await db.routes.create_index([("assigned_worker_id", ASCENDING)])
    await db.routes.create_index([("assigned_vehicle_id", ASCENDING)])

    await db.pickups.create_index([("pickup_code", ASCENDING)], unique=True)
    await db.pickups.create_index([("citizen_id", ASCENDING), ("created_at", DESCENDING)])
    await db.pickups.create_index([("assigned_worker_id", ASCENDING), ("status", ASCENDING)])
    await db.pickups.create_index([("scheduled_date", ASCENDING), ("status", ASCENDING)])

    await db.complaints.create_index([("complaint_code", ASCENDING)], unique=True)
    await db.complaints.create_index([("citizen_id", ASCENDING), ("created_at", DESCENDING)])
    await db.complaints.create_index([("status", ASCENDING)])

    await db.waste_classifications.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])

    await db.notifications.create_index([("user_id", ASCENDING), ("is_read", ASCENDING), ("created_at", DESCENDING)])

    await db.rewards.create_index(
        [("user_id", ASCENDING), ("action_type", ASCENDING), ("reference_id", ASCENDING)],
        unique=True,
    )
    await db.rewards.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])

    await db.collection_history.create_index([("completed_at", DESCENDING)])
    await db.collection_history.create_index([("worker_id", ASCENDING)])

    await db.smart_bins.create_index([("bin_code", ASCENDING)], unique=True)
