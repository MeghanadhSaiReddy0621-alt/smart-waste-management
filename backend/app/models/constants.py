"""Application domain constants and enumerations."""

ROLES = ("citizen", "worker", "admin")

WASTE_CATEGORIES = (
    "Wet Waste",
    "Dry Waste",
    "Plastic Waste",
    "Paper Waste",
    "Metal Waste",
    "Glass Waste",
    "Electronic Waste",
    "Hazardous Waste",
)

PICKUP_STATUSES = (
    "Requested",
    "Approved",
    "Assigned",
    "Worker On The Way",
    "Collected",
    "Completed",
    "Cancelled",
    "Missed",
)

CANCELLABLE_PICKUP_STATUSES = ("Requested", "Approved", "Assigned")

TIME_SLOTS = (
    "07:00 AM - 09:00 AM",
    "09:00 AM - 11:00 AM",
    "11:00 AM - 01:00 PM",
    "02:00 PM - 04:00 PM",
    "04:00 PM - 06:00 PM",
)

COMPLAINT_CATEGORIES = (
    "Garbage vehicle did not arrive",
    "Scheduled pickup was missed",
    "Garbage was not completely collected",
    "Garbage collection point is overflowing",
    "Other waste-related problem",
)

COMPLAINT_STATUSES = (
    "Submitted",
    "Under Review",
    "Assigned",
    "Resolved",
    "Rejected",
)

VEHICLE_STATUSES = (
    "Active",
    "On Route",
    "Idle",
    "Maintenance",
    "Offline",
)

WORKER_AVAILABILITY = (
    "Available",
    "On Shift",
    "Off Duty",
    "On Leave",
)

BADGE_THRESHOLDS = [
    {"name": "Green Starter", "min_points": 50, "description": "Earned your first 50 recycling points"},
    {"name": "Eco Segregator", "min_points": 150, "description": "Reached 150 points through proper waste segregation"},
    {"name": "Zero-Waste Champion", "min_points": 300, "description": "Reached 300 points keeping the city clean"},
    {"name": "Smart City Guardian", "min_points": 600, "description": "Elite municipal recycling contributor (600+ points)"},
]

DEFAULT_REWARD_RULES = {
    "pickup_completed_base": 25,
    "segregated_recyclable_bonus": 15,
    "plastic_waste_bonus": 20,
    "ewaste_bonus": 35,
    "classification_verified": 5,
    "campaign_participation": 50,
}

# Default city center (Bengaluru smart city demo coordinates; works anywhere with OpenStreetMap)
DEFAULT_CITY_CENTER = {"lat": 12.9716, "lng": 77.5946}
