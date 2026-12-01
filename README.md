# WattWise – Smart Electricity Bill & Slab Simulator
Understand Your Electricity. Control Your Expenses.

Frontend-only SPA (HTML, CSS, vanilla JS, SVG). Built for the CodesClash Frontend Development Competition.

## Run
Serve over HTTP (data is loaded from JSON): `python -m http.server` then open http://localhost:8000. Deploys as-is to GitHub Pages.

## Features
Calculator with household profiles and appliance CRUD, progressive slab billing, bill breakdown with slab bar, what-if simulator with saved scenarios, tips, ranking, simulated monthly chart, smart recommendations, season presets, share link (URL hash), light/dark theme, LocalStorage.

## Data
All tariffs in `data/tariffs.json` are **MOCK / DEMO** values, not official rates. Edit the JSON to change them.

## Structure
`index.html`, `css/style.css`, `js/tariff-engine.js` (billing), `js/app.js` (UI/state), `data/*.json`.

## Notes
Slab limits are per 30 days and scale with billing days. Duty applies to (energy + fixed + other). Monthly chart uses simulated seasonal factors.
