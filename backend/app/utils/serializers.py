from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId
from fastapi import HTTPException, status


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def parse_object_id(id_str: str, label: str = "ID") -> ObjectId:
    if not ObjectId.is_valid(id_str):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {label} format",
        )
    return ObjectId(id_str)


def serialize_value(val: Any) -> Any:
    if isinstance(val, ObjectId):
        return str(val)
    if isinstance(val, datetime):
        if val.tzinfo is None:
            val = val.replace(tzinfo=timezone.utc)
        return val.isoformat()
    if isinstance(val, list):
        return [serialize_value(v) for v in val]
    if isinstance(val, dict):
        return {k: serialize_value(v) for k, v in val.items()}
    return val


def serialize_doc(doc: Optional[Dict[str, Any]], exclude: Optional[List[str]] = None) -> Optional[Dict[str, Any]]:
    if doc is None:
        return None
    excluded = set(exclude or [])
    out: Dict[str, Any] = {}
    for k, v in doc.items():
        if k in excluded:
            continue
        if k == "_id":
            out["id"] = str(v)
        else:
            out[k] = serialize_value(v)
    return out


def serialize_docs(docs: List[Dict[str, Any]], exclude: Optional[List[str]] = None) -> List[Dict[str, Any]]:
    return [serialize_doc(d, exclude=exclude) for d in docs if d is not None]
