// What the empty search field says: plainly "Search", or now and then with a village whose name is worth a smile.
// Every one of them is a real village on the map: English spelling, then Macedonian.
import { prefs, t } from './i18n.js';

export const VILLAGES = [
  ['Kokoshinje', 'Кокошиње'], ['Zhabeni', 'Жабени'], ['Mechkuevci', 'Мечкуевци'], ['Trabotivishte', 'Тработивиште'],
  ['Dedino', 'Дедино'], ['Babino', 'Бабино'], ['Mokrino', 'Мокрино'], ['Piperovo', 'Пиперово'],
  ['Kuchkovo', 'Кучково'], ['Tri Cheshmi', 'Три Чешми'],
];

// Looking at the whole world, places from all over it.
export const PLACES = [
  ['Reykjavik', 'Рејкјавик'], ['Kyoto', 'Кјото'], ['Cusco', 'Куско'], ['Zermatt', 'Цермат'], ['Ushuaia', 'Ушуаја'],
  ['Kathmandu', 'Катманду'], ['Tromsø', 'Тромсе'], ['Zanzibar', 'Занзибар'], ['Queenstown', 'Квинстаун'], ['Havana', 'Хавана'],
];

// Half the time no village.
export function drawVillage(random = Math.random, list = VILLAGES) {
  const i = Math.floor(random() * list.length * 2);
  return list[i] ?? null;
}

export const searchHint = (village) => (village ? `${t('search')}.. ${village[prefs.lang === 'mk' ? 1 : 0]}` : t('search'));
