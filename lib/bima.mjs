// NYX PROJECT — terminal toolkit (modul: bima / Tri-IOH)
// Author  : Akwila Dimas
// GitHub  : https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss   ·   https://t.me/NYX_PROJECTS
// WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber / referensi:
//   - https://github.com/vermaysha/bima-plus
//   - https://github.com/0xtbug/telbot
//   - https://github.com/Najihh/EnQuota
//   - https://gist.github.com/ayashiiiyo/e2561dddd66e1259a17b3eac28c47b55 (myIM3)
// Detail di CLI: `nyx about`  ·  link: `nyx links`
// License : MIT (2026, Akwila Dimas)
// Bima+ (Tri / IOH) API client — Node 18+, tanpa dependency.
// Bagian dari bima-cli. Semua endpoint & resep terdokumentasi di README.md / FINDINGS.md.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/* ------------------------------------------------------------------ config */

export const BASE_URL = process.env.BIMA_BASE_URL || 'https://bimaplus-api.ioh.co.id/api/v2';
export const APP_VERSION = process.env.BIMA_APP_VERSION || '5.18.0';
export const CHANNEL = process.env.BIMA_CHANNEL || 'BIMA';   // app = BIMA, web = PORTAL
const OS = process.env.BIMA_OS || 'Android';
const LANGUAGE = 'ID';
const SERVICE_KEY = 'FPi7ZP3Jy8Uv3KBd4QeG';
const HDR_AUTHORIZATION = '642d1cc69d90666962726e';
const AES_KEY = 'A9$gT#2vXp!qW7LmZ@e4Ky8Nb3Hj5Uq9';
const AES_IV = 'Rx4Cm9Pn2Vf8Kt6B';
const TIMEOUT_MS = Number(process.env.BIMA_TIMEOUT_MS || 30000);

// Penyimpanan: ~/.nyx (brand baru), dengan fallback ke ~/.bima untuk instalasi lama.
const NYX_DIR = path.join(os.homedir(), '.nyx');
const LEGACY_DIR = path.join(os.homedir(), '.bima');
const pilihSession = () => {
  if (process.env.BIMA_SESSION) return process.env.BIMA_SESSION;
  for (const f of [path.join(NYX_DIR, 'session.json'), path.join(LEGACY_DIR, 'session.json')]) {
    try { if (fs.existsSync(f)) return f; } catch {}
  }
  return path.join(NYX_DIR, 'session.json');
};
export const SESSION_PATH = pilihSession();
export const categoryCachePath = (msisdn) =>
  path.join(path.dirname(SESSION_PATH), `categories${msisdn ? '-' + String(msisdn) : ''}.json`);

const DEVICE_ID_PATH = path.join(path.dirname(SESSION_PATH), 'device.id');
/** Device ID acak per instalasi (bukan kredensial; bisa di-set via BIMA_DEVICE_ID). */
const resolveDeviceId = () => {
  if (process.env.BIMA_DEVICE_ID) return process.env.BIMA_DEVICE_ID;
  try { const t = fs.readFileSync(DEVICE_ID_PATH, 'utf8').trim(); if (/^[0-9a-f]{32}$/i.test(t)) return t; } catch {}
  const id = crypto.randomBytes(16).toString('hex');
  try {
    fs.mkdirSync(path.dirname(DEVICE_ID_PATH), { recursive: true });
    fs.writeFileSync(DEVICE_ID_PATH, id, { mode: 0o600 });
  } catch {}
  return id;
};

