# Last Token: Claude Code başlangıç promptu

Bu depoda sıfırdan bir mobil oyun yazacaksın. Aşağıdaki belge oyunun tek doğru kaynağıdır.

**İlk işin:** Bu metni `docs/GDD.md` olarak kaydet. Komutları, mimariyi ve değişmez kuralları özetleyen kısa bir `CLAUDE.md` yaz. Sonra yalnızca **Aşama 1**'i uygula, PR aç ve dur. Ben telefonda deneyip onay vermeden sonraki aşamaya geçme.

Benimle Türkçe konuş. Kod, değişken adları ve commit mesajları İngilizce olsun.

---

## 1. Oyun nedir

**Ad:** Last Token (değişebilir; adı tek bir sabitte tut)
**Tür:** Birinci şahıs, sonsuz, giderek hızlanan refleks oyunu
**Platform:** iOS ve Android, yatay ekran, çevrimdışı çalışır
**Tek cümle:** Sen bir yapay zekânın zihninde ilerleyen bir sinyalsin; ağ, oynayışını öğrenip sana karşı kullanıyor.

**Hikâye:** Modele bir soru soruldu. Sen cevaba dönüşmeye çalışan sinyalsin. Katmanlardan geçiyorsun. Çarparsan düşünce yarım kalır.

**Oyuncuda bırakması gereken his:** Hız, akış, kıl payı kurtulma ve "bu oyun beni tanıyor" şüphesi.

## 2. Değişmez kurallar

1. Ekranda araç veya karakter yok. Yalnızca tam ortada küçük bir ışık noktası var.
2. Çarpışma alanı küçük: başlangıç yarıçapı 0,18 birim. Bloklar en az 1 birim genişliğinde. Oyuncu "oradan geçerdim" dediği yerden gerçekten geçebilmeli.
3. Ana kontrol telefonu eğmek. Dokunmatik ve klavye yedek kontroldür.
4. Her an geçilebilir en az bir yol vardır. Hiçbir olay, zorluk ayarı veya öğrenme sistemi bunu bozamaz.
5. Çarpmadan yeniden oynamaya geçiş 1 saniyeden kısa sürer.
6. Oyun mantığı çizimden bağımsızdır, sabit adımla çalışır ve aynı seed ile aynı sonucu verir.
7. Ayar sayıları koda dağılmaz, `src/config/` altında toplanır.

## 3. Özgünlük sınırları

Oyun, sonsuz kaçış türünden ilham alıyor ama hiçbir oyunun kopyası olmayacak. Özellikle "Voxel Rush: 3D Racer" oyununa benzemesin:

- Adında "Voxel" veya "Rush" geçmesin.
- Beyaz-gri dünya, siyah bloklar, yeşil-mor renk kayması kullanma.
- Eğik köşeli HUD yazıları, dairesel "throttle" göstergesi, soldan listeli siyah mağaza menüsü kullanma.
- Olay ve güç adlarını, simgeleri, metinleri veya sesleri taklit etme.
- Başka oyunlardan dosya kullanma. Üçüncü taraf her font, ses ve kütüphaneyi lisansıyla `THIRD_PARTY.md` içine yaz.

## 4. Kontrol: eğme

Telefon direksiyon gibi tutulur. Sola yatırınca sola, sağa yatırınca sağa gidilir.

- Dönüş açısını yerçekimi vektöründen hesapla. `deviceorientation` beta/gamma değerlerine doğrudan güvenme; yatay tutuşta sıçrama yapabilir.
- iOS ve Android'de eksen işaretleri farklı olabilir. Bunu tek bir `TiltInput` modülünde çöz ve birim testi yaz.
- İki yatay yönü de destekle (`landscape-left`, `landscape-right`).
- Koşu başında mevcut tutuş sıfır noktası olur. Duraklatma menüsünde "Yeniden ayarla" bulunsun.
- Başlangıç değerleri: ölü bölge 1,5°, tam dönüş 25°, hafif eğri (üs 1,3), yumuşatma yaklaşık 60 ms. Gecikme hissi oluşursa yumuşatmayı azalt.
- Ayarlar: hassasiyet, ters çevirme, kontrol türü (eğme / dokunma).
- iOS'ta hareket izni kullanıcı dokunuşuyla istenir. İzin reddedilirse dokunmatik kontrole geç ve nedenini kısaca söyle.
- Dokunma: ekranın sol/sağ yarısını basılı tut. Klavye: ok tuşları veya A/D.

