# INGETIN Mobile v0.2

Aplikasi Android personal productivity offline-first.

## Yang sudah diimplementasikan
- Dashboard "Hari Ini"
- Navigasi lima bagian: Hari Ini, Tugas, Habit, Rapor, Pengaturan
- Tambah dan checklist tugas
- Prioritas tugas (Rendah/Normal/Tinggi)
- Kategori tugas (Kuliah/Pribadi/Organisasi)
- Hapus tugas
- Tambah, checklist, dan hapus habit
- Log habit per tanggal di SQLite
- Statistik progres dasar
- Tema Sage & Cream Light dan Dark, preferensi disimpan lokal
- Database lokal SQLite

## Menjalankan
Butuh Node.js LTS. Ekstrak ZIP, buka terminal di folder proyek, lalu:

```bash
npm install
npx expo install --fix
npx expo start
```

Install Expo Go di Android dan scan QR. Untuk build Android mandiri, konfigurasi EAS Build dapat ditambahkan setelah pengujian perangkat.

## Struktur
```text
INGETIN-mobile/
├── app/
│   ├── _layout.tsx
│   └── index.tsx
├── src/db/
├── app.json
├── package.json
└── tsconfig.json
```

## Belum termasuk
Kalender/deadline picker, edit tugas, frekuensi habit mingguan, streak historis, grafik mingguan/bulanan, Pomodoro, countdown, notifikasi terjadwal, jadwal salat, backup/restore JSON. Bagian ini menjadi iterasi berikutnya.


## INGETIN Mobile v0.3 (development)

V0.3 mempertahankan identitas visual Sage & Cream dan database SQLite `INGETIN.db`. Pembaruan task mencakup edit tugas, deadline opsional berformat `YYYY-MM-DD`, filter status (Semua/Aktif/Selesai/Terlambat), dan pengurutan berdasarkan deadline. Inisialisasi tidak lagi membuat ulang habit contoh ketika daftar habit kosong.

### Menjalankan di Android

1. Jalankan `npm install` untuk menyelaraskan dependensi.
2. Jalankan `npx expo install --check` untuk memeriksa kompatibilitas paket Expo.
3. Jalankan `npx expo start -c`, lalu buka project dari Expo Go.
4. Uji edit tugas, deadline, filter, dan penghapusan habit sebelum mengganti project utama.

Catatan: input deadline V0.3 menggunakan format tanggal `YYYY-MM-DD` agar tetap kompatibel tanpa menambah dependency date-picker. Pemilih kalender native dapat menjadi peningkatan berikutnya.
