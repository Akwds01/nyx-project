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

/* ------------------------------------------------- pemain & pasar (baru) */

/** Jumlah pemain yang sedang online untuk satu appid. */
export const pemainSekarang = async (appid) => {
  const id = String(appid || '').trim();
  if (!/^\d+$/.test(id)) throw new SteamError('appid harus angka.', { code: 'BAD_INPUT' });
  const d = await getJSON(`${API}/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${id}`);
  const n = d?.response?.player_count;
  if (typeof n !== 'number') throw new SteamError('Steam tidak mengirim jumlah pemain.', { code: 'NO_DATA' });
  return { appid: Number(id), pemain: n };
};

/**
 * Harga item Steam Community Market (skin, kartu, dll).
 * currency: 1 = USD, 2 = GBP, 3 = EUR. Steam tidak menyediakan IDR di sini.
 */
export const hargaPasar = async (appid, nama, { currency = 1 } = {}) => {
  const id = String(appid || '').trim();
  if (!/^\d+$/.test(id)) throw new SteamError('appid harus angka.', { code: 'BAD_INPUT' });
  const item = String(nama || '').trim();
  if (!item) throw new SteamError('Nama item kosong.', { code: 'BAD_INPUT' });
  const url = `${COMMUNITY}/market/priceoverview/?appid=${id}&currency=${currency}&market_hash_name=${encodeURIComponent(item)}`;
  const d = await getJSON(url);
  if (!d.success) throw new SteamError(`Item tidak ditemukan di pasar: ${item}`, { code: 'NOT_FOUND' });
  return {
    appid: Number(id),
    item,
    lowest: d.lowest_price || null,
    median: d.median_price || null,
    volume: d.volume ? Number(String(d.volume).replace(/[^0-9]/g, '')) : null,
  };
};

