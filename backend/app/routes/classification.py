from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.config.database import get_database, persist_mock_snapshot
from app.middleware.auth import get_current_user
from app.schemas.classification import ClassificationCorrectionRequest
from app.services.rewards import award_points, get_reward_rules
from app.services.waste_classifier import classify_waste_image
from app.utils.file_upload import save_uploaded_image
from app.utils.serializers import parse_object_id, serialize_doc, serialize_docs, utc_now

router = APIRouter(prefix="/classification", tags=["AI Waste Classification"])


@router.post("/predict")
async def predict_waste(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    # Save and validate uploaded image first
    image_url = await save_uploaded_image(file, subfolder="classifications")
    await file.seek(0)
    image_bytes = await file.read()

    result = classify_waste_image(image_bytes=image_bytes, filename=file.filename or "")

    db = get_database()
    now = utc_now()
    cid = ObjectId()
    doc = {
        "_id": cid,
        "user_id": current_user["_id"],
        "image_url": image_url,
        "predicted_category": result["predicted_category"],
        "confidence": result["confidence"],
        "explanation": result["explanation"],
        "disposal_instructions": result["disposal_instructions"],
        "recyclable": result["recyclable"],
        "bin_color": result["bin_color"],
        "is_demo": result["is_demo"],
        "model_name": result["model_name"],
        "corrected_category": None,
        "correction_notes": "",
        "created_at": now,
        "updated_at": now,
    }
    await db.waste_classifications.insert_one(doc)

    # Award small citizen points once per classification record (idempotent)
    if current_user.get("role") == "citizen":
        rules = await get_reward_rules(db)
        await award_points(
            db,
            user_id=current_user["_id"],
            points=rules["classification_verified"],
            action_type="waste_classification",
            reference_id=str(cid),
            description=f"Used Waste Classifier ({result['predicted_category']})",
        )

    await persist_mock_snapshot()
    return {"classification": serialize_doc(doc)}


@router.get("/history")
async def classification_history(current_user: dict = Depends(get_current_user)):
    db = get_database()
    query = {} if current_user.get("role") == "admin" else {"user_id": current_user["_id"]}
    docs = (
        await db.waste_classifications.find(query)
        .sort("created_at", -1)
        .limit(50)
        .to_list(length=50)
    )
    return {"classifications": serialize_docs(docs)}


@router.put("/{classification_id}/correct")
async def correct_classification(
    classification_id: str,
    payload: ClassificationCorrectionRequest,
    current_user: dict = Depends(get_current_user),
):
    db = get_database()
    oid = parse_object_id(classification_id, "classification_id")
    doc = await db.waste_classifications.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Classification record not found")

    if current_user.get("role") != "admin" and doc["user_id"] != current_user["_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    now = utc_now()
    await db.waste_classifications.update_one(
        {"_id": oid},
        {
            "$set": {
                "corrected_category": payload.corrected_category,
                "correction_notes": payload.notes.strip(),
                "corrected_at": now,
                "updated_at": now,
            }
        },
    )
    updated = await db.waste_classifications.find_one({"_id": oid})
    await persist_mock_snapshot()
    return {"classification": serialize_doc(updated)}
