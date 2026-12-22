# Macedonia weather

A free, installable web app. Tap any point on a tilted 3D terrain map of North Macedonia and get a forecast for that exact spot and elevation. Ten weather models are combined: the app shows the median and how many models agree.

## Run it

```
npm install
npm run dev      # local preview
npm test         # unit tests
npm run build    # production build in dist/
```

## Data and credits

- Forecasts: [Open-Meteo](https://open-meteo.com) (CC BY 4.0, non-commercial use). Models: ECMWF, ECMWF AI, GFS, GFS AI, ICON, Météo-France, UK Met Office, GEM, JMA, CMA.
- Map data: OpenStreetMap contributors via OpenFreeMap. Elevation: Mapzen terrain tiles (NASA SRTM, ESA and others).
- Satellite view: [Sentinel-2 cloudless](https://s2maps.eu) by EOX (modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0, non-commercial use.
- Country outline: OpenStreetMap contributors (ODbL).
- Place search: [Photon](https://photon.komoot.io) over OpenStreetMap data. What you type in the search box is sent to it.
- Warnings are worked out from the models. They are not official warnings.
- The spot you tap is sent to Open-Meteo to get its forecast and to Photon to find its name. The app has no server and keeps saved spots only on your device.
- A planning aid, not a safety tool. Mountain weather can change fast.

## Guardrails against leaking private information

- `npm run check:secrets` scans every tracked file for keys, tokens, passwords, email addresses and local file paths. It also checks a private word list in `.guardrails.local` (ignored by git, never published).
- `npm run setup-hooks` turns on a pre-commit hook that runs the same scan on staged files and blocks the commit if anything is found.
- The publish workflow runs the scan before building, so a leak stops the deploy.
- `.gitignore` excludes `.env` files, keys, certificates and `.guardrails.local`.
- The workflow gets read-only repository access; only the deploy step can publish to Pages.

## Before making the repository public

1. Run `npm run check:secrets` and `npm audit`.
2. Check the history too: `git log -p --all` and search for anything personal.
3. Make sure commits use a GitHub no-reply email, and turn on "Keep my email addresses private" in GitHub settings.
4. After going public, turn on secret scanning and push protection (Settings, Code security).
