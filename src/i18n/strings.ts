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

const numberFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

export function formatNumber(value: number): string {
  return numberFormat.format(Math.floor(value));
}
