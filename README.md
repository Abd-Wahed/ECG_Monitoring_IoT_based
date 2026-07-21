# Smart ECG Monitoring System

A full-stack ECG monitoring dashboard :

- **client/** — React (Vite) + Tailwind CSS + Firebase Authentication + React Router
- **server/** — Express + Socket.IO + MongoDB Atlas
- **ai-service/** — FastAPI stub (mock predictions until you plug in your trained model)
- **hardware/** — left empty on purpose, for your ESP32 + AD8232 code

This README is written as a step-by-step checklist. Follow it top to bottom.

---

## 0. Prerequisites

- Node.js 18+ and npm installed (`node -v`, `npm -v`)
- Python 3.10+ installed (`python3 --version`) — only needed for the AI stub
- A free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) account
- A free [Firebase](https://console.firebase.google.com/) account

---

## 1. Unzip and check the project structure

After unzipping, you should have exactly this layout:

```
smart-ecg-workspace/
├── client/
│   ├── src/
│   │   ├── App.jsx                  <- all page routes are defined here
│   │   ├── main.jsx
│   │   ├── firebase.js              <- Firebase init
│   │   ├── context/
│   │   │   └── AuthContext.jsx      <- Firebase auth state (login/signup/logout)
│   │   ├── components/
│   │   │   ├── ProtectedRoute.jsx   <- redirects to /login if not signed in
│   │   │   ├── Sidebar.jsx
│   │   │   ├── StatCard.jsx
│   │   │   ├── LiveGraph.jsx
│   │   │   ├── RecentReports.jsx
│   │   │   ├── AlertPanel.jsx
│   │   │   └── AlertBanner.jsx
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── Signup.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── LiveEcgPage.jsx
│   │   │   ├── ReportsPage.jsx
│   │   │   ├── PatientHistory.jsx
│   │   │   └── SettingsPage.jsx
│   │   └── services/
│   │       ├── api.js
│   │       └── socket.js
│   ├── package.json
│   └── .env.example
├── server/
│   └── ... (Express + Socket.IO + MongoDB)
├── ai-service/
│   └── ... (FastAPI stub)
└── hardware/
    └── README.md
```

If any file above is missing after you unzip, the zip extracted incorrectly —
re-download and unzip again (right-click → "Extract All", not just opening it).

---

## 2. Set up MongoDB Atlas (2 minutes)

1. Log into Atlas → create a free (M0) cluster if you don't have one.
2. Database Access → add a database user (username + password).
3. Network Access → add IP address → "Allow access from anywhere" (`0.0.0.0/0`) for development.
4. Clusters → Connect → "Drivers" → copy the connection string, it looks like:
   `mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/`

Keep this string, you'll paste it into `server/.env` in step 4.

---

## 3. Set up Firebase Authentication (3 minutes)

1. Go to the [Firebase Console](https://console.firebase.google.com/) → **Add project** → give it any name.
2. In the left menu: **Build → Authentication → Get started**.
3. Under **Sign-in method**, click **Email/Password** → enable it → Save.
4. Click the gear icon → **Project settings** → scroll to **Your apps** → click the `</>` (Web) icon → register an app (any nickname).
5. Firebase will show a `firebaseConfig` object like this:

   ```js
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     storageBucket: "your-project.appspot.com",
     messagingSenderId: "123456789",
     appId: "1:123456789:web:abc123"
   };
   ```

   Keep this open, you'll paste these values into `client/.env` in step 5.

---

## 4. Run the server (Express + Socket.IO + MongoDB)

```bash
cd smart-ecg-workspace/server
npm install
cp .env.example .env
```

Open `server/.env` and paste your MongoDB connection string from step 2 into `MONGO_URI`. It should look like:

```
MONGO_URI=mongodb+srv://myuser:[email protected]/smart_ecg?retryWrites=true&w=majority
```

Then start it::

```bash
npm run dev
```

You should see:
```
[db] MongoDB Atlas connected
[server] Smart ECG backend running on port 5000
```

**Optional — fake live data without hardware.** Open a second terminal:

```bash
cd smart-ecg-workspace/server
node simulate-device.js
```

---

## 5. Run the client (React + Vite + Tailwind + Firebase)

Open a new terminal:

```bash
cd smart-ecg-workspace/client
npm install
cp .env.example .env
```

Open `client/.env` and fill in **all** the Firebase values from step 3, plus the server URL:

```
VITE_SERVER_URL=http://localhost:5000

VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123456789:web:abc123
```

Then start it:

```bash
npm run dev
```

Open **http://localhost:5173** in your browser. You'll be redirected to `/login`
because `App.jsx` wraps every dashboard route in `<ProtectedRoute>`.
Click **"Create one"** to sign up, then you'll land on the Dashboard.

---

## 6. (Optional) Run the AI microservice stub

```bash
cd smart-ecg-workspace/ai-service
python3 -m venv venv
source venv/bin/activate        # on Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

This returns mock predictions today — see `ai-service/main.py` for the exact
spot to plug in your trained model later.

---

## How routing + auth actually work (so nothing feels hidden)

- `client/src/context/AuthContext.jsx` wraps the whole app in `App.jsx`. It
  listens to Firebase's `onAuthStateChanged` and exposes `user`, `login`,
  `signup`, `logout` via the `useAuth()` hook.
- `client/src/components/ProtectedRoute.jsx` checks `useAuth().user` — if
  there's no signed-in user, it redirects to `/login`.
- `client/src/App.jsx` defines every route with `react-router-dom`'s
  `<BrowserRouter>` / `<Routes>` / `<Route>`:
  - `/login`, `/signup` — public, no sidebar
  - `/`, `/live`, `/reports`, `/history`, `/settings` — wrapped in
    `<ProtectedRoute>` + the shared `<Sidebar>` layout

If you ever add a new page, add it to this list in `App.jsx` the same way.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Blank page / console error about Firebase | Double-check every `VITE_FIREBASE_*` value in `client/.env`, then restart `npm run dev` (Vite only reads `.env` on startup) |
| Stuck on `/login` after signing up | Check the browser console — usually a Firebase config typo |
| "MongoDB Atlas connected" never prints | Check `MONGO_URI` in `server/.env` and that your Atlas IP allowlist includes your IP (or `0.0.0.0/0`) |
| Live ECG graph says "Waiting for sensor data" forever | Run `node simulate-device.js` in `server/`, or connect your real ESP32 |
| `npm install` fails | Make sure you're inside `client/` or `server/` (not the root folder) when running it |

---

## What's already built

- Firebase email/password auth: `/login`, `/signup`, protected routes, profile name editing, logout
- Dashboard, Live ECG, Reports, History, Settings — all fully wired, light "medical app" theme
- Sidebar navigation with active-state highlighting and signed-in user card
- Live ECG waveform chart streamed over Socket.IO
- Heart Rate / Status / Signal Quality / Battery stat cards
- ECG Recording screen: big BPM readout, start/stop session timer, saves the session as a Report on stop
- Reports page: weekly summary card (heart-rate variability estimate, stress level) + full reports table
- History page: full log of stored ECG buckets
- Settings page: profile editing, alert-threshold inputs (min/max BPM), logout
- Recent Reports table + Alert Panel, both backed by MongoDB
- Real-time alert banner (lead-off, poor signal, high/low BPM, AI anomaly)
- REST endpoints: `/api/ecg/latest`, `/api/ecg/reports` (GET + POST), `/api/ecg/alerts`, `/api/ecg/history`
- `aiService.js` calls your FastAPI service per ECG window and stores the result

The Heart Rate Variability number on the Reports page is a simple statistical
estimate computed from your own recent readings (standard deviation of avg
BPM) — not a medical HRV measurement — just so that card has real data to
show before your AI model exists.

## What you'll add

- `hardware/esp32_ecg_transmitter.ino` — see `hardware/README.md` for the
  exact socket event contract it needs to emit
- The trained model in `ai-service/model/` and real inference logic in
  `run_inference()`
