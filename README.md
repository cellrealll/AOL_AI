# AIR

Flood prediction app for Indonesia, organized into three parts:

```text
frontend/   React + Vite app, styles, and public assets
backend/    FastAPI service that runs the AI models on live data
            (models/: trained XGBoost / Random Forest files, air_routing/: evacuation engine)
AI/         Road-network research data (not used at runtime)
archive/    Preserved differences from the former nested project copy
```

The app shows live weather, river flow and flood risk for your current device location. Risk comes from the XGBoost river-discharge model in `backend/models/`, which runs on live Open-Meteo weather and GloFAS river data. See [backend/README.md](backend/README.md) for how the models are used, their measured accuracy and their limitations.

## Run the app

After installing the dependencies below, start both services from the repository root with:

```sh
node dev.mjs
```

Open http://localhost:5174. The launcher waits for the backend before starting the frontend, reuses an existing AIR backend, and stops services it started when you press Ctrl+C. If port 5174 is already occupied, stop the previous frontend first.

The map page automatically finds nearby evacuation destinations from the device location and displays driving directions. It uses 120 published BPBD Jakarta flood evacuation locations, with explicit emergency meeting points from OpenStreetMap as a fallback outside catalog coverage. The backend checks up to 25 nearby places against the travel mode's distance and time limits and recommends only shelters with verified evidence; users can still choose another destination themselves. Restart an already-running backend after updating the code.

Published destinations are not a guarantee of present safety: opening, available capacity, flooding and accessible entrances are unknown. Road directions do not avoid live flooding or closures. The `air_routing` research engine and demo API remain available for development; experimental controls are not part of the user-facing navigation page.

For presentations, demo mode adds two simulated shelters labelled "(Demo)" near the user. It is off by default. In PowerShell (stop any running backend first):

```powershell
$env:AIR_DEMO_SHELTERS = "1"; node dev.mjs
```

To install dependencies or run the services separately:

1. Backend (from `backend/`, Windows PowerShell):

   ```powershell
   python -m venv .venv
   .venv\Scripts\python -m pip install -r requirements.txt
   .venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
   ```

2. Frontend (from `frontend/`, in a second terminal):

   ```sh
   npm install
   npm run dev
   ```

   Vite forwards `/api` requests to the backend on port 8000.

Or serve everything from the backend: run `npm run build` in `frontend/`, start the backend, and open http://127.0.0.1:8000.

On Windows PowerShell with restricted script execution, use `npm.cmd` instead of `npm`.

## Google and Apple sign-in

Provider login verifies Google or Apple ID tokens on the backend. Set the provider values before starting `node dev.mjs` (see `backend/.env.example`). Google needs an OAuth web client ID with `http://localhost:5174` registered as an authorized JavaScript origin. Apple needs a Sign in with Apple Services ID and a registered HTTPS domain and return URL; Apple does not accept `localhost` as the web return URL. Restart the backend after setting these values. Until configured, the provider buttons explain which setting is missing.

See [frontend/README.md](frontend/README.md) for app features. The archive is a reference snapshot, not another runnable app.

<!-- Maintained by the AOL AI project team. -->
