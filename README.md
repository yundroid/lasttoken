# Last Token

Telefonu eğerek oynanan, birinci şahıs, sonsuz refleks oyunu. Tasarım belgesi: [docs/GDD.md](docs/GDD.md).

```
npm install
npm run dev        # geliştirme sunucusu
npm run check      # lint, tip kontrolü, testler, derleme
```

`?debug=1` geliştirici panelini açar, `?seed=7` dünyayı sabitler.

## GitHub Pages'i açmak (bir kez)

1. **Depo görünürlüğü:** Ücretsiz GitHub planında Pages yalnızca herkese açık depolarda çalışır. Depo gizliyse **Settings → General → Danger Zone → Change visibility** ile açık yap ya da özel depoda Pages'e izin veren bir plan kullan.
2. **Settings → Pages → Build and deployment → Source:** `GitHub Actions` seç.
3. **Actions → Deploy to GitHub Pages → Run workflow** ile (ya da `main` dalına birleştirerek) yayını başlat.
4. Adres: `https://yundroid.github.io/lasttoken/`

`main` dalına her birleştirme siteyi günceller.

## Android

**Hazır APK:** GitHub'da **Actions → Android APK** altında son başarılı çalışmayı aç, en alttaki **Artifacts** bölümünden `last-token-debug.apk` dosyasını indir (GitHub'a giriş gerekir). Bu yalnızca deneme sürümüdür. Her derleme farklı bir deneme imzası taşır; "uygulama yüklenmedi" uyarısı alırsan önce eski sürümü kaldır (rekor silinir).

**Bilgisayarda derlemek:** Node.js 24, güncel Android Studio ve Android SDK 37 gerekir.

```
npm ci
npm run android        # oyunu derler, android/ içine kopyalar
npx cap open android   # Android Studio'yu açar, oradan Run
```

Oyun kodu her değiştiğinde `npm run android` yeniden çalıştırılmalı.
