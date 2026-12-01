# NYX PROJECT — terminal toolkit

Toolkit terminal untuk layanan seluler. Modul pertama: **bima** (Tri / IOH) — cek pulsa/kuota, katalog paket, **beli via QRIS**, paket darurat.

Satu brand dengan **NYX** (bot WhatsApp) — semua tooling pribadi berkumpul di sini.

```bash
nyx status               # modul default (bima)
nyx bima status          # eksplisit; `nyx status` / `nusa status` juga jalan
```

Menambah operator baru = menambah satu modul di `lib/` (mis. `lib/tsel.mjs`) lalu daftarkan di dispatch — nama perintah, banner, dan installer tidak perlu diubah.

## Modul tsel (Telkomsel) — baru

Login lewat CIAM (OTP SMS), lalu API `tdw.telkomsel.com` dengan header terenkripsi AES-128-OFB.

```bash
nyx tsel login 0812xxxxxxx   # kirim OTP
nyx tsel verify 123456       # simpan sesi di ~/.nyx/tsel-session.json
nyx tsel status              # pulsa, masa aktif, poin, kuota per bucket
nyx tsel paket               # penawaran (recommended/v2)
nyx tsel detail <id>         # detail paket
nyx tsel info                # tier, LOS, ARPU
nyx tsel poin                # poin + mutasi terakhir
nyx tsel reward [hal]        # katalog reward poin (--maks N, --kategori X)
nyx tsel profil              # brand, priceplan, masa aktif (--puk untuk PUK)
nyx tsel game                # 75 voucher game (--cari <kata>)
nyx tsel voucher             # 13 voucher fisik
nyx tsel riwayat             # riwayat transaksi
nyx tsel beli <id>           # QRIS: keluar order id + link gambar QR (berlaku 30 menit)
nyx tsel logout
```

Status uji per 1 Des 2026, nomor 081225126143:

| Fitur | Status |
|---|---|
| Login OTP + OAuth | ✅ jalan |
| `status` (pulsa Rp0, aktif 21 Des 2026, poin 12.105 Gold, DATA 1.62 GB) | ✅ data asli |
| `paket` (11 penawaran Super Seru) | ✅ data asli |
| `detail` | ✅ data asli |
| `beli` (QRIS) | ✅ teruji: order Rp2.500 → QR Midtrans → dibayar → masa aktif 21 → **26 Des 2026** |
| `info` (tier GOLD, LOS 766 hari, ARPU Rp85.833) | ✅ data asli |
| `poin` (12.105 · Gold, mutasi per bulan) | ✅ data asli |
| `reward` (1.770 item, 177 halaman, 16 kota) | ✅ data asli; `--maks 12000` menyisir 5 halaman; filter `category=Dine` |
| `profil` (simPATI, PP Telkomsel Lite New Sales, grace 26/12/2026) | ✅ data asli, PUK disamarkan |
| `game` (75 game: ML, FF, Google Play, Roblox) | ✅ data asli |
| `voucher` (13 nominal, 10K–100K) | ✅ data asli |
| `riwayat` | ⚠️ endpoint jalan (`/api/payment-history`), tapi server balas `00001 Success without data` walau paket sudah aktif |
| Tukar poin (redeem) | ❌ endpoint belum ketemu. `poin-catalog/v4/coupon` hidup tapi `LOYALTY_COUPON_NOT_FOUND`; `shopping-cart/create` minta `businessproductid`; `poin-catalog/v2` minta `keyword`+`poin_amount` lalu 500 |

Perbedaan dengan modul bima: Telkomsel memakai CIAM + token OAuth, bukan JWT + `x-imi-*`; kuota dibagi per *bucket* (DATA/VOICE/SMS/MONETARY), dan poin memakai Telkomsel Poin (bukan BonsTri).

## Modul steam — baru

Toko Steam tanpa API key dan tanpa login. Semua data dari endpoint publik `store.steampowered.com` dan `api.steampowered.com`.

```bash
node dist/nyx-steam.mjs cari hades            # cari aplikasi, sudah berikut harga
node dist/nyx-steam.mjs info 1145360          # detail: harga, genre, platform, Metacritic
node dist/nyx-steam.mjs diskon --maks 10      # yang sedang diskon, urut persentase
node dist/nyx-steam.mjs pantau 1145360        # catat harga saat ini
node dist/nyx-steam.mjs pantau 1145360 --target 50000   # tandai batas harga
node dist/nyx-steam.mjs daftar                # semua yang dipantau
node dist/nyx-steam.mjs hapus 1145360
node dist/nyx-steam.mjs berita 1145360 --n 5
node dist/nyx-steam.mjs pemain 730              # pemain online sekarang
node dist/nyx-steam.mjs pasar 730 "AK-47 | Redline (Field-Tested)"   # harga pasar
node dist/nyx-steam.mjs profil Valve            # profil publik
node dist/nyx-steam.mjs terlaris / baru / segera
```

