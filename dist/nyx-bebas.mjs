#!/usr/bin/env node
// NYX PROJECT — modul bebas (musik CC) · satu file
// Author  : Akwila Dimas  ·  https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss  ·  WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : archive.org (advancedsearch + metadata + download), hanya lisensi bebas
// License : MIT (2026, Akwila Dimas) — bebas dipakai/diubah/dibagikan dengan notice
// Hasil build dari cli-bebas.mjs + lib/{bebas,brand}.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/* =========================== BRAND =========================== */
// Identitas & kredit NYX PROJECT. Isi link di sini — otomatis muncul di
// `nyx about`, banner, dan README. Bisa juga lewat env: NYX_AUTHOR, NYX_GITHUB,
// NYX_WA, NYX_TG, NYX_TG_PERSONAL.
const BRAND = {
  name: 'NYX PROJECT',
  tagline: 'terminal toolkit',
  version: '1.0.0',
  author: process.env.NYX_AUTHOR || 'Akwila Dimas',
  github: process.env.NYX_GITHUB || 'https://github.com/Akwds01',
  waChannel: process.env.NYX_WA || 'https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y',
  telegram: process.env.NYX_TG || 'https://t.me/nyx_projectss',            // channel NYX
  telegramPersonal: process.env.NYX_TG_PERSONAL || 'https://t.me/NYX_PROJECTS', // kontak/akun
  refs: [
    ['vermaysha/bima-plus', 'https://github.com/vermaysha/bima-plus'],
    ['0xtbug/telbot', 'https://github.com/0xtbug/telbot'],
    ['Najihh/EnQuota', 'https://github.com/Najihh/EnQuota'],
    ['gist myIM3 (ayashiiiyo)', 'https://gist.github.com/ayashiiiyo/e2561dddd66e1259a17b3eac28c47b55'],
  ],
};

