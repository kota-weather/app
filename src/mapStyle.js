import mlcontour from 'maplibre-contour';
import * as maplibregl from 'maplibre-gl';
import { closeUp } from './closeup.js';
import { border, outsideMask } from './country.js';
import { COUNTRY_BOX } from './field.js';
import { DEM_URL } from './heights.js';
import { prefs } from './i18n.js';
import { townPoints } from './towns.js';
import latin from '@fontsource/commissioner/files/commissioner-latin-400-normal.woff2?url';
import latinExt from '@fontsource/commissioner/files/commissioner-latin-ext-400-normal.woff2?url';
import cyrillic from '@fontsource/commissioner/files/commissioner-cyrillic-400-normal.woff2?url';
import latinBold from '@fontsource/commissioner/files/commissioner-latin-700-normal.woff2?url';
import latinExtBold from '@fontsource/commissioner/files/commissioner-latin-ext-700-normal.woff2?url';
import cyrillicBold from '@fontsource/commissioner/files/commissioner-cyrillic-700-normal.woff2?url';

const close = closeUp(__ESRI_KEY__);

export const PALETTE = {
  paper: '#EEF1F0',
  ink: '#1F2A33',
  contour: '#A9B7BD',
  shade: '#C9D2D5',
  water: '#D5E0E4',
  built: '#D3D6D6',
  building: '#BCC2C4',
  street: '#FFFFFF',
  orange: '#E2622B',
};

// Mountains are drawn this many times taller than they are, the same at every zoom, so they never
// change while zooming. The height shown for a spot is always the real one: map.js divides this out.
export const RELIEF = 2.5;

// Soft height colours, metres to colour: green valleys, dry slopes, bare rock, snow.
// Below every dry place on Earth it is sea, coloured as water before the coastlines have loaded.
export const HEIGHT_COLOURS = [
  [-450, PALETTE.water], [-440, '#c3dcc0'], [-50, '#c3dcc0'], [150, '#cbe0bf'], [500, '#dce7c3'], [900, '#ebe8c9'], [1300, '#e9dcbf'],
  [1700, '#ddcdb8'], [2100, '#dcd6cf'], [2500, '#f3f2f0'], [3000, '#ffffff'],
];

export const corners = (b) => [[b.west, b.north], [b.east, b.north], [b.east, b.south], [b.west, b.south]];

const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const FONT = ['Noto Sans Regular'];
// The interface font also draws the map names. Noto Sans, from the map tiles, fills in for other scripts.
const faces = (latin, latinExt, cyrillic) => [
  { url: latin, 'unicode-range': ['U+0000-00FF', 'U+2000-206F', 'U+2212'] },
  { url: latinExt, 'unicode-range': ['U+0100-024F'] },
  { url: cyrillic, 'unicode-range': ['U+0400-045F'] },
];

