#!/usr/bin/env node
// NYX PROJECT — CLI modul epic
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// License : MIT (2026, Akwila Dimas)
//
// Perintah:
//   gratis                 game gratis minggu ini + yang akan datang
//   cari <kata>            pencarian toko
//   diskon [--maks N]      yang sedang diskon, urut termurah
//   info <judul>           detail satu game (cari lalu ambil yang paling cocok)
//   bantuan                menu ini
//
// Flag umum: --json, --cc=ID|US, --maks N

import { BRAND, creditLine } from './lib/brand.mjs';
import { gratis, cari, diskon, EpicError } from './lib/epic.mjs';

const argv = process.argv.slice(2);
const ambilFlag = (nama, bawaan = null) => {
  const i = argv.findIndex((a) => a === `--${nama}` || a.startsWith(`--${nama}=`));
  if (i < 0) return bawaan;
  const a = argv[i];
  if (a.includes('=')) return a.split('=').slice(1).join('=');
  const next = argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
};

const JSON_OUT = argv.includes('--json');
const CC = String(ambilFlag('cc', process.env.EPIC_CC || 'ID')).toUpperCase();
const MAKS = Number(ambilFlag('maks', 10)) || 10;

const W = Math.min(process.stdout.isTTY ? (process.stdout.columns || 76) : 76, 86);
const garis = (c = '─') => c.repeat(W);
const bingkai = (judul, baris) => [garis('─'), ` ${judul}`, garis('─'), ...baris, garis('─')].join('\n');
// argumen posisi saja; nilai milik flag (mis. "3" pada --maks 3) jangan ikut
const posisi = () => {
  const keluar = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      if (!a.includes('=') && argv[i + 1] && !argv[i + 1].startsWith('--')) i++;
      continue;
    }
    keluar.push(a);
  }
  return keluar;
};

const bantuan = () => console.log(`
${BRAND.name} · epic ${BRAND.tagline}
${garis('─')}

  gratis                 game gratis sekarang, plus yang akan datang
  cari <kata>            cari game di toko Epic
  diskon [--maks 10]     sedang diskon, urut termurah
  info <judul>           detail satu game

  Flag: --json  --cc=ID|US  --maks N

  Contoh:
    node cli-epic.mjs gratis
    node cli-epic.mjs cari hades
    node cli-epic.mjs diskon --maks 5
    node cli-epic.mjs info "elden ring"

  ${creditLine()}
`);

const cmdGratis = async () => {
  const r = await gratis({ country: CC });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [];
  if (!r.sekarang.length) baris.push(' tidak ada game gratis yang sedang berjalan');
  for (const g of r.sekarang) {
    baris.push(` ${g.judul.slice(0, 44)}`);
    baris.push(`   harga asli ${g.hargaAsliTeks} · gratis sampai ${g.selesai || '—'}`);
    if (g.slug) baris.push(`   https://store.epicgames.com/p/${g.slug}`);
    baris.push('');
  }
  if (r.nanti.length) {
    baris.push(' akan datang:');
    for (const g of r.nanti) {
      baris.push(` ${g.judul.slice(0, 44)} · mulai ${g.mulai || '—'}`);
    }
  }
  console.log(bingkai(`Game gratis — ${CC} (${r.sekarang.length} aktif, ${r.nanti.length} menyusul)`, baris));
};

const cmdCari = async (kata) => {
  const r = await cari(kata, { country: CC, jumlah: MAKS });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log(`Tidak ada hasil untuk "${kata}".`);
  const baris = r.map((x) => {
    const harga = x.akhir === 0 ? 'gratis' : (x.diskon ? `${x.akhirTeks} (−${x.diskon}% dari ${x.asliTeks})` : x.akhirTeks);
    return ` ${x.judul.slice(0, 38).padEnd(38)} ${harga}`;
  });
  console.log(bingkai(`Hasil "${kata}" — ${CC}`, baris));
};

const cmdDiskon = async () => {
  const r = await diskon({
    country: CC,
    jumlah: Math.max(MAKS * 3, 24),
  });
  if (JSON_OUT) return console.log(JSON.stringify(r.slice(0, MAKS), null, 1));
  if (!r.length) return console.log('Tidak ada diskon yang terbaca.');
  const urut = [...r].sort((a, b) => b.diskon - a.diskon).slice(0, MAKS);
  const baris = urut.map((x) => ` -${String(x.diskon).padStart(2)}%  ${x.judul.slice(0, 34).padEnd(34)} ${x.akhirTeks}`);
  console.log(bingkai(`Sedang diskon — ${CC} (${r.length} item terbaca)`, baris));
};

const cmdInfo = async (judul) => {
  const r = await cari(judul, { country: CC, jumlah: 5 });
  if (!r.length) return console.log(`Tidak ketemu: ${judul}`);
  const x = r[0];
  if (JSON_OUT) return console.log(JSON.stringify({ ...x, alternatif: r.slice(1) }, null, 1));
  const baris = [
    ` ${x.judul}`,
    '',
    ` Harga      ${x.akhir === 0 ? 'gratis' : x.akhirTeks + (x.diskon ? `  (−${x.diskon}% dari ${x.asliTeks})` : '')}`,
    ` Halaman    https://store.epicgames.com/p/${x.slug || ''}`,
  ];
  if (r.length > 1) {
    baris.push('', ' hasil lain:');
    r.slice(1, 4).forEach((y) => baris.push(`   ${y.judul.slice(0, 40)} · ${y.akhir === 0 ? 'gratis' : y.akhirTeks}`));
  }
  console.log(bingkai(`Epic · ${CC}`, baris));
};

const main = async () => {
  const cmd = (argv.find((a) => !a.startsWith('--')) || 'gratis').toLowerCase();
  const sisa = posisi();
  try {
    if (cmd === 'gratis' || cmd === 'free') return await cmdGratis();
    if (cmd === 'cari' || cmd === 'search') return await cmdCari(sisa.slice(1).join(' '));
    if (cmd === 'diskon' || cmd === 'promo') return await cmdDiskon();
    if (cmd === 'info') return await cmdInfo(sisa.slice(1).join(' '));
    if (cmd === 'bantuan' || cmd === 'help') return bantuan();
    return await cmdCari(sisa.join(' '));
  } catch (err) {
    console.error(`Gagal: ${err.message}`);
    process.exitCode = err instanceof EpicError ? 2 : 3;
  }
};

main();
