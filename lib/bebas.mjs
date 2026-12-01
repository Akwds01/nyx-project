// NYX PROJECT — musik berlisensi bebas dari Internet Archive
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : archive.org advancedsearch + metadata + download (domain publik / CC)
// License : MIT (2026, Akwila Dimas)
//
// Hanya menyentuh koleksi berlisensi Creative Commons atau domain publik.
// Setiap unduhan menuliskan berkas LISENSI.txt berisi sumber dan lisensi aslinya,
// karena itu syarat sebagian besar lisensi CC (atribusi).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const SEARCH = 'https://archive.org/advancedsearch.php';
const META = 'https://archive.org/metadata';
const UNDUH = 'https://archive.org/download';
const TIMEOUT_MS = Number(process.env.BEBAS_TIMEOUT_MS || 30000);
const UA = 'nyx-bebas/1.0 (+https://github.com/Akwds01/nyx-project)';
const EKST_AUDIO = ['.mp3', '.ogg', '.flac', '.m4a', '.wav'];

export class BebasError extends Error {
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

export const ringkasLisensi = (url) => {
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
export const cari = async (kata, { koleksi = 'netlabels', baris = 10, semua = false } = {}) => {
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

export const info = async (identifier) => {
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
export const unduh = async (identifier, { ke = null, maks = 5, paksa = false, progres = null } = {}) => {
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

export const ukuranBerkas = ukuran;
