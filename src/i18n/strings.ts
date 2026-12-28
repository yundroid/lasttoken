import type { Analysis } from '../adapt/insight';

export const LOCALES = ['tr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

/** All player-facing text. */
const tr = {
  tagline: 'Bir soru soruldu. Cevap sensin.',
  start: 'Başla',
  hintTilt: 'Telefonu direksiyon gibi tut, yatırarak yön ver',
  hintTouch: 'Ekranın sol ya da sağ yarısını basılı tut',
  hintKeys: 'Ok tuşları veya A / D',
  best: 'Rekor',
  settings: 'Ayarlar',
  close: 'Tamam',
  control: 'Kontrol',
  controlTilt: 'Eğme',
  controlTouch: 'Dokunma',
  sensitivity: 'Hassasiyet',
  invert: 'Yönü ters çevir',
  reduceMotion: 'Hareketi azalt',
  pause: 'Duraklat',
  paused: 'Düşünce beklemede',
  resume: 'Devam et',
  recalibrate: 'Yeniden ayarla',
  recalibrated: 'Geri sayım bitince telefonu nasıl tutuyorsan orası orta nokta olacak.',
  restart: 'Baştan başla',
  crashed: 'Düşünce yarım kaldı',
  newBest: 'Yeni rekor',
  speedUnit: 'token/sn',
  prediction: 'tahmin',
  narrowGap: 'Dar geçit',
  hallucination: 'Halüsinasyon',
  riskyLane: 'Riskli yol',
  safeLane: 'Güvenli yol',
  laneSafety: 'güvenli',
  focus: 'Dikkat',
  focusReadyTouch: 'Dikkat hazır: çift dokun',
  focusReadyKeys: 'Dikkat hazır: boşluk tuşu',
  sound: 'Ses',
  haptics: 'Titreşim',
  replayTutorial: 'Öğreticiyi oyna',
  skip: 'Geç',
  learnRightTilt: 'Telefonu sağa yatır',
  learnRightTouch: 'Ekranın sağ yarısını basılı tut',
  learnRightKeys: 'Sağ ok tuşunu basılı tut',
  learnLeftTilt: 'Şimdi sola yatır',
  learnLeftTouch: 'Şimdi sol yarısını basılı tut',
  learnLeftKeys: 'Şimdi sol ok tuşunu basılı tut',
  learnDodge: 'Bloklardan kaç. Çok yakından geçmek puan ve dikkat kazandırır.',
  learnFake: 'Dalgalanan bloklar sahte. Birinin içinden geç.',
  learnFocusTouch: 'Çift dokun: zaman yavaşlar, güvenli yol parlar',
  learnFocusKeys: 'Boşluk tuşu: zaman yavaşlar, güvenli yol parlar',
  learnHit: 'Çarptın. Öğrenirken sorun değil.',
  learnDone: 'Hazırsın. Şimdi gerçek koşu.',
  knewRight: 'Sağa kaçacağını biliyordum.',
  knewLeft: 'Sola kaçacağını biliyordum.',
  likesWide: 'Hep geniş yol. Işıklı geçitler ödüllü.',
  lost: 'Alışkanlığını kırdın. Seni kaybettim.',
  analysisUnknown: 'Ağ seni tanıyacak kadar görmedi.',
  analysisWide: 'Hep geniş boşluğu seçtin. Ağ bunu fark etti.',
  analysisLate: 'Hep son anda kaçtın. Ağ bunu bekliyordu.',
  analysisBalanced: 'Kaçışların dengeli. Ağ seni çözemedi.',
  distance: 'Mesafe',
  nearMisses: 'Kıl payı',
  bestCombo: 'En iyi kombo',
  again: 'Tekrar için dokun',
  nearMiss: 'Kıl payı',
  rotate: 'Telefonu yan çevir',
  rotateHint: 'Dönmüyorsa ekran yönü kilidini kapat.',
  tiltDenied: 'Hareket izni verilmedi, dokunmatik kontrole geçildi.',
  tiltMissing: 'Hareket sensörü bulunamadı, dokunmatik kontrole geçildi.',
  noWebgl: 'Bu tarayıcı 3B grafikleri (WebGL 2) açamadı. Güncel Safari veya Chrome ile dene.',
  language: 'Dil',
  layer: 'Katman',
  layer_city: 'Veri Şehri',
  layer_forest: 'Bağlantı Ormanı',
  layer_archive: 'Bellek Arşivi',
  layer_dream: 'Rüya Katmanı',
  event_contextLoss: 'Bağlam kaybı',
  event_noise: 'Gürültü',
  event_retraining: 'Yeniden eğitim',
  event_overheat: 'Aşırı ısınma',
  eventHint_contextLoss: 'görüş kısalıyor',
  eventHint_noise: 'uçuşan parçalar zararsız',
  eventHint_retraining: 'uzaktaki bloklar yer değiştiriyor',
  eventHint_overheat: 'hız artıyor, puan ikiye katlanıyor',
  shop: 'Atölye',
  points: 'puan',
  earned: 'Atölye puanı',
  features: 'Özellikler',
  looks: 'Işık noktası',
  complete: 'En üst',
  inUse: 'Kullanımda',
  use: 'Kullan',
  tooExpensive: 'Puanın yetmiyor. Koştukça birikir.',
  perk_readyMind: 'Hazır zihin',
  perk_longFlow: 'Uzun akış',
  perk_deepFocus: 'Derin dikkat',
  perk_secondThought: 'İkinci düşünce',
  perkHint_readyMind: 'Koşuya dikkat enerjisiyle başlarsın',
  perkHint_longFlow: 'Kombo daha uzun sürer',
  perkHint_deepFocus: 'Dikkat modu daha uzun sürer',
  perkHint_secondThought: 'Her koşuda ilk çarpma affedilir',
  rescued: 'İkinci düşünce! Devam et.',
  look_dot: 'Işık',
  look_ring: 'Halka',
  look_spark: 'Kıvılcım',
  look_diamond: 'Elmas',
  look_ember: 'Kor',
  look_twin: 'İkiz',
};

export type StringKey = keyof typeof tr;

const en: Record<StringKey, string> = {
  tagline: 'A question was asked. You are the answer.',
  start: 'Start',
  hintTilt: 'Hold the phone like a steering wheel and tilt it to steer',
  hintTouch: 'Hold the left or right half of the screen',
  hintKeys: 'Arrow keys or A / D',
  best: 'Best',
  settings: 'Settings',
  close: 'Done',
  control: 'Controls',
  controlTilt: 'Tilt',
  controlTouch: 'Touch',
  sensitivity: 'Sensitivity',
  invert: 'Invert steering',
  reduceMotion: 'Reduce motion',
  pause: 'Pause',
  paused: 'Thought on hold',
  resume: 'Continue',
  recalibrate: 'Recalibrate',
  recalibrated: 'However you hold the phone when the countdown ends becomes the centre.',
  restart: 'Start over',
  crashed: 'The thought broke off',
  newBest: 'New best',
  speedUnit: 'tokens/s',
  prediction: 'predicted',
  narrowGap: 'Narrow gap',
  hallucination: 'Hallucination',
  riskyLane: 'Risky lane',
  safeLane: 'Safe lane',
  laneSafety: 'safe',
  focus: 'Focus',
  focusReadyTouch: 'Focus ready: double tap',
  focusReadyKeys: 'Focus ready: space bar',
  sound: 'Sound',
  haptics: 'Vibration',
  replayTutorial: 'Play the lesson',
  skip: 'Skip',
  learnRightTilt: 'Tilt the phone to the right',
  learnRightTouch: 'Hold the right half of the screen',
  learnRightKeys: 'Hold the right arrow key',
  learnLeftTilt: 'Now tilt it to the left',
  learnLeftTouch: 'Now hold the left half',
  learnLeftKeys: 'Now hold the left arrow key',
  learnDodge: 'Avoid the blocks. Passing very close earns points and focus.',
  learnFake: 'Wavering blocks are not real. Fly through one.',
  learnFocusTouch: 'Double tap: time slows down and the safe path glows',
  learnFocusKeys: 'Space bar: time slows down and the safe path glows',
  learnHit: 'You hit a block. That is fine while learning.',
  learnDone: 'You are ready. Now the real run.',
  knewRight: 'I knew you would go right.',
  knewLeft: 'I knew you would go left.',
  likesWide: 'Always the wide way. Lit gaps pay more.',
  lost: 'You broke your habit. I lost you.',
  analysisUnknown: 'The network has not seen enough of you yet.',
  analysisWide: 'You always chose the wide gap. The network noticed.',
  analysisLate: 'You always dodged at the last moment. The network expected it.',
  analysisBalanced: 'Your dodges are balanced. The network could not read you.',
  distance: 'Distance',
  nearMisses: 'Near misses',
  bestCombo: 'Best combo',
  again: 'Tap to play again',
  nearMiss: 'Near miss',
  rotate: 'Turn the phone sideways',
  rotateHint: 'If nothing happens, switch off the rotation lock.',
  tiltDenied: 'Motion access was denied, so touch controls are on.',
  tiltMissing: 'No motion sensor was found, so touch controls are on.',
  noWebgl: 'This browser could not open 3D graphics (WebGL 2). Try a current Safari or Chrome.',
  language: 'Language',
  layer: 'Layer',
  layer_city: 'Data City',
  layer_forest: 'Link Forest',
  layer_archive: 'Memory Archive',
  layer_dream: 'Dream Layer',
  event_contextLoss: 'Context loss',
  event_noise: 'Noise',
  event_retraining: 'Retraining',
  event_overheat: 'Overheating',
  eventHint_contextLoss: 'you see less far',
  eventHint_noise: 'flying scraps are harmless',
  eventHint_retraining: 'distant blocks are moving',
  eventHint_overheat: 'faster, and points count double',
  shop: 'Workshop',
  points: 'points',
  earned: 'Workshop points',
  features: 'Features',
  looks: 'Light dot',
  complete: 'Max',
  inUse: 'In use',
  use: 'Use',
  tooExpensive: 'Not enough points yet. Every run earns some.',
  perk_readyMind: 'Ready mind',
  perk_longFlow: 'Long flow',
  perk_deepFocus: 'Deep focus',
  perk_secondThought: 'Second thought',
  perkHint_readyMind: 'You start a run with focus energy',
  perkHint_longFlow: 'Combos last longer',
  perkHint_deepFocus: 'Focus lasts longer',
  perkHint_secondThought: 'The first crash of a run is forgiven',
  rescued: 'Second thought! Keep going.',
  look_dot: 'Light',
  look_ring: 'Ring',
  look_spark: 'Spark',
  look_diamond: 'Diamond',
  look_ember: 'Ember',
  look_twin: 'Twin',
};

const TABLES: Record<Locale, Record<StringKey, string>> = { tr, en };
/** Each language is listed under its own name, so it can be found by people who read only that one. */
export const LOCALE_NAMES: Record<Locale, string> = { tr: 'Türkçe', en: 'English' };

let locale: Locale = 'tr';
let whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
let tenths = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function setLocale(next: Locale): void {
  locale = next;
  whole = new Intl.NumberFormat(next, { maximumFractionDigits: 0 });
  tenths = new Intl.NumberFormat(next, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Turkish for Turkish devices, English for everyone else. */
export function preferredLocale(languages: readonly string[]): Locale {
  return languages[0]?.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

export function text(key: StringKey): string {
  return TABLES[locale][key];
}

/** Third-person possessive after a spoken number: 78'i, 80'i, 90'ı, 100'ü. */
export function possessive(n: number): string {
  const units = ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'];
  const tens = ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'];
  if (n === 0) return "0'ı";
  if (n % 10 !== 0) return `${n}'${units[n % 10]}`;
  return `${n}'${n % 100 === 0 ? 'ü' : tens[(n % 100) / 10]}`;
}

export function analysisText(a: Analysis): string {
  switch (a.kind) {
    case 'right':
      return locale === 'tr'
        ? `Kaçışlarının %${possessive(a.percent)} sağa. Ağ seni çözdü.`
        : `${a.percent}% of your dodges went right. The network has figured you out.`;
    case 'left':
      return locale === 'tr'
        ? `Kaçışlarının %${possessive(a.percent)} sola. Ağ seni çözdü.`
        : `${a.percent}% of your dodges went left. The network has figured you out.`;
    case 'wide':
      return text('analysisWide');
    case 'late':
      return text('analysisLate');
    case 'balanced':
      return text('analysisBalanced');
    case 'unknown':
      return text('analysisUnknown');
  }
}

/** Score factor with one decimal: x1,3 */
export function formatFactor(value: number): string {
  return `x${tenths.format(value)}`;
}

export function formatNumber(value: number): string {
  return whole.format(Math.floor(value));
}

/** %78 in Turkish, 78% in English. */
export function formatPercent(share: number): string {
  const n = Math.round(share * 100);
  return locale === 'tr' ? `%${n}` : `${n}%`;
}
