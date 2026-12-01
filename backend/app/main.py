import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config.database import close_mongo_connection, connect_to_mongo, is_using_mock_db
from app.config.settings import settings
from app.services.realtime import ws_manager
from app.routes import (
    admin,
    auth,
    classification,
    complaints,
    notifications,
    pickups,
    rewards,
    sensors,
    uploads,
    users,
    vehicles,
    workers,
)
from app.services.seed import seed_database

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    db = await connect_to_mongo()
    if settings.ENVIRONMENT == "development":
        await seed_database(db, force=False)
    yield
    await close_mongo_connection()


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="Smart City Waste Management, Pickup Scheduling, GPS Vehicle Tracking & AI Classification API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount local uploads folder so uploaded images resolve via /uploads/...
app.mount("/uploads", StaticFiles(directory=str(settings.upload_path)), name="uploads")

# Register API routes under /api
API_PREFIX = "/api"
app.include_router(auth.router, prefix=API_PREFIX)
app.include_router(users.router, prefix=API_PREFIX)
app.include_router(uploads.router, prefix=API_PREFIX)
app.include_router(pickups.router, prefix=API_PREFIX)
app.include_router(vehicles.router, prefix=API_PREFIX)
app.include_router(classification.router, prefix=API_PREFIX)
app.include_router(complaints.router, prefix=API_PREFIX)
app.include_router(workers.router, prefix=API_PREFIX)
app.include_router(admin.router, prefix=API_PREFIX)
app.include_router(rewards.router, prefix=API_PREFIX)
app.include_router(notifications.router, prefix=API_PREFIX)
app.include_router(sensors.router, prefix=API_PREFIX)


@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "db_mode": "mongomock-dev-fallback" if is_using_mock_db() else "mongodb",
        "waste_model_mode": settings.WASTE_MODEL_MODE,
    }


@app.websocket("/api/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