/** Profil publik Steam (XML) — tanpa login, selama profilnya tidak privat penuh. */
export const profil = async (steamid) => {
  const q = String(steamid || '').trim();
  if (!q) throw new SteamError('SteamID atau nama kustom kosong.', { code: 'BAD_INPUT' });
  const jenis = /^\d{17}$/.test(q) ? 'profiles' : 'id';
  const res = await fetch(`${COMMUNITY}/${jenis}/${encodeURIComponent(q)}/?xml=1`, {
    headers: { 'User-Agent': UA, 'Accept': 'text/xml,application/xml' },
  });
  if (!res.ok) throw new SteamError(`Profil tidak bisa dibaca (HTTP ${res.status})`, { code: 'HTTP', status: res.status });
  const xml = await res.text();
  if (!/<profile>/i.test(xml)) throw new SteamError('Profil tidak ditemukan atau privat.', { code: 'NOT_FOUND' });
  const ambil = (tag) => {
    const m = xml.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`, 'i'));
    return m ? m[1].trim() : null;
  };
  const num = (tag) => {
    const v = ambil(tag);
    return v != null && /^\d+$/.test(v) ? Number(v) : null;
  };
  return {
    steamId64: ambil('steamID64') || (/^\d{17}$/.test(q) ? q : null),
    nama: ambil('steamID'),
    online: ambil('onlineState'),
    status: ambil('stateMessage'),
    privasi: ambil('privacyState'),
    level: num('level'),
    avatar: ambil('avatarFull') || ambil('avatarMedium'),
    terdaftar: ambil('memberSince'),
    lokasi: ambil('location'),
    ringkasan: ambil('summary'),
    namaAsli: ambil('realname'),
  };
};

/** Terlaris / rilis baru / segera hadir — dari blok featuredcategories. */
export const daftarToko = async (jenis = 'top_sellers', { cc = 'id', lang = 'indonesian' } = {}) => {
  const blok = ['top_sellers', 'new_releases', 'coming_soon', 'specials'];
  if (!blok.includes(jenis)) throw new SteamError(`Jenis harus salah satu: ${blok.join(', ')}`, { code: 'BAD_INPUT' });
  const d = await getJSON(`${STORE}/api/featuredcategories?cc=${normalizeCC(cc)}&l=${lang}`);
  const items = d[jenis]?.items || [];
  return items.map((it) => {
    const currency = it.currency || 'IDR';
    const harga = it.final_price ?? null;
    return {
      appid: it.id,
      name: it.name,
      discount: it.discount_percent ?? 0,
      harga,
      hargaText: harga != null && harga > 0 ? fmtMoney(harga, currency) : (it.final_price === 0 ? 'gratis' : null),
      rilis: it.release_date ?? null,
    };
  });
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

/* ------------------------------------------------------- API resmi (key) */

const APIKEY_PATH = path.join(NYX_DIR, 'steam-apikey');

export const bacaApiKey = () => {
  if (process.env.STEAM_API_KEY) return process.env.STEAM_API_KEY.trim();
  try { return fs.readFileSync(APIKEY_PATH, 'utf8').trim() || null; } catch { return null; }
};

export const simpanApiKey = (key) => {
  const k = String(key || '').trim();
  if (!/^[0-9A-Fa-f]{32}$/.test(k)) throw new SteamError('API key harus 32 karakter heksadesimal.', { code: 'BAD_KEY' });
  fs.mkdirSync(NYX_DIR, { recursive: true });
  fs.writeFileSync(APIKEY_PATH, k, { mode: 0o600 });
  return k;
};

const perlu = () => {
  const k = bacaApiKey();
  if (!k) throw new SteamError('Belum ada API key. Ambil di steamcommunity.com/dev/apikey lalu: nyx-steam api <kunci>', { code: 'NO_KEY' });
  return k;
};

/** Profil lewat API resmi — lebih lengkap daripada XML. */
export const profilApi = async (steamids) => {
  const key = perlu();
  const ids = [].concat(steamids).join(',');
  const d = await getJSON(`${API}/ISteamUser/GetPlayerSummaries/v2/?key=${key}&steamids=${ids}`);
  return (d?.response?.players || []).map((p) => ({
    steamId64: p.steamid,
    nama: p.personaname,
    namaAsli: p.realname || null,
    url: p.profileurl,
    avatar: p.avatarfull,
    status: p.personastate,
    negara: p.locality || p.countrycode || null,
    dibuat: p.timecreated ? new Date(p.timecreated * 1000).toISOString().slice(0, 10) : null,
    terakhirOnline: p.lastlogoff ? new Date(p.lastlogoff * 1000).toISOString().slice(0, 10) : null,
    sedangMain: p.gameextrainfo ? { appid: p.gameid, nama: p.gameextrainfo } : null,
  }));
};

/** Daftar game yang dimiliki + jam main (profil harus publik). */
export const daftarGame = async (steamid) => {
  const key = perlu();
  const d = await getJSON(`${API}/IPlayerService/GetOwnedGames/v1/?key=${key}&steamid=${steamid}&include_appinfo=1&include_played_free_games=1`);
  const g = d?.response?.games || [];
  return {
    jumlah: d?.response?.game_count ?? g.length,
    totalJam: Math.round(g.reduce((s, x) => s + (x.playtime_forever || 0), 0) / 60),
    items: g.sort((a, b) => b.playtime_forever - a.playtime_forever).map((x) => ({
      appid: x.appid, name: x.name, jam: Math.round((x.playtime_forever || 0) / 60),
      jam2minggu: Math.round((x.playtime_2weeks || 0) / 60),
    })),
  };
};

/** Daftar teman (jika publik). */
export const daftarTeman = async (steamid) => {
  const key = perlu();
  const d = await getJSON(`${API}/ISteamUser/GetFriendList/v1/?key=${key}&steamid=${steamid}&relationship=friend`);
  return (d?.friendslist?.friends || []).map((f) => f.steamid);
};

/** Pencapaian untuk satu game. */
export const capaian = async (steamid, appid) => {
  const key = perlu();
  const d = await getJSON(`${API}/ISteamUserStats/GetPlayerAchievements/v1/?key=${key}&steamid=${steamid}&appid=${appid}&l=indonesian`);
  const st = d?.playerstats;
  if (st?.error) throw new SteamError(st.error, { code: 'NO_STATS' });
  const list = st?.achievements || [];
  const buka = list.filter((a) => a.achieved === 1);
  return { appid: Number(appid), total: list.length, terbuka: buka.length, items: list.slice(0, 40) };
};