Flag umum: `--json` untuk keluaran mentah, `--cc=id|us|sg` untuk region harga.

Catatan:

- Harga dari Steam dikirim dalam satuan minor (sen), jadi `59900000` = Rp599.000. Formatter menangani ini.
- `pantau` menyimpan riwayat di `~/.nyx/steam-watch.json` (mode 600). Steam tidak punya endpoint harga historis, jadi riwayat dibangun dari catatan sendiri, maksimal 180 titik per appid.
- Kalau `--target` ditentukan, `pantau` keluar dengan **kode 1** saat harga belum menyentuh target, dan **0** saat tercapai — praktis untuk cron:

```bash
*/6 * * * * node ~/.nyx/nyx-steam.mjs pantau 1245620 --target 350000 || true
```

Hasil uji 1 Des 2026 (region ID): pencarian, detail, diskon, pantau, riwayat, berita, jumlah pemain, harga pasar, dan profil publik semuanya mengembalikan data asli. Harga Hades Rp51.749 (−75%) cocok dengan halaman tokonya; CS2 tercatat 955.011 pemain saat diuji.

### Yang terbuka, yang tertutup

| Data | Endpoint | Status |
|---|---|---|
| Harga & detail aplikasi | `/api/appdetails` | ✅ |
| Pencarian toko | `/api/storesearch` | ✅ |
| Diskon, terlaris, rilis baru, segera hadir | `/api/featuredcategories` | ✅ |
| Berita | `ISteamNews/GetNewsForApp` | ✅ |
| Pemain online | `ISteamUserStats/GetNumberOfCurrentPlayers` | ✅ |
| Harga item pasar | `market/priceoverview` | ✅ |
| Profil publik | `community/id|profiles/…?xml=1` | ✅ (sesuai privasi) |
| Ulasan | `/appreviews` | ❌ 302 → halaman depan |
| Daftar game di akun | `community/…/games?xml=1` | ❌ butuh login |
| Wishlist | `/wishlist/…/wishlistdata/` | ❌ butuh login |
| Pencapaian | `community/…/stats/…?xml=1` | ❌ butuh login |
| Daftar seluruh aplikasi | `ISteamApps/GetAppList` | ❌ interface tidak ada lagi |
| Kunci API (profil via API resmi) | `ISteamUser/GetPlayerSummaries` | butuh key gratis |


## Modul epic — baru

Toko Epic tanpa login. Dua endpoint publik: `freeGamesPromotions` untuk daftar mingguan, dan GraphQL `launcher.store.epicgames.com` untuk pencarian serta harga.

```bash
node dist/nyx-epic.mjs gratis            # yang sedang gratis + tanggal berakhir + menyusul
node dist/nyx-epic.mjs cari hades        # pencarian toko
node dist/nyx-epic.mjs diskon --maks 5   # urut persentase
node dist/nyx-epic.mjs info "hades"      # satu hasil + tautan halaman
```

Catatan:

- `store.epicgames.com` diblokir Cloudflare untuk permintaan non-browser. Yang dipakai host launcher, sama seperti aplikasi Epic Launcher.
- Bentuk harga tidak seragam: Indonesia memakai rupiah dikali 100 (`20699900` = Rp206.999), Amerika memakai sen (`399` = $3.99). `fmtPrice` kadang null, formatter menebak dari `--cc`.
- Yang belum: klaim otomatis, pustaka akun, riwayat pesanan. Itu butuh OAuth Epic.


## Modul ytm — baru

YouTube Music tanpa login dan tanpa OAuth. Halaman publiknya membawa `INNERTUBE_API_KEY` dan `clientVersion`; keduanya dipakai untuk memanggil endpoint internal `youtubei/v1` yang sama dengan web.

