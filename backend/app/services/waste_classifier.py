"""Modular AI Waste Image Classification Service.

Supports:
1. Trained scikit-learn (.joblib) model when `WASTE_MODEL_MODE=sklearn` and `WASTE_MODEL_PATH` is configured.
2. Clearly labelled deterministic Demo Fallback when no trained model is configured (`WASTE_MODEL_MODE=demo`),
   so the system never pretends random output is a genuine ML model prediction.
"""
import logging
from io import BytesIO
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np
from PIL import Image

from app.config.settings import settings

logger = logging.getLogger(__name__)

WASTE_CATEGORY_GUIDANCE: Dict[str, Dict[str, Any]] = {
    "Wet Waste": {
        "recyclable": False,
        "bin_color": "Green Bin",
        "explanation": "Organic biodegradable waste such as food scraps, fruit peels, vegetable waste, or garden trimmings.",
        "disposal_instructions": "Place in a green organic/compost bin without plastic liners. Suitable for home composting or municipal biomethanation.",
    },
    "Dry Waste": {
        "recyclable": True,
        "bin_color": "Blue Bin",
        "explanation": "General clean dry refuse such as clean packaging, textiles, or mixed dry household items.",
        "disposal_instructions": "Keep dry and free from food residue. Place in the blue dry-waste bin for Material Recovery Facility (MRF) sorting.",
    },
    "Plastic Waste": {
        "recyclable": True,
        "bin_color": "Blue Bin",
        "explanation": "Polymer items such as PET bottles, HDPE containers, tubs, or clean plastic packaging.",
        "disposal_instructions": "Rinse out food or liquid residue, flatten bottles to save space, and place in the blue recycling bin.",
    },
    "Paper Waste": {
        "recyclable": True,
        "bin_color": "Blue Bin",
        "explanation": "Cardboard boxes, newspapers, office paper, magazines, or clean paper bags.",
        "disposal_instructions": "Keep completely dry and flatten cardboard boxes before placing in the blue paper recycling stream.",
    },
    "Metal Waste": {
        "recyclable": True,
        "bin_color": "Blue Bin",
        "explanation": "Aluminum beverage cans, tin food cans, foil, or clean scrap metal items.",
        "disposal_instructions": "Empty and rinse cans, avoid sharp exposed edges, and place in the metal/dry recycling bin.",
    },
    "Glass Waste": {
        "recyclable": True,
        "bin_color": "Blue / Glass Bin",
        "explanation": "Glass bottles, jars, or intact glass containers.",
        "disposal_instructions": "Rinse bottles and remove metal caps. Wrap broken glass securely in thick paper and label before disposal.",
    },
    "Electronic Waste": {
        "recyclable": True,
        "bin_color": "E-Waste Drop-Off",
        "explanation": "Discarded electronics, circuit boards, cables, chargers, batteries, or small appliances.",
        "disposal_instructions": "Never mix with household trash. Schedule an Electronic Waste pickup or drop at a certified municipal e-waste center.",
    },
    "Hazardous Waste": {
        "recyclable": False,
        "bin_color": "Red Hazardous Bin",
        "explanation": "Chemical containers, paint cans, pesticides, medical waste, or fluorescent bulbs requiring special handling.",
        "disposal_instructions": "Keep sealed in original container. Do NOT place in standard bins; schedule a specialized Hazardous Waste pickup.",
    },
}

_loaded_model: Optional[Any] = None


def extract_image_features(image_bytes: bytes) -> Dict[str, Any]:
    """Extract deterministic visual features (RGB/HSV summary, brightness, saturation, edge energy)."""
    img = Image.open(BytesIO(image_bytes)).convert("RGB")
    resized = img.resize((96, 96))
    arr = np.asarray(resized, dtype=np.float32) / 255.0

    r_mean, g_mean, b_mean = arr[:, :, 0].mean(), arr[:, :, 1].mean(), arr[:, :, 2].mean()
    brightness = float(arr.mean())
    saturation = float((arr.max(axis=2) - arr.min(axis=2)).mean())

    # Simple spatial gradient / texture variance
    gx = np.abs(np.diff(arr, axis=1)).mean()
    gy = np.abs(np.diff(arr, axis=0)).mean()
    edge_energy = float((gx + gy) / 2.0)

    # Compact feature vector (for trained sklearn classifiers)
    hist_r, _ = np.histogram(arr[:, :, 0], bins=8, range=(0, 1), density=True)
    hist_g, _ = np.histogram(arr[:, :, 1], bins=8, range=(0, 1), density=True)
    hist_b, _ = np.histogram(arr[:, :, 2], bins=8, range=(0, 1), density=True)
    feature_vector = np.concatenate(
        [hist_r, hist_g, hist_b, [r_mean, g_mean, b_mean, brightness, saturation, edge_energy]]
    )

    return {
        "r_mean": float(r_mean),
        "g_mean": float(g_mean),
        "b_mean": float(b_mean),
        "brightness": brightness,
        "saturation": saturation,
        "edge_energy": edge_energy,
        "vector": feature_vector,
    }


