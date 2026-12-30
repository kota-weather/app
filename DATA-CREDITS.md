# Data credits

What the data in this repository and in the running app is, who made it, and under which terms. The licences of the software libraries and the font are in `licences.txt`, which every build creates.

## Files in this repository made from other people's data

- `src/border.json`: the outline of North Macedonia. Contains information from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, made available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Coordinates are rounded to four decimals. This file is offered under the same licence.
- `src/names.json`: names, positions and peak heights of places in North Macedonia. Contains information from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, made available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). This file is offered under the same licence. Taken on 26 December 2026 through the Overpass service: named cities, towns, villages, hamlets, suburbs, peaks, saddles, lakes, reservoirs, mountain huts and national parks inside the country; `scripts/names.mjs` turns the answer into this file.
- `src/cities.json`: names and positions of the world's capitals and of cities with 100,000 people or more, and of famous smaller ones. From [GeoNames](https://www.geonames.org), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), taken on 26 December 2026. Changed: only these cities, shortened positions, and names in other languages reduced to the way they sound; `scripts/cities.mjs` makes this file.
- `src/countries.json`: simplified country outlines, from [Natural Earth](https://www.naturalearthdata.com) (public domain) as packaged by `world-atlas`; `scripts/countries.mjs` makes this file.
- `src/contours.json`: contour lines of North Macedonia, worked out from the terrain tiles below.

## Terrain

Heights, shading and contour lines come from the [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) made by Mapzen. The providers ask for these credits:

- Europe: produced using Copernicus data and information funded by the European Union - EU-DEM layers.
- Worldwide: SRTM and GMTED2010, and 3DEP for the United States, courtesy of the U.S. Geological Survey.
- Worldwide: ETOPO1, U.S. National Oceanic and Atmospheric Administration.
- ArcticDEM: created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691 and 1542736.
- Australia: © Commonwealth of Australia (Geoscience Australia) 2017.
- Austria: © offene Daten Österreichs - Digitales Geländemodell (DGM) Österreich.
- Canada: contains information licensed under the Open Government Licence - Canada.
- Mexico: INEGI, Continental relief, 2016.
- New Zealand: Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved).
- Norway: © Kartverket.
- United Kingdom: © Environment Agency copyright and/or database right 2015. All rights reserved.

## Weather

- [Weather data by Open-Meteo.com](https://open-meteo.com), offered under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The winds drawn on the globe are [Open-Meteo](https://open-meteo.com)'s current 10 m wind, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- What this app changes: it takes the median of up to ten models. The temperature then leans towards the four models that together came closest to weather stations around the world. The weather layers fill in the space between 96 grid points, and temperature is adjusted to the height of the ground.
- Station measurements, for finding those models: NOAA National Centers for Environmental Information, [Global Historical Climatology Network hourly (GHCNh)](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly).
- The licence of the forecast data allows any use. The free service that delivers it is for [non-commercial use only](https://open-meteo.com/en/terms).

## Maps, places and satellite images

- Map: [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://www.openmaptiles.org/), data from [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Place names and search: [Photon](https://photon.komoot.io) over OpenStreetMap data. When it does not answer: Open-Meteo's search over [GeoNames](https://www.geonames.org) data, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Satellite: [EOxCloudless](https://cloudless.eox.at) by [EOX IT Services GmbH](https://eox.at) (Contains modified Copernicus Sentinel data 2024), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), non-commercial use only; close up, where a key is set: [Esri World Imagery](https://www.esri.com), powered by Esri (Esri, Vantor, Earthstar Geographics, and the GIS User Community).
