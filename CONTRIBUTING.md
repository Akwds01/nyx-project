# Berkontribusi di NYX PROJECT

Terima kasih! Proyek ini MIT — siapa pun boleh fork, ubah, dan kirim balik perbaikan.

## Struktur

```
cli.mjs          # parser perintah + kartu ringkasan (bima status)
lib/bima.mjs     # client API Bima+ (auth, kripto, endpoint) — satu modul = satu operator
lib/ui.mjs       # mode interaktif: banner, login, menu bernomor
lib/brand.mjs    # identitas & kredit (author, GitHub, WA, Telegram, referensi)
build.mjs        # bundler: menggabungkan semuanya jadi dist/nyx.mjs + installer
dist/            # hasil build (dipakai installer 1-baris)
```

## Menambah operator baru (mis. Telkomsel)

1. Buat `lib/tsel.mjs` yang mengekspor kelas dengan bentuk sama seperti `BimaClient`:

```js
export class TselClient {
  static fromSession(s) {}
  async login(msisdn) {}        // kirim OTP
  async verify(otp) {}          // simpan sesi
  session() {}                  // objek sesi untuk disimpan
  async dashboard() {}          // pulsa, kuota, paket
  async packageList(catid) {}   // katalog
  async buyQris(opts) {}        // transaksi
}
```

2. Daftarkan di `cli.mjs` (map provider → kelas) dan tambahkan modul ke daftar `PROVIDERS`.
3. Pastikan `build.mjs` menyertakan file baru di bundel.
4. Uji: `node build.mjs && node dist/nyx.mjs tsel status`.

## Aturan yang dipegang

- **Zero dependency** — hanya modul bawaan Node (`node:crypto`, `node:fs`, `node:fetch`). Jangan tambah paket npm.
- **Node 18+**, ESM (`.mjs`), tanpa build step selain `node build.mjs`.
- **Jangan pernah commit kredensial**: token sesi, cookie, nomor telepon pribadi, OTP. Sesi hanya di `~/.nyx/session.json` (mode 600) milik pengguna.
- Kunci yang tertanam (`SERVICE_KEY`, `AES_KEY`) adalah kunci level aplikasi dari APK resmi — boleh ada di kode, tapi jangan menambah rahasia akun.
- Warna ANSI hanya saat `process.stdout.isTTY`; sediakan fallback `NYX_PLAIN=1` (ASCII).
- Semua pembelian nyata harus punya konfirmasi eksplisit (`y/N`) dan mode `--dry`.

## Struktur: satu modul, satu berkas

Setiap operator/modul berdiri sendiri. Jangan menaruh kode dua modul dalam satu berkas — ini yang membuat `nyx-tsel.mjs` bisa dibaca tanpa harus menyisir kode bima.

| Peran | Pola nama | Contoh |
|---|---|---|
Client API | `lib/<modul>.mjs` | `lib/tsel.mjs`, `lib/bima.mjs` |
CLI modul | `cli-<modul>.mjs` | `cli-tsel.mjs` |
Bundler modul | `build-<modul>.mjs` | `build-tsel.mjs` |
Hasil build | `dist/nyx-<modul>.mjs` | `dist/nyx-tsel.mjs` |

Aturan yang tidak boleh dilanggar:

1. **`cli-<modul>.mjs` tidak boleh mengimpor modul lain.** Hanya `lib/<modul>.mjs` + `lib/brand.mjs`. Kalau butuh helper bersama, taruh di `lib/util.mjs`, jangan menyalin dari CLI modul lain.
2. **`build-<modul>.mjs` hanya menarik brand + modul itu + CLI-nya.** Hasil `dist/nyx-<modul>.mjs` harus lulus `grep -c "BimaClient"` = 0 untuk modul non-bima.
3. **Ganti nama fungsi yang bisa bentrok** saat bundling (contoh: `msisdn62` → `tselMsisdn62`) — dua modul sering punya helper dengan nama sama.
4. **Agregat tetap boleh ada**: `cli.mjs` + `build.mjs` → `dist/nyx.mjs` yang menggabungkan semuanya dan memberi menu pilih modul. Ini hasil rakitan, bukan tempat menulis fitur baru.
5. **Setiap modul baru wajib punya**: `--json`, `--dry` untuk aksi yang mengubah akun, `help` yang jujur soal bagian yang belum jalan, dan sesi disimpan `600` di `~/.nyx/<modul>-session.json`.

Contoh lengkap yang bisa dicontek: `lib/tsel.mjs` + `cli-tsel.mjs` + `build-tsel.mjs`.

## Alur kontribusi

```bash
git clone https://github.com/Akwds01/nyx-project
cd nyx-project
node build.mjs           # regenerasi dist/
node dist/nyx.mjs help   # smoke test
git checkout -b feat/modul-tsel
# ... perubahan ...
git commit -m "feat(tsel): client MyTelkomsel + perintah kuota"
git push -u origin feat/modul-tsel
```

Lalu buka Pull Request. Untuk perubahan besar, buka Issue dulu supaya arahnya jelas.

## Etika pemakaian

Proyek ini memakai endpoint internal aplikasi operator (di luar ketentuan layanan resmi). Jangan pakai untuk spam, penipuan, atau penjualan ulang massal. Risiko pembatasan akun ditanggung masing-masing pengguna.
