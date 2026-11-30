# HookKilat MVP — Spesifikasi & Arsitektur (Target 7 Hari)

## 1. Ringkasan Produk
**HookKilat** adalah mikro-SaaS *mobile-first* untuk kreator konten, affiliator (TikTok/Shopee Video), dan seller UMKM Indonesia. User memasukkan tujuan konten, niche, topik/produk, dan gaya bahasa, lalu dalam hitungan detik mendapatkan paket konten siap rekam & posting:
- **3 Opsi Hook 3 Detik Pertama** (lengkap dengan *Hook Visual* + *Hook Audio/Teks*)
- **Kerangka Script Video 15–30 Detik** (Hook → Masalah/Bukti → Solusi/Produk → CTA)
- **Caption Siap Posting + 5 Hashtag Relevan**

## 2. Model Monetisasi "Uang Receh"
- **Trial Gratis:** 1x generate tanpa login (disimpan di `localStorage` + *rate limit* / tracking ringan).
- **Paket Receh (Rp5.000):** 10 Kredit Generate.
- **Paket Hemat (Rp10.000):** 25 Kredit Generate + akses mode **Hard-Selling / Storytelling**.

## 3. Arsitektur Teknis Minimalis
- **Frontend:** Vanilla HTML + Tailwind CSS (via CDN) + JavaScript ringan di `public/index.html` — cepat dimuat di in-app browser TikTok/Instagram, tombol salin instan.
- **Backend:** Node.js (v22+) + Express (`server.js`).
- **Database Ringan (`data/db.json`):** Menyimpan 2 entitas utama:
  - `users`: `{ id, contact (email/WA), token (mis. HK-XXXXX), credits, tier, createdAt, updatedAt }`
  - `transactions`: `{ id, orderId, contact, packageId, amount, credits, status (PENDING|PAID|EXPIRED), qrisPayload, createdAt, paidAt }`
- **AI Engine (`src/generator.js`):**
  - Menggunakan **Gemini API** (`gemini-2.5-flash`) dengan *structured JSON output*.
  - Otomatis jatuh ke **Smart Local Template Engine** jika `GEMINI_API_KEY` belum diisi, sehingga demo/testing tetap berjalan 100% tanpa error.
- **Pembayaran QRIS + Webhook (`src/payments.js`):**
  - Endpoint `POST /api/payments/create` membuat transaksi `PENDING` dan QRIS *payload* (siap disambungkan ke Midtrans/Xendit/Tripay/Duitku).
  - Endpoint `POST /api/payments/webhook` memverifikasi signature (sandbox/production), mengubah status menjadi `PAID`, otomatis menambah kredit user, dan menerbitkan **Kode Akses Unik** (`HK-XXXXX`).
  - Endpoint `POST /api/payments/simulate-paid` khusus mode Sandbox untuk demo hari ke-7 tanpa menunggu KYC live.

## 4. Rencana Eksekusi 7 Hari
- **Hari 1–2:** Finalisasi prompt niche Indonesia & struktur API + database.
- **Hari 3–4:** Bangun UI *mobile-first* & integrasi Gemini API *structured output*.
- **Hari 5:** Integrasi QRIS + *webhook* otomatis + sistem kode akses tanpa login ribet.
- **Hari 6:** Uji coba di HP (browser Chrome, Safari, in-app browser TikTok/IG) & perbaikan bug.
- **Hari 7:** Deploy ke VPS/Railway/Render, siapkan 3 contoh *before-after* nyata, dan demo *end-to-end*.
