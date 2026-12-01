// NYX PROJECT — modul tsel (Telkomsel / MyTelkomsel), Node ESM, tanpa dependency.
// Alur: CIAM OTP (ciam.telkomsel.com) -> OAuth code -> access_token, lalu API tdw.
// Author: Akwila Dimas · MIT · referensi: web app my.telkomsel.com
// Alur: CIAM OTP login (ciam.telkomsel.com) -> OAuth code -> access_token,
// lalu panggil API tdw.telkomsel.com dengan header terenkripsi AES-128-OFB.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CIAM = 'https://ciam.telkomsel.com';
export const REALM = 'tsel';
export const CLIENT_ID = 'e7126474617aa39eb9e484233c9b0649';
export const CLIENT_SECRET = 'P@ssw0rd';
export const REDIRECT_URI = 'https://my.telkomsel.com/web/callback';
export const API = 'https://tdw.telkomsel.com';
export const WEB_VERSION = '2.0.0';
const ENC_PASSWORD = 'production';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36';

export const TSEL_SESSION_PATH = process.env.NYX_TSEL_SESSION
  || path.join(os.homedir(), '.nyx', 'tsel-session.json');

export const loadTselSession = () => {
  try { return JSON.parse(fs.readFileSync(TSEL_SESSION_PATH, 'utf8')); } catch { return null; }
};

export const saveTselSession = (s) => {
  fs.mkdirSync(path.dirname(TSEL_SESSION_PATH), { recursive: true });
  fs.writeFileSync(TSEL_SESSION_PATH, JSON.stringify({ ...s, savedAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
  return TSEL_SESSION_PATH;
};

export const RESPONSE_CODES = Object.freeze({
  '00000': 'success',
  '40100': 'unauthorized',
});

/* ---------- crypto ---------- */
// OpenSSL EVP_BytesToKey (MD5, tanpa salt) — sama seperti AES-128 password based.
export const evpBytesToKey = (password, keyLen = 16, ivLen = 16) => {
  const pass = Buffer.from(password, 'utf8');
  let hash = Buffer.alloc(0);
  let data = Buffer.alloc(0);
  const out = [];
  while (Buffer.concat(out).length < keyLen + ivLen) {
    data = Buffer.concat([hash, pass]);
    hash = crypto.createHash('md5').update(data).digest();
    out.push(hash);
  }
  const full = Buffer.concat(out);
  return { key: full.subarray(0, keyLen), iv: full.subarray(keyLen, keyLen + ivLen) };
};

export const encryptPayload = (plain, password = ENC_PASSWORD) => {
  const { key, iv } = evpBytesToKey(password);
  const cipher = crypto.createCipheriv('aes-128-ofb', key, iv);
  return Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]).toString('base64');
};

export const decryptPayload = (b64, password = ENC_PASSWORD) => {
  const { key, iv } = evpBytesToKey(password);
  const d = crypto.createDecipheriv('aes-128-ofb', key, iv);
  return Buffer.concat([d.update(Buffer.from(b64, 'base64')), d.final()]).toString('utf8');
};

export const timestampUtc = (d = new Date()) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

export const authHeaders = (accessToken, idToken, ts = timestampUtc()) => ({
  accessAuthorization: 'Bearer ' + encryptPayload(JSON.stringify({ accessToken, timestamp: ts })),
  authorization: 'Bearer ' + encryptPayload(JSON.stringify({ token: idToken, timestamp: ts })),
});

export const randomHex = (n) => crypto.randomBytes(n).toString('hex');

export const transactionId = (d = new Date()) => {
  const p = (v) => String(v).padStart(2, '0');
  const stamp = String(d.getFullYear()).slice(2) + p(d.getMonth() + 1) + p(d.getDate()) + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '000000';
  return `A${stamp}148700`;
};

export const msisdn62 = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  if (d.startsWith('62')) return d;
  if (d.startsWith('0')) return `62${d.slice(1)}`;
  return `62${d}`;
};

