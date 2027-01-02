// Interface texts in English and literary Macedonian, plus the display choices.
export const CHOICES = {
  lang: ['en', 'mk'], clock: ['h24', 'h12'], temp: ['c', 'f'], wind: ['kmh', 'ms', 'mph', 'kn', 'bft'], height: ['m', 'ft'],
  label: ['none', 'temp', 'wind', 'rain', 'chance'], rain: ['mm', 'in'], snow: ['cm', 'in'], pressure: ['hpa', 'mmhg', 'inhg'], distance: ['km', 'mi'],
};
// The first choice is the default. Units change only what is shown, never what is asked or stored.
export const prefs = Object.fromEntries(Object.entries(CHOICES).map(([key, [first]]) => [key, first]));

export function setPrefs(next) {
  for (const [key, allowed] of Object.entries(CHOICES)) {
    if (allowed.includes(next?.[key])) prefs[key] = next[key];
  }
}

// Whether the language was picked, in Settings or by the website page that led here. If not, it follows the device.
let langPicked = false;

// The first language of the device that Kota has, English when it has none of them.
const deviceLang = (languages) => (languages ?? []).map((l) => l.toLowerCase().split('-')[0]).find((l) => CHOICES.lang.includes(l)) ?? CHOICES.lang[0];

function savePrefs(storage) {
  const { lang, ...units } = prefs;
  try {
    storage.setItem('prefs', JSON.stringify(langPicked ? { lang, ...units } : units));
  } catch {
    // Not remembered, still applied.
  }
}

// The choices of this device. Before a language was picked, the website page that led here decides (?lang=mk), and is kept
// from then on; without one, the language of the device.
export function loadPrefs(storage, search, languages) {
  let stored = null;
  try {
    stored = JSON.parse(storage.getItem('prefs'));
  } catch {
    // The defaults are fine.
  }
  const led = new URLSearchParams(search).get('lang');
  langPicked = CHOICES.lang.includes(stored?.lang);
  setPrefs({ lang: deviceLang(languages), ...stored });
  if (langPicked || !CHOICES.lang.includes(led)) return;
  langPicked = true;
  setPrefs({ lang: led });
  savePrefs(storage);
}

// One choice made in Settings.
export function choosePref(storage, pref, value) {
  setPrefs({ [pref]: value });
  if (pref === 'lang') langPicked = true;
  savePrefs(storage);
}

// What installing from here installs. On an iPhone the installed app starts with an empty memory, so a picked language
// has to travel in the address it opens.
export const manifestFile = () => (langPicked && prefs.lang === 'mk' ? './manifest.mk.webmanifest' : './manifest.webmanifest');

