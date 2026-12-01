import os
import sys
from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ["ENVIRONMENT"] = "test"
os.environ["ALLOW_MOCK_DB_FALLBACK"] = "true"
os.environ["MOCK_DB_SNAPSHOT_PATH"] = str(BACKEND_DIR / "tests" / "test_snapshot.json")
os.environ["MONGODB_URI"] = "mongodb://127.0.0.1:29999"  # force clean isolated mock DB for tests

from app.config.database import close_mongo_connection, connect_to_mongo
from app.main import app
from app.services.seed import seed_database


@pytest_asyncio.fixture(scope="session")
async def test_client():
    snapshot = BACKEND_DIR / "tests" / "test_snapshot.json"
    if snapshot.exists():
        snapshot.unlink()

    db = await connect_to_mongo()
    await seed_database(db, force=True)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client

    await close_mongo_connection()
    if snapshot.exists():
        snapshot.unlink()
