// The sharp satellite picture for when the map is close. It needs a free key from Esri, which the build puts in
// (ESRI_KEY, see vite.config.js). Without a key, and wherever or whenever Esri sends nothing, the wide picture below it stays.
export const CLOSE_FROM = 11;

// What Esri's keys look like. Anything else, such as another service's key pasted by mistake, must never reach the
// published app, where everyone could read it.
export const esriKey = (text) => (/^AAP[TK][\w.-]{40,}$/.test(text?.trim() ?? '') ? text.trim() : '');

export function closeUp(key) {
  if (!esriKey(key)) return { sources: {}, layers: [] };
  return {
    sources: {
      closeup: {
        type: 'raster',
        // Where there is no photo, "blankTile=false" gives nothing instead of a grey tile that says so.
        tiles: [`https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false&token=${key}`],
        tileSize: globalThis.devicePixelRatio >= 1.5 ? 128 : 256,
        maxzoom: 17,
        attribution: 'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a>. Sources: Esri, Vantor, Earthstar Geographics, and the GIS User Community',
      },
    },
    layers: [{
      id: 'closeup',
      type: 'raster',
      source: 'closeup',
      minzoom: CLOSE_FROM,
      layout: { visibility: 'none' },
      paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], CLOSE_FROM, 0, CLOSE_FROM + 1, 1] },
    }],
  };
}