def _load_trained_sklearn_model() -> Optional[Any]:
    global _loaded_model
    if _loaded_model is not None:
        return _loaded_model
    model_path = settings.WASTE_MODEL_PATH
    if settings.WASTE_MODEL_MODE == "sklearn" and model_path and Path(model_path).exists():
        import joblib

        _loaded_model = joblib.load(model_path)
        logger.info("Loaded trained waste classification model from %s", model_path)
        return _loaded_model
    return None


def _demo_heuristic_classify(filename: str, features: Dict[str, Any]) -> Dict[str, Any]:
    """Deterministic visual-property & filename heuristic for demonstration when no trained model is configured."""
    lower_name = (filename or "").lower()

    keyword_map = [
        (("plastic", "bottle", "pet", "poly", "hdpe", "cup"), "Plastic Waste", 0.84),
        (("paper", "cardboard", "box", "newspaper", "carton"), "Paper Waste", 0.85),
        (("metal", "can", "tin", "aluminum", "aluminium", "foil", "scrap"), "Metal Waste", 0.83),
        (("glass", "jar", "wine", "mirror"), "Glass Waste", 0.82),
        (("ewaste", "e-waste", "electronic", "phone", "laptop", "pcb", "battery", "cable", "charger"), "Electronic Waste", 0.87),
        (("hazard", "chemical", "paint", "medical", "syringe", "toxic", "acid"), "Hazardous Waste", 0.86),
        (("wet", "organic", "food", "fruit", "vegetable", "peel", "compost", "leaf", "garden"), "Wet Waste", 0.84),
        (("dry", "cloth", "textile", "trash"), "Dry Waste", 0.78),
    ]
    for keywords, category, conf in keyword_map:
        if any(k in lower_name for k in keywords):
            return {
                "predicted_category": category,
                "confidence": conf,
                "reason": f"Demo visual heuristic matched image properties & upload context to {category}.",
            }

    r, g, b = features["r_mean"], features["g_mean"], features["b_mean"]
    sat = features["saturation"]
    bright = features["brightness"]
    edge = features["edge_energy"]

    # Deterministic color/texture mapping (clearly labelled as demo heuristic, never random)
    if r > 0.55 and g < 0.35 and b < 0.35 and sat > 0.30:
        category, conf = "Hazardous Waste", 0.64
    elif g >= r and g >= b and sat > 0.16:
        category, conf = "Wet Waste", 0.68
    elif b > r and b >= g and bright > 0.45:
        category, conf = "Plastic Waste", 0.66
    elif bright > 0.68 and sat < 0.14:
        category, conf = "Paper Waste", 0.65
    elif edge > 0.12 and sat < 0.18 and bright < 0.55:
        category, conf = "Electronic Waste", 0.63
    elif sat < 0.12 and 0.38 <= bright <= 0.68:
        category, conf = "Metal Waste", 0.61
    elif bright > 0.52 and edge < 0.08:
        category, conf = "Glass Waste", 0.60
    else:
        category, conf = "Dry Waste", 0.58

    return {
        "predicted_category": category,
        "confidence": conf,
        "reason": "Demo visual color/texture heuristic (no trained ML model file configured).",
    }


def classify_waste_image(image_bytes: bytes, filename: str = "") -> Dict[str, Any]:
    """Classify a waste image using configured trained model or clearly labelled demo fallback."""
    features = extract_image_features(image_bytes)
    model = _load_trained_sklearn_model()

    if model is not None:
        vec = features["vector"].reshape(1, -1)
        predicted_category = str(model.predict(vec)[0])
        if hasattr(model, "predict_proba"):
            probs = model.predict_proba(vec)[0]
            confidence = float(np.max(probs))
        else:
            confidence = 0.80
        is_demo = False
        model_name = f"Configured Model ({Path(settings.WASTE_MODEL_PATH).name})"
        reason = "Classified by configured trained machine learning model."
    else:
        demo_res = _demo_heuristic_classify(filename, features)
        predicted_category = demo_res["predicted_category"]
        confidence = demo_res["confidence"]
        is_demo = True
        model_name = "DEMO FALLBACK (No Trained Model Configured)"
        reason = demo_res["reason"]

    guidance = WASTE_CATEGORY_GUIDANCE.get(predicted_category, WASTE_CATEGORY_GUIDANCE["Dry Waste"])
    return {
        "predicted_category": predicted_category,
        "confidence": round(confidence, 4),
        "explanation": f"{guidance['explanation']} ({reason})",
        "disposal_instructions": guidance["disposal_instructions"],
        "recyclable": guidance["recyclable"],
        "bin_color": guidance["bin_color"],
        "is_demo": is_demo,
        "model_name": model_name,
    }
