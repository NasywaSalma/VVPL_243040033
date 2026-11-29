# Catatan penyusunan laporan Tugas 08

Dokumen laporan final perlu dilengkapi setelah test benar-benar dijalankan dan riwayat Git dibuat.

## Matriks aturan dan test
| Aturan | Test |
|---|---|
| U8-R01 | UT07, UT08, UT09, UT10 |
| U8-R02 | UT03, UT11 |
| U8-R03 | UT01 |
| U8-R04 | UT02, UT11, UT12 |
| U8-R05 | UT03 |
| U8-R06 | UT04 |
| U8-R07 | UT05, UT06 |
| U8-R08 | Batasan unit pada README dan laporan |

## Hasil aktual
Isi jumlah lulus/gagal dari output terminal setelah menjalankan `npm test` sebanyak dua kali. Jangan mengarang hasil run.

## Bukti TDD
Catat hash commit red, green, dan refactor dari Git yang benar-benar dibuat. Jangan membuat hash atau log fiktif.

## Jurnal TDD (draf 200–300 kata; sesuaikan dengan pengalaman aktual)
Pada pengerjaan Tugas 08, saya menggunakan pendekatan Test-Driven Development (TDD) dengan siklus red, green, dan refactor. Batas unit ditetapkan pada fungsi `submitEnrollment`, sedangkan penyimpanan idempotency, reservasi kursi, dan penyimpanan enrollment diganti dengan test double dalam memori. Pemisahan ini membuat pengujian dapat dijalankan tanpa jaringan maupun basis data nyata.

Keputusan desain utama adalah menggunakan kombinasi `studentId` dan `term` sebagai scope idempotency, sedangkan fingerprint dibentuk dari `studentId`, `classId`, dan `term` dengan urutan tetap. Dengan demikian, permintaan yang sama dapat mengembalikan hasil pertama, sementara penggunaan key yang sama untuk payload berbeda menghasilkan konflik. Pemeriksaan replay dilakukan sebelum reservasi kursi agar permintaan ulang tidak menimbulkan efek samping.

Kesulitan yang perlu diperhatikan adalah menjaga konsistensi kursi ketika proses penyimpanan enrollment gagal. Karena itu, test memeriksa bahwa fungsi `release` dipanggil tepat satu kali dan klaim sementara dibersihkan sehingga retry dapat dilakukan. Test batas panjang key juga memastikan validasi dilakukan sebelum port dipanggil.

Setelah menjalankan seluruh test, saya akan mencatat hasil aktual, memperbaiki perilaku yang belum sesuai, dan melakukan mutation dengan menonaktifkan pemeriksaan fingerprint. Hasil mutation digunakan untuk menilai apakah assertion benar-benar mampu mendeteksi pelanggaran kontrak. Refactor hanya dilakukan jika ada perbaikan struktur yang diperlukan tanpa mengubah perilaku.
