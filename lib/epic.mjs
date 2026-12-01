// NYX PROJECT — klien Epic Games Store (tanpa login, tanpa API key)
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : store-site-backend-static.ak.epicgames.com + launcher.store.epicgames.com/graphql
// License : MIT (2026, Akwila Dimas)
//
// Dua pintu yang dipakai:
//   1. freeGamesPromotions — daftar game gratis mingguan (JSON biasa)
//   2. GraphQL launcher     — pencarian, harga, diskon
// store.epicgames.com menolak permintaan tanpa browser, jadi host launcher yang dipakai.
// Harga datang dalam satuan sen (399 = $3.99), dan fmtPrice kadang null.

const FREE_URL = 'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions';
const GQL = 'https://launcher.store.epicgames.com/graphql';
const TIMEOUT_MS = Number(process.env.EPIC_TIMEOUT_MS || 25000);
const UA = 'EpicGamesLauncher/17.0.0-12345678 Windows/10.0.19045.1.256.64bit';

export class EpicError extends Error {
  constructor(message, extra = {}) {
    super(message);
    this.name = 'EpicError';
    Object.assign(this, extra);
  }
}

const minta = async (url, opsi = {}) => {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...opsi,
      signal: ctl.signal,
      headers: { 'User-Agent': UA, 'Content-Type': 'application/json', ...(opsi.headers || {}) },
    });
    if (!res.ok) throw new EpicError(`Epic membalas HTTP ${res.status}`, { code: 'HTTP', status: res.status });
    return await res.json();
  } catch (err) {
    if (err instanceof EpicError) throw err;
    throw new EpicError(`Gagal konek ke Epic: ${err.message}`, { code: 'NETWORK' });
  } finally {
    clearTimeout(t);
  }
};

/** 399 → "$3.99" (atau "gratis" bila 0). */
export const uang = (nilai, fmt = null, country = 'US') => {
  // fmtPrice dipakai kalau ada. Kalau null, angka mentah dibagi 100: Epic menyimpan
  // 20699900 untuk Rp206.999 dan 399 untuk $3.99.
  if (fmt && typeof fmt === 'string') return fmt;
  if (nilai == null) return '—';
  if (nilai === 0) return 'gratis';
  if (String(country).toUpperCase() === 'ID') {
    return 'Rp' + new Intl.NumberFormat('id-ID').format(Math.round(nilai / 100));
  }
  return '$' + (nilai / 100).toFixed(2);
};

const slugDari = (el) => {
  const raw = el.productSlug || el.urlSlug || (el.catalogNs?.mappings?.[0]?.pageSlug) || null;
  if (!raw) return null;
  return String(raw).replace(/\/home$/, '');
};

const tanggal = (iso) => {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return iso; }
};

/* ------------------------------------------------------------- game gratis */

/**
 * Daftar promosi gratis. Epic menaruh dua kelompok:
 *   promotionalOffers         → sedang gratis
 *   upcomingPromotionalOffers → akan gratis
 */
export const gratis = async ({ country = 'ID', locale = 'en-US' } = {}) => {
  const q = `?locale=${locale}&country=${country}&allowCountries=${country}`;
  const data = await minta(FREE_URL + q, { headers: { 'Content-Type': 'application/json' }, method: 'GET' });
  const daftar = data?.data?.Catalog?.searchStore?.elements || [];
  const sekarang = [];
  const nanti = [];

  for (const el of daftar) {
    const promo = el.promotions;
    if (!promo) continue;
    const dasar = {
      judul: el.title,
      id: el.id,
      slug: slugDari(el),
      gambar: (el.keyImages || []).find((k) => k.type === 'Thumbnail' || k.type === 'OfferImageWide')?.url || null,
      hargaAsli: el.price?.totalPrice?.originalPrice ?? null,
      hargaAsliTeks: el.price?.totalPrice?.fmtPrice?.originalPrice || uang(el.price?.totalPrice?.originalPrice ?? null),
    };
    const ambil = (grup) => (grup || []).flatMap((p) => p.promotionalOffers || []);

    for (const o of ambil(promo.promotionalOffers)) {
      const persen = o.discountSetting?.discountPercentage ?? 0;
      if (persen === 0 && (dasar.hargaAsli ?? 0) > 0) {
        sekarang.push({ ...dasar, mulai: tanggal(o.startDate), selesai: tanggal(o.endDate) });
      }
    }
    for (const o of ambil(promo.upcomingPromotionalOffers)) {
      const persen = o.discountSetting?.discountPercentage ?? 0;
      if (persen === 0 && (dasar.hargaAsli ?? 0) > 0) {
        nanti.push({ ...dasar, mulai: tanggal(o.startDate), selesai: tanggal(o.endDate) });
      }
    }
  }
  const unik = (arr) => {
    const peta = new Map();
    for (const x of arr) if (!peta.has(x.id)) peta.set(x.id, x);
    return [...peta.values()];
  };
  return { sekarang: unik(sekarang), nanti: unik(nanti) };
};

/* --------------------------------------------------------------- pencarian */

const potong = (el, country = 'US') => {
  const tp = el.price?.totalPrice;
  const asli = tp?.originalPrice ?? null;
  const akhir = tp?.discountPrice ?? null;
  return {
    judul: el.title,
    id: el.id,
    slug: slugDari(el),
    asli,
    akhir,
    asliTeks: uang(asli, tp?.fmtPrice?.originalPrice, country),
    akhirTeks: uang(akhir, tp?.fmtPrice?.discountPrice, country),
    diskon: asli && akhir != null && asli > 0 ? Math.round((1 - akhir / asli) * 100) : 0,
  };
};

export const cari = async (kata, { country = 'ID', locale = 'en-US', jumlah = 10 } = {}) => {
  const kueri = String(kata || '').trim();
  if (!kueri) throw new EpicError('Kata kunci kosong.', { code: 'BAD_INPUT' });
  const gql = {
    query: `query s($q:String,$c:String!,$l:String!,$n:Int){
      Catalog{ searchStore(keywords:$q,country:$c,locale:$l,count:$n){
        elements{ title id productSlug urlSlug price(country:$c){ totalPrice{ discountPrice originalPrice fmtPrice{ originalPrice discountPrice } } } }
      } } }`,
    variables: { q: kueri, c: country, l: locale, n: Math.min(Number(jumlah) || 10, 30) },
  };
  const data = await minta(GQL, { method: 'POST', body: JSON.stringify(gql) });
  const els = data?.data?.Catalog?.searchStore?.elements || [];
  return els.map((el) => potong(el, country));
};

/** Sedang diskon, urut harga terendah. */
export const diskon = async ({ country = 'ID', locale = 'en-US', jumlah = 12 } = {}) => {
  const gql = {
    query: `query s($c:String!,$l:String!,$n:Int){
      Catalog{ searchStore(country:$c,locale:$l,count:$n,onSale:true,sortBy:"currentPrice",sortDir:"ASC"){
        elements{ title id productSlug urlSlug price(country:$c){ totalPrice{ discountPrice originalPrice fmtPrice{ originalPrice discountPrice } } } }
      } } }`,
    variables: { c: country, l: locale, n: Math.min(Number(jumlah) || 12, 40) },
  };
  const data = await minta(GQL, { method: 'POST', body: JSON.stringify(gql) });
  const els = data?.data?.Catalog?.searchStore?.elements || [];
  // yang sudah gratis (akhir 0) bukan diskon, itu urusan perintah `gratis`
  return els.map((el) => potong(el, country)).filter((x) => x.diskon > 0 && (x.akhir ?? 0) > 0);
};
