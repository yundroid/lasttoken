# Reklam geliri değerlendirmesi

Durum: **yalnızca değerlendirme.** Oyunda reklam kodu yok, GDD'de reklam hâlâ kapsam dışı. Senaryolardan biri seçilirse ayrı bir aşama ve ayrı bir PR olur.
Hazırlandığı tarih: Aralık 2026.

## Öneri

**Senaryo A ile başla: yalnızca oyuncunun isteyerek izlediği ödüllü reklam.** Oyunun en güçlü yanı çarpmadan sonra bir saniyeden kısa sürede yeniden başlamak. Zorunlu reklam tam o ana girer ve oyuncuyu kaçırır. Birkaç hafta gerçek veri topladıktan sonra, oyuncular geri geliyorsa Senaryo B'nin seyrek geçiş reklamı denenebilir.

## Senaryolar

| | Ne gösterilir | Artısı | Eksisi |
|---|---|---|---|
| **A. Ödüllü reklam** | Sonuç ekranında iki isteğe bağlı düğme (aşağıda) | Oyunu bölmez, en yüksek birim gelirli tür | Yalnızca isteyenden gelir |
| **B. A + seyrek geçiş reklamı** | Ek olarak koşular arasında tam ekran reklam | Herkesten gelir | Hızlı yeniden başlamayı bozar, oyuncu kaybettirebilir |
| **C. B + menüde afiş** | Ek olarak menüde ve atölyede küçük afiş | Kurulumu kolay | Birim geliri çok düşük, görünümü bozar |
| **D. Reklamsız sürüm satışı** | B veya C'ye ek, tek seferlik "reklamları kaldır" | Reklamdan rahatsız olandan da gelir | Uygulama içi satın alma gerekir, bu da kapsam dışı |

### A'da reklamın yeri
1. **"Düşünceyi tamamla":** Çarpınca, koşu başına bir kez, reklam izleyip kaldığın yerden devam. Altyapısı hazır: atölyedeki "İkinci düşünce" ile aynı koruma kullanılır.
2. **"Puanı ikiye katla":** Sonuç ekranında o koşunun atölye puanı iki katına çıkar. Rekoru etkilemez.

Günlük sınır koyulmalı (öneri: 5-6), yoksa atölye puanının değeri düşer.

### B'de zorunlu kurallar
- Koşu sırasında, başlamadan hemen önce ve açılışta asla reklam yok. Google Play, oyun sırasında ya da bir bölüm başlarken beklenmedik çıkan tam ekran reklamı yasaklıyor. AdMob da reklamı yalnızca doğal aralarda istiyor.
- En erken 4. koşudan sonra ve en az 3 dakikada bir. 30 saniyeden kısa koşudan sonra hiç.
- Yeni rekor ekranında asla.

## Ne kadar kazandırır?

Hesap: `günlük gelir = günlük oyuncu × kişi başı gösterim × eCPM / 1000` (eCPM: bin gösterimin geliri).

**Aşağıdaki sayılar tahmin değil, varsayımdır.** Türkiye'ye özel güncel eCPM verisi bulunamadı. Kaynaklar aynı ülke için bile iki kattan fazla farklı sayı veriyor.

| Varsayım | Düşük | Yüksek |
|---|---|---|
| Ödüllü: kişi başı günde 0,8 gösterim, eCPM | 1 $ | 5 $ |
| Geçiş: kişi başı günde 2 gösterim, eCPM | 0,5 $ | 2 $ |
| Afiş: kişi başı günde 4 gösterim, eCPM | 0,1 $ | 0,3 $ |

**Günde 1.000 oyuncu için aylık brüt gelir:**

| Senaryo | Düşük | Yüksek |
|---|---|---|
| A | 24 $ | 120 $ |
| B | 54 $ | 240 $ |
| C | 66 $ | 276 $ |

- Gelir oyuncu sayısıyla doğru orantılı: günde 10.000 oyuncu bunun on katı eder.
- ABD ve Batı Avrupa'daki oyuncunun değeri belirgin biçimde yüksek. Ödüllü video için ABD'de 13-30 $, küresel ortalama için 8-18 $ yazan kaynaklar var. Oyunun İngilizce olması bu yüzden önemli.
- C'nin B'ye katkısı küçük; bozduğu görünüme değmez.
- Tablo, reklam yüzünden oyunu bırakanları hesaba katmıyor. B ve C'nin gerçek geliri bu yüzden daha düşük olabilir.

Asıl kaldıraç reklam türü değil, **kaç kişinin ertesi gün geri geldiği.**

## Teknik ve yasal taraf

- **Eklenti:** `@capacitor-community/admob` 9.x Capacitor 9'u destekliyor; ödüllü ve geçiş reklamı ile izin formları içinde. En az Android 8 (API 26) ve iOS 16 istiyor. Android projesinin alt sınırı zaten API 26.
- **Web sürümü:** AdMob tarayıcıda çalışmaz. Google'ın web oyunları için reklamı kapalı beta ve başvuru istiyor. Web sürümü deneme ve tanıtım için reklamsız kalsın.
- **İzin:** Avrupa'daki oyunculara izin formu, iPhone'da takip izni sorusu gerekir. İzin vermeyene kişiselleştirilmemiş reklam gösterilir.
- **Gizlilik:** Oyun şu an hiçbir veri göndermiyor. Reklam kütüphanesi cihaz kimliği gönderir; gizlilik metni ve mağaza veri formları değişir. "Ağ seni yalnızca cihazında tanır" sözü ağ için doğru kalır, reklam için kalmaz. Bu fark açıkça yazılmalı.
- **Yaş:** Hedef kitle çocukları içerirse reklam kuralları çok daha sıkı. Mağazada 13+ seçmek işi kolaylaştırır.
- **Çevrimdışı:** Bağlantı yoksa reklam düğmeleri hiç görünmemeli.
- **Kimlikler:** Geliştirmede yalnızca Google'ın deneme kimlikleri kullanılır. Kendi reklamına tıklamak hesabı kapattırabilir.

## Senin yapman gerekenler (reklama karar verirsen)
1. AdMob hesabı aç, ödeme ve vergi bilgilerini gir.
2. Oyunu mağazada yayınla. Reklam hesabı uygulamayı incelemeden tam gösterim vermeyebilir.
3. Gizlilik metni için herkese açık bir sayfa adresi belirle (Aşama 5'te taslağı hazırlanacak).

## Kaynaklar
- [AdMob: uygun olmayan geçiş reklamları](https://support.google.com/admob/answer/6201362?hl=en)
- [AdMob: ödüllü reklam kuralları](https://support.google.com/admob/answer/7313578?hl=en)
- [Google Play: reklam deneyimi kuralları](https://support.google.com/googleplay/android-developer/answer/12271244)
- [Apple: takip izni](https://developer.apple.com/support/user-privacy-and-data-use/)
- [AdMob eklentisi](https://github.com/capacitor-community/admob)
- [Google: web oyunları için reklam (beta)](https://developers.google.com/ad-placement/docs/beta)
- eCPM aralıkları: [Playio 2026](https://blog.playio.co/mobile-game-ecpm-benchmarks-2026), [Playwire](https://www.playwire.com/blog/admob-ecpm-benchmarks-what-publishers-should-expect), [Applixir](https://www.applixir.com/?p=4289)

Mağaza ve reklam kuralları sık değişir; uygulamadan önce bu sayfalar yeniden okunmalı.
