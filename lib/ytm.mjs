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

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = 'https://music.youtube.com';
const CONFIG_PATH = path.join(os.homedir(), '.nyx', 'ytm-config.json');
const TIMEOUT_MS = Number(process.env.YTM_TIMEOUT_MS || 25000);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const UMUR_CACHE = 6 * 60 * 60 * 1000;

export class YtmError extends Error {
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

export const konfigurasi = async ({ paksa = false } = {}) => {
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
export const cari = async (kata, { jumlah = 10 } = {}) => {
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
export const tangga = async () => {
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
export const lagu = async (videoId) => {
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
export const FILTER = Object.freeze({
  lagu: 'EgWKAQIIAWoMEA4QChADEAQQCRAF',
  video: 'EgWKAQIQAWoMEA4QChADEAQQCRAF',
  album: 'EgWKAQIYAWoMEA4QChADEAQQCRAF',
  artis: 'EgWKAQIgAWoMEA4QChADEAQQCRAF',
  playlist: 'EgWKAQIoAWoMEA4QChADEAQQCRAF',
});

/** Pencarian dengan filter: lagu, video, album, artis, playlist. */
export const cariJenis = async (kata, jenis = 'lagu', { jumlah = 10 } = {}) => {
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
export const lirik = async (videoId) => {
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
export const artis = async (kata) => {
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
export const album = async (kata) => {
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
export const genre = async (nama = null) => {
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
export const baru = async () => {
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
export const terkait = async (videoId) => {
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
export const mix = async (videoId) => {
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
export const saran = async (kata) => {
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
export const idPlaylist = (masukan) => {
  const x = String(masukan || '').trim();
  const dariUrl = x.match(/[?&]list=([A-Za-z0-9_-]+)/)?.[1];
  const mentah = dariUrl || x;
  if (!/^(VL|PL|RD|OLAK|LL)[A-Za-z0-9_-]{5,}$/.test(mentah)) {
    throw new YtmError('ID playlist tidak wajar. Contoh: VLPL… atau https://music.youtube.com/playlist?list=PL…', { code: 'BAD_INPUT' });
  }
  return mentah.startsWith('VL') ? mentah : 'VL' + mentah;
};

/** Halaman playlist: judul, keterangan, daftar lagu (biasanya sampai 100). */
export const playlist = async (masukan) => {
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
export const jelajah = async () => {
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
export const diskografi = async (kata, { maks = 40 } = {}) => {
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
export const beranda = async () => {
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
export const videoArtis = async (kata, { maks = 30 } = {}) => {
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
