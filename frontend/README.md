# Frontend – Sistem Antrian RS Ummu Hani

Antarmuka web untuk Kiosk ambil tiket, Display ruang tunggu, Panel Loket, dan Panel Admin.
Dibangun dengan Next.js 16 (App Router), Tailwind CSS 4, dan JavaScript.

## Menjalankan di komputer lokal

1. Pasang dependensi: `pnpm install`
2. (Opsional) salin `.env.example` menjadi `.env.local` bila alamat Backend bukan `http://localhost:3001`.
3. Jalankan Backend terlebih dahulu (folder `backend`), lalu: `pnpm dev`
4. Buka `http://localhost:3000/kiosk` atau `http://localhost:3000/login`.

Browser selalu memanggil `/api/...` di alamat Frontend; Next.js meneruskannya ke Backend
(lihat `next.config.mjs`). Karena itu Kiosk, TV, dan komputer loket cukup membuka alamat server Frontend.

## Perintah

| Perintah | Kegunaan |
| --- | --- |
| `pnpm dev` | Server development di port 3000 |
| `pnpm build` lalu `pnpm start` | Build dan jalankan versi produksi |
| `pnpm test` | Menjalankan seluruh tes (Vitest + React Testing Library) |
| `pnpm test:watch` | Tes otomatis diulang setiap file disimpan |
| `pnpm lint` | Pemeriksaan kode dengan ESLint |

## Struktur

- `src/app/` – halaman (`kiosk`, `login`, `dashboard`)
- `src/lib/api.js` – satu pintu untuk semua panggilan ke Backend
- `src/app/fonts/` – font Plus Jakarta Sans (disimpan lokal agar build tidak butuh internet)
- `tests/` – tes otomatis