```bash
node dist/nyx-ytm.mjs cari "frieren opening"
node dist/nyx-ytm.mjs cari yoasobi --jenis album     # lagu|video|album|artis|playlist
node dist/nyx-ytm.mjs lirik M4-XU0a2hf0
node dist/nyx-ytm.mjs artis yoasobi                  # bio, lagu teratas, album, single
node dist/nyx-ytm.mjs album "E-SIDE 2"               # tracklist + durasi
node dist/nyx-ytm.mjs diskografi tulus       # semua rilis artis (12 untuk Tulus, 58 untuk YOASOBI)
node dist/nyx-ytm.mjs playlist "VLPL…"      # seluruh isi playlist
node dist/nyx-ytm.mjs jelajah               # rilisan baru, genre, trending
node dist/nyx-ytm.mjs genre                 # 27 suasana & genre
node dist/nyx-ytm.mjs genre Gaming          # isi satu genre
node dist/nyx-ytm.mjs baru                  # rilis baru
node dist/nyx-ytm.mjs terkait M4-XU0a2hf0   # lagu terkait, playlist, artis serupa
node dist/nyx-ytm.mjs mix M4-XU0a2hf0       # radio 50 lagu
node dist/nyx-ytm.mjs saran "tulus"         # saran pencarian
node dist/nyx-ytm.mjs tangga
node dist/nyx-ytm.mjs lagu M4-XU0a2hf0
```

Catatan:

- Kunci berputar kapan saja, jadi diambil ulang saat kedaluwarsa dan disimpan 6 jam di `~/.nyx/ytm-config.json` (mode 600).
- Susunan kolom hasil pencarian tidak tetap: judul, lalu `artis • album`, kadang disusul jumlah pemutaran. Durasi hanya ada di sebagian daftar.
- Halaman `tangga` mengikuti wilayah koneksimu. Dari sandbox (Hong Kong) hasilnya tangga Hong Kong; dari jaringan Indonesia hasilnya tangga Indonesia.
- Tidak ada fitur unduh. Modul ini hanya metadata dan tautan.


## Modul bebas — musik berlisensi bebas

Bukan pengunduh YouTube. Ini Internet Archive: koleksi netlabels, hanya item yang lisensinya Creative Commons atau domain publik dan benar-benar punya berkas audio.

```bash
node dist/nyx-bebas.mjs cari "lofi jazz"
node dist/nyx-bebas.mjs info xvp24
node dist/nyx-bebas.mjs unduh xvp24            # → ~/Music/nyx-bebas/xvp24/
node dist/nyx-bebas.mjs unduh xvp24 --maks 3 --ke ~/Musik
```

Catatan:

- Filter `format:(MP3)` wajib. Banyak item di koleksi netlabels hanya berisi metadata tanpa audio sama sekali.
- Item tanpa lisensi jelas ditolak kecuali `--paksa`.
- Setiap folder unduhan diberi `LISENSI.txt` berisi judul, pembuat, URL sumber, dan lisensi. Itu syarat atribusi CC, jadi jangan dihapus kalau berkasnya dibagikan ulang.
- MP3 diurutkan lebih dulu sebelum FLAC, karena FLAC 3 sampai 10 kali lebih besar dan mirror Archive bisa lambat.

## Kredit

`nyx about` menampilkan ini di terminal:

```
┌─ NYX PROJECT ─────────────────────────────────────┐
│ Versi                                        1.0.0 │
│ Author                                Akwila Dimas │
│ GitHub                          github.com/Akwds01 │
│ WhatsApp   whatsapp.com/channe…/0029VbEMMAQHbFUzKK │
│ Telegram ch                     t.me/nyx_projectss │
│ Telegram                         t.me/NYX_PROJECTS │
├─ Modul ───────────────────────────────────────────┤
│ bima                                     Tri / IOH │
│ tsel · im3                                 rencana │
├─ Sumber & referensi ──────────────────────────────┤
│ • vermaysha/bima-plus                              │
│   github.com/vermaysha/bima-plus                   │
│ • 0xtbug/telbot                                    │
│   github.com/0xtbug/telbot                         │
│ • Najihh/EnQuota                                   │
│   github.com/Najihh/EnQuota                        │
│ • gist myIM3 (ayashiiiyo)                          │
│   gist.github.com/ayashiiiyo/e2561dddd66e1259…     │
└───────────────────────────────────────────────────┘
  Salin link lengkap: nyx links
```

Semua kredit terpusat di **`lib/brand.mjs`** — ubah di sana (atau lewat env `NYX_WA` / `NYX_TG` / `NYX_TG_PERSONAL`), lalu `node build.mjs` untuk memperbarui bundel. Nama author bisa diganti lewat `NYX_AUTHOR`, GitHub lewat `NYX_GITHUB`.