/** Baris kredit ringkas untuk banner/help. */
const creditLine = () => {
  const bits = [`by ${BRAND.author}`];
  if (BRAND.github) bits.push(BRAND.github.replace(/^https?:\/\//, ''));
  if (BRAND.telegram) bits.push('t.me/nyx_projectss');
  return bits.join(' · ');
};


/* =========================== EPIC =========================== */
// NYX PROJECT — musik berlisensi bebas dari Internet Archive
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : archive.org advancedsearch + metadata + download (domain publik / CC)
// License : MIT (2026, Akwila Dimas)
//
// Hanya menyentuh koleksi berlisensi Creative Commons atau domain publik.
// Setiap unduhan menuliskan berkas LISENSI.txt berisi sumber dan lisensi aslinya,
// karena itu syarat sebagian besar lisensi CC (atribusi).


const SEARCH = 'https://archive.org/advancedsearch.php';
const META = 'https://archive.org/metadata';
const UNDUH = 'https://archive.org/download';
const TIMEOUT_MS = Number(process.env.BEBAS_TIMEOUT_MS || 30000);
const UA = 'nyx-bebas/1.0 (+https://github.com/Akwds01/nyx-project)';
const EKST_AUDIO = ['.mp3', '.ogg', '.flac', '.m4a', '.wav'];

class BebasError extends Error {
  constructor(message, extra = {}) {
    super(message);
    this.name = 'BebasError';
    Object.assign(this, extra);
  }
}

const get = async (url) => {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': UA } });
    if (!res.ok) throw new BebasError(`Archive membalas HTTP ${res.status}`, { code: 'HTTP', status: res.status });
    return res;
  } catch (err) {
    if (err instanceof BebasError) throw err;
    throw new BebasError(`Gagal konek: ${err.message}`, { code: 'NETWORK' });
  } finally {
    clearTimeout(t);
  }
};

const getJSON = async (url) => {
  const res = await get(url);
  try {
    return await res.json();
  } catch {
    throw new BebasError('Respons bukan JSON', { code: 'NOT_JSON' });
  }
};

/** Hanya terima lisensi CC atau domain publik. */
const lisensiBoleh = (url) => {
  if (!url) return false;
  const u = String(url).toLowerCase();
  return u.includes('creativecommons.org') || u.includes('publicdomain') || u.includes('/publicdomain/');
};

const ringkasLisensi = (url) => {
  if (!url) return 'tidak tercantum';
  const m = String(url).match(/licenses\/([a-z-]+)\/([0-9.]+)/i);
  if (m) return `${m[1].toUpperCase()} ${m[2]}`;
  if (String(url).includes('publicdomain')) return 'domain publik';
  return String(url).slice(0, 40);
};

/* ------------------------------------------------------------------ cari */

/**
 * Pencarian item audio yang benar-benar punya MP3 dan lisensinya jelas.
 * `format:(MP3)` penting: banyak item di koleksi netlabels hanya metadata
 * tanpa berkas audio sama sekali.
 */
const cari = async (kata, { koleksi = 'netlabels', baris = 10, semua = false } = {}) => {
  const q = String(kata || '').trim();
  const bagian = ['mediatype:audio', 'format:(MP3)'];
  if (koleksi) bagian.push(`collection:${koleksi}`);
  if (q) bagian.push(`(${q})`);
  if (!semua) bagian.push('licenseurl:(*creativecommons* OR *publicdomain*)');

  const url = `${SEARCH}?q=${encodeURIComponent(bagian.join(' AND '))}`
    + '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=licenseurl&fl%5B%5D=year'
    + `&rows=${Math.min(Number(baris) || 10, 50)}&page=1&output=json&sort%5B%5D=downloads+desc`;

  const data = await getJSON(url);
  const docs = data?.response?.docs || [];
  const total = data?.response?.numFound ?? docs.length;
  return {
    total,
    hasil: docs.map((d) => ({
      id: d.identifier,
      judul: Array.isArray(d.title) ? d.title[0] : d.title,
      pembuat: Array.isArray(d.creator) ? d.creator[0] : d.creator || null,
      tahun: d.year || null,
      lisensi: d.licenseurl || null,
      lisensiRingkas: ringkasLisensi(d.licenseurl),
    })).filter((x) => semua || lisensiBoleh(x.lisensi)),
  };
};

/* ------------------------------------------------------------------ info */

const info = async (identifier) => {
  const id = String(identifier || '').trim();
  if (!/^[A-Za-z0-9._-]{2,}$/.test(id)) throw new BebasError('identifier tidak wajar.', { code: 'BAD_INPUT' });
  const d = await getJSON(`${META}/${id}`);
  if (!d || !d.metadata) throw new BebasError(`Item tidak ditemukan: ${id}`, { code: 'NOT_FOUND' });
  const m = d.metadata;
  const audio = (d.files || [])
    .filter((f) => EKST_AUDIO.includes(path.extname(f.name).toLowerCase()))
    .map((f) => ({
      nama: f.name,
      ekstensi: path.extname(f.name).toLowerCase(),
      ukuran: Number(f.size || f.length || 0),
      judul: f.title || null,
      artis: f.artist || null,
    }));
  return {
    id,
    judul: Array.isArray(m.title) ? m.title[0] : m.title,
    pembuat: Array.isArray(m.creator) ? m.creator[0] : m.creator || null,
    tahun: m.year || m.date || null,
    lisensi: m.licenseurl || null,
    lisensiRingkas: ringkasLisensi(m.licenseurl),
    halaman: `https://archive.org/details/${id}`,
    berkas: audio,
    jumlah: audio.length,
  };
};

/* ---------------------------------------------------------------- unduh */

const ukuran = (n) => {
  if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
  if (n >= 1024) return (n / 1024).toFixed(0) + ' KB';
  return n + ' B';
};

/**
 * Unduh berkas audio. Menolak item tanpa lisensi bebas kecuali `paksa`.
 * Setiap folder unduhan diberi LISENSI.txt berisi sumber dan lisensi.
 */
const unduh = async (identifier, { ke = null, maks = 5, paksa = false, progres = null } = {}) => {
  const detail = await info(identifier);
  if (!paksa && !lisensiBoleh(detail.lisensi)) {
    throw new BebasError(`Lisensi tidak jelas (${detail.lisensiRingkas}). Pakai --paksa kalau kamu yakin.`, { code: 'LICENSE_UNKNOWN' });
  }
  if (!detail.berkas.length) throw new BebasError('Item ini tidak punya berkas audio.', { code: 'NO_AUDIO' });

  // `ke` adalah folder induk; subfolder per item supaya LISENSI.txt tidak bertumpuk
  const induk = ke || path.join(os.homedir(), 'Music', 'nyx-bebas');
  const tujuan = path.join(induk, detail.id);
  fs.mkdirSync(tujuan, { recursive: true });

  // mp3 lebih dulu: flac bagus tapi 10x lebih besar untuk jaringan lambat
  const urutan = ['.mp3', '.m4a', '.ogg', '.wav', '.flac'];
  const berkasUrut = [...detail.berkas].sort((a, b) => urutan.indexOf(a.ekstensi) - urutan.indexOf(b.ekstensi));
  const dipilih = berkasUrut.slice(0, Math.max(1, Number(maks) || 5));
  const hasil = [];

  for (const [i, f] of dipilih.entries()) {
    const url = `${UNDUH}/${encodeURIComponent(detail.id)}/${encodeURIComponent(f.nama)}`;
    const keluar = path.join(tujuan, path.basename(f.nama));
    if (fs.existsSync(keluar) && fs.statSync(keluar).size === f.ukuran) {
      hasil.push({ nama: f.nama, berkas: keluar, ukuran: f.ukuran, status: 'sudah ada' });
      continue;
    }
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 10 * 60 * 1000);
    try {
      const res = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': UA } });
      if (!res.ok || !res.body) throw new BebasError(`HTTP ${res.status}`, { code: 'HTTP' });
      await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(keluar));
    } finally {
      clearTimeout(t);
    }
    const besar = fs.statSync(keluar).size;
    hasil.push({ nama: f.nama, berkas: keluar, ukuran: besar, status: 'terunduh' });
    if (typeof progres === 'function') progres({ ke: i + 1, dari: dipilih.length, nama: f.nama, ukuran: besar });
  }

  const teksLisensi = [
    `${detail.judul || detail.id}`,
    `Pembuat : ${detail.pembuat || 'tidak tercantum'}`,
    `Sumber  : ${detail.halaman}`,
    `Lisensi : ${detail.lisensi || 'tidak tercantum'}`,
    '',
    'Berkas ini diunduh dari Internet Archive. Atribusi ke pembuat di atas',
    'diwajibkan sebagian besar lisensi Creative Commons.',
    `Diunduh ${new Date().toISOString()}`,
  ].join('\n');
  fs.writeFileSync(path.join(tujuan, 'LISENSI.txt'), teksLisensi, { mode: 0o644 });

  return {
    id: detail.id,
    judul: detail.judul,
    lisensi: detail.lisensiRingkas,
    folder: tujuan,
    berkas: hasil,
  };
};

const ukuranBerkas = ukuran;


/* ============================ CLI ============================ */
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
