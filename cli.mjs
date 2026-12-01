#!/usr/bin/env node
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
// License : MIT (2026, Akwila Dimas) — bebas dipakai/diubah/dibagikan dengan notice
import {
  BimaClient, BimaError, loadSession, saveSession, SESSION_PATH, ENDPOINTS,
  rupiah, localMsisdn, msisdn62, qrisImageUrl,
  balanceOf, activePackagesOf, quotasOf, catalogOf, channelsOf, rewardsOf,
  summaryOf, fmtBytes, fmtKB, activePackageDetails,
} from './lib/bima.mjs';
import { runInteractive } from './lib/ui.mjs';
import { BRAND, creditLine } from './lib/brand.mjs';
import { MyTelkomselClient, loadTselSession, saveTselSession, TSEL_SESSION_PATH, quotaListOf, offerListOf } from './lib/tsel.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const rawArgs = process.argv.slice(2);
// NUSA: `nusa bima status` == `nusa status` (nama provider boleh disebut dulu)
const PROVIDERS = new Set(['bima', 'bimaplus', 'tri', 'ioh', 'nyx', 'tsel', 'telkomsel']);
const isTsel = ['tsel', 'telkomsel'].includes(String(rawArgs[0] ?? '').toLowerCase());
if (PROVIDERS.has(String(rawArgs[0] ?? '').toLowerCase())) rawArgs.shift();
const argv = rawArgs;
const flags = new Set(argv.filter((a) => a.startsWith('--')));
// flag yang butuh nilai: nilai setelahnya jangan dianggap argumen posisional
const VALUE_FLAGS = new Set(['--maks', '--channel', '--cat', '--session', '--cari', '--kategori', '--sisir']);
const args = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (VALUE_FLAGS.has(a)) { i++; continue; }
  if (a.startsWith('--')) continue;
  args.push(a);
}
const flagValue = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};
const cmd = (args[0] || '').toLowerCase();
const rest = args.slice(1);
const asJson = flags.has('--json');
const dryRun = flags.has('--dry');
const curlOut = flags.has('--curl');

// Tampilan kaya (kotak + warna) dipakai di semua OS. Di Windows console dipaksa
// UTF-8 supaya karakter garis tampil benar; ASCII polos hanya kalau diminta manual.
const PLAIN = process.env.NYX_PLAIN === '1' || process.env.NYX_ASCII === '1';
if (process.platform === 'win32') {
  try { spawnSync('chcp.com', ['65001'], { stdio: 'ignore' }); } catch {}
}
const BOX = PLAIN
  ? { tl: '+', tr: '+', bl: '+', br: '+', h: '-', v: '|' }
  : { tl: '┌', tr: '┐', bl: '└', br: '┘', h: '─', v: '│' };

