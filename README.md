# Wada

Sanzo Wada'nın *A Dictionary of Color Combinations* (159 renk, 348 kombinasyon) sözlüğü üzerine kurulu, `#F4F1EA` zeminli, TR/EN destekli minimalist renk karar aracı.

- **Tekil veya kombinasyon kararı:** Nesnenin formu ve malzemesine göre tek renk (`mono`, 1–159) veya çoklu palet (`combo`, 1–348) önerir; kısa bir gerekçe (`reason`) ve 60/30/10 oran + tipografi önizlemesi sunar.
- **Tek dokunuşla dışa aktarma:** HEX, CSS değişkenleri (`:root`) ve Canvas PNG kartı.
- **Çevrimdışı yedek & arşiv:** Ağ yoksa deterministik cihaz içi Wada yedeğine düşer; favoriler (`wada.favorites.v2`) sorgu notu ve tarihle saklanır.

## Frontend & Android (Capacitor)

```powershell
npm install
npm run dev
```

Android debug APK derlemek için (isteğe bağlı olarak `.env` dosyasında `VITE_WORKER_URL` tanımlanabilir; bkz. `.env.example`):

```powershell
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```

Çıktı: `android/app/build/outputs/apk/debug/app-debug.apk`

İkonları `resources/icon-source.jpeg` üzerinden yeniden üretmek için:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\make-icons.ps1
```

## Cloudflare Worker (`wada-worker/`)

`GEMINI_API_KEY` yalnızca Cloudflare Worker secret'ında tutulur; istemciye veya APK'ye gömülmez.

```powershell
cd wada-worker
npm install
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

Endpoint: `POST /decide` → `{ "query": "termos", "lang": "tr", "excludeIds": [] }`
Yanıt: `{ "mode": "mono" | "combo", "id": 158, "reason": "..." }`
