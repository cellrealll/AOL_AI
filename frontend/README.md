# AIR

Mobile React JS app for flood prediction in Indonesia, rebranded as AIR from the supplied flood safety app reference. Built with React, Vite, and Lucide icons.

The app always uses a phone layout: a centered 390 × 844 px phone frame on larger screens, and a full-screen view on phones. It uses a pastel blue palette, rounded white cards, and persistent Home / Map / Alert / Profile navigation.

The reference-inspired visual refresh adds a cloud mascot welcome screen, illustrated weather card, rainfall and water-depth cards, and pastel shortcuts to Forecast, Shelters, Monitor, and Report. Shared styling is in `src/pastel.css`; the reused mascot and weather artwork are served locally from `public/`.

## Run locally

Run commands from this frontend directory (`AOL_AI/frontend`); `src/` and `public/` contain the active app. `npm run dev` starts the AIR launcher from the repository root, which starts the backend first and then the frontend. Keep that terminal open while using AIR. The former nested `AOL_AI-main/` copy has been consolidated: identical files were removed, while differing files and extra assets are preserved in `../archive/reference-version/`. That archive is a reference snapshot, not a separate runnable app. Its `file-manifest.json` records the SHA-256 hash and preserved location of every file from the copy, relative to the repository root.

```sh
npm install
npm run dev
```

On Windows PowerShell with restricted script execution, use `npm.cmd install` and `npm.cmd run dev`.

## Production build

```sh
npm run build
npm run preview
```

## Features

- Current device location is the only forecast/navigation origin. Opening Home requests browser location access; **Refresh my location** obtains a new reading. Home shows the detected area/city name.
- If permission is denied, enable browser location access and retry. GPS requires localhost or HTTPS. Coordinates stay in memory and are detected again after reloading. If the area-name service fails, forecasts still use device coordinates. Legacy saved places are ignored; Home/Campus selectors and the add-location flow have been removed.

- Live weather, rainfall and river flow for the device's current location
- Flood risk now, within 3 hours and tomorrow, from the AI river-discharge model plus BMKG rainfall categories
- River flow forecast chart with local flood thresholds, plus the model's measured confidence at that location
- Seven-day forecast, and daily / weekly / monthly reports built from the last 6 weeks of data
- River gauge forecast: enter hourly water levels to get the AI model's 6-hour prediction
- Original blue pastel app styling, with iOS-inspired typography, map and destination sheet confined to the evacuation page.
- Automatic GPS-based evacuation navigation: route map, destination/address, driving distance/ETA, Indonesian/English directions and alternative destinations. Published BPBD Jakarta locations are preferred when available; explicit OSM emergency points provide fallback coverage. Opening and flood-free access remain unconfirmed. Route lines do not imply flood-safe roads.
- Experimental routing controls are removed from the main user flow. The shared research engine and old simulation components remain available to developers.
- Emergency checklist and notifications
- Profile and preferences stored in localStorage

## Data

Live data needs the backend (`../backend`). In development, the AIR launcher starts it automatically and Vite proxies `/api` to `http://127.0.0.1:8000`. Set `AIR_API_TARGET` to proxy elsewhere, or `VITE_API_URL` to call another host directly.

Evacuation destinations come from the bundled BPBD Jakarta catalog or explicit OpenStreetMap emergency-point tags; driving routes come from OSRM. Opening, capacity and flood-free access are unconfirmed, and live closures are not included. Experimental simulation controls are kept out of the navigation page. System typography is used for the iOS-inspired UI.
