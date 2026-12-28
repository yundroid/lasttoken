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
