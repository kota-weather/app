import { expect, it } from 'vitest';
import { beyondLatin, romanise } from '../src/scripts.js';

it.each([
  ['Ναύπλιο', 'Nafplio'], ['Ξεροβούνι', 'Xerovouni'], ['Θεσσαλονίκη', 'Thessaloniki'], ['Μπούρτζι', 'Bourtzi'], ['Όλυμπος', 'Olympos'],
  ['Άγιος Γεώργιος', 'Agios Georgios'], ['Ταΰγετος', 'Taygetos'], ['Εύβοια', 'Evvoia'], ['Αγχίαλος', 'Anchialos'], ['ΑΘΗΝΑ', 'ATHINA'],
])('Greek %s is %s', (greek, latin) => expect(romanise(greek)).toBe(latin));

it.each([
  ['თბილისი', 'Tbilisi'], ['ქუთაისი', 'Kutaisi'], ['მცხეთა', 'Mtskheta'],
  ['Երևան', 'Yerevan'], ['Գյումրի', 'Gyumri'], ['Արարատ', 'Ararat'],
  ['한라산', 'Hallasan'], ['신라', 'Silla'], ['설악산', 'Seoraksan'], ['북한산', 'Bukhansan'], ['한성봉', 'Hanseongbong'], ['종로', 'Jongno'], ['독립문', 'Dongnimmun'], ['976 봉', '976 Bong'],
])('%s is %s', (name, latin) => expect(romanise(name)).toBe(latin));

it('leaves alone what it cannot read, and what needs nothing', () => {
  for (const name of ['磨盘山', 'اشیان', 'บ้านกอกหม่น', 'Čaška', 'Титов Врв', 'São Paulo', '']) expect(romanise(name)).toBe(name);
});

it('knows which names have other letters', () => {
  for (const name of ['磨盘山', 'اشیان', 'Титов Врв', 'Ναύπλιο', 'Jamdi जाम्दी']) expect(beyondLatin(name)).toBe(true);
  for (const name of ['Čaška', 'Hawaiʻi', 'Þingvellir', 'Đà Nẵng', "Ra's 7", '', undefined]) expect(beyondLatin(name)).toBe(false);
});
