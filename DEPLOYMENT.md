# EcoTrack — Cloud Deployment & Android APK Guide

This guide explains how to deploy **EcoTrack Smart Waste Management and Collection System** to public cloud infrastructure so Citizens (Android mobile data), Workers (separate Wi-Fi), and Admins (laptop) communicate through one shared HTTPS backend and one central MongoDB Atlas database.

---

## 1. MongoDB Atlas Setup (Central Database)

1. Sign in to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) and create a free **M0** cluster.
2. Under **Database Access**, create a database user with **Read and write to any database** permissions.
3. Under **Network Access**, add `0.0.0.0/0` (Allow Access from Anywhere) so Render can connect.
4. Click **Connect -> Drivers** and copy the connection string:
   `mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`

---

## 2. Backend Deployment on Render (FastAPI + Docker)

1. Push this repository to GitHub.
2. In [Render](https://render.com), click **New + -> Blueprint** (uses `render.yaml`) or **New + -> Web Service** pointing to `backend/` with **Docker**.
3. Set the required Environment Variables in Render:
   - `ENVIRONMENT=production`
   - `ALLOW_MOCK_DB_FALLBACK=false`
   - `MONGODB_URI=<your MongoDB Atlas URI>`
   - `MONGODB_DB_NAME=smart_waste_db`
   - `JWT_SECRET_KEY=<strong random 32+ char secret>`
   - `CORS_ORIGINS=https://your-frontend.vercel.app`
4. After deploy, note your public HTTPS backend URL, e.g.:
   `https://ecotrack-smart-waste-api.onrender.com`
5. Seed initial demo data once (optional, from Render Shell):
   `python seed_db.py`

---

## 3. Frontend Deployment on Vercel (React + Vite PWA)

1. In [Vercel](https://vercel.com), import your GitHub repository and set **Root Directory** to `frontend`.
2. Add Environment Variable:
   - `VITE_API_BASE_URL=https://ecotrack-smart-waste-api.onrender.com/api`
3. Deploy. Vercel automatically uses `frontend/vercel.json` for React Router SPA rewrites.
4. Copy your Vercel URL (e.g. `https://ecotrack-smart-waste.vercel.app`) and add it to `CORS_ORIGINS` in Render.

---

## 4. Android APK Generation (Expo EAS Build)

1. Install Expo & EAS CLI:
   ```powershell
   cd mobile
   npm install
   npm install -g eas-cli
   eas login
   ```
2. Update `EXPO_PUBLIC_API_URL` in `mobile/eas.json` (and `mobile/.env`) to your live Render URL:
   `https://ecotrack-smart-waste-api.onrender.com/api`
3. Link your EAS project:
   ```powershell
   eas build:configure
   ```
4. Generate the installable Android APK (`preview` or `production` profile):
   ```powershell
   eas build -p android --profile preview
   ```
5. Download the `.apk` from the EAS build link on your Android phones and install it.

---

## 5. Notifications (Expo Push & Optional Firebase)

- **Android Mobile App**: Uses `expo-notifications` + `ExponentPushToken` automatically stored on login via `PUT /api/users/profile` (`expo_push_token`). The backend dispatches push notifications via Expo's Push API (`https://exp.host/--/api/v2/push/send`) and always stores in-app notifications as a fallback.
- **Optional Firebase Cloud Messaging (FCM)**: Set `FIREBASE_CREDENTIALS_PATH` in Render to your Firebase service account JSON path if you also want direct FCM dispatch.
