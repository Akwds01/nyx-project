# Keamanan

## Jangan pernah kirim ke publik
- Token sesi (`~/.nyx/session.json`), cookie, OTP
- Nomor telepon/nama pelanggan
- Kredensial akun apa pun

## Yang memang ada di kode
`SERVICE_KEY`, `AES_KEY`, `AES_IV` adalah kunci level **aplikasi** yang tertanam di APK Bima+ resmi. Kunci ini tidak bisa dipakai untuk masuk akun tanpa OTP, dan sudah dipakai publik oleh proyek serupa.

## Melaporkan masalah
Buka Issue dengan label `security`, atau hubungi lewat https://t.me/nyx_projectss. Jangan tulis detail eksploit di Issue publik.
