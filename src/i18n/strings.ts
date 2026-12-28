import type { Analysis } from '../adapt/insight';

/** All player-facing text. English is added in stage 4 as a second table. */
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
};

export type StringKey = keyof typeof tr;

export const LOCALE = 'tr-TR';

export function text(key: StringKey): string {
  return tr[key];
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
      return `Kaçışlarının %${possessive(a.percent)} sağa. Ağ seni çözdü.`;
    case 'left':
      return `Kaçışlarının %${possessive(a.percent)} sola. Ağ seni çözdü.`;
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

const factorFormat = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Score factor with one decimal: x1,3 */
export function formatFactor(value: number): string {
  return `x${factorFormat.format(value)}`;
}

const numberFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

export function formatNumber(value: number): string {
  return numberFormat.format(Math.floor(value));
}
