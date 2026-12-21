import mlcontour from 'maplibre-contour';
import * as maplibregl from 'maplibre-gl';
import { border, outsideMask } from './country.js';

export const PALETTE = {
  paper: '#EEF1F0',
  ink: '#1F2A33',
  contour: '#A9B7BD',
  shade: '#C9D2D5',
  water: '#D5E0E4',
  orange: '#E2622B',
};

// Free elevation tiles (Mapzen terrarium encoding, hosted on AWS open data).
const DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
// Keep terrain at true scale so the elevation we read at a tap is the real elevation.
export const TERRAIN_EXAGGERATION = 1;

const NAME = ['coalesce', ['get', 'name:latin'], ['get', 'name']];
const FONT = ['Noto Sans Regular'];

export function buildStyle() {
  const demSource = new mlcontour.DemSource({
    url: DEM_URL,
    encoding: 'terrarium',
    maxzoom: 12,
    worker: false,
  });
  demSource.setupMaplibre(maplibregl);

  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sky: {
      'sky-color': '#DDE5E8',
      'horizon-color': PALETTE.paper,
      'fog-color': PALETTE.paper,
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.6,
      'fog-ground-blend': 0.2,
    },
    sources: {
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
        tileSize: 256,
        maxzoom: 12,
        attribution: 'Terrain: Mapzen, NASA SRTM, ESA',
      },
      'dem-terrain': {
        type: 'raster-dem',
        tiles: [DEM_URL],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 12,
      },
      satellite: {
        type: 'raster',
        tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg'],
        tileSize: 256,
        maxzoom: 14,
        attribution:
          '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX (modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0',
      },
      'outside-mask': { type: 'geojson', data: outsideMask() },
      'country-outline': { type: 'geojson', data: border, attribution: 'Border © OpenStreetMap contributors' },
      contours: {
        type: 'vector',
        tiles: [
          demSource.contourProtocolUrl({
            thresholds: {
              8: [500, 1000],
              10: [200, 1000],
              11: [100, 500],
              12: [50, 250],
              13: [20, 100],
            },
            elevationKey: 'ele',
            levelKey: 'level',
            contourLayer: 'contours',
          }),
        ],
        maxzoom: 15,
      },
    },
    terrain: { source: 'dem-terrain', exaggeration: TERRAIN_EXAGGERATION },
    layers: [
      { id: 'paper', type: 'background', paint: { 'background-color': PALETTE.paper } },
      { id: 'satellite', type: 'raster', source: 'satellite', layout: { visibility: 'none' } },
      {
        id: 'hillshade',
        type: 'hillshade',
        source: 'dem-hillshade',
        paint: {
          'hillshade-exaggeration': 0.45,
          'hillshade-shadow-color': '#8E9DA3',
          'hillshade-highlight-color': '#FFFFFF',
          'hillshade-accent-color': PALETTE.shade,
        },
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
        id: 'boundary',
        type: 'line',
        source: 'omt',
        'source-layer': 'boundary',
        filter: ['all', ['==', 'admin_level', 2], ['!=', 'maritime', 1]],
        paint: { 'line-color': PALETTE.ink, 'line-opacity': 0.35, 'line-width': 1.2, 'line-dasharray': [4, 3] },
      },
      {
        id: 'roads',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        minzoom: 8,
        filter: ['in', 'class', 'motorway', 'trunk', 'primary'],
        paint: { 'line-color': PALETTE.contour, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 13, 2] },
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
      // Last, so it also covers names and lines outside the country.
      { id: 'outside-mask', type: 'fill', source: 'outside-mask', paint: { 'fill-color': PALETTE.paper } },
      {
        id: 'country-outline',
        type: 'line',
        source: 'country-outline',
        paint: { 'line-color': PALETTE.ink, 'line-width': 1.6 },
      },
    ],
  };
}
