# Kota

A free, installable web app. Tap any point on Earth on a tilted 3D terrain map and get a forecast for that exact spot and elevation. Ten weather models are combined: the app shows the median and how many models agree. The temperature also leans towards the four models that together came closest to weather stations around the world.

## Run it

```
npm install
npm run dev      # local preview
npm test         # unit tests
npm run build    # production build in dist/
```

## Forecast scores

Once a day `scripts/score.mjs` compares each model's day-ahead temperature with what eight weather stations in and around North Macedonia measured (NOAA GHCNh, a few days behind). The results are on the branch [`scores`](https://github.com/kota-weather/app/tree/scores).

After that `scripts/learn.mjs` compares the ten models with some seven hundred weather stations, one for every square of five degrees that has one, and works out for each day which four models together would have brought the temperature closest. The four that helped most over the past year go to `trust.json` on the same branch, and `world.json` keeps the days. Everywhere in the world the app moves its temperature halfway from the median of all models to the median of those four, for the first three days. In a test on 2026 (about 410 stations and seasons, each season judged only by what the other three had taught) the average error a day ahead fell from 1.32° to 1.28° in spring, 1.41° to 1.35° in summer, 1.37° to 1.32° in autumn and 1.47° to 1.40° in early winter. In Asia it changed little, and the open sea has no stations to test it with. Separate lists for each region, and a correction by the nearest station's usual error, were tried and did not help. `live.json` keeps, for each day since 27 December 2026, the average error without and with the learning, judged by the list that was public the day before. The website draws those days.

## Data and credits

The full credits and licences are in [DATA-CREDITS.md](DATA-CREDITS.md). In short:

- Forecasts: [Open-Meteo](https://open-meteo.com) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Their free service, which this app uses, is for non-commercial use only. Models: ECMWF, ECMWF AI, GFS, GFS AI, ICON, Météo-France, UK Met Office, GEM, JMA, CMA.
- Map data: OpenStreetMap contributors via OpenFreeMap. Elevation: Mapzen terrain tiles, for Europe produced using Copernicus data and information funded by the European Union (EU-DEM), and [other sources](DATA-CREDITS.md#terrain).
- Satellite view: [EOxCloudless](https://cloudless.eox.at) by [EOX IT Services GmbH](https://eox.at) (Contains modified Copernicus Sentinel data 2024), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), non-commercial use; close up, where a key is set: [Esri World Imagery](https://www.esri.com), powered by Esri (Esri, Vantor, Earthstar Geographics, and the GIS User Community). The free key goes into `.env.local` as `ESRI_KEY=…`, and for the published app into the repository secret `ESRI_KEY`.
- Country outline: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- Place search: names in North Macedonia come with the app (© OpenStreetMap contributors, ODbL 1.0) and work offline. For everything else, what you type is sent to [Photon](https://photon.komoot.io), which searches OpenStreetMap data, and, when needed, to Open-Meteo's search over [GeoNames](https://www.geonames.org) data.
- Warnings are worked out from the models. They are not official warnings.
- Privacy: the app has no server, accounts or ads. Visits and installs are counted with [GoatCounter](https://www.goatcounter.com), without cookies and never with a location; browsers that ask not to be tracked are not counted. A note on your device keeps an install from being counted twice. Saved spots, settings and the last view stay on your device. “Report a problem” opens a [Tally](https://tally.so) form, which receives only what you write and attach there, and your IP address. The spot you pick, or your own location when you use My location, is sent to Open-Meteo for its forecast, also when the app reopens it. Open-Meteo may keep coordinates in its logs for [up to 90 days](https://open-meteo.com/en/terms). A spot tapped outside North Macedonia is also sent to Photon to find its name. The map services see which area you look at, and every service sees your IP address.
- A planning aid, not a safety tool. Mountain weather can change fast.

## Guardrails against leaking private information

- `npm run check:secrets` scans every tracked text file, the lockfile included, for keys, tokens, passwords, logins inside web addresses, email addresses and local file paths. Images and fonts are not read. It also checks a private word list in `.guardrails.local` (ignored by git, never published).
- `npm run setup-hooks` turns on a pre-commit hook that runs the same scan on staged files and blocks the commit if anything is found.
- The publish workflow runs the scan before building, so a leak stops the deploy.
- `.gitignore` excludes `.env` files, keys, certificates and `.guardrails.local`.
- The workflow gets read-only repository access; only the deploy step can publish to Pages.

## Publishing

The app is live at https://kota-weather.github.io/app/. Every push to `main` runs the scan, the tests and the build, and then updates the live app.

Before a push, run `npm test`, `npm run build` and `npm run check:secrets`. Commits use a GitHub no-reply email.
