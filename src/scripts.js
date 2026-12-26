// Names in Greek, Georgian, Armenian and Korean letters, written in Latin ones. These scripts spell what is spoken, so it
// can be done letter by letter. Arabic and Hebrew leave vowels out, and Chinese and Japanese signs, Thai, Lao, Khmer and
// Burmese need a dictionary: those names stay as they are.
const table = (from, to) => Object.fromEntries([...from].map((letter, i) => [letter, to.split(' ')[i]]));

// ELOT 743, the spelling on Greek road signs.
const GREEK = table('αβγδεζηθικλμνξοπρσςτυφχψω', 'a v g d e z i th i k l m n x o p r s s t y f ch ps o');
const HARD = 'θκξπσςτφχψ';
// The national spellings, without the apostrophes that maps leave out as well.
const GEORGIAN = table('აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ', 'a b g d e v z t i k l m n o p zh r s t u p k gh q sh ch ts dz ts ch kh j h');
const ARMENIAN = table('աբգդեզէըթժիլխծկհձղճմյնշոչպջռսվտրցւփքօֆև', 'a b g d e z e y t zh i l kh ts k h dz gh ch m y n sh o ch p j r s v t r ts v p k o f ev');

function greek(word) {
  // The dots keep two vowels apart, so they are looked at before the accents go.
  const letters = [...word.normalize('NFD').replace(/[^\p{L}\u0308]/gu, '').matchAll(/\p{L}\u0308?/gu)].map(([l]) => l);
  let out = '';
  for (let i = 0; i < letters.length; i++) {
    const [a, b, c] = [letters[i][0], letters[i + 1], letters[i + 2]];
    if (a === 'ο' && b === 'υ') out += 'ou';
    else if ('αεη'.includes(a) && b === 'υ') out += GREEK[a] + (!c || HARD.includes(c[0]) ? 'f' : 'v');
    else if (a === 'γ' && b === 'γ') out += 'ng';
    else if (a === 'γ' && b === 'χ') out += 'nch';
    else if (a === 'γ' && b === 'ξ') out += 'nx';
    else if (a === 'μ' && b === 'π' && (i === 0 || i === letters.length - 2)) out += 'b';
    else {
      out += GREEK[a] ?? a;
      continue;
    }
    i++;
  }
  return out;
}

const armenian = (word) => [...word.replace(/ու/g, 'u')].map((l, i, all) => (i === 0 && l === 'ե' ? 'ye' : i === 0 && l === 'ո' && all[1] !== 'վ' ? 'vo' : ARMENIAN[l] ?? l)).join('');

// A Korean syllable is built from a first sound, a vowel and a last sound, in a fixed order in the table of letters.
const FIRST = 'g kk n d tt r m b pp s ss  j jj ch k t p h'.split(' ');
const VOWEL = 'a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i'.split(' ');
const LAST = ' k k k n n n t l k m l l l p l m p p t t ng t t k t p t'.split(' ');
// What a last sound is when a vowel follows and takes it over.
const LINKED = { 1: 'g', 2: 'kk', 4: 'n', 7: 'd', 8: 'r', 16: 'm', 17: 'b', 19: 's', 20: 'ss', 22: 'j', 23: 'ch', 24: 'k', 25: 't', 26: 'p' };
function korean(word) {
  const parts = [...word].map((s) => s.charCodeAt(0) - 0xac00).map((n) => [Math.floor(n / 588), Math.floor((n % 588) / 28), n % 28]);
  return parts.map(([first, vowel, last], i) => {
    const before = LAST[parts[i - 1]?.[2] ?? 0];
    const next = parts[i + 1]?.[0];
    let start = FIRST[first];
    // Neighbouring sounds change each other: Silla, not Sinra; Hallasan, not Hanrasan.
    if (start === 'r' && before) start = ['l', 'n'].includes(before) ? 'l' : 'n';
    if (start === 'n' && before === 'l') start = 'l';
    let end = LAST[last];
    if (next === 11 && LINKED[last]) end = LINKED[last];
    else if (next === 5 && end === 'n') end = 'l';
    else if ([2, 5, 6].includes(next)) end = { k: 'ng', t: 'n', p: 'm' }[end] ?? end;
    return start + VOWEL[vowel] + end;
  }).join('');
}

const SCRIPTS = [
  [/[\p{Script=Greek}\u0300-\u036f]+/gu, greek],
  [/\p{Script=Georgian}+/gu, (word) => [...word].map((l) => GEORGIAN[l] ?? l).join('')],
  [/\p{Script=Armenian}+/gu, armenian],
  [/[\uac00-\ud7a3]+/gu, korean],
];

const large = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// The name in Latin letters as far as they can be known. A small word stays small, except in scripts without capitals.
export function romanise(text) {
  return SCRIPTS.reduce((name, [letters, write]) => name.replace(letters, (word) => {
    if (!/\p{L}/u.test(word)) return word;
    const low = word.toLowerCase();
    const latin = write(low);
    if (write === greek || write === armenian) return low === word ? latin : word.length > 1 && word === word.toUpperCase() ? latin.toUpperCase() : large(latin);
    return large(latin);
  }), text.normalize('NFC'));
}

// Whether a name has letters beyond Latin ones, from Greek onwards.
export const beyondLatin = (text) => /(?![\p{Script=Latin}\p{Script=Common}])\p{L}/u.test(text ?? '');