const C = (process.stdout.isTTY && !PLAIN)
  ? { dim: (s) => `\x1b[2m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, yellow: (s) => `\x1b[33m${s}\x1b[0m`, red: (s) => `\x1b[31m${s}\x1b[0m`, cyan: (s) => `\x1b[36m${s}\x1b[0m` }
  : { dim: (s) => s, bold: (s) => s, green: (s) => s, yellow: (s) => s, red: (s) => s, cyan: (s) => s };

const out = (obj) => { if (asJson) console.log(JSON.stringify(obj, null, 2)); };
const line = (s = '') => { if (!asJson) console.log(s); };
const pad = (s, n) => String(s).padEnd(n).slice(0, n);

function needSession() {
  const s = loadSession();
  if (!s?.tokenId) {
    console.error(C.red('Belum login.') + ' Jalankan: ' + C.bold('node cli.mjs login 08xxxxxxxxxx'));
    process.exit(2);
  }
  return BimaClient.fromSession(s);
}

function fail(err) {
  const e = (err && err.code) ? err : new BimaError(err.message);
  if (e.details && typeof e.details === 'string') {
    const d = e.details.replace(/\s+/g, ' ').slice(0, 240);
    console.error(C.dim('  detail: ' + d));
  }
  console.error(C.red(`✖ ${e.message}`) + (e.code ? C.dim(` [${e.code}]`) : ''));
  process.exit(1);
}

const help = () => {
  line(C.bold('NYX PROJECT — terminal toolkit'));
  line(C.dim(`  ${BRAND.author} · ${BRAND.github.replace(/^https?:\/\//, '')} · t.me/nyx_projectss`));
  line(C.dim(`  sumber: ${BRAND.refs.map(([n]) => n).join(', ')}`));
  line(C.dim('  detail lengkap: nyx about   ·   link: nyx links'));
  line('');
  line(C.dim('  Jalankan `nyx` tanpa argumen untuk mode interaktif (menu).'));
  line('');
  line(C.bold('Akun') + C.dim('  (login sekali, sesi disimpan di ' + SESSION_PATH + ')'));
  line('  login <nomor>              Kirim OTP ke nomor (0800..., 628... atau 800...)');
  line('  verify <otp>               Verifikasi OTP & simpan sesi');
  line('  status                     Pulsa, kuota, paket aktif');
  line('  poin                       BonsTri (poin, tier, kedaluwarsa)');
  line('  reward [--maks N]          Daftar reward yang bisa ditukar');
  line('  notif                      Notifikasi terakhir');
  line('  riwayat                    Riwayat transaksi');
  line('');
  line(C.bold('Katalog'));
  line('  paket [catid] [kata]       Daftar paket; catid boleh subkategori (mis. 2383 Happy Harian)');
  line('  paket <id> --semua --maks N  Tampilkan semua / batasi harga');
  line('  kategori                   Daftar subkategori (Pasti Murah, Happy Harian, 5G, dst)');
  line('  promo                      Penawaran personal/CVM (diskon khusus nomor)');
  line('  detail <kode>              Detail paket + channel bayar yang tersedia');
  line('');
  line(C.bold('Beli'));
  line('  beli <kode> [--channel QRIS]   Buat tagihan QRIS (tampil gambar QR + payload)');
  line('  qris                       Tagihan QRIS yang masih pending (link QR)');
  line('  darurat                    Daftar paket darurat (SOS) yang bisa dipakai tanpa pulsa');
  line('  darurat-beli <kode|nomor>  Aktifkan paket darurat');
  line('');
  line(C.bold('Lanjutan'));
  line('  api <path> \'{json}\'         Panggil endpoint apa pun (mis. /profile/get \'{}\')');
  line('  ... --curl                 Cetak perintah curl setara, tanpa mengirim');
  line('');
  line(C.bold('Opsi'));
  line('  --json                     Output JSON (untuk skrip)');
  line('  --dry                      Tampilkan payload tanpa mengirim (khusus beli)');
  line('');
  line(C.dim('Contoh: nyx login 089612345678 → nyx verify 123456 → nyx status'));
  line('');
  line(C.dim('  ' + creditLine()));
  line(C.dim(`  ${BRAND.name} v${BRAND.version} · ${BRAND.tagline}`));
};

/* ------------------------------------------------------------------ akun */

async function doLogin(number) {
  if (!number) return fail(new Error('Nomor wajib: login <nomor>'));
  const client = new BimaClient({ msisdn: number });
  const { transid } = await client.requestOtp();
  const s = client.session();
  saveSession({ ...s, pendingTransId: transid, pendingMsisdn: s.msisdn });
  line(C.green('✓ OTP dikirim ke ' + localMsisdn(s.msisdn)));
  line('  transid: ' + C.dim(transid));
  line('  Lanjut: ' + C.bold(`node cli.mjs verify <kode-otp>`));
  out({ ok: true, transid, msisdn: s.msisdn });
}

async function doVerify(otp) {
  if (!otp) return fail(new Error('OTP wajib: verify <kode>'));
  const s = loadSession();
  if (!s?.pendingTransId) return fail(new Error('Tidak ada OTP yang menunggu. Jalankan `login <nomor>` dulu.'));
  const client = new BimaClient({ msisdn: s.pendingMsisdn, tokenId: s.tokenId, deviceId: s.deviceId, cookies: s.cookies });
  await client.submitOtp(otp, s.pendingTransId);
  const saved = client.session();
  saveSession(saved);
  line(C.green('✓ Login berhasil. Sesi disimpan.'));
  line('  Nomor: ' + localMsisdn(saved.msisdn));
  out({ ok: true, msisdn: saved.msisdn });
}

async function doStatus() {
  const c = needSession();
  const info = await statusCard(c);
  out({ ok: true, ...info });
}

async function doPoints() {
  const c = needSession();
  const p = await c.points();
  const d = p.data ?? {};
  line(C.bold('BonsTri'));
  line(`  Poin tersedia : ${C.green(String(d.redeemablepoints ?? 0))}`);
  line(`  Tier          : ${d.tierlevel ?? '-'}`);
  line(`  Kedaluwarsa   : ${d.expireson ?? '-'} (${d.pointstoexpire ?? 0} poin)`);
  line(`  Loyalty ID    : ${C.dim(d.loyaltyid ?? '-')}`);
  if (d.returnmsg) line(C.dim('  ' + d.returnmsg));
  out({ ok: true, ...d });
}

async function doRewards(maxPoints) {
  const c = needSession();
  const r = await c.rewards();
  const all = rewardsOf(r.data ?? {});
  const max = maxPoints ? Number(maxPoints) : Infinity;
  const rows = all.filter((x) => x.points > 0 && x.points <= max).sort((a, b) => a.points - b.points);
  line(C.bold(`Reward tersedia (${rows.length} dari ${all.length})`) + (maxPoints ? C.dim(` · ≤ ${maxPoints} poin`) : ''));
  for (const x of rows.slice(0, 40)) line(`  ${pad(x.points + ' poin', 9)} ${pad(x.name, 54)} ${C.dim('id ' + x.id)}`);
  out({ ok: true, rewards: rows });
}

async function doNotif() {
  const c = needSession();
  const j = await c.notifications();
  const list = Array.isArray(j.data) ? j.data : (j.data?.notifications ?? []);
  line(C.bold(`Notifikasi (${list.length})`));
  for (const n of list.slice(0, 10)) line('  • ' + String(n.summary ?? n.title ?? '').slice(0, 100));
  out({ ok: true, notifications: list });
}

async function doHistory() {
  const c = needSession();
  const j = await c.history();
  const tx = j.data?.transactions ?? [];
  line(C.bold(`Riwayat (${tx.length})`));
  for (const t of tx.slice(0, 15)) {
    const bad = /fail/i.test(String(t.status));
    line(`  ${pad(t.datetime ?? '', 20)} ${pad(t.productname || '-', 22)} ${pad(t.price ?? '', 8)} ${pad(t.paymentmethod ?? '', 8)} ${bad ? C.red(t.status) : C.green(t.status)}`);
  }
  out({ ok: true, transactions: tx });
}

/* --------------------------------------------------------------- katalog */

async function doPaket(catid = '31', kata = '', maks = null, semua = false) {
  const c = needSession();
  const petakan = (raw) => catalogOf({ data: { commercial_package: raw } });
  let raw = await c.packages(String(catid));
  if (!raw.length) {
    const guest = new BimaClient({});
    await guest.guest();
    raw = await guest.packages(String(catid));
  }
  let list = petakan(raw);
  if (!list.length) {
    line(C.yellow(`Kategori ${catid}: tidak ada paket untuk nomor ini`) + C.dim(' (bisa karena eligibility, segmen, atau sudah punya paket sejenis).'));
    return out({ ok: true, category: catid, total: 0, packages: [] });
  }
  const seen = new Set();
  list = list.filter((p) => p.pvrCode && !seen.has(p.pvrCode) && seen.add(p.pvrCode));
  if (kata) list = list.filter((p) => p.name.toLowerCase().includes(String(kata).toLowerCase()));
  if (maks) list = list.filter((p) => p.price <= Number(maks));
  list.sort((a, b) => a.price - b.price);

  const rows = semua ? list : list.slice(0, 40);
  line(C.bold(`Paket kategori ${catid}${kata ? ` · cari "${kata}"` : ''}${maks ? ` · ≤ ${rupiah(maks)}` : ''} — ${list.length} paket`));
  for (const p of rows) line(`  ${pad(p.pvrCode, 7)} ${pad(p.name, 26)} ${pad(rupiah(p.price), 11)} ${pad(p.validity ?? '', 10)}`);
  if (rows.length < list.length) line(C.dim(`  … ${list.length - rows.length} lagi (pakai --semua)`));
  out({ ok: true, category: catid, total: list.length, packages: rows });
}

async function doPromo() {
  const c = needSession();
  const list = await c.promotions();
  if (!list.length) { line(C.yellow('Tidak ada penawaran personal saat ini.')); return out({ ok: true, deals: [] }); }
  line(C.bold(`Penawaran khusus ${localMsisdn(c.msisdn)} — ${list.length}`));
  for (const p of list) {
    line(`  ${pad(p.pvrCode, 9)} ${pad(p.name, 28)} ${pad(rupiah(p.price), 11)} ${pad(p.validity ?? '', 9)} ${C.dim(p.jenis)}`);
  }
  line(C.dim('\nBeli: bima beli <kode>   contoh: bima beli 2146583'));
  out({ ok: true, deals: list });
}

async function doAbout() {
  const W = 52;
  const vlen = (t) => String(t).replace(/\x1b\[[0-9;]*m/g, '').length;
  const row = (l, r = '') => `${BOX.v} ${l}${' '.repeat(Math.max(1, W - 2 - vlen(l) - vlen(r)))}${r} ${BOX.v}`;
  const sep = (t) => `${PLAIN ? '+' : '├'}${BOX.h} ${t} ${BOX.h.repeat(Math.max(1, W - t.length - 4))}${PLAIN ? '+' : '┤'}`;
  const top = `${BOX.tl}${BOX.h} ${BRAND.name} ${BOX.h.repeat(Math.max(1, W - BRAND.name.length - 4))}${BOX.tr}`;
  const fit = (t, maks = W - 6) => {
    const str = String(t);
    if (vlen(str) <= maks) return str;
    const potong = str.slice(0, Math.max(8, maks - 1));
    return potong.slice(0, Math.floor(potong.length / 2)) + '…' + potong.slice(-Math.floor(potong.length / 2));
  };

  line(top);
  line(row('Versi', BRAND.version));
  line(row('Lisensi', 'MIT (bebas dipakai & diubah)'));
  line(row('Author', BRAND.author));
  line(row('GitHub', BRAND.github ? BRAND.github.replace(/^https?:\/\//, '') : '— belum diisi'));
  line(row('WhatsApp', BRAND.waChannel ? fit(BRAND.waChannel.replace(/^https?:\/\//, ''), W - 2 - 'WhatsApp'.length - 2) : '— belum diisi'));
  line(row('Telegram ch', BRAND.telegram ? fit(BRAND.telegram.replace(/^https?:\/\//, ''), W - 2 - 'Telegram ch'.length - 2) : '— belum diisi'));
  line(row('Telegram', BRAND.telegramPersonal ? fit(BRAND.telegramPersonal.replace(/^https?:\/\//, ''), W - 2 - 'Telegram'.length - 2) : '— belum diisi'));
  line(sep('Modul'));
  line(row('bima', 'Tri / IOH'));
  line(row('tsel', 'aktif · Telkomsel'));
  line(sep('Sumber & referensi'));
  for (const [nama, url] of BRAND.refs) {
    const u = url.replace(/^https?:\/\//, '');
    const tampil = u.length > W - 8 ? u.slice(0, W - 9) + '…' : u;
    line(row(`• ${nama}`, ''));
    line(row(`  ${tampil}`, ''));
  }
  line(`${BOX.bl}${BOX.h.repeat(W - 1)}${BOX.br}`);
  line(C.dim('  Salin link lengkap: nyx links'));
  out({ ok: true, brand: BRAND });
}

async function doLinks() {
  const rows = [
    ['WhatsApp channel', BRAND.waChannel],
    ['Telegram channel', BRAND.telegram],
    ['Telegram (kontak)', BRAND.telegramPersonal],
    ['GitHub', BRAND.github],
  ];
  for (const [label, url] of rows) {
    if (!url) continue;
    line(C.bold(label));
    line('  ' + C.cyan(url));
  }
  out({ ok: true, links: Object.fromEntries(rows.filter(([, u]) => u)) });
}

async function doKategori(force = false) {
  const c = needSession();
  const rows = force ? await c.categoryCounts({ force: true }) : await c.categoryCounts();
  const ada = rows.filter((r) => r.count > 0);
  let last = '';
  line(C.bold(`Kategori — ${ada.length} berisi paket dari ${rows.length} subkategori`));
  for (const r of ada) {
    if (r.parent !== last) { line(C.dim('· ' + r.parent)); last = r.parent; }
    line(`  ${pad(r.id, 9)} ${pad(r.title, 26)} ${String(r.count).padStart(3)} paket`);
  }
  line(C.dim('\nContoh: bima paket 281 (ISTIMEWA) · bima paket 2453 (Happy 5G) · bima paket 2383 (Happy Harian)'));
  line(C.dim('Pakai --refresh untuk hitung ulang (cache 24 jam).'));
  out({ ok: true, categories: rows });
}

async function doDetail(code) {
  if (!code) return fail(new Error('Kode paket wajib: detail <pvr_code>'));
  const c = needSession();
  const j = await c.detail(code);
  const p = j.data?.commercial_package;
  if (!p) return fail(new Error('Paket tidak ditemukan.'));
  const ch = await c.channels(p.paymentchannels || p.commercial_attribute?.payment_methods || 'BALANCE,QRIS').catch(() => null);
  line(C.bold(p.package_name));
  line(`  Kode      : ${p.pvr_code}`);
  line(`  Harga     : ${rupiah(p.tariff)}${Number(p.original_tariff) > Number(p.tariff) ? C.dim(' (normal ' + rupiah(p.original_tariff) + ')') : ''}`);
  line(`  Masa aktif: ${p.commercial_attribute?.duration_month ?? '-'}`);
  line(`  Keyword   : ${C.dim(p.keyword ?? '-')}`);
  if (p.package_footer_desc) line(`  Benefit   : ${p.package_footer_desc}`);
  if (ch) line(`  Channel   : ${channelsOf(ch.data).map((x) => x.id).join(', ')}`);
  out({ ok: true, package: p, channels: ch ? channelsOf(ch.data) : [] });
}

/* ------------------------------------------------------------------ beli */

async function doBeli(code, channel = 'QRIS') {
  if (!code) return fail(new Error('Kode paket wajib: beli <kode>'));
  const c = needSession();
  const j = await c.detail(code);
  const p = j.data?.commercial_package;
  if (!p) return fail(new Error('Paket tidak ditemukan.'));
  const validity = String(p.commercial_attribute?.duration_month ?? '1').match(/\d+/)?.[0] ?? '1';
  const payload = { pvrCode: p.pvr_code, keyword: p.keyword ?? '', packageName: p.package_name, price: p.tariff, validity, channel };

  if (dryRun) {
    line(C.yellow('DRY RUN — tidak ada request dikirim.'));
    line(JSON.stringify(payload, null, 2));
    return out({ ok: true, dryRun: true, payload });
  }

  if (curlOut) {
    const body = c.qrisBody(payload);
    line(C.bold('# Setara dengan perintah curl berikut:'));
    line(c.buildCurl(ENDPOINTS.initiatePayment, body));
    return out({ ok: true, curl: c.buildCurl(ENDPOINTS.initiatePayment, body) });
  }

  line(C.dim(`Membuat tagihan ${channel} untuk ${p.package_name} — ${rupiah(p.tariff)} ...`));
  const order = await c.buyQris(payload);
  line(C.green('✓ Tagihan dibuat'));
  line(`  Produk    : ${p.package_name}`);
  line(`  Nominal   : ${rupiah(order.amount?.replace?.(/[^\d]/g, '') ?? p.tariff)}`);
  line(`  Transid   : ${order.transid}`);
  line(`  Kadaluarsa: ${order.expiryMinutes} menit`);
  line(`  CRC QRIS  : ${order.crcValid ? C.green('valid') : C.red('TIDAK VALID')}`);
  line('');
  line(C.bold('QR (buka di HP, screenshot, bayar dari galeri):'));
  line('  ' + C.cyan(order.imageUrl));
  line('');
  line(C.bold('Payload QRIS:'));
  line('  ' + C.dim(order.payload));
  out({ ok: true, order });
}

async function doQris() {
  const c = needSession();
  const list = await c.pendingQrisOrders();
  if (!list.length) {
    line('Tidak ada tagihan QRIS yang pending.');
    return out({ ok: true, orders: [] });
  }
  line(C.bold(`Tagihan QRIS pending (${list.length})`));
  for (const o of list) {
    line(`  • ${pad(o.product ?? '-', 24)} ${pad(rupiah(o.amount), 12)} ${C.dim(o.createdAt ?? '')} (${o.expiryMinutes} mnt)`);
    line('    ' + C.cyan(o.imageUrl));
  }
  out({ ok: true, orders: list });
}

async function doDarurat() {
  const c = needSession();
  const j = await c.emgList();
  const list = j.data?.servicelist ?? (j.data?.serviceList ?? []);
  line(C.bold('Paket Darurat (SOS) — dipakai saat pulsa kurang, biaya ditagih menyusul'));
  list.forEach((s, i) => {
    const ok = /eligible/i.test(String(s.sos?.eligible)) || String(s.sos?.eligibilitystatus).toUpperCase() === 'ELIGIBLE';
    line(`  ${i + 1}. ${pad(s.name, 34)} ${pad(rupiah(s.price), 11)} ${ok ? C.green('eligible') : C.dim('tidak eligible')} ${C.dim('kode ' + s.actioncode)}`);
  });
  out({ ok: true, services: list });
}

async function doDaruratBeli(sel) {
  if (!sel) return fail(new Error('Pilih paket: darurat-beli <kode|nomor>'));
  const c = needSession();
  const j = await c.emgList();
  const list = j.data?.servicelist ?? (j.data?.serviceList ?? []);
  const pick = /^\d+$/.test(sel) ? list[Number(sel) - 1] : list.find((s) => s.actioncode === sel || s.param === sel);
  if (!pick) return fail(new Error('Paket darurat tidak ditemukan. Lihat `darurat`.'));
  if (dryRun) { line(C.yellow('DRY RUN — tidak ada request dikirim.')); return out({ ok: true, dryRun: true, pick }); }
  const r = await c.activateEmergency({
    actioncode: pick.actioncode, name: pick.name, price: pick.price,
    amount: pick.sos?.amount, fee: pick.sos?.fee, period: pick.sos?.period, periodUnit: pick.sos?.periodunit,
  });
  const ok = String(r.status) === '0';
  line(ok ? C.green('✓ Paket darurat diaktifkan: ' + pick.name) : C.yellow('Respons: ' + (r.message ?? '')));
  line(C.dim('  Cek kuota dengan: node cli.mjs status'));
  out({ ok, response: r });
}

async function doApi(endpoint, jsonText) {
  if (!endpoint) return fail(new Error('Perlu endpoint: api <path> \'{...}\''));
  let body = {};
  if (jsonText) {
    try { body = JSON.parse(jsonText); } catch { return fail(new Error('Body bukan JSON valid.')); }
  }
  const c = needSession();
  if (curlOut) {
    const cmd = c.buildCurl(endpoint, body);
    line(cmd);
    return out({ ok: true, curl: cmd });
  }
  const j = await c.post(endpoint, body);
  line(JSON.stringify(j, null, 2));
  out({ ok: true, response: j });
}


const UI_CTX = {
  C, pad, rupiah, localMsisdn, BimaClient, loadSession, saveSession,
  balanceOf, activePackagesOf, quotasOf, catalogOf, rewardsOf, ENDPOINTS, statusCard, BRAND, creditLine, PLAIN,
  tsel: {
    hasSession: () => { try { return fs.existsSync(TSEL_SESSION_PATH); } catch { return false; } },
    login: tselLogin, verify: tselVerify, status: tselStatus, paket: tselPaket,
    beli: tselBeli, info: tselInfo, voucher: tselVoucher, riwayat: tselRiwayat, poin: tselPoin, reward: tselReward, profil: tselProfil, game: tselGame,
    logout: () => { try { fs.unlinkSync(TSEL_SESSION_PATH); } catch {} },
  },
};


/** Kartu ringkasan akun — dipakai `bima status` dan menu 1. */
async function statusCard(c) {
  const d = (await c.dashboard()).data ?? {};
  const info = d.prepaidinfo ?? {};
  const sd = summaryOf(d);
  const pkgs = activePackageDetails(d);
  let poin = null;
  try { poin = (await c.points()).data ?? null; } catch {}

  const W = 52;
  const top = (t) => `${BOX.tl}${BOX.h} ${t} ${BOX.h.repeat(Math.max(1, W - t.length - 4))}${BOX.tr}`;
  const sep = (t) => `${PLAIN ? '+' : '├'}${BOX.h} ${t} ${BOX.h.repeat(Math.max(1, W - t.length - 4))}${PLAIN ? '+' : '┤'}`;
  const vlen = (t) => String(t).replace(/\x1b\[[0-9;]*m/g, '').length;
  const row = (left, right = '') => {
    const pad2 = Math.max(1, W - 2 - vlen(left) - vlen(right));
    return `${BOX.v} ${left}${' '.repeat(pad2)}${right} ${BOX.v}`;
  };
  const bot = `${BOX.bl}${BOX.h.repeat(W - 1)}${BOX.br}`;

  line(top(localMsisdn(c.msisdn)));
  line(row('Tri · PREPAID', `${pkgs.length} paket aktif`));
  line(row('Masa aktif', info.cardactiveuntil ?? '-'));
  if (info.graceperioduntil) line(row('Masa tenggang', info.graceperioduntil));
  line(row(C.bold('Pulsa'), rupiah(balanceOf(d))));
  const ci = d.customerinfo ?? {};
  line(row('SIM', `${ci.sim4G ? '4G/5G' : 'belum 4G'}${ci.upgradeeligible ? ' · siap upgrade' : ''}`));
  if (poin) line(row('BonsTri', `${poin.redeemablepoints ?? 0} poin · ${poin.tierlevel ?? '-'} · exp ${poin.expireson ?? '-'}`));
  line(sep('Kuota'));
  line(row('Sisa total', `${fmtKB(sd.remaining)} dari ${fmtKB(sd.initial)}`));
  line(row('Terpakai', fmtKB(sd.used)));
  if (pkgs.length) {
    line(sep('Rincian paket'));
    for (const p of pkgs) {
      line(row(`• ${p.name}`, `s.d. ${p.end}`));
      for (const q of p.quotas) {
        if (q.monetary) continue;
        const sisa = q.initial ? `${fmtBytes(q.remaining)} / ${fmtBytes(q.initial)}` : fmtBytes(q.remaining);
        line(row(`    ${q.name}`, sisa));
      }
    }
  }
  const alerts = (d.smartAlerts ?? []).map((a) => String(a.title ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (alerts.length) {
    line(sep('Pemberitahuan'));
    for (const a of alerts.slice(0, 4)) {
      const wrapped = a.match(new RegExp(`.{1,${W - 6}}(\\s|$)|.+$`, 'g')) ?? [a];
      for (const [i, chunk] of wrapped.entries()) line(row((i ? '  ' : '• ') + chunk.trim()));
    }
  }
  const ec = d.emergencyCredit?.ecDetails;
  if (ec && Number(ec.dueamount ?? 0) > 0) {
    line(sep('Catatan'));
    line(row('⚠ Layanan Darurat', 'belum dilunasi'));
    line(row('  terpakai', `2 GB + fee (${ec.validitymsg ?? ''})`.trim()));
  }
  line(bot);
  return { msisdn: c.msisdn, pulsa: balanceOf(d), kuota: sd, paket: pkgs, poin };
}


/* --------------------------------------------------------- modul tsel */
const TSEL_PENDING = TSEL_SESSION_PATH.replace('tsel-session.json', 'tsel-pending.json');

function tselNeedSession() {
  const s = loadTselSession();
  if (!s?.accessToken) {
    console.error(C.red('Belum login (tsel).') + ' Jalankan: ' + C.bold('nyx tsel login 08xxxxxxxxxx'));
    process.exit(2);
  }
  return MyTelkomselClient.fromSession(s);
}

async function tselLogin(number) {
  if (!number) return fail(new Error('Nomor wajib: nyx tsel login 08xxxxxxxxxx'));
  const c = new MyTelkomselClient({ msisdn: number });
  line(C.dim('Meminta OTP ke CIAM Telkomsel…'));
  let r;
  try { r = await c.requestOtp(); }
  catch (e) {
    const d = String(e.details ?? '').replace(/\s+/g, ' ').slice(0, 200);
    return fail(Object.assign(new Error(`OTP gagal (HTTP ${e.status})`), { code: e.code, details: d }));
  }
  fs.writeFileSync(TSEL_PENDING, JSON.stringify({ msisdn: c.msisdn, authId: r.authId, cookies: c.cookies, xDevice: c.xDevice }, null, 2), { mode: 0o600 });
  line(C.green('✓ OTP dikirim ke ') + localMsisdn(c.msisdn));
  line(C.dim('Lanjut: ') + C.bold('nyx tsel verify <kode-otp>'));
  out({ ok: true, msisdn: c.msisdn, authId: r.authId });
}

async function tselVerify(otp) {
  if (!otp) return fail(new Error('Kode OTP wajib: nyx tsel verify 123456'));
  let p;
  try { p = JSON.parse(fs.readFileSync(TSEL_PENDING, 'utf8')); } catch { return fail(new Error('Belum minta OTP. Jalankan: nyx tsel login <nomor>')); }
  const c = new MyTelkomselClient({ msisdn: p.msisdn, cookies: p.cookies ?? {}, xDevice: p.xDevice });
  c.authId = p.authId;
  const t = await c.submitOtp(otp);
  const where = saveTselSession(c.session());
  try { fs.unlinkSync(TSEL_PENDING); } catch {}
  line(C.green('✓ Login Telkomsel berhasil') + C.dim('  sesi: ' + where));
  line(C.dim('access_token: ') + String(t.accessToken).slice(0, 12) + '…');
  out({ ok: true, msisdn: c.msisdn, expiresIn: t.expiresIn });
}

async function tselStatus() {
  const c = tselNeedSession();
  const d = await c.dashboard();
  const bal = d.balance ?? {};
  let loy = d.loyalty?.profiles ?? {};
  // dashboard() memanggil 4 endpoint paralel; kadang loyalty balik kosong (rate limit).
  if (!Number(loy.loyalty_points ?? 0)) {
    try { loy = (await c.loyalty()).data?.profiles ?? loy; } catch {}
  }
  const quotas = quotaListOf(d.quota ?? {});

  const tgl = (iso) => {
    if (!iso) return '-';
    const [y, m, dd] = String(iso).split('-');
    const bulan = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    return dd && m ? `${Number(dd)} ${bulan[Number(m) - 1]} ${y}` : iso;
  };
  const W = 50;
  const vlen = (t) => String(t).replace(/\x1b\[[0-9;]*m/g, '').length;
  const row = (l, r = '') => `${BOX.v} ${l}${' '.repeat(Math.max(1, W - 2 - vlen(l) - vlen(r)))}${r} ${BOX.v}`;
  const top = `${BOX.tl}${BOX.h} Telkomsel · ${localMsisdn(c.msisdn)} ${BOX.h.repeat(Math.max(1, W - 26))}${BOX.tr}`;
  const sep = (t) => `${PLAIN ? '+' : '├'}${BOX.h} ${t} ${BOX.h.repeat(Math.max(1, W - t.length - 4))}${PLAIN ? '+' : '┤'}`;
  const bot = `${BOX.bl}${BOX.h.repeat(W - 1)}${BOX.br}`;

  line(top);
  line(row('Pulsa', rupiah(Number(bal.balance ?? 0))));
  line(row('Masa aktif', tgl(bal.expiry_date)));
  if (loy.loyalty_points) line(row('Telkomsel Poin', `${loy.loyalty_points} · ${loy.loyalty_points_category ?? '-'}`));
  if (quotas.length) {
    line(sep('Kuota'));
    for (const g of quotas) {
      line(row(g.class, g.total ?? '-'));
      for (const it of g.items) line(row('  ' + it.name, `${it.remaining} · ${tgl(it.expiry)}`));
    }
  }
  line(bot);
  line(C.dim('  Paket tersedia: nyx tsel paket'));
  out({ ok: true, msisdn: c.msisdn, balance: bal, loyalty: loy, quota: quotas });
}

async function tselPaket() {
  const c = tselNeedSession();
  const list = await c.packages();
  line(C.bold(`Paket tersedia — ${list.length}`));
  for (const o of list.slice(0, 30)) {
    line(`  ${pad(o.id, 12)} ${pad(o.name ?? '-', 30)} ${pad(rupiah(Number(o.price ?? 0)), 12)} ${pad(o.validity ?? '', 10)} ${C.dim(o.category ?? '')}`);
  }
  out({ ok: true, offers: list });
}

async function tselDetail(id) {
  if (!id) return fail(new Error('Perlu id paket: nyx tsel detail <id>'));
  const c = tselNeedSession();
  const d = await c.packageDetail(id);
  line(JSON.stringify(d, null, 2).slice(0, 2000));
  out({ ok: true, detail: d });
}

async function tselBeli(id, method = 'qris') {
  if (!id) return fail(new Error('Perlu id paket: nyx tsel beli <id>'));
  const c = tselNeedSession();
  const d = await c.packageDetail(id).catch(() => null);
  const harga = d?.offer?.price ? Number(d.offer.price) : null;

  if (dryRun) {
    line(C.yellow('DRY RUN — tidak ada request dikirim.'));
    line(JSON.stringify({ offerId: id, paymentMethod: method, harga }, null, 2));
    return out({ ok: true, dryRun: true, offerId: id, method });
  }

  line(C.dim(`Membuat tagihan ${String(method).toUpperCase()}${harga ? ' — ' + rupiah(harga) : ''} …`));
  let r;
  try { r = await c.buy({ offerId: id, paymentMethod: method }); }
  catch (e) { return fail(Object.assign(new Error('Pembelian ditolak'), { code: e.code, details: String(e.details ?? e.message).slice(0, 300) })); }

  const x = r.data ?? {};
  const ok = String(x.reasoncode ?? '') === '00' || String(x.transactionstatus ?? '') === '00';
  const menit = Math.round(Number(x.countDown ?? 0) / 60);
  line(ok ? C.green('✓ Tagihan dibuat') : C.yellow('Respons: ' + (x.transactiondesc ?? x.reason ?? '-')));
  if (x.orderid) line(`  Order ID  : ${x.orderid}`);
  if (x.qrURL) {
    line(`  Berlaku   : ${menit} menit`);
    line(`  Admin fee : ${rupiah(Number(x.adminFee ?? 0))}`);
    line('');
    line(C.bold('QR (buka di HP, lalu bayar dari aplikasi e-wallet / m-banking):'));
    line('  ' + C.cyan(x.qrURL));
  }
  line('');
  line(C.dim('Setelah dibayar, cek paket aktif: nyx tsel status'));
  out({ ok, order: x });
}

async function tselInfo() {
  const c = tselNeedSession();
  const d = await c.info();
  const tier = d.profile_tier ?? '-';
  const los = Number(d.profile_los ?? 0);
  const arpu = Number(d.profile_arpu ?? 0);
  const W = 44;
  const vlen = (t) => String(t).replace(/\x1b\[[0-9;]*m/g, '').length;
  const row = (l) => `${BOX.v} ${l}${' '.repeat(Math.max(1, W - 2 - vlen(l)))} ${BOX.v}`;
  const judul = `Pelanggan · ${localMsisdn(c.msisdn)}`;
  line(`${BOX.tl}${BOX.h} ${judul} ${BOX.h.repeat(Math.max(1, W - judul.length - 3))}${BOX.tr}`);
  line(row('Tier        ' + tier));
  line(row('LOS         ' + los + ' hari sejak aktivasi'));
  line(row('ARPU        ' + rupiah(arpu) + ' / bulan'));
  line(`${BOX.bl}${BOX.h.repeat(W - 1)}${BOX.br}`);
  out({ ok: true, msisdn: c.msisdn, tier, los, arpu });
}

async function tselVoucher() {
  const c = tselNeedSession();
  const list = await c.vouchers();
  line(C.bold(`Voucher fisik (${list.length})`) + C.dim('  harga jual gerai'));
  list.forEach((v) => line(`  ${pad(String(v.id), 3)} ${pad(v.name, 20)} ${pad(rupiah(v.cost), 11)} ${pad(String(v.validity ?? '') + ' hari', 9)} ${C.dim(v.points + ' poin')}`));
  line(C.dim('  Beli lewat aplikasi MyTelkomsel atau gerai.'));
  out({ ok: true, vouchers: list });
}

async function tselPoin() {
  const c = tselNeedSession();
  const [loy, h] = await Promise.all([c.loyalty(), c.pointHistory(1)]);
  const p = loy.data?.profiles ?? {};
  line(C.bold(`Telkomsel Poin  ${p.loyalty_points ?? 0}`) + C.dim(`  · tier ${p.loyalty_points_category ?? '-'}`));
  if (h.poinExpireDate && /\\d/.test(String(h.poinExpireDate))) line(C.dim(`  hangus: ${h.poinExpireDate}`));

  const rows = [];
  for (const bulan of (h.list ?? [])) for (const e of (bulan.data ?? [])) rows.push(e);
  if (!rows.length) { line(C.dim('  Belum ada mutasi poin.')); return out({ ok: true, poin: p.loyalty_points ?? 0, riwayat: [] }); }

  line('');
  for (const e of rows.slice(0, 10)) {
    const v = String(e.value_poin ?? '');
    line(`  ${pad(e.transaction_date ?? '', 18)} ${pad(e.transaction_desc ?? '-', 26)} ${(v.startsWith('+') ? C.green(v) : C.red(v))}`);
  }
  out({ ok: true, poin: p.loyalty_points ?? 0, hangus: h.poinExpireDate, riwayat: rows });
}

async function tselProfil() {
  const c = tselNeedSession();
  const d = await c.profileFull();
  const p = d.profiles ?? {};
  const puk = flagValue('--puk') ? `${p.puk1 ?? '-'} / ${p.puk2 ?? '-'}` : '••••••••';
  const W = 46;
  const vlen = (t) => String(t).replace(/\x1b\[[0-9;]*m/g, '').length;
  const row = (l) => `${BOX.v} ${l}${' '.repeat(Math.max(1, W - 2 - vlen(l)))} ${BOX.v}`;
  const judul = `Profil · ${localMsisdn(c.msisdn)}`;
  line(`${BOX.tl}${BOX.h} ${judul} ${BOX.h.repeat(Math.max(1, W - judul.length - 3))}${BOX.tr}`);
  line(row('Brand       ' + (p.brand ?? '-')));
  line(row('Paket       ' + String(p.priceplan ?? '-').slice(0, 30)));
  line(row('Tipe        ' + (p.isPrepaid ? 'prabayar' : p.isPostpaid ? 'pascabayar' : '-')));
  line(row('Masa aktif  ' + (p.gracedate ?? '-')));
  line(row('Berakhir    ' + (p.cancel_date ?? '-')));
  line(row('PUK         ' + puk));
  line(`${BOX.bl}${BOX.h.repeat(W - 1)}${BOX.br}`);
  if (!flagValue('--puk')) line(C.dim('  PUK disamarkan — tampilkan dengan: nyx tsel profil --puk'));
  out({ ok: true, msisdn: c.msisdn, ...p });
}

async function tselGame() {
  const c = tselNeedSession();
  const list = await c.games();
  const kata = String(flagValue('--cari') || '').toLowerCase();
  const hasil = kata ? list.filter((g) => String(g.name).toLowerCase().includes(kata)) : list;
  line(C.bold(`Voucher game (${hasil.length}/${list.length})`) + C.dim('  harga mulai'));
  for (const g of hasil.slice(0, 20)) {
    line(`  ${pad(String(g.name).slice(0, 28), 29)} ${pad(g.price ? rupiah(g.price) : '-', 11)} ${C.dim(String(g.ref ?? '').slice(0, 12))}`);
  }
  if (hasil.length > 20) line(C.dim(`  … ${hasil.length - 20} lagi, persempit: --cari <kata>`));
  out({ ok: true, games: hasil });
}

async function tselReward(halaman = 1, kata = '') {
  const c = tselNeedSession();
  const maks = flagValue('--maks') ? Number(flagValue('--maks')) : null;
  const kat = flagValue('--kategori') || '';
  const angka = (n) => Number(n ?? 0).toLocaleString('id-ID');
  let r = await c.rewards(halaman, kat);
  let list = r.list;
  let jejak = `hal ${r.page}/${r.pageCount}`;

  if (kata) list = list.filter((x) => String(x.title ?? '').toLowerCase().includes(kata.toLowerCase()));

  // --maks: sisir beberapa halaman karena API mengurutkan dari poin terbesar
  if (maks) {
    const sapu = Math.max(1, Number(flagValue('--sisir') || 5));
    const kumpul = list.filter((x) => Number(x.poin ?? 0) <= maks);
    for (let p = halaman + 1; p <= Math.min(r.pageCount, halaman + sapu - 1); p++) {
      const nx = await c.rewards(p, kat).catch(() => null);
      if (!nx) break;
      kumpul.push(...nx.list.filter((x) => Number(x.poin ?? 0) <= maks));
    }
    list = kumpul.sort((a, b) => Number(a.poin ?? 0) - Number(b.poin ?? 0)).slice(0, 20);
    jejak = `${sapu} halaman disisir`;
  }

  line(C.bold('Katalog reward Telkomsel Poin') + C.dim(`  ${jejak}${kat ? ' · ' + kat : ''}${maks ? ' · ≤ ' + angka(maks) + ' poin' : ''}`));
  if (!list.length) { line(C.dim('  Tidak ada yang cocok.')); return out({ ok: true, rewards: [] }); }
  list.forEach((x, i) => {
    line(`  ${String(i + 1).padStart(2)}. ${pad(String(x.title ?? '-').slice(0, 40), 41)} ${pad(angka(x.poin) + ' poin', 14)} ${C.dim(String(x.category ?? ''))}`);
  });
  line(C.dim('  halaman lain: nyx tsel reward <n> · filter: --maks N · --kategori <nama>'));
  out({ ok: true, page: r.page, pageCount: r.pageCount, rewards: list });
}

async function tselRiwayat() {
  const c = tselNeedSession();
  const list = await c.history();
  if (!list.length) {
    line(C.dim('Belum ada transaksi tercatat di server untuk nomor ini.'));
    return out({ ok: true, msisdn: c.msisdn, transactions: [] });
  }
  line(C.bold(`Riwayat transaksi (${list.length})`));
  for (const t of list) {
    const tgl = t.date ?? t.createdAt ?? t.transactionDate ?? t.datetime ?? '';
    const nama = t.name ?? t.productname ?? t.productName ?? t.title ?? '-';
    const nilai = Number(t.amount ?? t.price ?? t.total ?? 0);
    const status = String(t.status ?? t.transactionStatus ?? '-');
    line(`  ${pad(String(tgl).slice(0, 19), 20)} ${pad(nama, 24)} ${pad(rupiah(nilai), 11)} ${/fail|gagal/i.test(status) ? C.red(status) : C.green(status)}`);
  }
  out({ ok: true, msisdn: c.msisdn, transactions: list });
}

async function tselMain(command, args) {
  switch (command) {
    case 'login': await tselLogin(args[0]); break;
    case 'verify': await tselVerify(args[0]); break;
    case 'status': await tselStatus(); break;
    case 'paket': await tselPaket(); break;
    case 'detail': await tselDetail(args[0]); break;
    case 'info': await tselInfo(); break;
    case 'voucher': await tselVoucher(); break;
    case 'poin': await tselPoin(); break;
    case 'reward': await tselReward(Number(args[0]) || 1, args[1] ?? ''); break;
    case 'profil': await tselProfil(); break;
    case 'game': await tselGame(); break;
    case 'riwayat': await tselRiwayat(); break;
    case 'beli': await tselBeli(args[0], args[1] || 'qris'); break;
    case 'logout': { try { fs.unlinkSync(TSEL_SESSION_PATH); } catch {} line('Sesi tsel dihapus.'); break; }
    case '': case 'menu': case 'help':
      line(C.bold('Modul tsel (Telkomsel)'));
      line('  nyx tsel login <nomor>    minta OTP');
      line('  nyx tsel verify <otp>     verifikasi & simpan sesi');
      line('  nyx tsel status           ringkasan akun');
      line('  nyx tsel paket            penawaran paket');
      line('  nyx tsel detail <id>      detail satu paket');
      line('  nyx tsel info             tier, LOS, ARPU');
      line('  nyx tsel voucher          voucher fisik (13 nominal)');
      line('  nyx tsel poin             poin + mutasi terakhir');
      line('  nyx tsel reward [hal]     katalog reward poin --maks N --kategori X');
      line('  nyx tsel profil           brand, paket, masa aktif (--puk)');
      line('  nyx tsel game             voucher game --cari <kata>');
      line('  nyx tsel riwayat          riwayat transaksi');
      line('  nyx tsel beli <id>        beli paket (qris)');
      line('  nyx tsel logout           hapus sesi');
      break;
    default: fail(new Error('Perintah tsel tidak dikenal: ' + command));
  }
}

/* ------------------------------------------------------------------ main */

try {
  if (isTsel) await tselMain(cmd, rest);
  else switch (cmd) {
    case 'login': await doLogin(rest[0]); break;
    case 'verify': await doVerify(rest[0]); break;
    case 'status': await doStatus(); break;
    case 'poin': await doPoints(); break;
    case 'reward': await doRewards(rest[0]); break;
    case 'notif': await doNotif(); break;
    case 'riwayat': await doHistory(); break;
    case 'paket': {
        const catArg = rest[0] ?? flagValue('--cat');
        if (!catArg && !flags.has('--semua') && !flagValue('--maks') && !rest[1]) await doKategori();
        else await doPaket(catArg ?? '31', rest[1] ?? flagValue('--cari') ?? '', flagValue('--maks'), flags.has('--semua'));
        break;
      }
    case 'promo': await doPromo(); break;
    case 'about': case 'tentang': await doAbout(); break;
    case 'links': case 'link': await doLinks(); break;
    case 'kategori': await doKategori(flags.has('--refresh')); break;
    case 'detail': await doDetail(rest[0]); break;
    case 'beli': await doBeli(rest[0], rest[1] || 'QRIS'); break;
    case 'qris': await doQris(); break;
    case 'darurat': await doDarurat(); break;
    case 'darurat-beli': await doDaruratBeli(rest[0]); break;
    case 'api': await doApi(rest[0], rest[1]); break;
    case 'help': case '-h': case '--help': help(); break;
    case '': case 'menu': case 'i': await runInteractive(UI_CTX); break;
    default:
      if (argv.length === 0) await runInteractive(UI_CTX);
      else help();
  }
} catch (err) {
  fail(err);
}