## Windows (PowerShell / CMD)

```powershell
irm https://raw.githubusercontent.com/Akwds01/nyx-project/main/dist/install.ps1 | iex
```

Atau manual:

```powershell
winget install OpenJS.NodeJS.LTS
curl.exe -L -o nyx.mjs https://raw.githubusercontent.com/Akwds01/nyx-project/main/dist/nyx.mjs
node nyx.mjs status
```

Dari CMD:

```bat
powershell -NoProfile -c "irm https://raw.githubusercontent.com/Akwds01/nyx-project/main/dist/install.ps1 | iex"
```

Installer memasang ke `%LOCALAPPDATA%\NYX\nyx.mjs` + shim `nyx.cmd` (alias `nusa`, `bima`, `tri`), dan menambahkan folder `bin` ke PATH user. Sesi tersimpan di `%USERPROFILE%\.nyx\session.json`.

## Kontak & channel

| | |
|---|---|
| WhatsApp channel | https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y |
| Telegram channel | https://t.me/nyx_projectss |
| Telegram (kontak) | https://t.me/NYX_PROJECTS |
| GitHub (repo) | https://github.com/Akwds01/nyx-project |
| GitHub (profil) | https://github.com/Akwds01 |

```bash
nyx links     # salin link lengkap
```

## Satu file per modul

Tiap modul bisa dipakai sendiri-sendiri, tidak perlu digabung:

| File | Isi | Ukuran |
|---|---|---|
`dist/nyx-bima.mjs` | **khusus bima (Tri/IOH)**, mandiri | 69 KB |
`dist/nyx-tsel.mjs` | **khusus Telkomsel**, mandiri | 40 KB |
`dist/nyx.mjs` | keduanya + menu pilih modul (agregat) | 100 KB |

Pakai yang kamu butuhkan:

```bash
# Telkomsel
curl -fsSL https://raw.githubusercontent.com/Akwds01/nyx-project/main/dist/nyx-tsel.mjs -o nyx-tsel.mjs
node nyx-tsel.mjs status

# Tri / IOH
curl -fsSL https://raw.githubusercontent.com/Akwds01/nyx-project/main/dist/nyx-bima.mjs -o nyx-bima.mjs
node nyx-bima.mjs status
```

Isi `nyx-tsel.mjs`: client CIAM + tdw, perintah `login verify status profil info poin
paket detail beli reward voucher game riwayat logout`, dan menu bernomor. Modul bima
tidak ikut di dalamnya.

## Struktur proyek

Satu modul = satu set berkas, tidak dicampur:

```
lib/<modul>.mjs      client API
cli-<modul>.mjs      perintah CLI modul itu
build-<modul>.mjs    bundler → dist/nyx-<modul>.mjs
dist/nyx-<modul>.mjs satu file siap pakai (mis. nyx-tsel.mjs)
```

