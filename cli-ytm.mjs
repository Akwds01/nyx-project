#!/usr/bin/env node
// NYX PROJECT — CLI modul ytm (YouTube Music)
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// License : MIT (2026, Akwila Dimas)
//
// Perintah:
//   cari <kata>        cari lagu
//   tangga             tangga lagu dan daftar dari halaman charts
//   lagu <videoId>     detail satu lagu
//   lirik <videoId>    lirik lagu
//   artis <nama>       bio, lagu teratas, album
//   album <judul>      daftar lagu dalam album
//   bantuan            menu ini
//
// Flag: --json, --maks N

import { BRAND, creditLine } from './lib/brand.mjs';
import { cari, cariJenis, tangga, lagu, lirik, artis, album, FILTER, YtmError } from './lib/ytm.mjs';

const argv = process.argv.slice(2);
const ambilFlag = (nama, bawaan = null) => {
  const i = argv.findIndex((a) => a === `--${nama}` || a.startsWith(`--${nama}=`));
  if (i < 0) return bawaan;
  const a = argv[i];
  if (a.includes('=')) return a.split('=').slice(1).join('=');
  const next = argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
};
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

const JSON_OUT = argv.includes('--json');
const MAKS = Number(ambilFlag('maks', 10)) || 10;
const W = Math.min(process.stdout.isTTY ? (process.stdout.columns || 76) : 76, 86);
const garis = (c = '─') => c.repeat(W);
const bingkai = (judul, baris) => [garis('─'), ` ${judul}`, garis('─'), ...baris, garis('─')].join('\n');

const bantuan = () => console.log(`
${BRAND.name} · ytm ${BRAND.tagline}
${garis('─')}

  cari <kata>        cari lagu di YouTube Music
  tangga             tangga lagu + daftar dari halaman charts
  lagu <videoId>     detail satu lagu
  lirik <videoId>    lirik lagu
  artis <nama>       bio, lagu teratas, album
  album <judul>      daftar lagu dalam album
  --jenis            filter pencarian: lagu|video|album|artis|playlist
  --json             keluaran mentah
  --maks N           batas hasil (bawaan 10)

  Contoh:
    node cli-ytm.mjs cari "frieren opening"
    node cli-ytm.mjs tangga
    node cli-ytm.mjs lagu M4-XU0a2hf0

  ${creditLine()}
`);

const cmdCari = async (kata) => {
  const jenis = String(ambilFlag('jenis', 'lagu')).toLowerCase();
  const r = jenis && jenis !== 'lagu' ? await cariJenis(kata, jenis, { jumlah: MAKS }) : await cari(kata, { jumlah: MAKS });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log(`Tidak ada hasil untuk "${kata}".`);
  const baris = [];
  r.forEach((x, i) => {
    const kanan = [x.durasi, x.album, x.pemutaran].filter(Boolean).join(' · ');
    baris.push(` ${String(i + 1).padStart(2)}. ${x.judul.slice(0, 44)}`);
    baris.push(`     ${(x.artis || '—').slice(0, 40)}${kanan ? '  ·  ' + kanan : ''}`);
    if (x.videoId) baris.push(`     music.youtube.com/watch?v=${x.videoId}`);
  });
  console.log(bingkai(`Hasil "${kata}" — ${r.length} lagu`, baris));
};

const cmdTangga = async () => {
  const r = await tangga();
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log('Halaman charts tidak mengembalikan daftar.');
  const baris = [];
  for (const rak of r.slice(0, 4)) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 8)) {
      const ket = it.sub || it.artis || '';
      baris.push(`   ${(it.judul || '').slice(0, 38).padEnd(38)} ${ket.slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Tangga lagu — YouTube Music ID', baris.slice(0, -1)));
};

const cmdLirik = async (id) => {
  const r = await lirik(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.judul || r.videoId}`, garis('·')];
  for (const l of r.teks.split('\n')) baris.push(' ' + l.slice(0, W - 2));
  console.log(bingkai('Lirik · YouTube Music', baris));
};

const cmdArtis = async (nama) => {
  const r = await artis(nama);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.nama}`];
  if (r.bio) {
    baris.push('');
    const bio = r.bio.replace(/\s+/g, ' ').trim();
    baris.push(...wrap(bio, W - 3).slice(0, 5).map((l) => ' ' + l));
  }
  for (const rak of r.rak.slice(0, 4)) {
    baris.push('', ` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 5)) {
      const ket = it.sub || it.artis || '';
      baris.push(`   ${String(it.judul || '').slice(0, 34).padEnd(34)} ${String(ket).slice(0, 30)}`);
    }
  }
  console.log(bingkai('Artis · YouTube Music', baris));
};

const cmdAlbum = async (judul) => {
  const r = await album(judul);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.judul}${r.sub ? '  ·  ' + r.sub : ''}`, ''];
  r.lagu.slice(0, 20).forEach((x, i) => {
    const ket = [x.durasi, x.pemutaran].filter(Boolean).join(' · ');
    baris.push(` ${String(i + 1).padStart(2)}. ${String(x.judul).slice(0, 40).padEnd(40)} ${ket}`);
  });
  console.log(bingkai(`Album · ${r.jumlah} lagu`, baris));
};

const wrap = (teks, lebar) => {
  const kata = String(teks).split(/\s+/);
  const hasil = [];
  let baris = '';
  for (const k of kata) {
    if ((baris + ' ' + k).trim().length > lebar) { if (baris) hasil.push(baris.trim()); baris = k; }
    else baris += ' ' + k;
  }
  if (baris.trim()) hasil.push(baris.trim());
  return hasil;
};

const cmdLagu = async (id) => {
  const r = await lagu(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [
    ` ${r.judul || '(tanpa judul)'}`,
    '',
    ` Artis   ${r.artis || '—'}`,
    ` Durasi  ${r.durasi || '—'}`,
    ` Tautan  ${r.url}`,
  ];
  if (r.album) baris.push('', ...String(r.album).split('\n').slice(0, 3).map((l) => ' ' + l.slice(0, W - 3)));
  console.log(bingkai('YouTube Music', baris));
};

const main = async () => {
  const cmd = (argv.find((a) => !a.startsWith('--')) || 'bantuan').toLowerCase();
  const sisa = posisi();
  try {
    if (cmd === 'cari' || cmd === 'search') return await cmdCari(sisa.slice(1).join(' '));
    if (cmd === 'tangga' || cmd === 'charts') return await cmdTangga();
    if (cmd === 'lagu' || cmd === 'song') return await cmdLagu(sisa[1]);
    if (cmd === 'lirik' || cmd === 'lyrics') return await cmdLirik(sisa[1]);
    if (cmd === 'artis' || cmd === 'artist') return await cmdArtis(sisa.slice(1).join(' '));
    if (cmd === 'album') return await cmdAlbum(sisa.slice(1).join(' '));
    if (cmd === 'bantuan' || cmd === 'help') return bantuan();
    return await cmdCari(sisa.join(' '));
  } catch (err) {
    console.error(`Gagal: ${err.message}`);
    process.exitCode = err instanceof YtmError ? 2 : 3;
  }
};

main();
