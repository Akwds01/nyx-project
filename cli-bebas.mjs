#!/usr/bin/env node
// NYX PROJECT — CLI modul bebas (musik CC / domain publik)
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// License : MIT (2026, Akwila Dimas)
//
// Perintah:
//   cari <kata>        cari musik berlisensi bebas
//   info <id>          lihat berkas audio + lisensi
//   unduh <id>         unduh ke ~/Music/nyx-bebas/<id>
//   bantuan

import { BRAND, creditLine } from './lib/brand.mjs';
import { cari, info, unduh, ukuranBerkas, BebasError } from './lib/bebas.mjs';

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
const W = Math.min(process.stdout.isTTY ? (process.stdout.columns || 76) : 76, 86);
const garis = (c = '─') => c.repeat(W);
const bingkai = (judul, baris) => [garis('─'), ` ${judul}`, garis('─'), ...baris, garis('─')].join('\n');

const bantuan = () => console.log(`
${BRAND.name} · bebas ${BRAND.tagline}
${garis('─')}

  cari <kata>            musik berlisensi Creative Commons / domain publik
  info <id>              berkas audio, ukuran, lisensi
  unduh <id>             unduh ke ~/Music/nyx-bebas/<id>

  --koleksi netlabels    ganti koleksi Archive (bawaan netlabels)
  --baris 10             jumlah hasil pencarian
  --maks 5               batas berkas saat mengunduh
  --ke <folder>          folder tujuan lain
  --paksa                izinkan item yang lisensinya tidak jelas
  --json                 keluaran mentah

  Contoh:
    node cli-bebas.mjs cari "lofi jazz"
    node cli-bebas.mjs info xvp24
    node cli-bebas.mjs unduh xvp24

  Setiap folder unduhan diberi LISENSI.txt berisi sumber dan lisensinya.
  ${creditLine()}
`);

const cmdCari = async (kata) => {
  const r = await cari(kata, {
    koleksi: String(ambilFlag('koleksi', 'netlabels')),
    baris: Number(ambilFlag('baris', 10)),
    semua: Boolean(ambilFlag('semua', false)),
  });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.hasil.length) return console.log(`Tidak ada hasil berlisensi jelas untuk "${kata}".`);
  const baris = [` ${r.total.toLocaleString('id-ID')} item cocok, ${r.hasil.length} ditampilkan`, ''];
  r.hasil.forEach((x, i) => {
    baris.push(` ${String(i + 1).padStart(2)}. ${String(x.judul || x.id).slice(0, 46)}`);
    baris.push(`     ${(x.pembuat || '—').slice(0, 30)}${x.tahun ? ' · ' + x.tahun : ''}  ·  ${x.lisensiRingkas}`);
    baris.push(`     ${x.id}`);
  });
  console.log(bingkai(`Cari "${kata}" · ${String(ambilFlag('koleksi', 'netlabels'))}`, baris));
};

const cmdInfo = async (id) => {
  const r = await info(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [
    ` ${r.judul || r.id}`,
    ` ${r.pembuat || '—'}${r.tahun ? ' · ' + r.tahun : ''}`,
    '',
    ` Lisensi  ${r.lisensiRingkas}`,
    ` Halaman  ${r.halaman}`,
    ` Berkas   ${r.jumlah} audio`,
    '',
  ];
  r.berkas.slice(0, 10).forEach((f) => {
    baris.push(`   ${f.nama.slice(0, 44).padEnd(44)} ${ukuranBerkas(f.ukuran)}`);
  });
  if (r.jumlah > 10) baris.push(`   … ${r.jumlah - 10} berkas lagi`);
  console.log(bingkai('Info · Internet Archive', baris));
};

const cmdUnduh = async (id) => {
  const r = await unduh(id, {
    ke: ambilFlag('ke', null),
    maks: Number(ambilFlag('maks', 5)),
    paksa: Boolean(ambilFlag('paksa', false)),
    // cetak segera supaya unduhan lambat tetap terlihat hidup
    progres: ({ ke: i, dari, nama, ukuran }) => {
      if (!JSON_OUT) console.log(` [${i}/${dari}] ${nama} · ${ukuranBerkas(ukuran)}`);
    },
  });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.judul || r.id}`, ` ${r.lisensi}`, ` ${r.folder}`, ''];
  r.berkas.forEach((f) => baris.push(` ${f.status.padEnd(10)} ${f.nama.slice(0, 40).padEnd(40)} ${ukuranBerkas(f.ukuran)}`));
  baris.push('', ' LISENSI.txt ikut ditulis di folder itu.');
  console.log(bingkai('Unduh · selesai', baris));
};

const main = async () => {
  const cmd = (argv.find((a) => !a.startsWith('--')) || 'bantuan').toLowerCase();
  const sisa = posisi();
  try {
    if (cmd === 'cari' || cmd === 'search') return await cmdCari(sisa.slice(1).join(' '));
    if (cmd === 'info') return await cmdInfo(sisa[1]);
    if (cmd === 'unduh' || cmd === 'download') return await cmdUnduh(sisa[1]);
    if (cmd === 'bantuan' || cmd === 'help') return bantuan();
    return await cmdCari(sisa.join(' '));
  } catch (err) {
    console.error(`Gagal: ${err.message}`);
    process.exitCode = err instanceof BebasError ? 2 : 3;
  }
};

main();