export const ENDPOINTS = Object.freeze({
  guest: '/token/guest/v1',
  sendOtp: '/otp/send/v1',
  validateOtp: '/otp/validate/v2',
  profile: '/profile/get',
  dashboard: '/dashboard/get/v4',
  customerProfile: '/customerprofile/get',
  subscriberType: '/subscriber/gettype/v1',
  categories: '/appinit/all/categories',
  packageList: '/packages/getpackagelist?catid=',
  categoryTree: '/appinit/all/categories',
  packageDetail: '/packages/getpackage',
  personalize: '/personalization/packs',
  cvmOffers: '/dmp/personalization/cvmoffers',
  paymentChannels: '/payment/checkavailability',
  paymentDenoms: '/payment/getdenoms/v1',
  initiatePayment: '/esb/initiatepayment/v5',
  transactionHistory: '/transaction/history',
  transactionDetail: '/transaction/getbyid/v1',
  emgList: '/emg/servicelist/v1',
  emgActivate: '/emg/activate/v1',
  pointStatus: '/lms/bonstri/pointstatus',
  rewards: '/lms/bonstri/rewards',
  vouchers: '/lms/myvouchers',
  redeem: '/lms/redeem',
  notifications: '/notifications/list/v2',
  lines: '/primary/lines',
});

/* ------------------------------------------------------------------ crypto */

export const sha512 = (s) => crypto.createHash('sha512').update(String(s), 'utf8').digest('hex');

/** Ambil karakter pada indeks genap: 'abcdef' -> 'ace' */
export const oddChars = (s) => [...String(s)].filter((_, i) => i % 2 === 0).join('');

/** AES-256-GCM, IV 16 byte, Base64 tanpa wrap — sama dengan ODPAESEncryption.encryptNew() */
export const encryptGcm = (plain) => {
  const c = crypto.createCipheriv('aes-256-gcm', Buffer.from(AES_KEY, 'utf8'), Buffer.from(AES_IV, 'utf8'));
  return Buffer.concat([c.update(String(plain), 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
};

export const decryptGcm = (b64) => {
  const raw = Buffer.from(String(b64), 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(AES_KEY, 'utf8'), Buffer.from(AES_IV, 'utf8'));
  d.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString('utf8');
};

export const rc4Hex = (value, password = '123') => {
  const bytes = Buffer.from(String(value), 'utf8');
  const sbox = [...Array(256).keys()];
  const key = [...password].map((c) => c.charCodeAt(0));
  let j = 0;
  for (let i = 0; i < 256; i += 1) {
    j = (j + sbox[i] + key[i % key.length]) % 256;
    [sbox[i], sbox[j]] = [sbox[j], sbox[i]];
  }
  let a = 0;
  let b = 0;
  const out = Buffer.alloc(bytes.length);
  for (let n = 0; n < bytes.length; n += 1) {
    a = (a + 1) % 256;
    b = (b + sbox[a]) % 256;
    [sbox[a], sbox[b]] = [sbox[b], sbox[a]];
    out[n] = bytes[n] ^ sbox[(sbox[a] + sbox[b]) % 256];
  }
  return out.toString('hex');
};

/* -------------------------------------------------------------- formatting */

export const msisdn62 = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  if (d.startsWith('62')) return d;
  if (d.startsWith('0')) return `62${d.slice(1)}`;
  return `62${d}`;
};

export const localMsisdn = (v) => {
  const d = msisdn62(v);
  return `0${d.slice(2)}`;
};

export const rupiah = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');

export const qrisImageUrl = (payload, size = 700) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=10&data=${encodeURIComponent(payload)}`;

/** Validasi CRC-16/CCITT-FALSE payload EMVCo QRIS */
export const qrisCrcOk = (payload) => {
  if (!payload || payload.length < 8) return false;
  const body = payload.slice(0, -4);
  const given = payload.slice(-4).toUpperCase();
  let crc = 0xffff;
  for (let i = 0; i < body.length; i += 1) {
    crc ^= body.charCodeAt(i) << 8;
    for (let k = 0; k < 8; k += 1) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return given === crc.toString(16).toUpperCase().padStart(4, '0');
};

/* ------------------------------------------------------------------ errors */

export class BimaError extends Error {
  constructor(message, { code = 'BIMA_ERROR', status = null, details = null } = {}) {
    super(message);
    this.name = 'BimaError';
    this.code = String(code);
    this.status = status;
    this.details = details;
  }
}

const stamp = (d = new Date()) => {
  const p = (n, l = 2) => String(n).padStart(l, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${p(d.getMilliseconds(), 3)}`;
};

/* ----------------------------------------------------------------- session */

export const loadSession = (file = SESSION_PATH) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
};

