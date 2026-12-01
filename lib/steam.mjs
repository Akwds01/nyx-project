// NYX PROJECT — klien Steam (toko publik, tanpa API key)
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : endpoint publik store.steampowered.com + api.steampowered.com
// License : MIT (2026, Akwila Dimas)
//
// Yang dipakai hanya endpoint terbuka — tidak ada login, tidak ada API key.
// Semua nilai uang dari Steam dikirim dalam satuan minor (sen), lalu dibagi 100.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const STORE = 'https://store.steampowered.com';
const API = 'https://api.steampowered.com';
const COMMUNITY = 'https://steamcommunity.com';
const TIMEOUT_MS = Number(process.env.STEAM_TIMEOUT_MS || 20000);

export const NYX_DIR = path.join(os.homedir(), '.nyx');
export const WATCH_PATH = path.join(NYX_DIR, 'steam-watch.json');

export class SteamError extends Error {
  constructor(message, extra = {}) {
    super(message);
    this.name = 'SteamError';
    Object.assign(this, extra);
  }
}

/* ------------------------------------------------------------------ util */

const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';

const getJSON = async (url) => {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, {
      signal: ctl.signal,
      headers: { 'User-Agent': UA, 'Accept': 'application/json,text/plain,*/*', 'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8' },
    });
  } catch (err) {
    throw new SteamError(`Gagal konek ke Steam: ${err.message}`, { code: 'NETWORK' });
  } finally {
    clearTimeout(t);
  }
  if (!res.ok) throw new SteamError(`Steam membalas HTTP ${res.status}`, { code: 'HTTP', status: res.status });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new SteamError('Respons bukan JSON', { code: 'NOT_JSON', status: res.status });
  }
};

/** "id" → "IDR" supaya parameter konsisten. */
export const normalizeCC = (cc) => String(cc || process.env.STEAM_CC || 'id').toLowerCase();

/**
 * Steam mengirim harga dalam satuan minor. IDR memakai 2 desimal di baliknya,
 * jadi 59900000 = Rp599.000.
 */
export const fmtMoney = (minor, currency = 'IDR') => {
  if (minor == null) return '—';
  const cur = (currency || 'IDR').toUpperCase();
  if (cur === 'IDR') {
    const v = Math.round(minor / 100);
    return 'Rp' + new Intl.NumberFormat('id-ID').format(v);
  }
  const v = minor / 100;
  try {
    return new Intl.NumberFormat(cur === 'USD' ? 'en-US' : 'en-US', { style: 'currency', currency: cur }).format(v);
  } catch {
    return `${cur} ${v.toFixed(2)}`;
  }
};

/** Harga dari blok price_overview / price. */
export const priceOf = (node) => {
  if (!node) return null;
  const p = node.price_overview || node.price || null;
  if (!p) return null;
  const currency = p.currency || 'IDR';
  const final = p.final ?? null;
  const initial = p.initial ?? final;
  const discount = p.discount_percent ?? 0;
  return {
    currency,
    initial,
    final,
    discount,
    free: Boolean(node.is_free) || final === 0,
    finalText: p.final_formatted || fmtMoney(final, currency),
    initialText: p.initial_formatted || fmtMoney(initial, currency),
  };
};

/* ------------------------------------------------------------------- cari */

/** Pencarian toko — cepat, sudah membawa harga. */
export const search = async (term, { cc = 'id', lang = 'indonesian' } = {}) => {
  const q = String(term || '').trim();
  if (!q) throw new SteamError('Kata kunci kosong.', { code: 'BAD_INPUT' });
  const data = await getJSON(`${STORE}/api/storesearch/?term=${encodeURIComponent(q)}&cc=${normalizeCC(cc)}&l=${lang}`);
  const items = (data.items || []).map((it) => {
    const price = it.price || null;
    return {
      appid: it.id,
      name: it.name,
      type: it.type,
      price: price ? {
        currency: price.currency,
        initial: price.initial,
        final: price.final,
        discount: price.discount_percent ?? (price.initial > price.final ? Math.round((1 - price.final / price.initial) * 100) : 0),
        finalText: fmtMoney(price.final, price.currency),
        initialText: fmtMoney(price.initial, price.currency),
      } : null,
    };
  });
  return { total: data.total ?? items.length, items };
};

/* ------------------------------------------------------------------- info */

/** Detail satu aplikasi: harga, genre, platform, tanggal rilis, skor. */
export const appInfo = async (appid, { cc = 'id', lang = 'indonesian' } = {}) => {
  const id = String(appid || '').trim();
  if (!/^\d+$/.test(id)) throw new SteamError('appid harus angka.', { code: 'BAD_INPUT' });
  const data = await getJSON(`${STORE}/api/appdetails?appids=${id}&cc=${normalizeCC(cc)}&l=${lang}`);
  const node = data[id];
  if (!node || !node.success) throw new SteamError(`App ${id} tidak ditemukan di toko.`, { code: 'NOT_FOUND', appid: id });
  const d = node.data;
  const price = priceOf(d);
  return {
    appid: Number(id),
    name: d.name,
    type: d.type,
    isFree: Boolean(d.is_free),
    developers: d.developers || [],
    publishers: d.publishers || [],
    releaseDate: d.release_date?.date || null,
    comingSoon: Boolean(d.release_date?.coming_soon),
    genres: (d.genres || []).map((g) => g.description),
    categories: (d.categories || []).map((c) => c.description).slice(0, 8),
    platforms: { windows: Boolean(d.platforms?.windows), mac: Boolean(d.platforms?.mac), linux: Boolean(d.platforms?.linux) },
    metascore: d.metacritic?.score ?? null,
    recommendations: d.recommendations?.total ?? null,
    price,
    discountPercent: price?.discount ?? 0,
    headerImage: d.header_image || null,
    shortDescription: (d.short_description || '').replace(/<[^>]+>/g, '').trim(),
    dlcCount: (d.dlc || []).length,
    packages: (d.package_groups || []).flatMap((g) => g.subs || []).map((s) => ({ id: s.packageid, text: s.option_text })),
  };
};

