// Towns to name while the whole country is in view, where the map tiles themselves only carry the
// two or three largest cities. Those near the border keep their name on the inner side.
export const TOWNS = [
  ['Skopje', 'Скопје', 41.996, 21.431], ['Bitola', 'Битола', 41.031, 21.334], ['Veles', 'Велес', 41.715, 21.775],
  ['Tetovo', 'Тетово', 42.01, 20.971], ['Kumanovo', 'Куманово', 42.132, 21.714], ['Ohrid', 'Охрид', 41.117, 20.802],
  ['Strumica', 'Струмица', 41.438, 22.643], ['Shtip', 'Штип', 41.746, 22.196], ['Prilep', 'Прилеп', 41.345, 21.555],
  ['Gevgelija', 'Гевгелија', 41.141, 22.501], ['Debar', 'Дебар', 41.525, 20.524, 'left'], ['Berovo', 'Берово', 41.703, 22.858, 'right'],
  ['Kichevo', 'Кичево', 41.513, 20.959], ['Kavadarci', 'Кавадарци', 41.433, 22.012], ['Kriva Palanka', 'Крива Паланка', 42.197, 22.332, 'right'],
];

export const townPoints = () => ({
  type: 'FeatureCollection',
  features: TOWNS.map(([en, mk, lat, lon, anchor = 'center']) => ({ type: 'Feature', properties: { en, mk, anchor }, geometry: { type: 'Point', coordinates: [lon, lat] } })),
});
