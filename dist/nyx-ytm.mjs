#!/usr/bin/env node
// NYX PROJECT — modul ytm (YouTube Music) · satu file
// Author  : Akwila Dimas  ·  https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss  ·  WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : music.youtube.com/youtubei/v1 (WEB_REMIX), kunci dari halaman publik
// License : MIT (2026, Akwila Dimas) — bebas dipakai/diubah/dibagikan dengan notice
// Hasil build dari cli-ytm.mjs + lib/{ytm,brand}.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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
};

/** Baris kredit ringkas untuk banner/help. */
const creditLine = () => {
  const bits = [`by ${BRAND.author}`];
  if (BRAND.github) bits.push(BRAND.github.replace(/^https?:\/\//, ''));
  if (BRAND.telegram) bits.push('t.me/nyx_projectss');
  return bits.join(' · ');
};


/* =========================== EPIC =========================== */
// NYX PROJECT — klien YouTube Music (tanpa login, tanpa OAuth)
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : music.youtube.com/youtubei/v1 (WEB_REMIX), kunci diambil dari halaman publik
// License : MIT (2026, Akwila Dimas)
//
// Cara kerja: halaman music.youtube.com membawa INNERTUBE_API_KEY dan clientVersion
// di HTML-nya. Keduanya dipakai untuk memanggil endpoint internal yang sama dengan
// yang dipakai web. Tidak ada kunci rahasia, dan kunci bisa berputar kapan saja,
// jadi nilainya diambil ulang dan disimpan sementara di ~/.nyx/ytm-config.json.


const BASE = 'https://music.youtube.com';
const CONFIG_PATH = path.join(os.homedir(), '.nyx', 'ytm-config.json');
const TIMEOUT_MS = Number(process.env.YTM_TIMEOUT_MS || 25000);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const UMUR_CACHE = 6 * 60 * 60 * 1000;

class YtmError extends Error {
  constructor(message, extra = {}) {
    super(message);
    this.name = 'YtmError';
    Object.assign(this, extra);
  }
}

/* ------------------------------------------------------------ konfigurasi */

const bacaCache = () => {
  try {
    const d = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    if (d && d.key && d.cv && Date.now() - (d.at || 0) < UMUR_CACHE) return d;
  } catch {}
  return null;
};

const simpanCache = (data) => {
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(data), { mode: 0o600 });
  } catch {}
};