export const STRINGS = {
  en: {
    appName: 'Kota',
    tagline: 'Weather for any spot', globeZoom: 'Tap to begin',
    search: 'Search', searchLabel: 'Search places',
    nothing: 'Nothing found. Try the Latin or Cyrillic spelling, or choose World under Layers.',
    searching: 'Searching…', foundCount: 'Places found: {n}', searchDown: 'Search is not reachable. Check your connection.', searchOffline: 'No connection: only places in Macedonia and your saved places can be found.', searchOfflineWorld: 'No connection: only large cities, places in Macedonia and your saved places can be found.', searchShort: 'The search service is not answering, so other places may be missing.',
    tilt: 'Tilt', flat: 'Flat', look: 'Map style', drawn: 'Topographic', satellite: 'Satellite',
    area: 'Area', areaCountry: 'Macedonia', areaWorld: 'World', locate: 'My location',
    tapHint: 'Tap the map or search for a place', outside: 'That location is outside North Macedonia. Choose World under Layers to go there.',
    needSecure: 'My location needs the secure (https) link, which comes with publishing.',
    finding: 'Finding you…', noLocation: 'Location was not shared.',
    tabNow: 'Today', hoursTitle: 'Next 24 hours', tabWeek: '7 days', tabFortnight: '14 days', laterLess: 'Dashed days are far ahead: fewer models, less certain. Tap a day for details.', compareModels: 'Compare the models', modelsNeedSpot: 'Choose a location first, then compare its models.', tabSaved: 'Saved',
    sumDry: 'No precipitation expected in the next {h} hours.', sumStarts: 'Precipitation reaches {where} {when}.', sumNow: 'Precipitation in {where}, with no end in the next {h} hours.', sumFew: 'No widespread precipitation in the next {h} hours, only in a few places.', sumUntil: 'Precipitation in {where} until {when}.',
    sumChance: 'Highest probability of precipitation: {value} in {where}, {when}.', sumTemp: 'Next {h} hours: up to {high} in {warm}, down to {low} in {cold}.',
    in_north: 'the north', in_south: 'the south', in_east: 'the east', in_west: 'the west', in_centre: 'the centre', inMost: 'most of the country', and: 'and', around: '{day} around {time}', onDay: 'on {day}',
    weatherLayer: 'Weather layer', layerNone: 'None', layerRain: 'Precipitation', layerChance: 'Probability', layerTemp: 'Temperature', layerWindShort: 'Wind', valueNone: 'None',
    layerOff: 'Turn off the weather layer', mapLabel: 'Terrain map', forecastLabel: 'Forecast', grabLabel: 'Drag to resize forecast panel', barLabel: 'Map views', timeline: 'Timeline', nModels: '{n} models', labelUnit: 'Value under place names', labelDry: 'No precipitation values to show here at this hour.',
    barMap: 'Map', barLayers: 'Layers', spot: 'Selected location', nearPlace: 'Near {place}',
    mapLoading: 'Loading', mapFailed: 'The forecast map could not be loaded. Try again in a minute.', zoomIn: 'Zoom in to see the forecast map',
    play: 'Play the next 48 hours', pause: 'Pause', timeSlider: 'Hour shown on the map',
    noteRain: 'Precipitation in one hour, median of {n} models, filled in between grid points', noteChance: 'Probability of precipitation in that hour, median of {n} models, filled in between grid points', noteTemp: 'Combined from {n} models, filled in between grid points and adjusted to the elevation of the ground',
    runsTitle: 'Next 24 hours', runsDry: 'Dry', runsRain: 'Chance of rain, next 24 hours', runsSnow: 'Chance of snow, next 24 hours', runsLine: 'About {n} in 10 forecasts expect it.', runsNone: 'Hardly any forecast expects anything to fall.', runsNoneOne: 'Hardly any forecast expects it.', runsAll: 'Nearly every forecast expects it.', runsAmount: 'Typical total if it comes: {value}.',
    tempLow: 'Colder', tempHigh: 'Warmer', rainLow: 'Light', rainHigh: 'Heavy', chanceLow: 'Unlikely', chanceHigh: 'Very likely',
    freezeAbove: 'Freezing level is {value} above you', freezeBelow: 'You are {value} above the freezing level', you: 'You', chanceDay: 'Probability', hm: '{h} h {m} min', lightLeft: 'of light left', toSunrise: 'until sunrise', details: 'Details',
    save: 'Save', saved: 'Saved', savedNow: 'Saved for now', notKept: 'This device does not let the app store anything, so the location is saved only until you close the app.', close: 'Close', settings: 'Settings', units: 'Units', language: 'Language', findLanguage: 'Search languages', noLanguage: 'No language found', next24: 'Next 24 hours: {min} to {max}', tapMore: 'Tap one to see more', scale_next3: 'Dry|Light|Heavy', scale_chance: 'Unlikely|Possible|Very likely', scale_humidity: 'Dry|Comfortable|Humid', scale_cloud: 'Clear|Partly|Overcast', scale_visibility: 'Poor|Fair|Good', scale_pressure: 'Low|Normal|High', scale_uv: 'Low|Moderate|Very high', scale_snow: 'None|Some|Deep',
    clockUnit: 'Clock', h24: '24-hour', h12: '12-hour', am: 'AM', pm: 'PM', amShort: 'am', pmShort: 'pm', temperatureUnit: 'Temperature', windUnit: 'Wind speed', heightUnit: 'Elevation', rainUnit: 'Precipitation', snowUnit: 'Snow', pressureUnit: 'Air pressure', distanceUnit: 'Visibility', elevationUnknown: 'Elevation unknown',
    fetching: 'Loading the forecast from ten weather models', retry: 'Try again',
    offline: 'You are offline. Connect to the internet to get a forecast.',
    keptBusy: 'Updating · forecast from {time}', keptOffline: 'Offline · forecast from {time}', keptOld: 'Not updated · forecast from {time}',
    busy: 'The free weather service has reached its limit of requests. {wait}', mapBusy: 'The free weather service has reached its limit of requests, so the map is not shown. {wait}',
    why: 'Why am I seeing this message?', whyBusy: 'Kota gets its forecasts from Open-Meteo, a free service. It answers each internet address only a set number of times per minute, hour and day. On mobile internet or shared Wi-Fi many people can have the same address, so the limit can be reached even if you asked for little. It lifts by itself.',
    wait_minute: 'Try again in a few minutes.', wait_hour: 'Try again in about an hour.', wait_day: 'Try again tomorrow.',
    slow: 'The weather service did not answer in time. Try again.',
    clock: 'This forecast does not cover the present time. Load it again, and check the date and time of this device if it happens again.',
    failed: 'The forecast could not be loaded. Check your connection and try again.',
    feels: 'Feels like', fromTo: 'from {a} to {b}', acrossModels: 'across models', gusts: 'gusts', gustsTo: 'gusts up to', from: 'from',
    noData: 'Not enough model data', allAgree: 'All {total} models agree', someAgree: '{agree} of {total} models agree', oneAgrees: '{agree} of {total} models agree',
    coming: 'Coming up', rainFrom: 'Rain from {time}', snowFrom: 'Snow from {time}', rainUntil: 'Rain until {time}', drizzleFrom: 'Drizzle from {time}', drizzleUntil: 'Drizzle until {time}', drizzleOn: 'Drizzle all day', under: 'under {value}',
    snowUntil: 'Snow until {time}', rainOn: 'Rain all day', snowOn: 'Snow all day', dry: 'Dry for 24 hours', rainUnknown: 'Not enough data about rain', rainGaps: 'Data is missing for some of these hours.',
    gustPeak: 'Gusts up to {value}, {time}', lowest: 'Lowest {value}, {time}', todayAt: 'today {time}', tomorrowAt: 'tomorrow {time}', tomorrowHour: 'tomorrow at {time}',
    notOfficial: 'Derived from the models. Not an official warning.', upToModels: 'up to {n} models', upTo: 'up to {value}', to: 'to',
    thunderLikely: 'Thunderstorms likely', thunderPossible: 'Thunderstorms possible',
    iceLikely: 'Freezing rain likely', icePossible: 'Freezing rain possible',
    wGusts: 'Strong wind gusts', wRain: 'Heavy rain', wSnow: 'Heavy snow', wFall: 'Heavy rain or snow', wHeat: 'Very high temperature', wCold: 'Very low temperature', in24: 'in 24 h',
    next3: 'Next 3 h', chance: 'Probability this hour', humidity: 'Humidity', cloud: 'Cloud cover', pressure: 'Pressure', visibility: 'Visibility',
    uv: 'UV index', uvNow: 'UV index now', uvToday: 'UV index today', sunrise: 'Sunrise', sunset: 'Sunset', freezing: 'Freezing level', snowDepth: 'Snow depth',
    models: 'models', model: 'model',
    nowShort: 'Now',
    rain: 'Precipitation', snow: 'Snow', wind: 'Wind', sunTimes: 'Sun', highAcross: 'Highest temperature across models',
    trip: 'Plan a trip', tripFew: 'A trip needs at least two places. Find a place, tap Save, do the same for the next one, and come back here.', tripBack: 'Back to saved locations', tripHow: 'Choose the places on your way and after how many hours you reach each one. The list holds your saved locations.', tripStop: 'Stop {n}', tripBegin: 'start', tripAfter: 'Hours after the start', tripH: 'h', tripAdd: 'Add a stop',
    tripFrom: 'Start between', tripPlan: 'Find the best time', tripDays: 'When to go', tripGood: 'Good.', tripFine: 'Fine.', tripCare: 'Take care.', tripNo: 'Better not.', tripStart: 'Best start from {from} to {to}', tripStartAt: 'Best start at {time}', tripAnyHour: 'No good hour to start.', tripUnknown: 'No complete forecast for this day.', tripDoubt: 'Some models see it worse than this.', tripFair: 'Still a few days off: look again the day before.', tripRough: 'Far ahead: only a first idea.', tripAged: 'From an old forecast: look again when you have a connection.',
    tripLimits: 'Fixed rules on the forecast, not a guide’s advice. Kota knows nothing about the path, avalanches, water or your fitness.',
    tGusts: 'gusts {value}', tRain: 'rain {value} in an hour', tFall: 'rain or snow, {value} in an hour', tSnow: 'snow {value} in an hour', tFeels: 'feels like {value}', tRainTotal: '{value} of rain in all', tFallTotal: '{value} of rain or snow in all', tSnowTotal: '{value} of snow in all', tThunder: 'thunder in {value}% of the models', tIce: 'freezing rain in {value}% of the models', tFog: 'fog', tDark: 'dark',
    onSummit: 'On summits the weather models show too little wind, so Kota also uses the wind forecast for this height.',
    learned: 'Kota learns. Every day it compares past forecasts with weather stations around the world, and for the first three days its temperature leans towards the four models that together came closest: {models}.',
    eachNow: 'Current conditions by model', dailyHigh: 'Daily highest temperature by model', thModel: 'Model', thSky: 'Sky', thTemp: 'Temp.',
    savedSpots: 'Saved locations', savedEmpty: 'No saved locations yet. Choose a location and tap Save.', remove: 'Remove', removed: '{name} removed', undo: 'Undo', rename: 'Rename', savedPins: 'Always show them on the map', pinsOn: 'On', pinsOff: 'Off',
    credit: 'Adjusted to {elevation}. Weather data by {source} ({licence}), combined here from up to ten models. The location you pick is sent to Open-Meteo for its forecast and, outside Macedonia, to Photon for its name, and nothing is stored on any server of ours. A planning aid, not a safety tool: mountain weather can change fast.',
    clear: 'Clear', partly: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Fog', drizzle: 'Drizzle', skyRain: 'Rain', skySnow: 'Snow', thunder: 'Thunderstorm',
    directions: 'N,NE,E,SE,S,SW,W,NW', days: 'Sunday,Monday,Tuesday,Wednesday,Thursday,Friday,Saturday', today: 'Today', tomorrow: 'Tomorrow',
    kmh: 'km/h', ms: 'm/s', hpa: 'hPa', km: 'km', m: 'm', mm: 'mm', cm: 'cm', mph: 'mph', kn: 'kn', bft: 'Bft', ft: 'ft', in: 'in', mi: 'mi', mmhg: 'mmHg', inhg: 'inHg',
    kinds: '',
    report: 'Report a problem',
    privacyReport: '“Report a problem” opens a form run by Tally, another company. It receives what you write, the screenshot you add (which shows whatever was on your screen, perhaps your location) and, like any website, your IP address. Kota itself adds nothing.',
    updates: 'What’s new', earlier: 'Earlier updates', months: 'January,February,March,April,May,June,July,August,September,October,November,December',
    privacy: 'Privacy and licences', licences: 'Licences and credits',
    privacyKept: 'Only on this device: saved locations, settings, the last location and map view, and the parts of the map and the forecasts seen last, so they show without a connection.',
    privacySent: 'Sent over the internet: saved locations when the app is open, to keep their forecast ready; a location you pick, and your own when you use My location, goes to Open-Meteo for the forecast, also when the app reopens it. Open-Meteo may keep it in its logs for up to 90 days. What you type in the search goes to Photon and, when needed, to Open-Meteo; locations you tap outside Macedonia go to Photon to find their names. The map services see which area you look at. The list of the models closest to the stations comes from GitHub, where the app itself is kept. Every service sees your IP address.',
    privacyCount: 'Counted: visits and installs, with the country, the kind of browser and device, and the site you came from. This is done by GoatCounter, without cookies and without storing your IP address. The app keeps a note on your device that its install was counted, so it is counted only once. The locations you pick are never part of it.',
    privacyNone: 'The app has no accounts, no ads and no server of its own.',
  },
  mk: {
    appName: 'Kota',
    tagline: 'Време за секоја точка', globeZoom: 'Допрете за почеток',
    search: 'Пребарај', searchLabel: 'Пребарување места',
    nothing: 'Ништо не е пронајдено. Пробајте со латиница или кирилица, или изберете „Свет“ во „Слоеви“.',
    searching: 'Се пребарува…', foundCount: 'Најдени места: {n}', searchDown: 'Пребарувањето не е достапно. Проверете ја врската.', searchOffline: 'Нема интернет: може да се најдат само места во Македонија и вашите зачувани места.', searchOfflineWorld: 'Нема интернет: може да се најдат само големи градови, места во Македонија и вашите зачувани места.', searchShort: 'Услугата за пребарување не одговара, па може да недостигаат други места.',
    tilt: 'Наклон', flat: 'Рамно', look: 'Стил на картата', drawn: 'Топографска', satellite: 'Сателитска',
    area: 'Подрачје', areaCountry: 'Македонија', areaWorld: 'Свет', locate: 'Моја локација',
    tapHint: 'Допрете на картата или пребарајте место', outside: 'Таа локација е надвор од Северна Македонија. Изберете „Свет“ во „Слоеви“.',
    needSecure: 'За „Моја локација“ е потребна безбедна (https) врска, која доаѓа со објавувањето.',
    finding: 'Ве бараме…', noLocation: 'Локацијата не беше споделена.',
    tabNow: 'Денес', hoursTitle: 'Следни 24 часа', tabWeek: '7 дена', tabFortnight: '14 дена', laterLess: 'Испрекинатите денови се далеку: помалку модели, помала сигурност. Допрете ден за повеќе.', compareModels: 'Споредба на моделите', modelsNeedSpot: 'Прво изберете локација, па споредете ги моделите за неа.', tabSaved: 'Зачувани',
    sumDry: 'Не се очекуваат врнежи во следните {h} часа.', sumStarts: 'Првите врнежи се очекуваат {where}, {when}.', sumNow: 'Врнежи {where}, без прекин во следните {h} часа.', sumFew: 'Нема пошироки врнежи во следните {h} часа, само на одделни места.', sumUntil: 'Врнежи {where} до {when}.',
    sumChance: 'Највисока веројатност за врнежи: {value} {where}, {when}.', sumTemp: 'Следни {h} часа: највисока {high} ({warm}), најниска {low} ({cold}).',
    in_north: 'на север', in_south: 'на југ', in_east: 'на исток', in_west: 'на запад', in_centre: 'во централниот дел', inMost: 'во поголемиот дел од земјата', and: 'и', around: '{day} околу {time}', onDay: 'во {day}',
    weatherLayer: 'Метеоролошки слој', layerNone: 'Без слој', layerRain: 'Врнежи', layerChance: 'Веројатност', layerTemp: 'Температура', layerWindShort: 'Ветер', valueNone: 'Ништо',
    layerOff: 'Исклучи го метеоролошкиот слој', mapLabel: 'Карта на теренот', forecastLabel: 'Прогноза', grabLabel: 'Повлечете за да ја смените големината на прогнозата', barLabel: 'Прикази на картата', timeline: 'Временска оска', nModels: '{n} модели', labelUnit: 'Вредност под имињата на местата', labelDry: 'Нема вредности за врнежи што би се прикажале тука во овој час.',
    barMap: 'Карта', barLayers: 'Слоеви', spot: 'Избрана локација', nearPlace: 'Кај {place}',
    mapLoading: 'Се вчитува', mapFailed: 'Прогнозната карта не можеше да се вчита. Обидете се повторно за една минута.', zoomIn: 'Приближете за да ја видите прогнозната карта',
    play: 'Пушти ги следните 48 часа', pause: 'Пауза', timeSlider: 'Час прикажан на картата',
    noteRain: 'Врнежи за еден час, медијана од {n} модели, пресметано меѓу точките на мрежата', noteChance: 'Веројатност за врнежи во тој час, медијана од {n} модели, пресметано меѓу точките на мрежата', noteTemp: 'Споено од {n} модели, пресметано меѓу точките на мрежата и прилагодено на надморската височина на теренот',
    runsTitle: 'Следните 24 часа', runsDry: 'Суво', runsRain: 'Веројатност за дожд во следните 24 часа', runsSnow: 'Веројатност за снег во следните 24 часа', runsLine: 'Го предвидуваат околу {n} од 10 прогнози.', runsNone: 'Не ги предвидува речиси ниедна прогноза.', runsNoneOne: 'Не го предвидува речиси ниедна прогноза.', runsAll: 'Го предвидуваат речиси сите прогнози.', runsAmount: 'Вообичаена вкупна количина ако заврне: {value}.',
    tempLow: 'Постудено', tempHigh: 'Потопло', rainLow: 'Слаби', rainHigh: 'Обилни', chanceLow: 'Малку веројатно', chanceHigh: 'Многу веројатно',
    freezeAbove: 'Нултата изотерма е {value} над вас', freezeBelow: 'Вие сте {value} над нултата изотерма', you: 'Вие', chanceDay: 'Веројатност', hm: '{h} ч {m} мин', lightLeft: 'дневна светлина', toSunrise: 'до изгрејсонце', details: 'Детали',
    save: 'Зачувај', saved: 'Зачувано', savedNow: 'Привремено', notKept: 'Овој уред не дозволува апликацијата да чува податоци, па локацијата е зачувана само додека не ја затворите апликацијата.', close: 'Затвори', settings: 'Поставки', units: 'Единици', language: 'Јазик', findLanguage: 'Пребарај јазици', noLanguage: 'Нема таков јазик', next24: 'Следните 24 часа: од {min} до {max}', tapMore: 'Допрете за повеќе', scale_next3: 'Суво|Слаб дожд|Обилен', scale_chance: 'Малку веројатно|Можно|Многу веројатно', scale_humidity: 'Суво|Пријатно|Влажно', scale_cloud: 'Ведро|Делумно|Облачно', scale_visibility: 'Слаба|Средна|Добра', scale_pressure: 'Низок|Нормален|Висок', scale_uv: 'Низок|Умерен|Многу висок', scale_snow: 'Нема|Малку|Длабок',
    clockUnit: 'Часовник', h24: '24 часа', h12: '12 часа', am: 'претпл.', pm: 'попл.', amShort: 'пр', pmShort: 'по', temperatureUnit: 'Температура', windUnit: 'Брзина на ветерот', heightUnit: 'Надморска височина', rainUnit: 'Врнежи', snowUnit: 'Снег', pressureUnit: 'Воздушен притисок', distanceUnit: 'Видливост', elevationUnknown: 'Непозната надморска височина',
    fetching: 'Се вчитува прогнозата од десет метеоролошки модели', retry: 'Обидете се повторно',
    offline: 'Немате интернет-врска. Поврзете се за да добиете прогноза.',
    keptBusy: 'Се освежува · прогноза од {time}', keptOffline: 'Без интернет · прогноза од {time}', keptOld: 'Не е освежено · прогноза од {time}',
    busy: 'Бесплатната метеоролошка услуга го достигна ограничувањето на бројот барања. {wait}', mapBusy: 'Бесплатната метеоролошка услуга го достигна ограничувањето на бројот барања, па картата не е прикажана. {wait}',
    why: 'Зошто ја гледам оваа порака?', whyBusy: 'Kota ги добива прогнозите од Open-Meteo, бесплатна услуга. Таа на секоја интернет-адреса ѝ одговара само ограничен број пати во минута, час и ден. На мобилен интернет или заедничка Wi-Fi мрежа многу луѓе може да имаат иста адреса, па ограничувањето може да се достигне и ако сте побарале малку. Потоа услугата сама продолжува да работи.',
    wait_minute: 'Обидете се повторно за неколку минути.', wait_hour: 'Обидете се повторно за околу еден час.', wait_day: 'Обидете се повторно утре.',
    slow: 'Метеоролошката услуга не одговори навреме. Обидете се повторно.',
    clock: 'Оваа прогноза не го опфаќа сегашното време. Вчитајте ја повторно, а ако тоа се повтори, проверете ги датумот и часот на уредот.',
    failed: 'Прогнозата не можеше да се вчита. Проверете ја врската и обидете се повторно.',
    feels: 'Се чувствува како', fromTo: 'од {a} до {b}', acrossModels: 'меѓу моделите', gusts: 'удари', gustsTo: 'удари до', from: 'од',
    noData: 'Нема доволно податоци од моделите', allAgree: 'Сите {total} модели се согласуваат', someAgree: '{agree} од {total} модели се согласуваат', oneAgrees: 'Само {agree} од {total} модели се согласува',
    coming: 'Наскоро', rainFrom: 'Дожд од {time}', snowFrom: 'Снег од {time}', rainUntil: 'Дожд до {time}', drizzleFrom: 'Росење од {time}', drizzleUntil: 'Росење до {time}', drizzleOn: 'Росење цел ден', under: 'под {value}',
    snowUntil: 'Снег до {time}', rainOn: 'Дожд цел ден', snowOn: 'Снег цел ден', dry: 'Без врнежи 24 часа', rainUnknown: 'Нема доволно податоци за врнежи', rainGaps: 'За дел од овие часови нема податоци.',
    gustPeak: 'Удари на ветер до {value}, {time}', lowest: 'Најниска {value}, {time}', todayAt: 'денес {time}', tomorrowAt: 'утре {time}', tomorrowHour: 'утре во {time}',
    notOfficial: 'Пресметано од моделите. Не е официјално предупредување.', upToModels: 'според {n} модели', upTo: 'до {value}', to: 'до',
    thunderLikely: 'Веројатни грмотевици', thunderPossible: 'Можни грмотевици',
    iceLikely: 'Веројатен мрзнечки дожд', icePossible: 'Можен мрзнечки дожд',
    wGusts: 'Силни удари на ветер', wRain: 'Обилен дожд', wSnow: 'Обилен снег', wFall: 'Обилен дожд или снег', wHeat: 'Многу висока температура', wCold: 'Многу ниска температура', in24: 'за 24 часа',
    next3: 'Следни 3 часа', chance: 'Веројатност во овој час', humidity: 'Влажност на воздухот', cloud: 'Облачност', pressure: 'Воздушен притисок', visibility: 'Видливост',
    uv: 'УВ-индекс', uvNow: 'УВ-индекс сега', uvToday: 'УВ-индекс денес', sunrise: 'Изгрејсонце', sunset: 'Зајдисонце', freezing: 'Нулта изотерма', snowDepth: 'Снежна покривка',
    models: 'модели', model: 'модел',
    nowShort: 'Сега',
    rain: 'Врнежи', snow: 'Снег', wind: 'Ветер', sunTimes: 'Сонце', highAcross: 'Највисока температура според моделите',
    trip: 'Планирај излет', tripFew: 'За излет се потребни барем две места. Најдете место, допрете „Зачувај“, направете го истото за следното и вратете се тука.', tripBack: 'Назад кон зачуваните локации', tripHow: 'Изберете ги местата по патот и по колку часа стигнувате до секое. Во листата се вашите зачувани локации.', tripStop: 'Место {n}', tripBegin: 'почеток', tripAfter: 'Часови по тргнувањето', tripH: 'ч', tripAdd: 'Додај место',
    tripFrom: 'Тргнување меѓу', tripPlan: 'Најди најдобро време', tripDays: 'Кога да се оди', tripGood: 'Добро.', tripFine: 'Во ред.', tripCare: 'Внимавајте.', tripNo: 'Подобро не.', tripStart: 'Најдобро тргнување од {from} до {to}', tripStartAt: 'Најдобро тргнување во {time}', tripAnyHour: 'Нема добар час за тргнување.', tripUnknown: 'Нема целосна прогноза за овој ден.', tripDoubt: 'Некои модели предвидуваат полошо од ова.', tripFair: 'Има уште неколку дена: проверете повторно ден пред тоа.', tripRough: 'Далеку е: ова е само прва претстава.', tripAged: 'Од стара прогноза: проверете повторно кога ќе имате интернет.',
    tripLimits: 'Ова се утврдени правила врз прогнозата, а не совет од водич. Kota не знае ништо за патеката, лавините, водата или вашата подготвеност.',
    tGusts: 'удари на ветер {value}', tRain: 'дожд {value} за еден час', tFall: 'дожд или снег, {value} за еден час', tSnow: 'снег {value} за еден час', tFeels: 'се чувствува како {value}', tRainTotal: 'вкупно {value} дожд', tFallTotal: 'вкупно {value} дожд или снег', tSnowTotal: 'вкупно {value} снег', tThunder: 'грмежи кај {value}% од моделите', tIce: 'леден дожд кај {value}% од моделите', tFog: 'магла', tDark: 'темно',
    onSummit: 'На врвовите моделите покажуваат преслаб ветер, па Kota ја користи и прогнозата за ветерот на оваа висина.',
    learned: 'Kota учи. Секој ден ги споредува минатите прогнози со метеоролошки станици од целиот свет, и за првите три дена температурата ја приближува кон четирите модели што заедно биле најточни: {models}.',
    eachNow: 'Моментални услови по модел', dailyHigh: 'Највисока дневна температура по модел', thModel: 'Модел', thSky: 'Небо', thTemp: 'Темп.',
    savedSpots: 'Зачувани локации', savedEmpty: 'Сè уште нема зачувани локации. Изберете локација и допрете „Зачувај“.', remove: 'Отстрани', removed: 'Отстрането: {name}', undo: 'Врати', rename: 'Преименувај', savedPins: 'Секогаш прикажувај ги на картата', pinsOn: 'Вклучено', pinsOff: 'Исклучено',
    credit: 'Прилагодено на {elevation}. Податоци за времето од {source} ({licence}), овде споени од најмногу десет модели. Избраната локација се испраќа до Open-Meteo за прогнозата, а надвор од Македонија и до Photon за името на местото. Ништо не се чува на наш сервер. Помош за планирање, а не безбедносна алатка: времето на планина може брзо да се смени.',
    clear: 'Ведро', partly: 'Делумно облачно', cloudy: 'Облачно', fog: 'Магла', drizzle: 'Росење', skyRain: 'Дожд', skySnow: 'Снег', thunder: 'Грмотевици',
    directions: 'С,СИ,И,ЈИ,Ј,ЈЗ,З,СЗ', days: 'Недела,Понеделник,Вторник,Среда,Четврток,Петок,Сабота', today: 'Денес', tomorrow: 'Утре',
    kmh: 'км/ч', ms: 'м/с', hpa: 'хПа', km: 'км', m: 'м', mm: 'мм', cm: 'см', mph: 'mph', kn: 'kn', bft: 'Bft', ft: 'ft', in: 'in', mi: 'mi', mmhg: 'mmHg', inhg: 'inHg',
    kinds: 'City:Град,Town:Градче,Village:Село,Hamlet:Населено место,Suburb:Населба,Peak:Врв,Saddle:Превој,Valley:Долина,Lake:Езеро,Reservoir:Акумулација,National park:Национален парк,Hut:Планинарски дом',
    report: 'Пријави проблем',
    privacyReport: '„Пријави проблем“ отвора образец на Tally, друга компанија. Таа го добива тоа што ќе го напишете, сликата од екранот што ќе ја додадете (на неа е сè што било на екранот, можеби и вашата локација) и, како секоја веб-страница, вашата IP-адреса. Kota не додава ништо свое.',
    updates: 'Што е ново', earlier: 'Претходни измени', months: 'јануари,февруари,март,април,мај,јуни,јули,август,септември,октомври,ноември,декември',
    privacy: 'Приватност и лиценци', licences: 'Лиценци и извори',
    privacyKept: 'Само на овој уред: зачуваните локации, поставките, последната локација и поглед на картата, и последно видените делови од картата и прогнози, за да се прикажуваат и без интернет.',
    privacySent: 'Се испраќа преку интернет: зачуваните локации додека апликацијата е отворена, за нивната прогноза да биде подготвена; локацијата што ќе ја изберете, и вашата кога користите „Моја локација“, оди до Open-Meteo за прогнозата, и кога апликацијата повторно ја отвора. Open-Meteo може да ја чува во своите записи до 90 дена. Она што го пишувате во пребарувањето оди до Photon, а по потреба и до Open-Meteo; локациите што ги допирате надвор од Македонија одат до Photon за да се најдат нивните имиња. Картографските услуги гледаат кое подрачје го разгледувате. Списокот на моделите најблиску до мерењата на станиците доаѓа од GitHub, каде што е и самата апликација. Секоја услуга ја гледа вашата IP-адреса.',
    privacyCount: 'Се бројат посетите и инсталациите, со земјата, видот на прелистувачот и уредот, и страницата од која доаѓате. Тоа го прави GoatCounter, без колачиња и без да ја чува вашата IP-адреса. Апликацијата чува белешка на вашиот уред дека инсталацијата е изброена, за да се изброи само еднаш. Локациите што ги избирате никогаш не се дел од ова.',
    privacyNone: 'Апликацијата нема кориснички сметки, реклами ниту сопствен сервер.',
  },
};

// `key` says what is missing; the error knows which limit was reached.
export const busyText = (key, err) => t(key, { wait: t(`wait_${err.pause.limit}`) });

// Without a connection, trying again in a minute would not help.
export const mapFailed = () => t(globalThis.navigator?.onLine === false ? 'offline' : 'mapFailed');

export function t(key, values = {}) {
  return STRINGS[prefs.lang][key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
}