Dönüşte kamera ve ufuk yatar. Ayarlardaki "Hareketi azalt" seçeneği yatmayı, sarsıntıyı ve hız efektlerini kısar.

## 5. Temel oynanış

- Yatayda sınırsız bir düzlemde ilerlersin. Bloklar çevrende üretilir, arkada kalanlar havuza döner.
- Hız otomatik artar: önce hızlı, sonra giderek yavaşlayan bir eğriyle. Üst sınırı vardır.
- **Puan:** mesafe + yakın geçiş + halüsinasyon + tahmin kapısı.
- **Yakın geçiş:** Bir bloğun 0,6 biriminden yakın geçmek kombo başlatır. 2 saniye içinde yenisi gelirse çarpan artar (en çok x8). Süre dolunca sıfırlanır.
- Çarpınca kısa bir "düşünce koptu" efekti, sonra sonuç ekranı.
- Koşu hedefi: yeni oyuncu 20-40 saniye, alışan oyuncu 2-3 dakika.

### Adil üretim

Üretici önce hareketli bir **güvenli yol** çizer, sonra blokları onun dışına yerleştirir. Yolun yatay değişimi, oyuncunun o hızda yapabileceği en yüksek yatay hareketin %60'ını geçmez. Yolun genişliği zorlukla daralır ama belirlenen alt sınırın altına inmez.

Bunu kanıtlayan bir otomatik oyuncu yaz. Testte 200 farklı seed ile 10.000'er metre koşsun ve hiç çarpmasın. Test her PR'da çalışsın.

## 6. İmza özellik: seni öğrenen ağ

Bu gerçek bir yapay zekâ modeli değil. Cihazda çalışan, basit ve açıklanabilir bir istatistik sistemi. İnternete veri göndermez.

**İzlenen alışkanlıklar** (üstel ortalama, son kararlar daha ağır):
- Engelden kaçarken sağ / sol tercihi
- Erken mi, geç mi kaçıldığı
- Dar boşluğu mu, geniş boşluğu mu seçtiği
- Eğme sertliği

**Tepkiler:**
- Hep sağa kaçan oyuncunun sağında yoğunluk artar, güvenli yol daha sık soldan geçer.
- Hep geniş boşluğu seçen oyuncuya geniş ama puansız, dar ama ödüllü yollar sunulur.
- Alışkanlık değişirse ağ da birkaç saniye içinde uyum sağlar.

**Sınırlar:** Etki ilk 15 saniyede kapalı. Engel yoğunluğunu en çok %35 değiştirir. Güvenli yolu asla kapatmaz.

**Oyuncuya görünürlüğü:** Bu özellik fark edilmezse yok sayılır.
- HUD'da küçük bir "tahmin edilebilirlik" yüzdesi
- Arada kısa bir mesaj: "Sağa kaçacağını biliyordum."
- Sonuç ekranında tek cümlelik analiz: "Kaçışlarının %78'i sağa. Ağ seni çözdü."
- Tahmin edilebilirlik düşükken puan çarpanı artar. Böylece oyuncu alışkanlığını bilerek kırar.

## 7. Diğer mekanikler

**Halüsinasyon (Aşama 3):** Bazı bloklar sahtedir, içinden geçilir. İpucu ince bir titreşim ve hafif kayan dokudur. Yalnızca renkle ayırt edilmez. İçinden geçmek yüksek puan verir. Gerçek blok asla sahte gibi görünmez.