export const saveSession = (session, file = SESSION_PATH) => {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify(session, null, 2), { mode: 0o600 });
  return file;
};

/* ------------------------------------------------------------------ client */

export class BimaClient {
  constructor({ msisdn = null, tokenId = null, deviceId = resolveDeviceId(), cookies = '' } = {}) {
    this.msisdn = msisdn ? msisdn62(msisdn) : null;
    this.tokenId = tokenId;
    this.deviceId = deviceId || resolveDeviceId();
    this.cookies = cookies;
    this.pendingTransId = null;   // transid sesi OTP
    this.raw = {};
  }

  static fromSession(session) {
    if (!session?.tokenId) throw new BimaError('Sesi tidak ditemukan — jalankan `login` dulu.', { code: 'NO_SESSION' });
    return new BimaClient(session);
  }

  session() {
    return { msisdn: this.msisdn, tokenId: this.tokenId, deviceId: this.deviceId, cookies: this.cookies, savedAt: new Date().toISOString() };
  }

  headers(bodyStr, { channel = CHANNEL, os = OS, version = APP_VERSION } = {}) {
    const tokenId = this.tokenId || stamp() + '1';
    const uid = stamp() + String(Math.floor(100 + Math.random() * 900));
    const h = {
      authorization: HDR_AUTHORIZATION,
      'x-imi-servicekey': SERVICE_KEY,
      'x-imi-channel': channel,
      'x-imi-language': LANGUAGE,
      'x-imi-app-os': os,
      'x-imi-appversion': version,
      'x-imi-version': version,
      'x-imi-tokenid': tokenId,
      'x-imi-uid': uid,
      'x-imi-oauth': sha512(`REQBODY=${bodyStr}&SALT=${oddChars(tokenId)}`),
      'x-imi-hash': sha512(`parent$${os}$${version}$${tokenId}&SALT=${oddChars(uid)}`),
      'x-deviceid': this.deviceId,
      'x-devicename': process.env.BIMA_DEVICE_NAME || 'bima-cli',
      'content-type': 'application/json; charset=utf-8',
      accept: 'application/json',
      'user-agent': process.env.BIMA_UA || 'okhttp/4.12.0',
    };
    if (this.cookies) h.cookie = this.cookies;
    return h;
  }

  /** Bangun perintah curl setara untuk request ini (untuk dibagikan/di-debug). */
  buildCurl(endpoint, body = {}, opts = {}) {
    const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
    const h = this.headers(bodyStr, opts);
    const parts = [`curl -sS -X POST '${BASE_URL}${endpoint}'`];
    for (const [k, v] of Object.entries(h)) {
      if (k === 'cookie') continue;
      parts.push(`  -H '${k}: ${String(v).replace(/'/g, "'\\''")}'`);
    }
    parts.push(`  --data-raw '${bodyStr.replace(/'/g, "'\\''")}'`);
    return parts.join(' \\\n');
  }

  absorbCookies(res) {
    const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (!set.length) return;
    const jar = {};
    for (const c of String(this.cookies || '').split(';')) {
      const [k, ...v] = c.trim().split('=');
      if (k) jar[k] = v.join('=');
    }
    for (const c of set) {
      const main = c.split(';')[0].trim();
      const [k, ...v] = main.split('=');
      if (k) jar[k] = v.join('=');
    }
    this.cookies = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
  }

