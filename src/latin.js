// Names that OpenStreetMap has only in Cyrillic, written in Latin letters for the English interface.
// Macedonian letters follow the romanisation used in Macedonian passports (Штип is Shtip, Ѓорче is Gjorche).
const LETTERS = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ѓ: 'gj', е: 'e', ж: 'zh', з: 'z', ѕ: 'dz', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj',
  м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ќ: 'kj', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', џ: 'dj', ш: 'sh',
  ѐ: 'e', ѝ: 'i',
  // Serbian, Bulgarian, Russian and Ukrainian, for the world view.
  ђ: 'dj', ћ: 'c', й: 'y', щ: 'sht', ъ: 'a', ь: '', ю: 'yu', я: 'ya', ё: 'yo', ы: 'y', э: 'e', і: 'i', ї: 'yi', є: 'ye', ґ: 'g', ў: 'u',
};

export const hasCyrillic = (text) => /[\u0400-\u052f]/.test(text ?? '');

export function toLatin(text) {
  return [...text.normalize('NFC')].map((letter, i, all) => {
    const low = letter.toLowerCase();
    const latin = LETTERS[low];
    if (latin === undefined) return letter;
    if (letter === low) return latin;
    // A word in capitals stays in capitals; otherwise only the first letter is large.
    const capital = (other) => hasCyrillic(other) && other !== other.toLowerCase();
    const next = all[i + 1];
    return capital(next) || (!hasCyrillic(next) && capital(all[i - 1])) ? latin.toUpperCase() : latin.charAt(0).toUpperCase() + latin.slice(1);
  }).join('');
}

// The name to show in the chosen language.
export const inScript = (name, lang) => (lang === 'en' && hasCyrillic(name) ? toLatin(name) : name);