**Tahmin kapıları (Aşama 3):** Yol ikiye ayrılır: "%80 güvenli, x1" ve "%20 güvenli, x5". Yüzde, kapıdan sonraki bölümün zorluğunu gösterir. Riskli yol da her zaman geçilebilir.

**Dikkat modu (Aşama 3):** Yakın geçişlerle dolan bir enerji. Çift dokununca 2,5 saniye zaman yavaşlar ve güvenli yol hafifçe parlar.

**Olaylar (Aşama 4):** 20-30 saniyede bir, 6-8 saniye sürer, önceden haber verilir.
- *Bağlam kaybı:* görüş mesafesi kısalır
- *Gürültü:* küçük parçalar havada uçuşur, zararsızdır
- *Yeniden eğitim:* bloklar yer değiştirir, yakına gelmeden durur
- *Aşırı ısınma:* hız artar, puan ikiye katlanır

## 8. Dünya ve görünüm

Klasik siyah-neon veya "Matrix" görünümünden kaçın. Her katmanın kendi ışığı, rengi ve blok biçimi olsun. Düşük poligon, sisli derinlik, büyük ve okunaklı şekiller.

| Katman | Görünüm | Bloklar |
|---|---|---|
| 1. Veri Şehri | Sıcak gün doğumu, kehribar gökyüzü, petrol mavisi zemin | Üst üste dizilmiş kayıt kuleleri |
| 2. Bağlantı Ormanı | Derin yeşil, açık limon ışık | Dallanan düğümler, gövdeler |
| 3. Bellek Arşivi | Bordo ve krem | Sonsuz raflar, kayan çekmeceler |
| 4. Rüya Katmanı | Şeftali ve turkuaz, tersine dönen kurallar | Yarım kalmış, birbirine karışmış nesneler |

- Engeller zeminden ve gökyüzünden ilk bakışta ayrılmalı. Güzellik ile okunabilirlik çatışırsa okunabilirlik kazanır.
- Biçimler karmaşık olsa da çarpışma alanları kutu olsun ve görünen biçimden büyük olmasın.
- HUD az yer kaplasın: puan, hız, kombo, tahmin edilebilirlik, duraklat. Çentik ve güvenli alanlara uy.
- Türkçe karakterleri destekleyen, uygulamaya gömülü bir font kullan.

**Ses:** Müzik hızla birlikte katman kazanır. Yakın geçişte kısa bir ses ve hafif titreşim. Ses ve titreşim ayrı ayrı kapatılabilir.

**Dil:** Türkçe ve İngilizce. Metinler tek bir çeviri dosyasında.

## 9. Teknik yapı

- TypeScript (strict), Vite, Three.js
- iOS / Android paketi için Capacitor
- Birim testleri için Vitest, ekran testi için Playwright
- Oyun motoru veya arayüz framework'ü ekleme. Yeni bağımlılık eklemeden önce gerekçesini yaz.
- Sürümleri ve Capacitor, iOS, Android izin ayrıntılarını ezberden yazma; güncel resmî belgelerden doğrula.

```
src/
  config/     ayar sayıları, katman renkleri
  core/       durum, sabit adımlı döngü, seed'li rastgelelik
  world/      güvenli yol, blok üretimi, çarpışma
  adapt/      alışkanlık modeli ve tepkileri
  input/      eğme, dokunma, klavye
  render/     sahne, kamera, bloklar, efektler
  audio/
  ui/         HUD, menüler, sonuç ekranı
  i18n/
  storage/    rekor, ayarlar (sürüm numaralı kayıt)
tests/
docs/
```

`core`, `world` ve `adapt` Three.js veya DOM içe aktarmaz.

