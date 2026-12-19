// The Qur'an, from Jannah: one JSON file per surah in public/quran/, loaded when first opened.
// verse = [arabic, page, juz, english, tamil, words[[arabic, english, tamil, transliteration]]]
// index.json: [number, name, arabic name, meaning, verses, Makki/Madani, first page, bismillah first]
// Arabic: Uthmani script. English: Saheeh International. Tamil: Jan Trust Foundation.
// Word meanings and recitation (Mishary Alafasy) from quran.com; recitation streams, so it needs the internet.
const cache = {};
let index = null;
export const loadIndex = async () => (index ||= await (await fetch('quran/index.json')).json());
export const loadSura = async (n) => (cache[n] ||= await (await fetch(`quran/${n}.json`)).json());
export const JUZ = ['1:1', '2:142', '2:253', '3:93', '4:24', '4:148', '5:82', '6:111', '7:88', '8:41', '9:93', '11:6', '12:53', '15:1', '17:1', '18:75', '21:1', '23:1', '25:21', '27:56', '29:46', '33:31', '36:28', '39:32', '41:47', '46:1', '51:31', '58:1', '67:1', '78:1'];
export const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
export const arNum = (n) => n.toLocaleString('ar-EG');

const pad = (n) => String(n).padStart(3, '0');
export const verseUrl = (s, a) => `https://verses.quran.com/Alafasy/mp3/${pad(s)}${pad(a)}.mp3`;
export const wordUrl = (s, a, w) => `https://audio.qurancdn.com/wbw/${pad(s)}_${pad(a)}_${pad(w)}.mp3`;

let au = null;
export const stopAudio = () => { if (au) { au.onended = au.onerror = null; au.pause(); au = null; } };
export const playAudio = (url, done) => {
  stopAudio();
  const a = (au = new Audio(url));
  a.onended = () => { if (au === a) { au = null; done?.(); } };
  a.onerror = () => { if (au === a) { au = null; done?.('error'); } };
  a.play().catch(() => a.onerror?.());
};
