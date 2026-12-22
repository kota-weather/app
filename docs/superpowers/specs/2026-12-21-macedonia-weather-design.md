# Macedonia Weather App: Design (v1)

## Intent
The owner wants a personal mobile app that gives a trustworthy forecast for any point in North Macedonia, including bare ridges and tiny villages that weather sites don't list. Existing apps give wrong or missing data for such places, and checking 3+ of them by hand is tiring. The app should combine independent sources, show the most likely outcome, and show how sure it is.

## Goals
- Tap any point on a map of North Macedonia and get temperature, wind, precipitation and cloud for that exact coordinate and elevation.
- Combine several independent forecast models into a consensus plus a confidence indicator (how much the models disagree).
- Tilted 3D terrain view (default about 60 degrees from vertical, adjustable) with zoom and tap-to-pick, drawn as a clean "whiteboard" style map with numbers, not satellite imagery.
- Installable on an Android phone as an app (PWA first), free to run, no accounts.

## Non-goals (v1)
- Scraping weather sites or apps.
- Station measurements and forecast-vs-reality accuracy learning (this is stage 2).
- Anything outside North Macedonia, other data types (prices, news), monetization, notifications.

## Anti-goals
- A single confident number that hides model disagreement.
- Breaking data providers' terms (see constraints).
- Presenting the app as safe for life-or-death mountain decisions.

## Constraints
- Free only: no paid APIs, no paid hosting.
- Data: Open-Meteo free tier is non-commercial and needs attribution (CC BY 4.0). MET Norway needs a proper User-Agent and credit. Credit shown in the app.
- Privacy: no own server, accounts or tracking. Saved spots and settings stay on the phone. A picked spot, and the phone's own location when My location is used, is sent to Open-Meteo for the forecast; searches and tapped spots go to Photon; map services see which area is viewed. The app says so in its settings.
- Hosted on GitHub Pages (public link, noindex tag). Anyone with the link can open it; it contains no secrets.
- The code must stay simple and easy for AI tools to maintain.

## Approaches considered
1. Models only (chosen for v1): direct multi-model forecasts at exact coordinates. Free, legal, works anywhere. Cannot say which model is right, only how sure to be.
2. Models plus scraped sites (rejected): mostly repeats the same underlying models, fragile, terms-of-use risk.
3. Models plus station measurements and accuracy logging (stage 2): the way to learn which model fits which area. Built after v1.

## Decisions
- Platform: PWA first (GitHub Pages), wrapped into an APK later via Capacitor and GitHub Actions.
- Map and 3D: MapLibre GL JS with free open elevation tiles for 3D terrain. Style: plain light background, hillshade, and elevation numbers, with labels from open map data.
- Tapped point: elevation is read from the terrain data and sent as the elevation parameter for the forecast.
- Forecast: several Open-Meteo models for the point plus MET Norway. Consensus = median across models; confidence = spread (small / medium / large disagreement), shown in words and a simple bar.
- Map is limited to North Macedonia's bounds.
- UI language: English (my call).

## Calls I made (change any)
- English UI and 60-degree default tilt.
- Median, not average, for the consensus (resists one outlier model).
- Time horizon: hourly for the next 48 hours plus a 7-day daily summary, since the use case is both "now at the summit" and "which day this week".
- Elevation tile source is untested; the builder verifies it works without a key and picks a fallback if not.

## Visual direction (added after design research)
Principle: it should look like a survey map, not a dashboard. One memorable element (the model dot strip); everything else quiet.
- Palette: Paper #EEF1F0 (map ground), Ink #1F2A33 (text, numbers), Contour #A9B7BD (contour lines, dividers), Shade #C9D2D5 (hillshade), Survey orange #E2622B (the selected point and the confidence marker only).
- Type: one family, Commissioner (free, SIL Open Font License, full Macedonian alphabet), self-hosted for the interface and the map names. It replaced Atkinson Hyperlegible Next on 2026-12-22 after a comparison in the running app. Large tabular numerals for temperature and wind. Sentence case, no all-caps labels.
- Map: light background, soft hillshade, thin contour lines with elevation numbers, 3D terrain with default 60 degree tilt, restrained labels (peaks, villages, rivers). No satellite. No decorative gradients or glass effects.
- Layout: map fills the screen. A non-modal bottom sheet (the Google Maps pattern) with three heights: peek (temperature, wind, confidence in words), half (next 48 hours), full (7 days and model details). Pan the map with the sheet open.
- Uncertainty: each model's value is one dot on a horizontal strip, with the median marked. Tight dots mean high confidence, scattered dots mean low. A short word label sits beside it ("models agree" / "models disagree"). Dot strips are easier to read than ranges or percentages.
- Motion: only in response to touch (sheet drag, tilt, zoom). No entrance animations.
- Light theme first; dark theme later if wanted.

## Left to the builder
- Final spacing, icon set, and wording of labels.
- Exact confidence thresholds (tuned by looking at real disagreement values).
- Offline caching details.