// Contour lines at round numbers of the chosen unit. Keys are zooms: [every line, every bold line].
const CONTOURS = {
  m: { thresholds: { 8: [500, 1000], 10: [200, 1000], 11: [100, 500], 12: [50, 250], 13: [20, 100] } },
  ft: { multiplier: 1 / 0.3048, thresholds: { 8: [2000, 4000], 10: [500, 2500], 11: [250, 1000], 12: [100, 500], 13: [50, 250] } },
};
let demSource;
export const contourTiles = (unit) => [
  demSource.contourProtocolUrl({ ...CONTOURS[unit], elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours' }),
];

const TERRAIN_CREDIT = 'Terrain: <a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a>, Copernicus and others';

// Photographs are plain pixels, so a sharp screen is given twice as many: four tiles where one would do.
const pictureSize = () => (globalThis.devicePixelRatio >= 1.5 ? 128 : 256);

const SATELLITE = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg';
const LIFTED = {
  'raster-brightness-min': ['interpolate', ['linear'], ['zoom'], 1.5, 0.16, 4.5, 0],
  'raster-saturation': ['interpolate', ['linear'], ['zoom'], 1.5, -0.18, 4.5, 0],
  'raster-contrast': ['interpolate', ['linear'], ['zoom'], 1.5, -0.08, 4.5, 0],
};

export function buildStyle() {
  demSource = new mlcontour.DemSource({
    url: DEM_URL,
    encoding: 'terrarium',
    maxzoom: 12,
    worker: true,
    timeoutMs: 30000,
  });
  demSource.setupMaplibre(maplibregl);

  return {
    version: 8,
    'font-faces': {
      'Noto Sans Regular': faces(latin, latinExt, cyrillic),
      'Noto Sans Bold': faces(latinBold, latinExtBold, cyrillicBold),
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sky: {
      'sky-color': '#DDE5E8',
      'horizon-color': PALETTE.paper,
      'fog-color': PALETTE.paper,
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.6,
      'fog-ground-blend': 0.2,
      // The opening draws the globe's glow itself.
      'atmosphere-blend': 0,
    },
    sources: {
      'ice-cap': { type: 'geojson', data: { type: 'Polygon', coordinates: [[[-180, -85.05], [-90, -85.05], [0, -85.05], [90, -85.05], [180, -85.05], [180, -82], [90, -82], [0, -82], [-90, -82], [-180, -82], [-180, -85.05]]] } },
      omt: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
        attribution:
          '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      },
      'dem-hillshade': {
        type: 'raster-dem',
        tiles: [DEM_URL],
        encoding: 'terrarium',
        tileSize: 512,
        maxzoom: 12,
        attribution: TERRAIN_CREDIT,
      },
      'dem-terrain': {
        type: 'raster-dem',
        tiles: [DEM_URL],
        encoding: 'terrarium',
        tileSize: 512,
        maxzoom: 12,
        // Said here as well: in the satellite view only the relief uses the heights.
        attribution: TERRAIN_CREDIT,
      },
      // A few coarse pictures that cover the screen long before the many sharp ones have all arrived.
      'satellite-first': { type: 'raster', tiles: [SATELLITE], tileSize: 512, maxzoom: 14 },
      satellite: {
        type: 'raster',
        tiles: [SATELLITE],
        tileSize: pictureSize(),
        maxzoom: 14,
        attribution:
          '<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> by <a href="https://eox.at" target="_blank" rel="noopener">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2024), <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a>',
      },
      ...close.sources,
      'outside-mask': { type: 'geojson', data: outsideMask() },
      'country-outline': { type: 'geojson', data: border, attribution: 'Border © OpenStreetMap contributors, <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL</a>' },
      field: { type: 'image', coordinates: corners(COUNTRY_BOX) },
      towns: { type: 'geojson', data: townPoints() },
      'field-values': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        attribution:
          '<a href="https://open-meteo.com" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, median of up to ten models',
      },
      contours: {
        type: 'vector',
        tiles: contourTiles(prefs.height),
        maxzoom: 15,
      },
    },
    terrain: { source: 'dem-terrain', exaggeration: RELIEF },
    layers: [
      { id: 'paper', type: 'background', paint: { 'background-color': PALETTE.paper } },
      // From far out the photograph is very dark, so it is lifted and softened there.
      { id: 'satellite-first', type: 'raster', source: 'satellite-first', layout: { visibility: 'none' }, paint: LIFTED },
      {
        id: 'satellite',
        type: 'raster',
        source: 'satellite',
        layout: { visibility: 'none' },
        paint: LIFTED,
      },
      ...close.layers,
      {
        id: 'heights',
        type: 'color-relief',
        source: 'dem-hillshade',
        paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'], ...HEIGHT_COLOURS.flat()] },
      },
      {
        id: 'hillshade',
        type: 'hillshade',
        source: 'dem-hillshade',
        paint: {
          'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 11, 0.4],
          'hillshade-shadow-color': '#5C6F66',
          'hillshade-highlight-color': '#FFFFFF',
          'hillshade-accent-color': PALETTE.shade,
        },
      },
      // Ice is white, not the green its low coast would get. The height tiles stop short of the South Pole and the
      // map stretches their last row into a star there, so the cap is covered.
      { id: 'ice', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', 'class', 'ice'], maxzoom: 7, paint: { 'fill-color': '#F6F8F8' } },
      { id: 'ice-cap', type: 'fill', source: 'ice-cap', maxzoom: 5, paint: { 'fill-color': '#F6F8F8' } },
      // Towns: the built-up area from afar, single buildings from close by.
      {
        id: 'built',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landuse',
        filter: ['in', 'class', 'residential', 'suburb', 'quarter', 'neighbourhood', 'commercial', 'industrial', 'retail'],
        paint: { 'fill-color': PALETTE.built, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.5, 11, 0.85] },
      },
      {
        id: 'buildings',
        type: 'fill',
        source: 'omt',
        'source-layer': 'building',
        minzoom: 13,
        paint: { 'fill-color': PALETTE.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1] },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'omt',
        'source-layer': 'water',
        paint: { 'fill-color': PALETTE.water },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'omt',
        'source-layer': 'waterway',
        paint: { 'line-color': PALETTE.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 13, 2] },
      },
      {
        id: 'field',
        type: 'raster',
        source: 'field',
        paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 350 }, 'raster-fade-duration': 0 },
      },
      {
        id: 'boundary',
        type: 'line',
        source: 'omt',
        'source-layer': 'boundary',
        filter: ['all', ['==', 'admin_level', 2], ['!=', 'maritime', 1]],
        paint: { 'line-color': PALETTE.ink, 'line-opacity': 0.35, 'line-width': 1.2, 'line-dasharray': [4, 3] },
      },
      {
        id: 'streets',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        minzoom: 11,
        // The small ones only from close by, where there is room for them.
        filter: ['any', ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]], ['all', ['>=', ['zoom'], 13], ['any', ['in', ['get', 'class'], ['literal', ['minor', 'service']]], ['==', ['get', 'subclass'], 'pedestrian']]]],
        paint: {
          'line-color': PALETTE.street,
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 11, ['match', ['get', 'class'], ['secondary', 'tertiary'], 0.8, 0.3], 14, ['match', ['get', 'class'], ['secondary', 'tertiary'], 3, 1.3], 16, ['match', ['get', 'class'], ['secondary', 'tertiary'], 9, 5]],
        },
      },
      {
        id: 'roads',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        minzoom: 8,
        filter: ['in', 'class', 'motorway', 'trunk', 'primary'],
        paint: { 'line-color': PALETTE.contour, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 13, 2, 16, 10] },
      },
      {
        id: 'contour-minor',
        type: 'line',
        source: 'contours',
        'source-layer': 'contours',
        filter: ['==', ['get', 'level'], 0],
        paint: { 'line-color': PALETTE.contour, 'line-opacity': 0.7, 'line-width': 0.6 },
      },
      {
        id: 'contour-major',
        type: 'line',
        source: 'contours',
        'source-layer': 'contours',
        filter: ['==', ['get', 'level'], 1],
        paint: { 'line-color': PALETTE.contour, 'line-width': 1.1 },
      },
      {
        id: 'contour-labels',
        type: 'symbol',
        source: 'contours',
        'source-layer': 'contours',
        filter: ['==', ['get', 'level'], 1],
        layout: {
          'symbol-placement': 'line',
          'text-field': ['concat', ['to-string', ['get', 'ele']], ' m'],
          'text-font': FONT,
          'text-size': 10,
        },
        paint: { 'text-color': '#5E7078', 'text-halo-color': PALETTE.paper, 'text-halo-width': 1.5 },
      },
      {
        id: 'road-names',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'transportation_name',
        minzoom: 13,
        layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 16, 13] },
        paint: { 'text-color': '#4A5A63', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.5 },
      },
      // Covers everything drawn outside the country, but not the names, so none is cut at the border.
      { id: 'outside-mask', type: 'fill', source: 'outside-mask', paint: { 'fill-color': PALETTE.paper } },
      {
        id: 'country-outline',
        type: 'line',
        source: 'country-outline',
        paint: { 'line-color': PALETTE.ink, 'line-width': 1.6 },
      },
      {
        id: 'peaks',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'mountain_peak',
        minzoom: 9,
        layout: {
          'text-field': ['concat', NAME, '\n', ['to-string', ['get', 'ele']], ' m'],
          'text-font': FONT,
          'text-size': 11,
          'text-anchor': 'top',
          'text-offset': [0, 0.4],
          'icon-image': '',
        },
        paint: { 'text-color': PALETTE.ink, 'text-halo-color': PALETTE.paper, 'text-halo-width': 1.5 },
      },
      {
        id: 'places-small',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        minzoom: 9,
        filter: ['in', 'class', 'village', 'suburb', 'hamlet'],
        layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 11 },
        paint: { 'text-color': '#4A5A63', 'text-halo-color': PALETTE.paper, 'text-halo-width': 1.5 },
      },
      {
        id: 'places-large',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        filter: ['in', 'class', 'city', 'town'],
        layout: {
          'text-field': NAME,
          'text-font': FONT,
          'text-size': ['interpolate', ['linear'], ['zoom'], 6, 12, 11, 16],
        },
        paint: { 'text-color': PALETTE.ink, 'text-halo-color': PALETTE.paper, 'text-halo-width': 2 },
      },
      // Our own towns, for the distance at which the tiles carry only the largest cities.
      {
        id: 'towns',
        type: 'symbol',
        source: 'towns',
        minzoom: 6,
        maxzoom: 8.5,
        layout: { 'text-field': ['get', 'en'], 'text-font': FONT, 'text-size': 12, 'text-padding': 4 },
        paint: { 'text-color': PALETTE.ink, 'text-halo-color': PALETTE.paper, 'text-halo-width': 2 },
      },
      // Towns get a dot on the exact place, so the name can stand on whichever side keeps it inside the border.
      {
        id: 'field-values',
        type: 'symbol',
        source: 'field-values',
        layout: {
          'text-field': ['format', ['get', 'name'], {}, ['get', 'sub'], { 'font-scale': 0.9 }, ['get', 'text'], { 'text-font': ['literal', ['Noto Sans Bold']], 'font-scale': 1.05 }],
          'text-font': FONT, 'text-line-height': 1.15, 'text-padding': 1, 'text-radial-offset': ['get', 'off'],
          'icon-image': ['match', ['get', 'kind'], 'large', 'town', ''], 'icon-padding': 0,
          'text-size': ['match', ['get', 'kind'], 'large', 13, 11],
          'symbol-sort-key': ['get', 'rank'], 'text-anchor': ['get', 'anchor'],
        },
        paint: { 'text-color': ['match', ['get', 'kind'], 'small', '#4A5A63', PALETTE.ink], 'text-halo-color': PALETTE.paper, 'text-halo-width': 2 },
      },
    ],
  };
}