  /** POST mentah. `body` boleh objek (dijsonkan) atau string (mis. body terenkripsi). */
  async post(endpoint, body = {}, opts = {}) {
    const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let res;
    try {
      res = await fetch(BASE_URL + endpoint, {
        method: 'POST', headers: this.headers(bodyStr, opts), body: bodyStr, signal: controller.signal,
      });
    } catch (err) {
      throw new BimaError(`Gagal konek ke server: ${err.message}`, { code: 'NETWORK' });
    } finally {
      clearTimeout(timer);
    }
    this.absorbCookies(res);
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* bukan JSON */ }
    if (!json) throw new BimaError(`Respons bukan JSON (HTTP ${res.status})`, { code: 'NOT_JSON', status: res.status, details: text.slice(0, 300) });
    if (json.status !== '0' && json.status !== 0) {
      const err = new BimaError(json.message || json.returnmsg || `Gagal memanggil ${endpoint}`, {
        code: json.code ?? 'API_ERROR', status: res.status, details: json,
      });
      err.body = json;
      throw err;
    }
    return json;
  }

  /* -------------------------------------------------------------- auth */

  async guest() {
    const j = await this.post(ENDPOINTS.guest, {});
    this.tokenId = j.data?.tokenid ?? j.data?.token ?? null;
    return this.tokenId;
  }

  async requestOtp(msisdn = this.msisdn) {
    this.msisdn = msisdn62(msisdn);
    if (!this.tokenId) await this.guest();
    const j = await this.post(ENDPOINTS.sendOtp, { msisdn: this.msisdn, action: 'register' });
    this.pendingTransId = j.transid ?? j.data?.transid ?? null;
    return { transid: this.pendingTransId, raw: j };
  }

  async submitOtp(otp, transid = this.pendingTransId) {
    const j = await this.post(ENDPOINTS.validateOtp, { transid: transid || '', otp: String(otp).trim() });
    const token = j.data?.tokenid ?? j.data?.token;
    if (!token) throw new BimaError('OTP ditolak server.', { code: 'OTP_REJECTED', details: j });
    this.tokenId = token;
    return { token, raw: j };
  }

  /* -------------------------------------------------------------- read */

  dashboard() { return this.post(ENDPOINTS.dashboard, {}); }
  profile() { return this.post(ENDPOINTS.profile, {}); }
  categories() { return this.post(ENDPOINTS.categories, {}); }
  points() { return this.post(ENDPOINTS.pointStatus, {}); }
  rewards() { return this.post(ENDPOINTS.rewards, {}); }
  vouchers() { return this.post(ENDPOINTS.vouchers, {}); }
  notifications() { return this.post(ENDPOINTS.notifications, {}); }
  lines() { return this.post(ENDPOINTS.lines, {}); }
  history() { return this.post(ENDPOINTS.transactionHistory, {}); }

  packageList(catid = '31') { return this.post(ENDPOINTS.packageList + catid, { msisdn: this.msisdn ?? '' }); }

  /** Daftar subkategori dari CMS. Menggabungkan semua bahasa (id/en) & dedupe per id. */
  async categoryTree() {
    const j = await this.post(ENDPOINTS.categoryTree, {});
    const d = j.data ?? {};
    const langs = Object.keys(d).filter((k) => d[k] && typeof d[k] === 'object');
    const rows = [];
    const seen = new Set();
    for (const lang of langs) {
      for (const arr of Object.values(d[lang])) {
        for (const cat of arr ?? []) {
          const parent = String(cat.title ?? '').trim();
          const parentId = String(cat.categoryid ?? '');
          for (const sub of cat.categories ?? []) {
            const id = String(sub.categoryid ?? '');
            if (!id || id === 'null' || seen.has(id)) continue;
            seen.add(id);
            rows.push({ id, title: String(sub.title ?? '').replace(/\s+/g, ' ').trim(), parent, parentId, lang });
          }
        }
      }
    }
    return rows;
  }

  /** Jumlah paket per subkategori (cached 24 jam per nomor di ~/.bima/categories-<nomor>.json). */
  async categoryCounts({ force = false } = {}) {
    const tree = await this.categoryTree();
    const cachePath = categoryCachePath(this.msisdn);
    let cache = null;
    if (!force) {
      try {
        const raw = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
        if (Date.now() - (raw.ts ?? 0) < 24 * 3600 * 1000) cache = raw.counts;
      } catch {}
    }
    if (cache) return tree.map((t) => ({ ...t, count: cache[t.id] ?? 0 }));

    const guest = new BimaClient({ msisdn: this.msisdn });
    try { await guest.guest(); } catch {}
    const counts = {};
    const queue = [...tree];
    const worker = async () => {
      while (queue.length) {
        const t = queue.shift();
        let n = 0;
        const own = await this.packages(t.id);
        n = own.length;
        if (!n) { try { n = (await guest.packages(t.id)).length; } catch {} }
        counts[t.id] = n;
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
    try {
      fs.mkdirSync(path.dirname(cachePath), { recursive: true });
      fs.writeFileSync(cachePath, JSON.stringify({ ts: Date.now(), counts }), { mode: 0o600 });
    } catch {}
    return tree.map((t) => ({ ...t, count: counts[t.id] ?? 0 }));
  }

  /** Penawaran personal + CVM (diskon khusus nomor ini). */
  async promotions() {
    const out = [];
    for (const [ep, jenis] of [[ENDPOINTS.personalize, 'personal'], [ENDPOINTS.cvmOffers, 'cvm']]) {
      try {
        const j = await this.post(ep, { msisdn: this.msisdn ?? '' });
        for (const p of (j.data?.commercial_package ?? [])) {
          out.push(catalogOf({ data: { commercial_package: [p] } })[0] && { ...catalogOf({ data: { commercial_package: [p] } })[0], jenis });
        }
      } catch {}
    }
    const seen = new Set();
    return out.filter(Boolean)
      .filter((p) => p.pvrCode && !seen.has(p.pvrCode) && seen.add(p.pvrCode))
      .sort((a, b) => a.price - b.price);
  }

  /** Paket dalam satu (sub)kategori; kategori tanpa hasil → array kosong, bukan error. */
  async packages(catid) {
    try {
      const j = await this.post(ENDPOINTS.packageList + catid, { msisdn: this.msisdn ?? '' });
      return Array.isArray(j?.data?.commercial_package) ? j.data.commercial_package : [];
    } catch { return []; }
  }

  detail(pvrCode, cvmtype = 0) {
    return this.post(ENDPOINTS.packageDetail, { servicename: 'GET PACKAGE', PVR_CODE: String(pvrCode), cvmtype });
  }
  channels(paymentMethods = 'BALANCE,QRIS,DANA,SHOPEEPAY,GOPAY,OVO', extra = {}) {
    return this.post(ENDPOINTS.paymentChannels, { paymentchannels: paymentMethods, transtype: 'package', operationtype: 'buy', ...extra });
  }
  emgList() { return this.post(ENDPOINTS.emgList, {}); }

  /* -------------------------------------------------------------- beli */

  /**
   * Buat tagihan QRIS. Mengembalikan { transid, amount, expiryMinutes, payload, nmid, imageUrl }.
   * Body WAJIB terenkripsi + wajib ada due/duedate/balancereceive/quota/packvalidity.
   */
  /** Body QRIS (objek polos, sebelum enkripsi) — dipakai buyQris & buildCurl. */
  qrisBodyPlain({ pvrCode, keyword, packageName, price, validity = '1', toMSISDN = this.msisdn, channel = 'QRIS' }) {
    return {
      discountprice: String(price),
      keyword: keyword ?? '',
      name: '',
      normalprice: String(price),
      offerid: String(pvrCode),
      operationtype: 'buy',
      packagename: packageName,
      paymentchannel: channel,
      shortcode: '',
      tomsisdn: msisdn62(toMSISDN),
      transid: '',
      transtype: 'package',
      walletmsisdn: '',
      validity: String(validity),
      due: Number(price),
      duedate: '',
      balancereceive: 0,
      quota: '',
      packvalidity: String(validity),
    };
  }

  /** Body QRIS siap kirim (string terenkripsi) — dipakai `--curl`. */
  qrisBody(opts) {
    return encryptGcm(JSON.stringify(this.qrisBodyPlain(opts)));
  }

  async buyQris(opts) {
    const body = this.qrisBodyPlain(opts);
    const j = await this.post(ENDPOINTS.initiatePayment, encryptGcm(JSON.stringify(body)));
    const d = j.data?.SendPaymentResp ?? j.data;
    if (!d?.actionData) throw new BimaError('Server tidak mengembalikan payload QRIS.', { code: 'NO_QRIS', details: j });
    return {
      transid: d.uniqueTransactionCode ?? j.transid,
      amount: d.amount,
      expiryMinutes: d.expiryTime,
      payload: d.actionData,
      nmid: d.nmid,
      crcValid: qrisCrcOk(d.actionData),
      imageUrl: qrisImageUrl(d.actionData),
      raw: d,
    };
  }

  async activateEmergency({ actioncode, name, price, amount, fee, period, periodUnit, toMSISDN = this.msisdn, currency = 'IDR' }) {
    const body = {
      keyword: actioncode,
      shortcode: 'SOS',
      operationtype: 'ADDED',
      offerid: actioncode,
      tomsisdn: msisdn62(toMSISDN),
      packagename: name,
      name: '',
      normalprice: String(amount),
      discountprice: String(fee),
      due: Number(price),
      balancereceive: Number(amount),
      validity: `${period}/${periodUnit}`,
      emgtype: 0,
      currencycode: currency,
    };
    return this.post(ENDPOINTS.emgActivate, encryptGcm(JSON.stringify(body)));
  }

  /* -------------------------------------------------------------- util */

  async pendingQrisOrders() {
    const j = await this.history();
    return (j.data?.transactions ?? [])
      .filter((t) => /pending/i.test(String(t.status)) && /qris/i.test(String(t.paymentmethod)))
      .map((t) => ({
        transid: t.tid,
        product: t.productname,
        amount: Number(t.price),
        createdAt: t.datetime,
        expiryMinutes: Number(t.expirytime || 0),
        payload: t.aj_reference_id,
        crcValid: qrisCrcOk(t.aj_reference_id || ''),
        imageUrl: qrisImageUrl(t.aj_reference_id || ''),
      }));
  }
}

/* ------------------------------------------------------------- normalizers */

export const balanceOf = (dashboardData) => {
  const b = dashboardData?.prepaidinfo?.balance ?? dashboardData?.packdata?.lastbalance ?? null;
  return b == null ? null : Number(b);
};

export const activePackagesOf = (dashboardData) =>
  (dashboardData?.packdata?.packageslist ?? []).map((p) => ({
    name: p.PackageName ?? p.ServiceName ?? '(tanpa nama)',
    expires: p.EndDate ?? p.expMsg ?? null,
    status: p.packagestatus ?? null,
  }));

export const quotasOf = (dashboardData) => {
  const out = [];
  for (const pkg of dashboardData?.packdata?.packageslist ?? []) {
    for (const q of pkg.Quotas ?? []) {
      const rem = q.remainingQuota != null ? Number(q.remainingQuota) : Number(q.rawRemainingQuota ?? 0);
      const unit = String(q.quotaUnit || '').toUpperCase();
      const text = unit === 'MB' && rem >= 1024 ? `${(rem / 1024).toFixed(2)} GB` : `${rem} ${q.quotaUnit ?? ''}`.trim();
      out.push({ package: pkg.PackageName ?? pkg.ServiceName, name: q.name ?? q.description ?? '-', type: q.benefitType ?? '', remaining: text, remainingRaw: rem, until: pkg.EndDate ?? pkg.expMsg ?? null });
    }
  }
  return out;
};


/** Ringkasan kuota dari dashboard.summary. */
export const summaryOf = (data) => {
  const s = data?.summary?.data ?? {};
  const kb = Number(s.initialquota ?? 0);
  return {
    used: Number(s.usedquota ?? 0),
    remaining: Number(s.remainingquota ?? 0),
    initial: kb,
    unit: s.quotaunit ?? 'KB',
    unlimited: Boolean(s.isunlimited),
  };
};

/** Format byte → GB/MB ringkas. */
export const fmtBytes = (b) => {
  const n = Number(b ?? 0);
  if (!n) return '0 B';
  if (n >= 1073741824) return (n / 1073741824).toFixed(2).replace(/\.00$/, '') + ' GB';
  if (n >= 1048576) return Math.round(n / 1048576) + ' MB';
  if (n >= 1024) return Math.round(n / 1024) + ' KB';
  return Math.round(n) + ' B';
};

/** Format KB (dipakai summary dashboard) → GB/MB. */
export const fmtKB = (kb) => fmtBytes(Number(kb ?? 0) * 1024);

/** Daftar paket aktif lengkap dengan kuota per item. */
export const activePackageDetails = (data) => {
  const list = data?.packdata?.packageslist ?? [];
  return list.map((p) => ({
    name: p.PackageName ?? p.ServiceDescription ?? '-',
    type: p.ServiceType ?? '',
    code: String(p.PackageCode ?? '').split(':')[0],
    start: p.StartDate ?? '',
    end: p.EndDate ?? '',
    quotas: (p.Quotas ?? []).filter((q) => q.show !== 'OFF').map((q) => {
      const f = q.quotaUnit === 'GB' ? 1073741824 : q.quotaUnit === 'MB' ? 1048576 : q.quotaUnit === 'KB' ? 1024 : 1;
      const rem = Number(q.rawRemainingQuota ?? 0) || Number(q.remainingQuota ?? 0) * f;
      const ini = Number(q.rawInitialQuota ?? 0) || Number(q.initialQuota ?? 0) * f;
      return {
        name: q.name ?? q.description ?? '-',
        remaining: Math.max(0, rem),
        initial: Math.max(0, ini),
        used: Math.max(0, Number(q.rawUsedQuota ?? 0) || 0),
        unit: q.quotaUnit ?? 'KB',
        monetary: q.quotaUnit === 'MONETARY',
        expiry: q.expiryDate ? String(q.expiryDate).replace(/(\d{4})(\d{2})(\d{2})/, '$3.$2.$1') : '',
        benefit: q.benefitType ?? '',
      };
    }),
  }));
};

export const catalogOf = (data) => {
  const raw = data?.data ?? data;
  const list = raw?.commercial_package ?? raw?.packageslist ?? raw?.packages ?? [];
  return (Array.isArray(list) ? list : []).map((p) => ({
    pvrCode: String(p.pvr_code ?? p.offerid ?? p.product_id ?? p.id ?? ''),
    name: p.package_name ?? p.name ?? p.title ?? '',
    price: Number(p.tariff ?? p.price ?? 0),
    originalPrice: Number(p.original_tariff ?? p.tariff ?? p.price ?? 0),
    validity: p.commercial_attribute?.duration_month
      || (String(p.package_name ?? '').match(/\d+\s*(hari|hr|day|days|bulan|month)/i)?.[0] ?? p.validity ?? null),
    family: p.commercial_attribute?.family_name ?? '',
    keyword: p.keyword ?? '',
    shortcode: p.shortcode ?? '',
    channels: p.paymentchannels ?? p.commercial_attribute?.payment_methods ?? '',
    ribbon: p.package_ribbon ?? '',
  }));
};

export const channelsOf = (data) =>
  (data?.sofAvailability ?? []).map((c) => ({ id: c.channelid, name: c.name, gateway: c.paymentgw, group: c.groupname }));

export const rewardsOf = (data) =>
  (data?.products?.product ?? []).map((p) => ({
    id: p.productid,
    name: p.productname,
    points: Number(p.productpoints ?? 0),
    category: p.category ?? p.productcategory ?? '',
    stock: p.stock,
    partner: p.partnername ?? '',
  }));

export default {
  BimaClient, BimaError, ENDPOINTS, loadSession, saveSession, SESSION_PATH,
  encryptGcm, decryptGcm, rc4Hex, sha512, oddChars, qrisImageUrl, qrisCrcOk,
  msisdn62, localMsisdn, rupiah, balanceOf, activePackagesOf, quotasOf, catalogOf, channelsOf, rewardsOf,
};