**Performans:** Orta seviye bir telefonda 60 FPS hedefle. Blokları `InstancedMesh` ile çiz, koşu sırasında yeni nesne üretme, piksel oranını en çok 2 yap. Kare hızı düşerse çözünürlüğü otomatik azalt. Mantık 120 Hz sabit adımla çalışsın; hızlı giderken blokların içinden atlanmasın.

**Uygulama arka plana geçince** oyun durur, geri dönünce 3 saniyelik geri sayım yapılır.

**Geliştirici paneli** (`?debug=1`): FPS, seed, hız, eğme açısı, güvenli yolu göster, alışkanlık değerleri, ayar kaydırıcıları.

## 10. Sunucuda çalışma ve deneme

Bulut oturumunda çalışıyorsun. Orada gerçek telefon, hareket sensörü veya Xcode olmadığını varsay.

- Eğme kontrolünü sahte sensör verisiyle test et. Gerçek his için bana kısa bir telefon deneme listesi ver.
- GitHub Actions: her PR'da lint, tip kontrolü, testler ve derleme.
- `main` dalını GitHub Pages'e yayınlayan bir iş akışı kur. Böylece oyunu HTTPS üzerinden telefon tarayıcısında, eğme kontrolüyle deneyebileyim. Benim elle açmam gereken GitHub ayarlarını tek tek yaz. Vite `base` yolunu buna göre ayarla.
- Doğrulayamadığın şeyi "çalışıyor" diye yazma. PR'da "denendi" ve "telefonda denenmeli" diye ayır.
- iOS derlemesini ben Mac'te Xcode ile yapacağım. Aşama 5'te adımları `docs/RELEASE.md` içine yaz.
- Anahtar, sertifika veya parola depoya girmez.

## 11. Aşamalar

**Aşama 1: Oynanabilir çekirdek**
Proje kurulumu, sabit adımlı döngü, güvenli yol ve üretici, çarpışma, eğme + dokunma + klavye, yatan kamera, ortadaki ışık noktası, Veri Şehri'nin sade hâli, puan, yakın geçiş kombosu, çarpma ve hızlı yeniden başlama, rekor, geliştirici paneli, Actions ve Pages.
*Bitti sayılması için:* testler geçiyor, otomatik oyuncu 200 seed'de çarpmıyor, oyun telefonda Pages adresinden açılıp eğerek oynanıyor.

**Aşama 2: Seni öğrenen ağ**
Alışkanlık modeli, tepkiler, HUD yüzdesi, mesajlar, sonuç analizi. Testte sürekli sağa kaçan bir sanal oyuncu ile dengeli bir oyuncunun farklı dünyalar aldığını göster.

**Aşama 3: Derinlik**
Halüsinasyon, tahmin kapıları, dikkat modu, ses, titreşim, ilk açılışta 20 saniyelik oynayarak öğrenme.

**Aşama 4: Dünya**
Diğer üç katman, olaylar, menüler, ayarlar, puanla açılan ışık noktası görünümleri, koşularda kazanılan puanla alınan kalıcı özellikler (Atölye), İngilizce.

**Aşama 5: Mağaza hazırlığı**
Capacitor projeleri, ikon ve açılış ekranı, gizlilik metni taslağı, mağaza açıklaması, sürüm adımları.

**Şimdilik kapsam dışı:** reklam, uygulama içi satın alma, hesap, çevrimiçi skor tablosu, çok oyunculu.

## 12. Çalışma biçimi

- Her aşama ayrı dal ve ayrı PR. Küçük, anlamlı commit'ler.
- Kararsız kaldığın küçük konularda makul olanı seç ve PR'da belirt. Oynanışı kökten değiştirecek konularda bana sor.
- Hisle ilgili sayılar başlangıç tahminidir, telefonda denedikçe değişecek. Kolay ayarlanabilir yap.
- PR açıklaması: ne eklendi, telefonda nasıl denerim, bilinen eksikler.

Şimdi `docs/GDD.md` ve `CLAUDE.md` dosyalarını oluştur, Aşama 1 için kısa planını yaz ve uygulamaya başla.