export class TselError extends Error {
  constructor(message, { code = 'TSEL_ERROR', status = null, details = null } = {}) {
    super(message);
    this.name = 'TselError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const ciamUrl = () => `${CIAM}/iam/v1/realms/${REALM}/authenticate?authIndexType=service&authIndexValue=phoneLogin`;

const webHeaders = () => ({
  'user-agent': UA,
  accept: 'application/json',
  'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  dnt: '1',
  origin: 'https://my.telkomsel.com',
  referer: 'https://my.telkomsel.com/',
  'content-type': 'application/json',
});

const pickCookie = (res, name) => {
  const all = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
  for (const c of all) if (c && c.startsWith(name + '=')) return c.split(';')[0];
  return '';
};

export class MyTelkomselClient {
  constructor({ msisdn, accessToken = null, idToken = null, cookies = {}, xDevice = null } = {}) {
    this.msisdn = msisdn62(msisdn);
    this.accessToken = accessToken;
    this.idToken = idToken;
    this.cookies = cookies; // { amlbcookie, iPlanetDirectoryPro }
    this.xDevice = xDevice || `${randomHex(4)}-${randomHex(2)}-${randomHex(2)}-${randomHex(2)}-${randomHex(6)}`;
    this.authId = null;
    this.raw = {};
  }

  get loggedIn() { return Boolean(this.accessToken && this.idToken); }

  /* ---- step 1: minta OTP ---- */
  async requestOtp() {
    const res = await fetch(ciamUrl(), {
      method: 'POST',
      headers: {
        ...webHeaders(),
        'am-phonenumber': '+' + this.msisdn,
        'am-clientid': CLIENT_ID,
        'am-send': 'otp',
      },
      body: '',
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* html error page */ }
    this.cookies.amlbcookie = pickCookie(res, 'amlbcookie') || this.cookies.amlbcookie || '';
    if (!res.ok || !json?.authId) {
      throw new TselError('requestOtp gagal', { code: 'otp_request_failed', status: res.status, details: text.slice(0, 300) });
    }
    this.authId = json.authId;
    return { ok: true, authId: json.authId, status: res.status, callbacks: json.callbacks, amlbcookie: this.cookies.amlbcookie };
  }

  /* ---- step 2-4: submit OTP -> code -> token ---- */
  async submitOtp(otp) {
    if (!this.authId) throw new TselError('panggil requestOtp() dulu', { code: 'no_auth_id' });

    const body = {
      authId: this.authId,
      callbacks: [
        {
          type: 'PasswordCallback',
          output: [{ name: 'prompt', value: 'One Time Password' }],
          input: [{ name: 'IDToken1', value: String(otp) }],
        },
        {
          type: 'ConfirmationCallback',
          output: [
            { name: 'prompt', value: '' },
            { name: 'messageType', value: 0 },
            { name: 'options', value: ['Submit OTP', 'Request OTP'] },
            { name: 'optionType', value: -1 },
            { name: 'defaultOption', value: 0 },
          ],
          input: [{ name: 'IDToken2', value: 0 }],
        },
      ],
    };

    const r2 = await fetch(ciamUrl(), {
      method: 'POST',
      headers: {
        ...webHeaders(),
        'am-clientid': CLIENT_ID,
        ...(this.cookies.amlbcookie ? { cookie: this.cookies.amlbcookie } : {}),
      },
      body: JSON.stringify(body),
    });
    const t2 = await r2.text();
    let j2 = null;
    try { j2 = JSON.parse(t2); } catch { /* ignore */ }
    if (!r2.ok) throw new TselError('submitOtp ditolak', { code: 'otp_rejected', status: r2.status, details: t2.slice(0, 300) });
    if (!j2?.tokenId) throw new TselError('OTP salah / tanpa tokenId', { code: 'otp_wrong', status: r2.status, details: t2.slice(0, 300) });

    const iPlanet = pickCookie(r2, 'iPlanetDirectoryPro') || `iPlanetDirectoryPro=${j2.tokenId}`;
    this.cookies.iPlanetDirectoryPro = iPlanet;

    const qs = new URLSearchParams({
      client_id: CLIENT_ID,
      nonce: 'true',
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
      scope: 'profile openid phone identifier',
    });
    const r3 = await fetch(`${CIAM}/iam/v1/oauth2/realms/${REALM}/authorize?${qs}`, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'user-agent': UA,
        accept: 'application/json',
        referer: 'https://my.telkomsel.com/',
        cookie: [this.cookies.amlbcookie, iPlanet].filter(Boolean).join('; '),
      },
    });
    const location = r3.headers.get('location') || '';
    const code = location ? new URL(location, 'https://x').searchParams.get('code') : null;
    if (!code) throw new TselError('gagal ambil ?code dari redirect', { code: 'no_code', status: r3.status, details: location.slice(0, 300) });

    const tq = new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
    });
    const r4 = await fetch(`${CIAM}/iam/v1/oauth2/realms/${REALM}/access_token?${tq}`, {
      method: 'POST',
      headers: {
        'user-agent': UA,
        accept: 'application/json',
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://my.telkomsel.com',
        referer: 'https://my.telkomsel.com/',
      },
      body: '',
    });
    const t4 = await r4.text();
    let j4 = null;
    try { j4 = JSON.parse(t4); } catch { /* ignore */ }
    if (!r4.ok || !j4?.access_token) {
      throw new TselError('gagal tukar code jadi access_token', { code: 'token_failed', status: r4.status, details: t4.slice(0, 300) });
    }
    this.accessToken = j4.access_token;
    this.idToken = j4.id_token || j4.access_token;
    return { ok: true, accessToken: this.accessToken, idToken: this.idToken, expiresIn: j4.expires_in ?? null };
  }

  /* ---- login lengkap kalau OTP sudah ada di tangan ---- */
  static async login(msisdn, otp) {
    const client = new MyTelkomselClient({ msisdn });
    const sent = await client.requestOtp();
    if (!otp) return { client, sent, tokens: null };
    const tokens = await client.submitOtp(otp);
    return { client, sent, tokens };
  }

  static fromSession({ msisdn, accessToken, idToken, cookies = {}, xDevice }) {
    return new MyTelkomselClient({ msisdn, accessToken, idToken, cookies, xDevice });
  }

  session() {
    return { msisdn: this.msisdn, accessToken: this.accessToken, idToken: this.idToken, cookies: this.cookies, xDevice: this.xDevice };
  }

  /* ---- API call ke tdw ---- */
  async call(method, path, body = null, { doubleBearer = false, allowEmpty = false } = {}) {
    if (!this.loggedIn) throw new TselError('belum login', { code: 'not_logged_in' });
    const { accessAuthorization, authorization } = authHeaders(this.accessToken, this.idToken);
    const wrap = (v) => (doubleBearer ? 'Bearer ' + v : v);
    const headers = {
      accept: 'application/json',
      'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      accessauthorization: wrap(accessAuthorization),
      authorization: wrap(authorization),
      authserver: '2',
      channelid: 'WEB',
      'content-type': 'application/json',
      dnt: '1',
      hash: randomHex(28),
      language: 'id',
      'mytelkomsel-web-app-version': WEB_VERSION,
      origin: 'https://my.telkomsel.com',
      referer: 'https://my.telkomsel.com/',
      transactionid: transactionId(),
      'user-agent': UA,
      'web-msisdn': this.msisdn,
      'x-device': this.xDevice,
    };
    const res = await fetch(API + path, {
      method,
      headers,
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* ignore */ }
    if (!res.ok) throw new TselError(`HTTP ${res.status} ${path}`, { code: 'http_error', status: res.status, details: text.slice(0, 400) });
    if (json?.status && json.status !== '00000' && !(allowEmpty && json.status === '00001')) {
      throw new TselError(`${path}: ${json.message}`, { code: json.status, status: res.status, details: json });
    }
    return { ok: true, status: res.status, data: json?.data ?? json, raw: json };
  }

  profile() { return this.call('GET', '/api/attributes/getprofile'); }
  loyalty() { return this.call('GET', '/api/subscriber/loyalty-info'); }
  quota() { return this.call('POST', '/api/subscriber/v5/bonuses', { isPrepaid: true, location: '', roaming: false }); }
  offers() {
    return this.call('POST', '/api/offers/recommended/v2', {
      isPrepaid: true, page: 'dashboard', isCorporate: false, fetchSpecialAreaPackage: true, isRoaming: false,
    });
  }
  packageDetails(offerId) { return this.call('GET', `/api/paket-details/v2/${offerId}`); }
  buy({ offerId, paymentMethod = 'qris', toBeSubscribedTo = false }) {
    return this.call('POST', '/api/payment/fulfillment/v2', {
      mode: 'SELF',
      productType: 'PACKAGE',
      msisdninitiator: this.msisdn,
      toBeSubscribedTo,
      platform: 'web',
      type: 'purchase',
      offerID: offerId,
      paymentMethod,
      businessproductid: offerId,
      isCampaignOffer: 'false',
      cart_id: '',
    });
  }
  paymentStatus(orderId) { return this.call('POST', '/api/payment/status', { orderid: orderId }); }

  /* ---- lapisan ternormalisasi (dipakai CLI) ---- */
  async dashboard() {
    const [profile, balance, quota, loyalty] = await Promise.allSettled([
      this.profile(), this.call('GET', '/api/subscriber/profile-balance'), this.quota(), this.loyalty(),
    ]);
    const ok = (r) => (r.status === 'fulfilled' ? r.value.data : null);
    return { profile: ok(profile), balance: ok(balance), quota: ok(quota), loyalty: ok(loyalty) };
  }

  async packages() {
    const r = await this.offers();
    return offerListOf(r.data);
  }

  async packageDetail(offerId) {
    const r = await this.packageDetails(offerId);
    return r.data;
  }

  /** Tier, LOS, ARPU — dari HVC (butuh platform). */
  async info(platform = 'web') {
    const r = await this.call('GET', `/api/subscriber/hvc/v2/information?platform=${platform}`);
    return r.data;
  }

  /** Riwayat poin per bulan (butuh page; size tidak diizinkan). */
  async pointHistory(page = 1) {
    const r = await this.call('GET', `/api/poin-catalog/history/v2?page=${page}`);
    return r.data ?? {};
  }

  /** Profil lengkap (v5): brand, priceplan, grace/cancel date, PUK. */
  async profileFull() {
    const r = await this.call('GET', '/api/subscriber/v5/profile');
    return { ...(r.data ?? {}) };
  }

  /** Katalog voucher game (75 game). */
  async games() {
    const r = await this.call('GET', '/api/voucher-games/v1/list?page=1&limit=100');
    return (r.data?.voucherGames ?? []).map((g) => ({
      id: g.id, name: g.name, product: g.gameName, ref: g.product_ref,
      price: Number(g.startPrice ?? g.priceDefault ?? 0), slug: g.slug,
    }));
  }

  /** Katalog reward Telkomsel Poin (10 per halaman). */
  async rewards(page = 1, category = '') {
    const q = `?page=${page}${category ? '&category=' + encodeURIComponent(category) : ''}`;
    const r = await this.call('GET', '/api/poin-catalog/v4/' + q);
    const d = r.data ?? {};
    return { page: Number(page), pageCount: d.pageCount ?? 1, list: d.rewards ?? [] };
  }

  /** Riwayat transaksi (kosong = belum ada catatan di server). */
  async history() {
    const r = await this.call('GET', '/api/payment-history', null, { allowEmpty: true });
    const d = r.data;
    return Array.isArray(d) ? d : (d?.data ?? []);
  }

  /** Voucher fisik (13 nominal) yang bisa dibeli. */
  async vouchers() {
    const r = await this.call('GET', '/api/prepaid-vouchers/v3/');
    const d = r.data ?? {};
    return (d.vouchers ?? []).map((v) => ({
      id: v.id, name: v.name, cost: Number(v.cost ?? 0), validity: v.validity, points: v.points,
    }));
  }
}

