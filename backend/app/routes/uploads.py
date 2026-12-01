from fastapi import APIRouter, Depends, File, Query, UploadFile

from app.middleware.auth import get_current_user
from app.utils.file_upload import save_uploaded_image

router = APIRouter(prefix="/uploads", tags=["Uploads"])


@router.post("/image")
async def upload_image(
    file: UploadFile = File(...),
    folder: str = Query(default="general", pattern="^(general|pickups|complaints|collections|avatars)$"),
    current_user: dict = Depends(get_current_user),
):
    url = await save_uploaded_image(file, subfolder=folder)
    return {"url": url}