`dist/nyx.mjs` adalah agregat semua modul + menu pilih modul. Aturan lengkapnya di
[CONTRIBUTING.md](CONTRIBUTING.md#struktur-satu-modul-satu-berkas).

## Gist

- **Source** (per modul, tidak digabung): https://gist.github.com/Akwds01/c416df9849aa1ea6831b67123f1d1684
  berisi `cli.mjs`, `lib_bima.mjs`, `lib_tsel.mjs`, `lib_ui.mjs`, `lib_brand.mjs`, `build.mjs`
- **Installer + bundel**: https://gist.github.com/Akwds01/26ea7a67d9a941099ce0f78a43faabcb
  berisi `install.sh`, `install.ps1`, `nyx.mjs` (hasil build), `README.md`
- **Khusus Telkomsel (satu file)**: https://gist.github.com/Akwds01/6eea70b15ee824481339c5afd710ba8f
  berisi `nyx-tsel.mjs`

## Lisensi

**MIT** — bebas dipakai, diubah, dibagikan, termasuk komersial, asalkan notice hak cipta disertakan. Lihat `LICENSE`.

```text
Copyright (c) 2026 Akwila Dimas (NYX PROJECT)
```

Lisensi menutupi **kode** proyek ini. API operator tetap milik IOH; pemakaian endpoint internal ada di luar ketentuan layanan resmi mereka, jadi risiko ditanggung pengguna.

## Modul

| Modul | Cakupan | Status |
|---|---|---|
| `bima` | Tri / Indosat Ooredoo Hutchison | ✅ aktif |
| `tsel` | Telkomsel (MyTelkomsel) | ✅ aktif |
| `steam` | Toko Steam — cari, harga, diskon, pantau | ✅ aktif |
| `epic` | Epic Games — gratis mingguan, cari, diskon | ✅ aktif |
| `ytm` | YouTube Music — cari lagu, tangga, detail | ✅ aktif |
| `bebas` | Musik CC/domain publik dari Internet Archive | ✅ aktif |
| `im3` | Indosat (myIM3) | rencana — client riset sudah ada (`myim3.mjs`) |

Node 18+, tanpa dependency. Sudah diuji pada Bima+ **5.18.0** dengan nomor Tri sungguhan, MyTelkomsel 9.4.1 dengan nomor Telkomsel sungguhan, dan toko Steam region ID.

## Pasang

```bash
cd /root/bima-cli
ln -sf /root/bima-cli/bin/nyx /usr/local/bin/nyx   # opsional
```

Sesi tersimpan di `~/.nyx/session.json` (mode 600). Jangan dibagikan — isinya token akun.

## Mulai

```bash
nyx login 089612345678      # kirim OTP
nyx verify 123456           # verifikasi, sesi tersimpan
nyx status                  # pulsa, kuota, paket aktif, poin
```

### Menelusuri paket (penting)

Katalog kategori 31 berisi **118 entri → 72 paket unik** (banyak varian GB/hari dengan kode berbeda). Di menu 2/3:

| Ketik | Arti |
|---|---|
| `n` / `p` | halaman berikutnya / sebelumnya (12 per halaman) |
| `s<kata>` | cari nama, mis. `s16gb` → semua paket 16GB |
| `k` | ganti kategori: 1 Data · 2 Hiburan · 3 Telp/SMS · 4 Roaming |
| nomor | lihat detail (menu 2) / beli (menu 3) |
| `0` | kembali |

Versi perintah langsung:

```bash
nyx paket 31 --semua          # semua 72 paket, urut termurah
nyx paket 31 --maks 20000     # hanya ≤ Rp20.000
nyx paket 31 16gb             # cari "16gb"
nyx paket 32                  # kategori Hiburan
```

Pilihannya terasa sedikit karena mayoritas katalog adalah **varian masa aktif** dari paket yang sama (7GB ada di 2 hari Rp13.000 dan 3 hari Rp15.000), ditambah paket AON lama yang masih aktif sampai 2027.

## Kartu ringkasan (`nyx status` / menu 1)

```
┌─ 089612345678 ────────────────────────────────────┐
│ Tri · PREPAID                        4 paket aktif │
│ Masa aktif                             17 Sep 2036 │
│ Masa tenggang                          17 Oct 2036 │
│ Pulsa                                      Rp2.113 │
│ BonsTri        300 poin · Classic · exp 31-12-2026 │
├─ Kuota ───────────────────────────────────────────┤
│ Sisa total                    2.49 GB dari 4.49 GB │
│ Terpakai                                      2 GB │
├─ Rincian paket ───────────────────────────────────┤
│ • AON 2+2GB                        s.d. 22.08.2027 │
│     Kuota Utama                         0 B / 2 GB │
│ • Kuota Spesial                    s.d. 04.12.2026 │
│     Bonus Kuota Utama              500 MB / 500 MB │
│ • Happy Paket Darurat 2GB 2 Hari   s.d. 02.12.2026 │
│     Kuota Pinjaman Utama               2 GB / 2 GB │
│ • PACUAN MAX 1GB C2017             s.d. 17.09.2036 │
│     SOSPrincipal                       2 GB / 2 GB │
│     SOSFee                         819 MB / 819 MB │
├─ Catatan ─────────────────────────────────────────┤
│ ⚠ Layanan Darurat                   belum dilunasi │
└───────────────────────────────────────────────────┘
```

Sumber data: `/dashboard/get/v4` → `prepaidinfo`, `summary.data`, `packdata.packageslist[].Quotas`, `emergencyCredit.ecDetails`, `bonstriDetails`, plus `/lms/bonstri/pointstatus` untuk poin.

## Isi lengkap akun ini (inventaris)

| Jenis | Jumlah | Akses |
|---|---|---|
| Paket dari 24 kategori | **92 paket unik** | `nyx kategori` → `nyx paket <id>` |
| Penawaran personal + CVM (diskon) | **8** | `nyx promo` (menu 10) |
| Paket darurat (SOS) | **4** | `nyx darurat` |
| Reward BonsTri | **30** | `nyx reward` (tukar masih diblokir server) |

Tidak tersedia untuk nomor ini (kategori kosong / endpoint 404): Movies, Permainan, Fun Services, bima TV, Comic, Vouchers, Tebus, Shopping, serta kategori roaming versi Indonesia (pakai versi Kikida yang berisi).

Catatan: **Pasti Murah** tidak muncul di katalog kategori, tapi ada sebagai penawaran CVM (`nyx promo` → 6GB 14 Hari Rp27.000, family "Pasti Murah").

## Semua kategori yang benar-benar berisi (nomor 089612345678)

CMS punya 106 subkategori, **24 berisi paket** untuk nomor ini:

| Kategori | id | Paket | Isi |
|---|---|---|---|
| Happy Daily / Harian | 2383 | 18 | 10GB Rp10.000, 7GB Rp13.000, … |
| Happy Bulanan | 2355 | 20 | 7GB Rp45.000, 11GB Rp50.000, … |
| **ISTIMEWA** | 281 | 4 | 50GB Rp100.000 · 80GB Rp125.000 · 120+120GB Rp150.000 · 150+150GB Rp200.000 |
| **Happy 5G** | 2453 | 7 | 12GB(9+3 5G) Rp15.000 · 25GB(18+7) Rp25.000 · 125GB(90+35) Rp160.000 |
| **AlwaysOn** | 2293 | 3 | 5GB/365hr Rp34.000 · 18GB Rp79.000 · 26GB Rp94.000 |
| Roaming (Singapore, Malaysia, Japan, China, Taiwan, dst) | 2420–2437 | 2 tiap negara | — |
| Tri Ibadah | 2464 | 8 | paket ibadah/umroh |

Kategori kosong untuk nomor ini: Pasti Murah, Spesial di Kotamu, NTB & NTT, HiFi Air, Happy Fuel, H3RO, Pesta Bola, Promo Shopeepay, Hiburan (Movies/Permainan/Fun Services), Vouchers, Rewards.

Jumlah paket dihitung sekali lalu di-cache 24 jam di `~/.nyx/categories-<nomor>.json` (hapus atau `nyx kategori --refresh` untuk hitung ulang).

## Subkategori (Pasti Murah, Happy Harian, Happy Bulanan, dst)

Ternyata **ada di API**: `/appinit/all/categories` mengembalikan pohon kategori lengkap (172 subkategori), dan tiap subkategori punya `apiurl` sendiri → `/packages/getpackagelist?catid=<id>`.

| Subkategori | id | Untuk nomor ini |
|---|---|---|
| Pasti Murah | 2246 | 0 (kosong) |
| Happy Harian | 2383 | **18 paket** ✓ |
| Happy Bulanan | 2355 | **20 paket** ✓ |
| Happy 5G | 2447 | kosong (butuh 5G eligible) |
| AlwaysOn | 2168 | kosong (AON sudah aktif s.d. 2027) |
| Spesial di Kotamu | 2258 | kosong (per wilayah) |
| HiFi Air / Happy Fuel / H3RO / Pesta Bola / Promo Shopeepay | 2403 / 2479 / 2480 / 2478 / 2470 | kosong |

```bash
nyx paket               # daftar subkategori + jumlah paket (default, seperti tab di app)
nyx kategori            # sama, plus grup Hiburan/Roaming/Telepon
nyx paket 2383          # Happy Harian (18 paket)
nyx paket 2355 --semua  # Happy Bulanan, semua
```

Di menu interaktif, menu **2** dan **3** sekarang **langsung menampilkan daftar subkategori** dengan jumlah paketnya (persis tab di aplikasi). Ketik `a` untuk semua paket datar, `g` untuk pindah grup.

Di menu interaktif: tekan **k** pada menu 2/3 → muncul daftar subkategori bernomor.

Catatan: subkategori yang kosong biasanya karena eligibility nomor (segmen/region), paket sejenis masih aktif, atau butuh perangkat 5G.

## Mode interaktif (tanpa hafal perintah)

Jalankan `nyx` tanpa argumen — banner ASCII NYX muncul, lalu:

- kalau belum ada sesi → diminta nomor Tri + kode OTP
- kalau sesi sudah ada → langsung masuk menu

```
  ███╗   ██╗██╗   ██╗██╗  ██╗
  ████╗  ██║╚██╗ ██╔╝╚██╗██╔╝
  ██╔██╗ ██║ ╚████╔╝  ╚███╔╝
  ██║╚██╗██║  ╚██╔╝   ██╔██╗
  ██║ ╚████║   ██║   ██╔╝ ██╗
  ╚═╝  ╚═══╝   ╚═╝   ╚═╝  ╚═╝
   NYX PROJECT  ·  terminal toolkit
   modul: bima (Tri/IOH)  ·  tsel  ·  im3 — segera
   by Akwila Dimas · github.com/Akwds01 · t.me/nyx_projectss
   sumber: vermaysha/bima-plus, 0xtbug/telbot, Najihh/EnQuota, gist myIM3 (ayashiiiyo)
   detail: nyx about  ·  link: nyx links

  ✓ Sesi aktif: 089612345678
    pulsa Rp2.113 · 4 paket aktif

  ── Menu ──
   1. Ringkasan akun (pulsa, kuota, paket)
   2. Katalog paket
   3. Beli paket (QRIS)
   4. Tagihan QRIS pending
   5. Paket darurat (SOS)
   6. BonsTri & reward
   7. Notifikasi
   8. Riwayat transaksi
   9. Ganti nomor / login ulang
  10. Promo personal (diskon)
  11. Tentang NYX (author, sumber)
   0. Keluar
```

Menu 3 langsung memandu: pilih nomor paket → konfirmasi → tagihan QRIS dibuat dan link gambar QR muncul. Menu 5 memandu aktivasi paket darurat. Semua perintah non-interaktif tetap tersedia (`nyx status`, `nyx beli 2657`, dst).

## Perintah

| Perintah | Fungsi |
|---|---|
| `login <nomor>` / `verify <otp>` | Login sekali, sesi disimpan |
| `status` | Pulsa, paket aktif, sisa kuota, poin |
| `poin` | BonsTri: poin, tier, tanggal hangus |
| `reward [maks]` | Daftar reward yang bisa ditukar (mis. `reward 300`) |
| `paket [catid]` | Katalog: 31 Data, 32 Hiburan, 33 Telp/SMS, 34 Roaming |
| `detail <kode>` | Detail paket + channel bayar |
| `beli <kode> [channel]` | **Buat tagihan QRIS** → tampil gambar QR + payload |
| `qris` | Tagihan QRIS yang masih pending |
| `darurat` | Paket darurat (SOS) yang bisa dipakai tanpa pulsa |
| `darurat-beli <kode\|nomor>` | Aktifkan paket darurat |
| `notif` / `riwayat` | Notifikasi & riwayat transaksi |

Opsi: `--json` (output mesin, untuk skrip), `--dry` (tampilkan payload tanpa mengirim).

## Contoh alur beli kuota

```bash
nyx paket 31                 # lihat kode paket
nyx detail 2657              # 10GB / 1 hari / Rp10.000
nyx beli 2657                # → QR + link gambar, berlaku 10 menit
nyx qris                     # ambil ulang QR kalau lupa
```

Buka link QR di HP → screenshot → bayar dari e-wallet/m-banking (menu "Scan QRIS" → galeri).
Setelah dibayar, paket aktif otomatis. Kalau tidak dibayar, tagihan hangus sendiri dan **tidak ada saldo terpotong**.

## Paket darurat (pulsa kurang)

```bash
nyx darurat                  # 4 pilihan: 250MB/1hr Rp350 … 2GB/2hr Rp2.867
nyx darurat-beli 1           # aktifkan (biaya ditagih menyusul)
nyx status                   # cek kuota masuk
```

Biaya darurat **tidak** dipotong dari pulsa saat itu — ditagih pada pemakaian berikutnya.

## Arsitektur

```
bima-cli/
├── cli.mjs            # antarmuka perintah
├── lib/bima.mjs       # client API (auth, katalog, QRIS, SOS, rewards)
├── bin/bima           # wrapper bash
└── README.md
```

`lib/bima.mjs` bisa dipakai sebagai modul:

```js
import { BimaClient, loadSession, rupiah } from './lib/bima.mjs';

const c = BimaClient.fromSession(loadSession());
const d = await c.dashboard();
console.log('Pulsa:', rupiah(d.data.prepaidinfo.balance));

const order = await c.buyQris({ pvrCode: '2657', keyword: 'MAU H10GB1DT0426', packageName: '10GB', price: 10000, validity: '1' });
console.log(order.imageUrl);
```

## Pasang sekali jalan (1 baris)

```bash
curl -fsSL https://raw.githubusercontent.com/Akwds01/nyx-project/main/dist/install.sh | bash
```

Repo: https://github.com/Akwds01/nyx-project  ·  Lisensi MIT  ·  Kontribusi: [CONTRIBUTING.md](CONTRIBUTING.md)

Skrip itu: cek Node ≥18 → tulis `~/.nyx/nyx.mjs` → buat perintah `nyx` (alias `nusa`, `bima`, `tri`). Tanpa root, tanpa npm, tanpa clone.

Untuk versi permanen, simpan sendiri berkas installer-nya:

```bash
# di mesin yang punya folder proyek ini:
bash dist/install.sh            # pasang lokal
# atau unggah dist/install.sh ke Gist/Repo-mu, lalu bagikan:
#   curl -fsSL https://raw.githubusercontent.com/Akwds01/nyx-project/main/dist/install.sh | bash
```

Installer berisi **kode saja** (termasuk kunci API level-aplikasi seperti APK), **tidak** berisi token akun. Token tersimpan lokal setelah `bima login`.

## Dipakai orang lain

Butuh **Node.js 18+** saja — tanpa npm install, tanpa curl. Tiga cara:

| Cara | Perintah | Catatan |
|---|---|---|
| Paling gampang | `bash install.sh` | pasang symlink `bima` di `~/.local/bin` |
| Manual | `node cli.mjs status` | langsung jalan dari folder |
| Via modul | `import { BimaClient } from './lib/bima.mjs'` | untuk dipakai di skrip lain |

**Multi-akun:** arahkan variabel `BIMA_SESSION` ke file berbeda.

```bash
BIMA_SESSION=~/.nyx/budi.json bima login 08123456789
BIMA_SESSION=~/.nyx/budi.json bima status
```

**Kalau orangnya lebih suka curl:** tidak perlu menghitung signature manual — CLI bisa mencetak perintah curl yang sudah ditandatangani (header + body siap pakai).

```bash
nyx api /profile/get '{}' --curl     # curl untuk endpoint apa pun
nyx beli 2657 --curl                 # curl untuk membuat tagihan QRIS
```

**Endpoint bebas** (power user / debugging):

```bash
nyx api /dashboard/get/v4 '{}'
nyx api /packages/getpackage '{"servicename":"GET PACKAGE","PVR_CODE":"2657","cvmtype":0}'
nyx api /lms/bonstri/pointstatus '{}' --json
```

**Variabel lingkungan yang didukung:**

| Variabel | Default | Guna |
|---|---|---|
| `BIMA_SESSION` | `~/.nyx/session.json` | lokasi file sesi (multi-akun) |
| `BIMA_CHANNEL` | `BIMA` | `BIMA` (app) / `PORTAL` (web) |
| `BIMA_APP_VERSION` | `5.18.0` | versi app yang dilaporkan |
| `BIMA_OS` | `Android` | OS yang dilaporkan di header |
| `BIMA_TIMEOUT_MS` | `30000` | timeout request |
| `BIMA_BASE_URL` | `https://bimaplus-api.ioh.co.id/api/v2` | override host |

## Catatan teknis (ringkas)

- Base: `https://bimaplus-api.ioh.co.id/api/v2`, header `X-IMI-CHANNEL: BIMA`, `X-IMI-APPVERSION: 5.18.0`.
- Body endpoint ESB/activate/SOS wajib **AES-256-GCM** (key/IV tertanam di `lib/bima.mjs`), Base64 tanpa wrap.
- Tagihan QRIS: `POST /esb/initiatepayment/v5`, wajib menyertakan `due`, `duedate`, `balancereceive`, `quota`, `packvalidity`.
- Satu tagihan pending per nomor — tagihan baru ditolak (`10019`) sampai yang lama dibayar/hangus.
- `status:"0"` + `code:"10159"` pada aktivasi = **sukses**, bukan gagal.
- Endpoint mati di 5.18.0: `/esb/paymentchannels`, `/usages/history`, `/p2p/getpackageslist`.
- Tukar poin (`/lms/redeem`) saat ini ditolak server (`90079 External API Failed` dari LMS partner).

Dokumentasi riset lengkap: `/root/telco/FINDINGS.md`. APK sumber: `/root/projects/bima/apk/`.

## Peringatan

Ini memakai API internal aplikasi resmi — di luar Ketentuan Layanan operator. Token = kunci akun; jangan bagikan sesi. Pembelian lewat `beli`/`darurat-beli` adalah transaksi nyata: QRIS harus dibayar, paket darurat menimbulkan tagihan menyusul.
