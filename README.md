# EcoTrack — Smart Waste Management and Collection System

A full-stack, mobile-first Progressive Web App (PWA) smart city waste management platform connecting **Citizens**, **Collection Workers**, and **Municipal Administrators**.

---

## Key Features

### 1. Role-Based Portals & Authentication
- **Citizen Portal**: Registration, login, profile & saved addresses, dashboard summary, pickup scheduling, pickup cancellation, live vehicle tracking, AI waste classification, missed pickup complaints, recycling rewards & leaderboard, and notifications.
- **Collection Worker Portal**: Mobile-first shift dashboard, assigned pickup queue, external Maps navigation link, real-time pickup status updates (`Worker On The Way`, `Collected`, `Completed`, `Missed`) with proof photo & notes, live browser Geolocation GPS sharing + clearly labelled demo simulation mode, and vehicle issue reporting.
- **Municipal Admin Portal**: 9 executive KPI cards, 6 Recharts analytics visualizations (daily, weekly, monthly, category distribution, completed vs pending, area-wise), citizen account management, worker creation & assignment, fleet vehicle management, interactive map-based route builder, pickup dispatch & approval, complaint resolution, CSV report exports, and configurable reward rules.

### 2. Progressive Web App (PWA)
- Responsive layout tested for `360px`, `390px`, `768px`, `1024px`, and `1440px` viewports.
- Includes `manifest.webmanifest`, service worker (`public/sw.js`), app icons (`192x192`, `512x512`, SVG), and `offline.html` fallback.
- Installable via **Add to Home Screen** / **Install App** on Android, iOS Safari, and Desktop Chrome/Edge.

### 3. Modular AI Waste Classification
- Located at `backend/app/services/waste_classifier.py`.
- Supports connecting a trained `scikit-learn` (`.joblib`) image model (`WASTE_MODEL_MODE=sklearn`, `WASTE_MODEL_PATH=/path/to/model.joblib`).
- When no trained model is configured (`WASTE_MODEL_MODE=demo`), runs a **clearly labelled deterministic demonstration fallback** and never presents random outputs as genuine ML predictions.
- Citizens can submit category corrections (`PUT /api/classification/{id}/correct`) for model improvement datasets.

### 4. MongoDB & Optional Dev Fallback
- Uses **Motor** (`AsyncIOMotorClient`) supporting both local MongoDB and **MongoDB Atlas** (`mongodb+srv://...`).
- Includes all 11+ collections (`users`, `addresses`, `pickups`, `workers`, `vehicles`, `routes`, `complaints`, `waste_classifications`, `notifications`, `rewards`, `reward_rules`, `collection_history`) with ObjectId relationships, timestamps, unique email/registration/pickup-code indexes, and atomic idempotent reward grants.
- For local testing without a running `mongod` instance, `ALLOW_MOCK_DB_FALLBACK=true` activates a persistent `mongomock-motor` local store (`local_db_snapshot.json`). Set `ALLOW_MOCK_DB_FALLBACK=false` in production.

---

## Development Demo Login Accounts

Seeded automatically on startup in `development` mode (or via `python seed_db.py`):

| Role | Email | Development Password |
| :--- | :--- | :--- |
| **Municipal Admin** | `admin@smartwaste.com` | `DemoPass@123` |
| **Collection Worker** | `worker@smartwaste.com` | `DemoPass@123` |
| **Citizen** | `citizen@smartwaste.com` | `DemoPass@123` |

> **Security Note**: These credentials are for local development/testing only. Change `JWT_SECRET_KEY`, set `ENVIRONMENT=production`, and create real administrative credentials before deploying.

---

## Folder Structure

```text
Smart Waste Management and Collection System/
├── backend/
│   ├── app/
│   │   ├── config/         # Settings & MongoDB/Motor connection + indexes
│   │   ├── middleware/     # JWT verification & role-based access control
│   │   ├── models/         # Domain constants & enumerations
│   │   ├── routes/         # FastAPI REST endpoints
│   │   ├── schemas/        # Pydantic v2 request/response validation
│   │   ├── services/       # AI classifier, notifications, rewards, seed
│   │   ├── utils/          # bcrypt hashing, JWT, upload validation
│   │   └── main.py         # FastAPI application entrypoint
│   ├── tests/              # Pytest async API & security test suite
│   ├── main.py             # Uvicorn launcher
│   ├── seed_db.py          # Standalone database seeder
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── public/             # PWA manifest, service worker, icons, offline.html
│   ├── src/
│   │   ├── components/     # LeafletMap, ImageUploadField, StatCard, StatusBadge
│   │   ├── context/        # AuthContext (JWT session & role state)
│   │   ├── hooks/          # usePwaInstall
│   │   ├── layouts/        # Responsive Desktop Sidebar + Mobile Bottom Nav
│   │   ├── pages/          # Citizen, Worker, Admin, and Public pages
│   │   ├── services/       # Axios API client
│   │   └── styles/         # Tailwind CSS + Leaflet styles
│   ├── package.json
│   └── .env.example
└── README.md
```

---

## Setup & Run Instructions (Windows PowerShell)

### 1. MongoDB Setup (Optional for Demo, Required for Production)
- **Local MongoDB**: Install MongoDB Community Server and ensure the service is listening on `mongodb://localhost:27017`.
- **MongoDB Atlas**: Create a free M0 cluster and paste your connection string into `backend/.env` as `MONGODB_URI=mongodb+srv://...`.

### 2. Backend Setup
```powershell
cd backend
python -m pip install -r requirements.txt
Copy-Item .env.example .env -Force
python seed_db.py
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- Backend API: `http://localhost:8000`
- Swagger API Docs: `http://localhost:8000/docs`

### 3. Frontend Setup
Open a new PowerShell window:
```powershell
cd frontend
npm install
Copy-Item .env.example .env -Force
npm run dev
```
- Frontend App: `http://localhost:5173`

### 4. Run Automated Backend Tests
```powershell
python -m pytest backend/tests -v
```

### 5. Build Frontend Production Bundle
```powershell
npm --prefix frontend run build
```