/* ---------- normalisasi ---------- */
export const quotaListOf = (data) => {
  const groups = data?.userBonuses ?? [];
  return groups.map((g) => ({
    class: g.class,
    total: g.totalText,
    items: (g.bonusList ?? []).map((b) => ({
      name: b.name || b.bucketdescription,
      remaining: b.remainingquota,
      remainingValue: b.remainingquotaValue,
      expiry: b.expirydate,
      orderId: b.order_id,
    })),
  }));
};

export const offerListOf = (data) => {
  const out = [];
  const seen = new Set();
  for (const g of data?.offerGroup ?? []) {
    for (const o of g.offer ?? []) {
      if (seen.has(o.id)) continue;
      seen.add(o.id);
      out.push({
        id: o.id,
        name: o.name,
        price: o.price,
        validity: o.productlength,
        highlight: o.highlightvalue,
        category: o.category,
        isLoan: Boolean(o.isLoan),
        isSubscribe: Boolean(o.isSubscribe),
        bonus: (o.bonus ?? []).map((b) => `${b.name} ${b.quota}`.trim()),
      });
    }
  }
  return out;
};

export const formatQuota = (groups) => {
  if (!groups?.length) return 'Tidak ada data kuota.';
  return groups.map((g) => {
    const head = `[${g.class}] total ${g.total ?? '-'}`;
    const lines = g.items.map((i) => `  • ${i.name}: ${i.remaining} (exp ${i.expiry ?? '-'})`);
    return [head, ...lines].join('\n');
  }).join('\n\n');
};

export default { MyTelkomselClient, encryptPayload, decryptPayload, evpBytesToKey, authHeaders, quotaListOf, offerListOf, formatQuota, transactionId, msisdn62 };
