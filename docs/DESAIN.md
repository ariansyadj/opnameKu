# Desain OpnameKu — workflow, peran, dan penutup celah Excel

Sumber kebenaran desain ini: bedah file `STOCK_OPNAME_September_2026_KWSN_Konsep.xlsx`
(4 sheet: Data Sistem → Master → Scan → Rekap, 2.084 scan, 25 September 2026, cabang KWSN).

## 1. Workflow resmi (dikunci dari konsep Excel, diperbaiki mesinnya)

1. **Admin impor Laporan Stok iNOX** → menjadi **Snapshot** stok sistem per cabang.
   Snapshot tidak pernah ditimpa; setiap sesi menunjuk ke tepat satu snapshot, jadi
   angka pembanding tidak berubah di tengah opname.
2. **Admin/operator membuat Sesi Opname**: cabang, tanggal, area/rak (opsional),
   snapshot, dan **mode hitung** (blind/terbuka). Status awal `draft`.
3. **Sesi dijalankan** (`berjalan`) → operator scan barcode (scanner USB/Bluetooth
   atau kamera HP). Setiap scan: barcode dinormalkan → dicocokkan ke SKU langsung
   atau alias barcode → tersimpan dengan **waktu + nama operator otomatis**.
4. **Barcode tak dikenal** tidak dibuang: masuk **Antrean Identifikasi**. Admin/operator
   memetakannya sekali ke SKU (menjadi alias permanen) atau menandainya "bukan produk".
5. **Review** (`review`): scan berhenti. Rekap live membandingkan fisik vs sistem per SKU
   (gabungan Master ∪ Data Sistem). Setiap selisih **wajib penjelasan** berkategori
   (barang di area lain, salah SKU, rusak/retur, belum terinput, salah input, cek ulang, lainnya).
6. **Kunci** (`terkunci`, hanya admin): sesi final dan tidak bisa diubah. Bila masih ada
   scan tak dikenal, admin wajib menulis catatan kunci. Ekspor Excel mengikuti format
   baku perbandingan stok (biru 1F4E79, Sesuai E2EFDA, Kurang FFF2CC, Lebih FCE4E4).

## 2. Peran login

| Peran | Hak |
|---|---|
| **Admin** | Semua: master, impor, sesi, kunci sesi, antrean identifikasi, kelola akun |
| **Operator** | Buat sesi, scan, batalkan scan sendiri (dengan alasan), isi penjelasan selisih. Pada sesi **blind**, stok sistem disembunyikan dari operator |
| **Viewer** | Hanya melihat sesi, rekap, dan ekspor |

Mode hitung **blind** adalah saran utama: di Excel, operator melihat stok sistem sambil
menghitung — itu mengundang angka "disesuaikan". Blind memisahkan penghitung dari angka
pembanding; selisih yang muncul adalah selisih yang jujur.

## 3. Celah Excel yang ditemukan → penutupnya di aplikasi

| # | Celah di Excel (bukti dari file konsep) | Penutup di OpnameKu |
|---|---|---|
| 1 | Rekap `COUNTIF` berhenti di baris Scan 1989, scan s/d 2100 → 111 scan tak terhitung | Rekap dihitung dari database, tanpa batas baris; test membuktikan 2.084/2.084 scan terhitung |
| 2 | Barcode EAN 8994463691436 (49×) & …1443 (47×) gagal cocok karena beda tipe angka/teks + rentang resolver Master berhenti di baris 1227 → hilang dari Rekap | Normalisasi barcode di kedua sisi + resolver tanpa rentang; kedua EAN itu kini terpetakan ke INX1555 (sistem 50, scan 49) & INX1556 (47 vs 47 = Sesuai) |
| 3 | 2 scan hasil formulanya "#REF!", 1 scan berisi teks bebas "Battery iPhone 13" | Tidak ada formula di jalur data; scan hanya bisa SKU valid atau status tak dikenal |
| 4 | Kolom Waktu Scan ada tapi kosong semua; tidak ada operator tercatat | `scanned_at` + `scanned_by` otomatis di setiap scan |
| 5 | Catatan identifikasi manual tercecer di kolom H tanpa header (108 baris, mis. "ip x gx") | Antrean Identifikasi resmi + alias permanen; catatan per scan terstruktur |
| 6 | 61 SKU Data Sistem tak ada di Master (tak pernah ter-opname); 598 SKU Master tanpa baris sistem dianggap 0 tanpa tanda | Rekap = gabungan Master ∪ Sistem, dengan kolom Sumber yang menandai sisi yang hilang; laporan impor menyebut SKU sistem yang belum ada di Master |
| 7 | SKU Master duplikat (INX1071-4, INX1505) dan baris Rekap/Master di-hardcode manual | SKU unik ditegakkan database; impor melaporkan duplikat & konflik barcode, menolak diam-diam menimpa |
| 8 | Harga kotor "Rp 875.000 Tampilkan Grup Harga" | Parser impor membersihkan harga dan melaporkan berapa yang dibersihkan |
| 9 | Scan salah tidak bisa dibatalkan tanpa menghapus jejak | Batalkan = `voided` + alasan wajib; baris tidak pernah dihapus (audit utuh) |
| 10 | Scanner double-fire / scan ganda <1 detik langsung menggelembungkan qty | Peringatan konfirmasi untuk scan identik <800 ms |
| 11 | Satu file = satu cabang/periode, disalin-tempel antar orang, versi bercabang | Sesi per cabang/tanggal/area di satu database; banyak operator bisa scan bersamaan ke sesi yang sama |
| 12 | Operator melihat stok sistem saat menghitung (bias) | Mode blind per sesi |
| 13 | Tidak ada status/penanggung jawab: file bisa diedit siapa pun kapan pun | Alur status draft → berjalan → review → terkunci; kunci hanya admin; semua aksi masuk audit_log |

Hasilnya pada data yang sama persis: Excel mengklaim sistem 1.806 / scan 1.779 / selisih −27.
Hitungan benar (ruang lingkup Master): **sistem 2.035 / scan terpetakan 2.079 / selisih +44**,
status **976 Sesuai / 147 Kurang / 121 Lebih**, tak dikenal tersisa **5 scan** (memang tidak
ada di Master sama sekali: 6975471920277, BPFA-G03-000871, BPFA-G03-000869, "BATT IPH 6G", INX1071-1).

## 4. Saran fitur lanjutan (belum di MVP, sengaja ditunda sampai MVP dipakai)

- **Hitung ulang terarah (recount)**: SKU selisih besar otomatis masuk daftar hitung ulang
  oleh operator kedua yang berbeda, sebelum sesi bisa dikunci.
- **Ambang selisih bernilai rupiah**: urutkan selisih dari nilai kerugian terbesar
  (selisih × harga) supaya perhatian ke barang mahal dulu.
- **Mode offline PWA**: scan tetap jalan tanpa internet di gudang, sinkron saat online
  (meniru ketangguhan GudangKu).
- **Integrasi GudangKu**: hasil opname per rak bisa dibandingkan juga dengan posisi rak
  GudangKu, bukan hanya total cabang iNOX.
- **Impor langsung dari iNOX** (API/CSV terjadwal) menggantikan ekspor manual — tetap
  read-only dari sisi iNOX sampai ada persetujuan terpisah.