const konfigurasi = async ({ paksa = false } = {}) => {
  if (!paksa) {
    const cache = bacaCache();
    if (cache) return cache;
  }
  let html;
  try {
    const res = await fetch(BASE + '/', { headers: { 'User-Agent': UA, 'Accept-Language': 'id-ID,id;q=0.9' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    html = await res.text();
  } catch (err) {
    throw new YtmError(`Gagal membuka music.youtube.com: ${err.message}`, { code: 'NETWORK' });
  }
  const key = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  const cv = html.match(/"clientVersion":"([0-9.]+)"/)?.[1];
  if (!key || !cv) throw new YtmError('Kunci internal tidak ditemukan di halaman.', { code: 'NO_KEY' });
  const data = { key, cv, at: Date.now() };
  simpanCache(data);
  return data;
};

const panggil = async (jalur, isi, { ulang = true } = {}) => {
  const konf = await konfigurasi();
  const body = {
    context: { client: { clientName: 'WEB_REMIX', clientVersion: konf.cv, hl: 'id', gl: 'ID' } },
    ...isi,
  };
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE}/youtubei/v1/${jalur}?key=${konf.key}&prettyPrint=false`, {
      method: 'POST',
      signal: ctl.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': UA,
        'Origin': BASE,
        'Referer': BASE + '/',
        'X-YouTube-Client-Name': '67',
        'X-YouTube-Client-Version': konf.cv,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      // kunci bisa kedaluwarsa: ambil ulang sekali
      if (ulang && (res.status === 400 || res.status === 403)) {
        await konfigurasi({ paksa: true });
        return panggil(jalur, isi, { ulang: false });
      }
      throw new YtmError(`YouTube Music membalas HTTP ${res.status}`, { code: 'HTTP', status: res.status });
    }
    return await res.json();
  } catch (err) {
    if (err instanceof YtmError) throw err;
    throw new YtmError(`Gagal memanggil ${jalur}: ${err.message}`, { code: 'NETWORK' });
  } finally {
    clearTimeout(t);
  }
};

/* ----------------------------------------------------------------- parser */

const teksRuns = (node) => {
  const runs = node?.runs;
  if (Array.isArray(runs)) return runs.map((r) => r.text).join('');
  return node?.simpleText || '';
};

function* cariNode(obj, kunci) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (const x of obj) yield* cariNode(x, kunci);
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    if (k === kunci) yield v;
    yield* cariNode(v, kunci);
  }
}

/**
 * Satu baris hasil. Susunan kolomnya tidak tetap:
 *   kolom[0] judul · kolom[1] "artis • album •" · kolom[2] jumlah pemutaran (kadang ada)
 * Durasi hanya muncul di fixedColumns pada sebagian daftar.
 */
const keBaris = (r) => {
  const kolom = (r.flexColumns || []).map((c) => teksRuns(c.musicResponsiveListItemFlexColumnRenderer?.text));
  const tetap = (r.fixedColumns || []).map((c) => teksRuns(c.musicResponsiveListItemFixedColumnRenderer?.text));
  const judul = kolom[0] || '';
  const bagian = (kolom[1] || '').split('•').map((x) => x.trim()).filter(Boolean);
  const sisa = kolom[2] || '';
  const pemutaran = /pemutaran|views|ditonton/i.test(sisa) ? sisa : null;
  const videoId = r.playlistItemData?.videoId || null;
  return {
    judul,
    artis: bagian[0] || null,
    album: bagian[1] || null,
    durasi: tetap[0] || null,
    pemutaran,
    videoId,
    url: videoId ? `https://music.youtube.com/watch?v=${videoId}` : null,
  };
};

/* ---------------------------------------------------------------- perintah */

/** Pencarian lagu. params "EgWKAQIIAWoM…" = filter lagu. */
const cari = async (kata, { jumlah = 10 } = {}) => {
  const q = String(kata || '').trim();
  if (!q) throw new YtmError('Kata kunci kosong.', { code: 'BAD_INPUT' });
  const data = await panggil('search', { query: q, params: 'EgWKAQIIAWoMEA4QChADEAQQCRAF' });
  const hasil = [];
  for (const shelf of cariNode(data, 'musicShelfRenderer')) {
    for (const item of shelf.contents || []) {
      const r = item.musicResponsiveListItemRenderer;
      if (r) hasil.push(keBaris(r));
    }
  }
  return hasil.slice(0, Math.min(Number(jumlah) || 10, 30));
};

/** Tangga lagu dan daftar lain dari halaman charts. */
const tangga = async () => {
  const data = await panggil('browse', { browseId: 'FEmusic_charts' });
  const rak = [];
  for (const c of cariNode(data, 'musicCarouselShelfRenderer')) {
    const judul = teksRuns(c.header?.musicCarouselShelfBasicHeaderRenderer?.title);
    const isi = [];
    for (const item of c.contents || []) {
      const dua = item.musicTwoRowItemRenderer;
      const satu = item.musicResponsiveListItemRenderer;
      if (dua) {
        isi.push({
          judul: teksRuns(dua.title),
          sub: teksRuns(dua.subtitle),
          url: dua.navigationEndpoint?.browseEndpoint?.browseId || dua.navigationEndpoint?.watchEndpoint?.videoId || null,
        });
      } else if (satu) {
        isi.push(keBaris(satu));
      }
    }
    if (isi.length) rak.push({ judul: judul || 'tanpa judul', isi });
  }
  return rak;
};

/** Detail satu lagu lewat endpoint next (judul, artis, durasi, album). */
const lagu = async (videoId) => {
  const id = String(videoId || '').trim();
  if (!/^[A-Za-z0-9_-]{6,}$/.test(id)) throw new YtmError('videoId tidak wajar.', { code: 'BAD_INPUT' });
  const data = await panggil('next', { videoId: id });
  let judul = null, artis = null, album = null, durasi = null;
  for (const v of cariNode(data, 'playlistPanelVideoRenderer')) {
    if (!judul) {
      judul = teksRuns(v.title);
      artis = (v.shortBylineText?.runs || []).map((r) => r.text).filter((t) => !t.includes('•')).join(', ') || null;
      durasi = teksRuns(v.lengthText);
    }
  }
  for (const h of cariNode(data, 'musicResponsiveHeaderRenderer')) {
    judul = judul || teksRuns(h.title);
    if (!artis) artis = (h.subtitle?.runs || []).map((r) => r.text).join('') || null;
  }
  for (const s of cariNode(data, 'musicDescriptionShelfRenderer')) {
    album = album || teksRuns(s.description);
  }
  return { videoId: id, judul, artis, durasi, album, url: `https://music.youtube.com/watch?v=${id}` };
};

/* ------------------------------------------------------ tambahan (kulik 2) */

/** Kode filter pencarian yang dipakai web (base64 params). */
const FILTER = Object.freeze({
  lagu: 'EgWKAQIIAWoMEA4QChADEAQQCRAF',
  video: 'EgWKAQIQAWoMEA4QChADEAQQCRAF',
  album: 'EgWKAQIYAWoMEA4QChADEAQQCRAF',
  artis: 'EgWKAQIgAWoMEA4QChADEAQQCRAF',
  playlist: 'EgWKAQIoAWoMEA4QChADEAQQCRAF',
});

/** Pencarian dengan filter: lagu, video, album, artis, playlist. */
const cariJenis = async (kata, jenis = 'lagu', { jumlah = 10 } = {}) => {
  const q = String(kata || '').trim();
  if (!q) throw new YtmError('Kata kunci kosong.', { code: 'BAD_INPUT' });
  const params = FILTER[jenis];
  if (!params) throw new YtmError(`Jenis harus salah satu: ${Object.keys(FILTER).join(', ')}`, { code: 'BAD_INPUT' });
  const data = await panggil('search', { query: q, params });
  const hasil = [];
  for (const shelf of cariNode(data, 'musicShelfRenderer')) {
    for (const item of shelf.contents || []) {
      const r = item.musicResponsiveListItemRenderer;
      if (!r) continue;
      const be = r.navigationEndpoint?.browseEndpoint || {};
      const baris = keBaris(r);
      hasil.push({
        ...baris,
        browseId: be.browseId || null,
        jenisHalaman: be.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType || null,
      });
    }
  }
  return hasil.slice(0, Math.min(Number(jumlah) || 10, 30));
};

/** Lirik: browseId diambil dari tab "Lirik" milik endpoint next. */
const lirik = async (videoId) => {
  const id = String(videoId || '').trim();
  if (!/^[A-Za-z0-9_-]{6,}$/.test(id)) throw new YtmError('videoId tidak wajar.', { code: 'BAD_INPUT' });
  const next = await panggil('next', { videoId: id });
  let browseId = null;
  let judul = null;
  for (const v of cariNode(next, 'playlistPanelVideoRenderer')) {
    if (!judul) judul = teksRuns(v.title);
  }
  for (const tab of cariNode(next, 'tabRenderer')) {
    if (/lirik|lyric/i.test(tab.title || '')) {
      browseId = tab.endpoint?.browseEndpoint?.browseId || null;
      break;
    }
  }
  if (!browseId) throw new YtmError('Lagu ini tidak punya lirik di YouTube Music.', { code: 'NO_LYRICS' });
  const data = await panggil('browse', { browseId });
  let teks = '';
  for (const shelf of cariNode(data, 'musicDescriptionShelfRenderer')) {
    teks = (shelf.description?.runs || []).map((r) => r.text).join('');
    if (teks) break;
  }
  if (!teks.trim()) throw new YtmError('Lirik kosong.', { code: 'NO_LYRICS' });
  return { videoId: id, judul, teks: teks.trim(), url: `https://music.youtube.com/watch?v=${id}` };
};

/** Halaman artis: bio, lagu teratas, album, single, video. */
const artis = async (kata) => {
  const hasil = await cariJenis(kata, 'artis', { jumlah: 1 });
  if (!hasil.length) throw new YtmError(`Artis tidak ketemu: ${kata}`, { code: 'NOT_FOUND' });
  const utama = hasil[0];
  const data = await panggil('browse', { browseId: utama.browseId });
  const rak = [];
  const tambah = (judul, isi) => { if (isi.length) rak.push({ judul, isi }); };

  for (const c of cariNode(data, 'musicCarouselShelfRenderer')) {
    const judul = teksRuns(c.header?.musicCarouselShelfBasicHeaderRenderer?.title) || 'Lainnya';
    const isi = [];
    for (const it of c.contents || []) {
      const dua = it.musicTwoRowItemRenderer;
      const satu = it.musicResponsiveListItemRenderer;
      if (dua) isi.push({ judul: teksRuns(dua.title), sub: teksRuns(dua.subtitle) });
      else if (satu) isi.push(keBaris(satu));
    }
    tambah(judul, isi);
  }
  for (const s of cariNode(data, 'musicShelfRenderer')) {
    const isi = (s.contents || []).map((it) => it.musicResponsiveListItemRenderer).filter(Boolean).map(keBaris);
    tambah(teksRuns(s.title) || 'Lagu', isi);
  }
  let bio = null;
  for (const d of cariNode(data, 'musicDescriptionShelfRenderer')) {
    bio = (d.description?.runs || []).map((r) => r.text).join('');
    if (bio) break;
  }
  return { nama: utama.judul, artis: utama.artis, browseId: utama.browseId, bio, rak };
};

/** Halaman album atau single: judul, tahun, daftar lagu. */
const album = async (kata) => {
  const hasil = await cariJenis(kata, 'album', { jumlah: 1 });
  if (!hasil.length) throw new YtmError(`Album tidak ketemu: ${kata}`, { code: 'NOT_FOUND' });
  const utama = hasil[0];
  const data = await panggil('browse', { browseId: utama.browseId });
  let judul = utama.judul, sub = null;
  for (const h of cariNode(data, 'musicResponsiveHeaderRenderer')) {
    judul = teksRuns(h.title) || judul;
    sub = (h.subtitle?.runs || []).map((r) => r.text).join('') || sub;
    break;
  }
  const lagu = [];
  for (const r of cariNode(data, 'musicResponsiveListItemRenderer')) {
    const b = keBaris(r);
    if (b.judul) lagu.push(b);
  }
  return { judul, sub, browseId: utama.browseId, jumlah: lagu.length, lagu };
};

/* --------------------------------------------------- kulik 3: genre & lain */

/** Daftar 27 suasana/genre beserta params yang dibutuhkan halamannya. */
const genre = async (nama = null) => {
  const data = await panggil('browse', { browseId: 'FEmusic_moods_and_genres' });
  const daftar = [];
  for (const b of cariNode(data, 'musicNavigationButtonRenderer')) {
    const be = b.clickCommand?.browseEndpoint || {};
    const judul = (b.buttonText?.runs || []).map((r) => r.text).join('');
    if (!judul || !be.params) continue;
    daftar.push({ nama: judul, browseId: be.browseId, params: be.params });
  }
  if (!nama) return { total: daftar.length, daftar };

  const target = daftar.find((x) => x.nama.toLowerCase() === String(nama).toLowerCase())
    || daftar.find((x) => x.nama.toLowerCase().includes(String(nama).toLowerCase()));
  if (!target) throw new YtmError(`Genre tidak ada. Pilihan: ${daftar.map((x) => x.nama).join(', ')}`, { code: 'NOT_FOUND' });

  const halaman = await panggil('browse', { browseId: target.browseId, params: target.params });
  const rak = [];
  const dorong = (judul, isi) => { if (isi.length && judul) rak.push({ judul, isi }); };
  for (const c of cariNode(halaman, 'musicCarouselShelfRenderer')) {
    const judul = teksRuns(c.header?.musicCarouselShelfBasicHeaderRenderer?.title);
    const isi = (c.contents || []).map((it) => {
      const d = it.musicTwoRowItemRenderer;
      if (d) return { judul: teksRuns(d.title), sub: teksRuns(d.subtitle) };
      const s = it.musicResponsiveListItemRenderer;
      return s ? keBaris(s) : null;
    }).filter(Boolean);
    dorong(judul, isi);
  }
  for (const s of cariNode(halaman, 'musicShelfRenderer')) {
    const isi = (s.contents || []).map((it) => it.musicResponsiveListItemRenderer).filter(Boolean).map(keBaris);
    dorong(teksRuns(s.title), isi);
  }
  return { nama: target.nama, rak };
};

/** Rilis baru: album, single, video musik. */
const baru = async () => {
  const data = await panggil('browse', { browseId: 'FEmusic_new_releases' });
  const rak = [];
  const dorong = (judul, isi) => { if (isi.length && judul) rak.push({ judul, isi }); };
  for (const c of cariNode(data, 'musicCarouselShelfRenderer')) {
    const judul = teksRuns(c.header?.musicCarouselShelfBasicHeaderRenderer?.title);
    const isi = (c.contents || []).map((it) => {
      const d = it.musicTwoRowItemRenderer;
      if (d) return { judul: teksRuns(d.title), sub: teksRuns(d.subtitle) };
      const s = it.musicResponsiveListItemRenderer;
      return s ? keBaris(s) : null;
    }).filter(Boolean);
    dorong(judul, isi);
  }
  for (const s of cariNode(data, 'musicShelfRenderer')) {
    const isi = (s.contents || []).map((it) => it.musicResponsiveListItemRenderer).filter(Boolean).map(keBaris);
    dorong(teksRuns(s.title), isi);
  }
  return rak;
};

const tabLagu = async (videoId) => {
  const next = await panggil('next', { videoId });
  const tabs = [];
  for (const tab of cariNode(next, 'tabRenderer')) {
    const be = tab.endpoint?.browseEndpoint || {};
    tabs.push({ judul: tab.title, browseId: be.browseId || null });
  }
  return tabs;
};

/** Lagu terkait: kamu mungkin suka, playlist, penampilan lain, artis serupa. */
const terkait = async (videoId) => {
  const id = String(videoId || '').trim();
  if (!/^[A-Za-z0-9_-]{6,}$/.test(id)) throw new YtmError('videoId tidak wajar.', { code: 'BAD_INPUT' });
  const tab = (await tabLagu(id)).find((t) => /terkait|related/i.test(t.judul || ''));
  if (!tab?.browseId) throw new YtmError('Tab terkait tidak tersedia untuk lagu ini.', { code: 'NO_RELATED' });
  const data = await panggil('browse', { browseId: tab.browseId });
  const rak = [];
  for (const c of cariNode(data, 'musicCarouselShelfRenderer')) {
    const judul = teksRuns(c.header?.musicCarouselShelfBasicHeaderRenderer?.title);
    const isi = (c.contents || []).map((it) => {
      const d = it.musicTwoRowItemRenderer;
      if (d) return { judul: teksRuns(d.title), sub: teksRuns(d.subtitle) };
      const s = it.musicResponsiveListItemRenderer;
      return s ? keBaris(s) : null;
    }).filter(Boolean);
    if (judul && isi.length) rak.push({ judul, isi });
  }
  return rak;
};

/** Mix radio: 50 lagu dari satu lagu awal. */
const mix = async (videoId) => {
  const id = String(videoId || '').trim();
  if (!/^[A-Za-z0-9_-]{6,}$/.test(id)) throw new YtmError('videoId tidak wajar.', { code: 'BAD_INPUT' });
  const data = await panggil('next', { videoId: id, playlistId: 'RDAMVM' + id });
  const lagu = [];
  for (const v of cariNode(data, 'playlistPanelVideoRenderer')) {
    const judul = teksRuns(v.title);
    if (!judul) continue;
    const artis = (v.shortBylineText?.runs || []).map((r) => r.text).filter((t) => !t.includes('•')).join(', ');
    lagu.push({ judul, artis: artis || null, durasi: teksRuns(v.lengthText), videoId: v.videoId || null });
  }
  return { videoId: id, jumlah: lagu.length, lagu };
};

/** Saran pencarian saat mengetik. */
const saran = async (kata) => {
  const q = String(kata || '').trim();
  if (!q) throw new YtmError('Kata kunci kosong.', { code: 'BAD_INPUT' });
  const data = await panggil('music/get_search_suggestions', { input: q });
  const hasil = [];
  for (const s of cariNode(data, 'searchSuggestionRenderer')) {
    const teks = (s.suggestion?.runs || []).map((r) => r.text).join('');
    if (teks) hasil.push(teks);
  }
  return hasil;
};

/* ------------------------------------------------ kulik 4: playlist & jelajah */

/** Terima URL penuh, "VL...", atau "PL..." lalu ubah jadi browseId. */
const idPlaylist = (masukan) => {
  const x = String(masukan || '').trim();
  const dariUrl = x.match(/[?&]list=([A-Za-z0-9_-]+)/)?.[1];
  const mentah = dariUrl || x;
  if (!/^(VL|PL|RD|OLAK|LL)[A-Za-z0-9_-]{5,}$/.test(mentah)) {
    throw new YtmError('ID playlist tidak wajar. Contoh: VLPL… atau https://music.youtube.com/playlist?list=PL…', { code: 'BAD_INPUT' });
  }
  return mentah.startsWith('VL') ? mentah : 'VL' + mentah;
};

/** Halaman playlist: judul, keterangan, daftar lagu (biasanya sampai 100). */
const playlist = async (masukan) => {
  const browseId = idPlaylist(masukan);
  const data = await panggil('browse', { browseId });
  let judul = null, sub = null;
  for (const h of cariNode(data, 'musicResponsiveHeaderRenderer')) {
    judul = teksRuns(h.title) || judul;
    sub = (h.subtitle?.runs || []).map((r) => r.text).join('') || sub;
    break;
  }
  const lagu = [];
  for (const r of cariNode(data, 'musicResponsiveListItemRenderer')) {
    const b = keBaris(r);
    if (b.judul) lagu.push(b);
  }
  if (!lagu.length) throw new YtmError('Playlist kosong atau ID-nya salah.', { code: 'NOT_FOUND', browseId });
  return { browseId, judul, sub, jumlah: lagu.length, lagu };
};

/** Halaman jelajah: rilisan baru, genre, trending, video musik baru. */
const jelajah = async () => {
  const data = await panggil('browse', { browseId: 'FEmusic_explore' });
  const rak = [];
  const dorong = (judul, isi) => { if (judul && isi.length) rak.push({ judul, isi }); };
  for (const c of cariNode(data, 'musicCarouselShelfRenderer')) {
    const judul = teksRuns(c.header?.musicCarouselShelfBasicHeaderRenderer?.title);
    const isi = (c.contents || []).map((it) => {
      const d = it.musicTwoRowItemRenderer;
      if (d) return { judul: teksRuns(d.title), sub: teksRuns(d.subtitle) };
      const s = it.musicResponsiveListItemRenderer;
      return s ? keBaris(s) : null;
    }).filter(Boolean);
    dorong(judul, isi);
  }
  for (const g of cariNode(data, 'gridRenderer')) {
    const tombol = [];
    for (const it of g.items || []) {
      const b = it.musicNavigationButtonRenderer;
      if (b) tombol.push({ judul: (b.buttonText?.runs || []).map((r) => r.text).join(''), params: b.clickCommand?.browseEndpoint?.params || null });
    }
    if (tombol.length) dorong('Jenis musik & suasana', tombol);
  }
  return rak;
};

/* --------------------------------------------- kulik 5: diskografi penuh */

/**
 * Semua rilis seorang artis. Halaman artis hanya menampilkan 10 album teratas,
 * tapi tombol "Selengkapnya" membawa browseId MPADUCI… plus params yang
 * membuka daftar penuh (puluhan album dan single).
 */
const diskografi = async (kata, { maks = 40 } = {}) => {
  const cariArtis = await cariJenis(kata, 'artis', { jumlah: 1 });
  if (!cariArtis.length) throw new YtmError(`Artis tidak ketemu: ${kata}`, { code: 'NOT_FOUND' });
  const artisId = cariArtis[0].browseId;

  const halaman = await panggil('browse', { browseId: artisId });

  // tombol "Selengkapnya" untuk rak rilis: browseId diawali MPADUC (bukan MPADUCI)
  let target = null;
  for (const b of cariNode(halaman, 'buttonRenderer')) {
    const be = b.navigationEndpoint?.browseEndpoint || {};
    if (be.params && String(be.browseId || '').startsWith('MPADUC')) { target = be; break; }
  }
  if (!target) throw new YtmError('Tombol daftar lengkap tidak ditemukan di halaman artis.', { code: 'NO_MORE' });

  const lengkap = await panggil('browse', { browseId: target.browseId, params: target.params });
  const rilis = [];
  for (const it of cariNode(lengkap, 'musicTwoRowItemRenderer')) {
    const judul = teksRuns(it.title);
    const sub = teksRuns(it.subtitle);
    if (!judul) continue;
    rilis.push({
      judul,
      jenis: sub.split('•')[0]?.trim() || null,
      tahun: sub.split('•')[1]?.trim() || null,
      browseId: it.navigationEndpoint?.browseEndpoint?.browseId || null,
    });
  }
  return {
    artis: cariArtis[0].judul,
    artisId,
    total: rilis.length,
    rilis: rilis.slice(0, Math.min(Number(maks) || 40, 200)),
  };
};

/* ------------------------------------------------ kulik 6: beranda & video */

/** Beranda YouTube Music (tanpa login: hanya rak umum, bukan personal). */
const beranda = async () => {
  const data = await panggil('browse', { browseId: 'FEmusic_home' });
  const rak = [];
  const dorong = (judul, isi) => { if (judul && isi.length) rak.push({ judul, isi }); };
  for (const c of cariNode(data, 'musicCarouselShelfRenderer')) {
    const judul = teksRuns(c.header?.musicCarouselShelfBasicHeaderRenderer?.title);
    const isi = (c.contents || []).map((it) => {
      const d = it.musicTwoRowItemRenderer;
      if (d) return { judul: teksRuns(d.title), sub: teksRuns(d.subtitle) };
      const s = it.musicResponsiveListItemRenderer;
      return s ? keBaris(s) : null;
    }).filter(Boolean);
    dorong(judul, isi);
  }
  for (const s of cariNode(data, 'musicShelfRenderer')) {
    const isi = (s.contents || []).map((it) => it.musicResponsiveListItemRenderer).filter(Boolean).map(keBaris);
    dorong(teksRuns(s.title), isi);
  }
  return rak;
};

/** Semua video musik seorang artis (tombol Selengkapnya pada rak Video). */
const videoArtis = async (kata, { maks = 30 } = {}) => {
  const hasilCari = await cariJenis(kata, 'artis', { jumlah: 1 });
  if (!hasilCari.length) throw new YtmError(`Artis tidak ketemu: ${kata}`, { code: 'NOT_FOUND' });
  const halaman = await panggil('browse', { browseId: hasilCari[0].browseId });

  // tombol Selengkapnya untuk rak video memakai browseId VLOLAK…
  let target = null;
  for (const b of cariNode(halaman, 'buttonRenderer')) {
    const be = b.navigationEndpoint?.browseEndpoint || {};
    if (be.params && String(be.browseId || '').startsWith('VLOLAK')) { target = be; break; }
  }
  if (!target) throw new YtmError('Rak video tidak tersedia untuk artis ini.', { code: 'NO_VIDEOS' });

  const d = await panggil('browse', { browseId: target.browseId, params: target.params });
  const isi = [];
  for (const r of cariNode(d, 'musicResponsiveListItemRenderer')) {
    const b = keBaris(r);
    if (b.judul) isi.push(b);
  }
  return {
    artis: hasilCari[0].judul,
    total: isi.length,
    video: isi.slice(0, Math.min(Number(maks) || 30, 100)),
  };
};


/* ============================ CLI ============================ */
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
//   genre [nama]      suasana & genre, atau isi satu genre
//   baru              rilis baru: album, single, video
//   terkait <id>      lagu terkait, playlist, artis serupa
//   mix <id>          radio 50 lagu dari satu lagu
//   saran <kata>      saran pencarian
//   bantuan            menu ini
//
// Flag: --json, --maks N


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

  cari <kata>        cari lagu          --jenis lagu|video|album|artis|playlist
  saran <kata>       saran pencarian
  lagu <videoId>     detail satu lagu
  lirik <videoId>    lirik penuh
  artis <nama>       bio + rak teratas
  diskografi <nama>  semua album & single artis
  video <nama>       semua video musik artis
  album <judul>      tracklist + durasi
  playlist <id|url>  seluruh isi playlist
  genre [nama]       27 suasana & genre, atau isi satu
  jelajah            rilisan baru, genre, trending
  beranda            rak beranda (tanpa login)
  baru               rilis baru album & single
  terkait <videoId>  lagu terkait, playlist, artis serupa
  mix <videoId>      radio 50 lagu
  tangga             tangga lagu (wilayah koneksi)

  --json   keluaran mentah      --maks N   batas hasil (bawaan 10)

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

const cmdGenre = async (nama) => {
  const r = await genre(nama);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (r.daftar) {
    const baris = [];
    for (let i = 0; i < r.daftar.length; i += 3) {
      baris.push('  ' + r.daftar.slice(i, i + 3).map((x) => x.nama.padEnd(18).slice(0, 18)).join(''));
    }
    return console.log(bingkai(`Suasana & genre — ${r.total} pilihan`, baris));
  }
  const baris = [` ${r.nama}`];
  for (const rak of r.rak.slice(0, 4)) {
    baris.push('', ` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 6)) {
      baris.push(`   ${String(it.judul || '').slice(0, 36).padEnd(36)} ${String(it.sub || it.artis || '').slice(0, 26)}`);
    }
  }
  console.log(bingkai('Genre · YouTube Music', baris));
};

const cmdBaru = async () => {
  const r = await baru();
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [];
  for (const rak of r) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 8)) {
      baris.push(`   ${String(it.judul || '').slice(0, 36).padEnd(36)} ${String(it.sub || it.artis || '').slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Rilis baru', baris.slice(0, -1)));
};

const cmdTerkait = async (id) => {
  const r = await terkait(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [];
  for (const rak of r.slice(0, 4)) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 6)) {
      baris.push(`   ${String(it.judul || '').slice(0, 36).padEnd(36)} ${String(it.sub || it.artis || '').slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Terkait · YouTube Music', baris.slice(0, -1)));
};

const cmdMix = async (id) => {
  const r = await mix(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.jumlah} lagu dalam mix`, ''];
  r.lagu.slice(0, 15).forEach((x, i) => {
    baris.push(` ${String(i + 1).padStart(2)}. ${String(x.judul).slice(0, 38).padEnd(38)} ${String(x.artis || '').slice(0, 22)} ${x.durasi || ''}`);
  });
  console.log(bingkai('Mix radio', baris));
};

const cmdSaran = async (kata) => {
  const r = await saran(kata);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log('Tidak ada saran.');
  console.log(bingkai(`Saran untuk "${kata}"`, r.map((x) => ' ' + x)));
};

const cmdPlaylist = async (masukan) => {
  const r = await playlist(masukan);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.judul || r.browseId}`];
  if (r.sub) baris.push(` ${r.sub}`);
  baris.push(` ${r.jumlah} lagu`, '');
  r.lagu.slice(0, 25).forEach((x, i) => {
    const ket = [x.durasi, x.pemutaran].filter(Boolean).join(' · ');
    baris.push(` ${String(i + 1).padStart(2)}. ${String(x.judul).slice(0, 40).padEnd(40)} ${ket}`);
  });
  if (r.jumlah > 25) baris.push(` … ${r.jumlah - 25} lagu lagi (pakai --json)`);
  console.log(bingkai('Playlist · YouTube Music', baris));
};

const cmdJelajah = async () => {
  const r = await jelajah();
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [];
  for (const rak of r) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 7)) {
      baris.push(`   ${String(it.judul || '').slice(0, 36).padEnd(36)} ${String(it.sub || it.artis || '').slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Jelajah · YouTube Music', baris.slice(0, -1)));
};

const cmdDiskografi = async (nama) => {
  const r = await diskografi(nama, { maks: MAKS > 10 ? MAKS : 30 });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.artis}  ·  ${r.total} rilis`, ''];
  for (const x of r.rilis) {
    baris.push(` ${String(x.jenis || '').padEnd(8)} ${String(x.tahun || '').padEnd(6)} ${String(x.judul).slice(0, 44)}`);
  }
  if (r.total > r.rilis.length) baris.push(` … ${r.total - r.rilis.length} lagi (pakai --maks)`);
  console.log(bingkai('Diskografi', baris));
};

const cmdBeranda = async () => {
  const r = await beranda();
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log('Beranda kosong tanpa sesi.');
  const baris = [];
  for (const rak of r) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 7)) {
      baris.push(`   ${String(it.judul || '').slice(0, 36).padEnd(36)} ${String(it.sub || it.artis || '').slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Beranda · YouTube Music', baris.slice(0, -1)));
};

const cmdVideo = async (nama) => {
  const r = await videoArtis(nama, { maks: Math.max(MAKS, 20) });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.artis}  ·  ${r.total} video`, ''];
  r.video.slice(0, 20).forEach((x, i) => {
    baris.push(` ${String(i + 1).padStart(2)}. ${String(x.judul).slice(0, 40).padEnd(40)} ${String(x.durasi || '').slice(0, 8)}`);
  });
  if (r.total > 20) baris.push(` … ${r.total - 20} lagi (pakai --maks)`);
  console.log(bingkai('Video musik', baris));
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
    if (cmd === 'genre') return await cmdGenre(sisa.slice(1).join(' ') || null);
    if (cmd === 'baru' || cmd === 'new') return await cmdBaru();
    if (cmd === 'terkait' || cmd === 'related') return await cmdTerkait(sisa[1]);
    if (cmd === 'mix' || cmd === 'radio') return await cmdMix(sisa[1]);
    if (cmd === 'saran' || cmd === 'suggest') return await cmdSaran(sisa.slice(1).join(' '));
    if (cmd === 'playlist' || cmd === 'pl') return await cmdPlaylist(sisa[1]);
    if (cmd === 'jelajah' || cmd === 'explore') return await cmdJelajah();
    if (cmd === 'diskografi' || cmd === 'discography') return await cmdDiskografi(sisa.slice(1).join(' '));
    if (cmd === 'video') return await cmdVideo(sisa.slice(1).join(' '));
    if (cmd === 'beranda' || cmd === 'home') return await cmdBeranda();
    if (cmd === 'bantuan' || cmd === 'help') return bantuan();
    return await cmdCari(sisa.join(' '));
  } catch (err) {
    console.error(`Gagal: ${err.message}`);
    process.exitCode = err instanceof YtmError ? 2 : 3;
  }
};

main();
