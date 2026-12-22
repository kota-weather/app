# Macedonia Weather Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** A free installable web app (PWA) where tapping any point on a 3D terrain map of North Macedonia gives a multi-model consensus forecast with a visible confidence indicator.

**Architecture:** Vanilla JS modules bundled with Vite. Pure logic (forecast parsing, consensus, confidence, dot-strip SVG, bounds) is separate from UI (map, sheet) and unit-tested with fixtures. The browser calls Open-Meteo directly; there is no server.

**Tech Stack:** Vite, vitest, maplibre-gl, maplibre-contour, self-hosted Atkinson Hyperlegible Next, GitHub Pages.

**Spec:** docs/superpowers/specs/2026-12-21-macedonia-weather-design.md

## Global Constraints
- Free services only, no API keys. Open-Meteo attribution visible in the app (CC BY 4.0, non-commercial).
- North Macedonia bounds: lon 20.45 to 23.05, lat 40.85 to 42.40 (map is restricted to these plus a small margin).
- Default camera pitch 60 degrees, adjustable. Light theme. Sentence case, no all-caps labels.
- Palette: Paper #EEF1F0, Ink #1F2A33, Contour #A9B7BD, Shade #C9D2D5, Survey orange #E2622B (selected point and confidence marker only).
- Forecast models: ecmwf_ifs025, gfs_seamless, icon_seamless, meteofrance_seamless, gem_seamless. Consensus is the median.
- No accounts, tracking or own server. Saved spots and settings stay on the phone. A picked spot, and the phone's own location when My location is used, is sent to Open-Meteo for the forecast; searches and tapped spots go to Photon; map services see which area is viewed.
- MET Norway is out of v1 (browsers cannot send the User-Agent it requires).

## Review Focus
- A model returns null or is missing for a time step: it is skipped, the median uses the rest.
- All models fail or the network is offline: the sheet shows a plain message with a retry, never a blank or NaN.
- Tap outside North Macedonia: ignored with a short hint, no request made.
- Terrain elevation unavailable at the tap: fall back to the elevation the API returns.
- One outlier model: the median ignores it and the confidence drops.

---

### Task 1: Forecast logic
**Files:** Create `src/bounds.js`, `src/forecast.js`, `src/dots.js`; Test `tests/forecast.test.js`, `tests/dots.test.js`, `tests/bounds.test.js`
**Interfaces:**
- Produces: `inBounds(lat, lon): boolean`; `buildUrl(lat, lon, elevation?): string`; `parseForecast(json): {times: string[], daily: {...}, vars: Record<string, Record<string, (number|null)[]>>}`; `median(values): number|null`; `consensusAt(parsed, variable, index): {value: number|null, values: {model: number}[], spread: number|null, count: number}`; `confidenceLabel(variable, spread, count): 'high'|'medium'|'low'|'unknown'`; `dotStripSvg(values, median, {min, max, width}): string`.
- [ ] Tests (names): `inBounds accepts Skopje and rejects Sofia`; `buildUrl includes all five models and elevation only when given`; `median ignores nulls and handles even counts`; `consensusAt skips null models`; `outlier model lowers confidence but not the median much`; `confidenceLabel thresholds for temperature (2, 4 degrees) and wind (6, 12 km/h)`; `unknown when fewer than 2 models`; `dotStripSvg has one circle per model and a median marker`.
- [ ] Implement, run `npm test`, commit.

### Task 2: Map and sheet UI
**Files:** Create `index.html`, `src/style.css`, `src/mapStyle.js`, `src/map.js`, `src/sheet.js`, `src/main.js`
**Interfaces:**
- Consumes: Task 1 functions.
- Produces: `createMap(container, onPick: (lat, lon, elevation) => void): Map`; `createSheet(el): {setState(state), setContent(html)}` with states `peek|half|full`.
- [ ] Style: vector basemap (OpenFreeMap), hillshade and contours from terrarium DEM tiles, 3D terrain, restricted bounds, pitch 60.
- [ ] Sheet: drag handle, three snap heights, non-modal.
- [ ] Wire: tap, elevation from terrain, fetch, render peek (temperature, wind, confidence word, dot strip), half (48 h strip), full (7 days).
- [ ] Verify `npm run build` succeeds.

### Task 3: PWA and deploy
**Files:** Create `public/manifest.webmanifest`, `public/sw.js`, `public/icon.svg`, `.github/workflows/pages.yml`
- [ ] Manifest (standalone, theme color paper), service worker caching the app shell, noindex meta, workflow that builds and deploys to GitHub Pages, Vite `base: './'`.
- [ ] Run `npm run build`, check `dist/` contains manifest and sw.

### Task 4: Deliver
- [ ] Tests and build pass, zip the repo (without node_modules), report what could not be verified (live API and tiles).