/* ---------------------------------------------------------------- diskon */

/** Sedang diskon di toko (region sesuai cc). */
export const specials = async ({ cc = 'id', lang = 'indonesian' } = {}) => {
  const data = await getJSON(`${STORE}/api/featuredcategories?cc=${normalizeCC(cc)}&l=${lang}`);
  const list = data.specials?.items || [];
  return list.map((it) => {
    const currency = it.currency || 'IDR';
    return {
      appid: it.id,
      name: it.name,
      discount: it.discount_percent ?? 0,
      currency,
      initial: it.original_price ?? null,
      final: it.final_price ?? null,
      initialText: fmtMoney(it.original_price, currency),
      finalText: fmtMoney(it.final_price, currency),
      expiry: it.discount_expiration ? new Date(it.discount_expiration * 1000).toISOString() : null,
    };
  }).filter((it) => it.discount > 0).sort((a, b) => b.discount - a.discount);
};

/* ---------------------------------------------------------------- berita */

export const news = async (appid, { count = 5 } = {}) => {
  const id = String(appid || '').trim();
  if (!/^\d+$/.test(id)) throw new SteamError('appid harus angka.', { code: 'BAD_INPUT' });
  const data = await getJSON(`${API}/ISteamNews/GetNewsForApp/v2/?appid=${id}&count=${Math.min(Number(count) || 5, 20)}&maxlength=400`);
  const items = (data.appnews?.newsitems || []).map((n) => ({
    title: n.title,
    url: n.url,
    author: n.author,
    at: new Date(n.date * 1000).toISOString(),
    feed: n.feedname,
    excerpt: (n.contents || '').replace(/\[[^\]]*\]/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220),
  }));
  return { appid: Number(id), count: items.length, items };
};

/* ------------------------------------------------ pantau (riwayat lokal) */

const bacaWatch = () => {
  try {
    const raw = fs.readFileSync(WATCH_PATH, 'utf8');
    const d = JSON.parse(raw);
    return d && typeof d === 'object' ? d : {};
  } catch {
    return {};
  }
};

const tulisWatch = (data) => {
  try {
    fs.mkdirSync(path.dirname(WATCH_PATH), { recursive: true });
    fs.writeFileSync(WATCH_PATH, JSON.stringify(data, null, 1), { mode: 0o600 });
  } catch (err) {
    throw new SteamError(`Gagal menyimpan riwayat: ${err.message}`, { code: 'SAVE_FAILED' });
  }
};

/**
 * Simpan satu titik harga. Riwayat dibatasi 180 titik terakhir supaya berkas
 * tidak membengkak. Steam tidak menyediakan harga historis, jadi ini yang
 * mengumpulkannya.
 */
export const pantau = async (appid, { target = null, cc = 'id' } = {}) => {
  const info = await appInfo(appid, { cc });
  const db = bacaWatch();
  const key = String(info.appid);
  const now = new Date().toISOString();
  const cur = db[key] || { appid: info.appid, name: info.name, target: null, history: [] };
  cur.name = info.name;
  if (target != null) cur.target = Number(target);
  const last = cur.history[cur.history.length - 1];
  const price = info.price?.final ?? null;
  if (!last || last.final !== price) {
    cur.history.push({ at: now, final: price, discount: info.discountPercent });
    if (cur.history.length > 180) cur.history = cur.history.slice(-180);
  }
  cur.checkedAt = now;
  db[key] = cur;
  tulisWatch(db);
  // target disimpan dalam rupiah penuh, harga dari Steam dalam satuan minor
  const hargaRupiah = price != null ? Math.round(price / 100) : null;
  const terpenuhi = cur.target != null && hargaRupiah != null && hargaRupiah <= cur.target;
  return {
    appid: info.appid,
    name: info.name,
    price: info.price,
    target: cur.target,
    targetText: cur.target != null ? 'Rp' + new Intl.NumberFormat('id-ID').format(cur.target) : null,
    hargaRupiah,
    terpenuhi,
    pertama: cur.history[0],
    terendah: cur.history.reduce((m, h) => (h.final != null && (m == null || h.final < m) ? h.final : m), null),
    poin: cur.history.length,
    riwayat: cur.history.slice(-10),
  };
};

export const daftarPantau = () => {
  const db = bacaWatch();
  return Object.values(db).map((e) => ({
    appid: e.appid,
    name: e.name,
    target: e.target,
    last: e.history?.[e.history.length - 1] || null,
    checkedAt: e.checkedAt || null,
    poin: e.history?.length || 0,
  }));
};

export const hapusPantau = (appid) => {
  const db = bacaWatch();
  const key = String(appid);
  if (!db[key]) return false;
  delete db[key];
  tulisWatch(db);
  return true;
};
