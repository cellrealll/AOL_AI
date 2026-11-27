# AIR

Mobile React JS prototype based on the supplied flood safety app reference, rebranded as AIR. Built with React, Vite, and Lucide icons.

The app always uses a phone layout: a centered 390 × 844 px phone frame on larger screens, and a full-screen view on phones. It uses a pastel blue palette, rounded white cards, and persistent Home / Map / Alert / Profile navigation.

## Run locally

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

- Responsive overview with weather, flood risk, water levels, and forecast chart
- Seven-day forecast and daily detail dialogs
- Illustrated shelter map, route toggle, and simulated rain radar
- Home monitor and indoor status
- Flood reports with daily, weekly, and monthly views
- Interactive emergency checklist and notifications
- Profile, preferences, location selection, and location creation saved in localStorage

All weather, water levels, shelter capacities, routes, alerts, and camera views use sample data. This prototype has no live weather, mapping, camera, or IoT connection. External Google Fonts are optional; system font fallbacks are provided.
