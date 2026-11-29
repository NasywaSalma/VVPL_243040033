# Tugas 08 – Pengujian Unit dan TDD

## Identitas
- Nama: Nasywa Nur Afiffah Salma
- NPM: 243040033
- Kelas: B
- Paket kasus: U8 versi 1.0

## Lingkungan
- Node.js: 18 atau lebih baru
- Modul: JavaScript ESM
- Test runner: `node:test` (bawaan Node.js)
- Dependensi eksternal: tidak ada

## Instalasi dan pengujian
```bash
npm test
```
Menjalankan satu berkas test:
```bash
npm run test:one
```

## Batas unit
Unit yang diuji adalah fungsi `submitEnrollment`. Port idempotency, seat, dan enrollment diganti double dalam memori. Tidak ada jaringan, database nyata, antarmuka web, pembayaran, persetujuan PA, atau permintaan paralel.

## Test doubles
- Fake: penyimpanan klaim, hasil, kursi, dan enrollment dalam memori.
- Stub: opsi `seats: 0` dan `saveFails: true` untuk memaksa kondisi tertentu.
- Spy: penghitung pemanggilan port untuk memeriksa efek samping.

## Mutation manual
Pada salinan/branch sementara, ubah pemeriksaan fingerprint pada `submitEnrollment` sehingga payload berbeda tidak lagi menghasilkan `IDEMPOTENCY_CONFLICT`. Jalankan:
```bash
node --test --test-name-pattern="UT03" 
```
Catat assertion perilaku yang gagal. Setelah itu pulihkan implementasi yang benar dan jalankan `npm test`.

## Batasan
Pemanggilan diasumsikan berurutan. Unit test ini tidak membuktikan atomisitas transaksi atau race condition pada storage.
