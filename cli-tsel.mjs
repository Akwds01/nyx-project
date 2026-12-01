#!/usr/bin/env node
// NYX PROJECT — modul tsel (Telkomsel / MyTelkomsel) · CLI mandiri
// Author  : Akwila Dimas  ·  https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss  ·  WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// License : MIT (2026, Akwila Dimas) — bebas dipakai/diubah/dibagikan dengan notice
// Berkas ini hanya berisi modul tsel. Modul bima (Tri/IOH) ada di cli.mjs terpisah.

import fs from 'node:fs';
import readline from 'node:readline/promises';
import { MyTelkomselClient, loadTselSession, saveTselSession, TSEL_SESSION_PATH, quotaListOf, offerListOf } from './lib/tsel.mjs';
import { BRAND, creditLine } from './lib/brand.mjs';

/* ------------------------------------------------------------- tampilan */

const rawArgs = process.argv.slice(2);
const flags = new Set(rawArgs.filter((a) => a.startsWith('--')));
const VALUE_FLAGS = new Set(['--maks', '--kategori', '--sisir', '--cari']);
const args = [];
for (let i = 0; i < rawArgs.length; i++) {
  const a = rawArgs[i];
  if (VALUE_FLAGS.has(a)) { i++; continue; }
  if (a.startsWith('--')) continue;
  args.push(a);
}
const flagValue = (name) => {
  const i = rawArgs.indexOf(name);
  return i >= 0 ? rawArgs[i + 1] : null;
};
const cmd = (args[0] || '').toLowerCase();
const rest = args.slice(1);
const asJson = flags.has('--json');
const dryRun = flags.has('--dry');

const PLAIN = process.env.NYX_PLAIN === '1' || process.env.NYX_ASCII === '1';
const BOX = PLAIN
  ? { tl: '+', tr: '+', bl: '+', br: '+', h: '-', v: '|' }
  : { tl: '┌', tr: '┐', bl: '└', br: '┘', h: '─', v: '│' };
const C = (process.stdout.isTTY && !PLAIN)
  ? { dim: (s) => `\x1b[2m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, yellow: (s) => `\x1b[33m${s}\x1b[0m`, red: (s) => `\x1b[31m${s}\x1b[0m`, cyan: (s) => `\x1b[36m${s}\x1b[0m` }
  : { dim: (s) => s, bold: (s) => s, green: (s) => s, yellow: (s) => s, red: (s) => s, cyan: (s) => s };

const line = (s = '') => { if (!asJson) console.log(s); };
const out = (obj) => { if (asJson) console.log(JSON.stringify(obj, null, 2)); };
const pad = (s, n) => String(s).padEnd(n).slice(0, n);
const rupiah = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');
const localNum = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.startsWith('62') ? '0' + d.slice(2) : d.startsWith('0') ? d : '0' + d;
};
const angka = (n) => Number(n ?? 0).toLocaleString('id-ID');
const vlen = (t) => String(t).replace(/\x1b\[[0-9;]*m/g, '').length;

function fail(err) {
  const e = err instanceof Error ? err : new Error(String(err));
  if (typeof e.details === 'string' && e.details) line(C.dim('  detail: ' + e.details.replace(/\s+/g, ' ').slice(0, 240)));
  console.error(C.red('✖ ' + e.message) + (e.code ? C.dim(' [' + e.code + ']') : ''));
  process.exit(1);
}

function needSession() {
  const s = loadTselSession();
  if (!s?.accessToken) {
    console.error(C.red('Belum login.') + ' Jalankan: ' + C.bold('nyx-tsel login 08xxxxxxxxxx'));
    process.exit(2);
  }
  return MyTelkomselClient.fromSession(s);
}

/* ------------------------------------------------------------- perintah */

async function doLogin(nomor) {
  if (!nomor) return fail(new Error('Nomor wajib: login 08xxxxxxxxxx'));
  const c = new MyTelkomselClient({ msisdn: nomor });
  line(C.dim('Meminta OTP ke CIAM Telkomsel…'));
  let r;
  try { r = await c.requestOtp(); }
  catch (e) {
    const d = String(e.details ?? '').replace(/\s+/g, ' ').slice(0, 200);
    return fail(Object.assign(new Error('OTP gagal (HTTP ' + e.status + ')'), { code: e.code, details: d }));
  }
  const pending = TSEL_SESSION_PATH.replace('tsel-session.json', 'tsel-pending.json');
  fs.writeFileSync(pending, JSON.stringify({ msisdn: c.msisdn, authId: r.authId, cookies: c.cookies, xDevice: c.xDevice }, null, 2), { mode: 0o600 });
  line(C.green('✓ OTP dikirim ke ') + localNum(c.msisdn));
  line(C.dim('Lanjut: ') + C.bold('nyx-tsel verify <kode-otp>'));
  out({ ok: true, msisdn: c.msisdn });
}

async function doVerify(otp) {
  if (!otp) return fail(new Error('Kode OTP wajib: verify 123456'));
  const pending = TSEL_SESSION_PATH.replace('tsel-session.json', 'tsel-pending.json');
  let p;
  try { p = JSON.parse(fs.readFileSync(pending, 'utf8')); } catch { return fail(new Error('Belum minta OTP. Jalankan: login <nomor>')); }
  const c = new MyTelkomselClient({ msisdn: p.msisdn, cookies: p.cookies ?? {}, xDevice: p.xDevice });
  c.authId = p.authId;
  const t = await c.submitOtp(otp);
  const where = saveTselSession(c.session());
  try { fs.unlinkSync(pending); } catch {}
  line(C.green('✓ Login Telkomsel berhasil') + C.dim('  sesi: ' + where));
  out({ ok: true, msisdn: c.msisdn, expiresIn: t.expiresIn });
}

async function doLogout() {
  try { fs.unlinkSync(TSEL_SESSION_PATH); line('Sesi tsel dihapus.'); } catch { line('Tidak ada sesi tersimpan.'); }
}

const tglId = (iso) => {
  if (!iso) return '-';
  const [y, m, dd] = String(iso).split('-');
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return dd && m ? Number(dd) + ' ' + bulan[Number(m) - 1] + ' ' + y : iso;
};

async function doStatus() {
  const c = needSession();
  const d = await c.dashboard();
  const bal = d.balance ?? {};
  let loy = d.loyalty?.profiles ?? {};
  // dashboard() memanggil 4 endpoint paralel; kadang loyalty balik kosong (rate limit).
  if (!Number(loy.loyalty_points ?? 0)) {
    try { loy = (await c.loyalty()).data?.profiles ?? loy; } catch {}
  }
  const quotas = quotaListOf(d.quota ?? {});

  const W = 50;
  const row = (l, r = '') => BOX.v + ' ' + l + ' '.repeat(Math.max(1, W - 2 - vlen(l) - vlen(r))) + r + ' ' + BOX.v;
  const judul = 'Telkomsel · ' + localNum(c.msisdn);
  const sep = (t) => (PLAIN ? '+' : '├') + BOX.h + ' ' + t + ' ' + BOX.h.repeat(Math.max(1, W - t.length - 4)) + (PLAIN ? '+' : '┤');

  line(BOX.tl + BOX.h + ' ' + judul + ' ' + BOX.h.repeat(Math.max(1, W - judul.length - 3)) + BOX.tr);
  line(row('Pulsa', rupiah(Number(bal.balance ?? 0))));
  line(row('Masa aktif', tglId(bal.expiry_date)));
  if (loy.loyalty_points) line(row('Telkomsel Poin', loy.loyalty_points + ' · ' + (loy.loyalty_points_category ?? '-')));
  if (quotas.length) {
    line(sep('Kuota'));
    for (const g of quotas) {
      line(row(g.class, g.total ?? '-'));
      for (const it of g.items) line(row('  ' + it.name, it.remaining + ' · ' + tglId(it.expiry)));
    }
  }
  line(BOX.bl + BOX.h.repeat(W - 1) + BOX.br);
  line(C.dim('  Paket tersedia: nyx-tsel paket'));
  out({ ok: true, msisdn: c.msisdn, balance: bal, loyalty: loy, quota: quotas });
}

async function doPaket() {
  const c = needSession();
  const list = await c.packages();
  line(C.bold('Paket tersedia — ' + list.length));
  for (const o of list.slice(0, 30)) {
    line('  ' + pad(o.id, 12) + ' ' + pad(o.name ?? '-', 30) + ' ' + pad(rupiah(Number(o.price ?? 0)), 12) + ' ' + pad(o.validity ?? '', 10) + ' ' + C.dim(o.category ?? ''));
  }
  out({ ok: true, offers: list });
}

async function doDetail(id) {
  if (!id) return fail(new Error('Perlu id paket: detail <id>'));
  const c = needSession();
  const d = await c.packageDetail(id);
  line(JSON.stringify(d, null, 2).slice(0, 2000));
  out({ ok: true, detail: d });
}

async function doBeli(id, method = 'qris') {
  if (!id) return fail(new Error('Perlu id paket: beli <id>'));
  const c = needSession();
  const d = await c.packageDetail(id).catch(() => null);
  const harga = d?.offer?.price ? Number(d.offer.price) : null;

  if (dryRun) {
    line(C.yellow('DRY RUN — tidak ada request dikirim.'));
    line(JSON.stringify({ offerId: id, paymentMethod: method, harga }, null, 2));
    return out({ ok: true, dryRun: true, offerId: id, method });
  }

  line(C.dim('Membuat tagihan ' + String(method).toUpperCase() + (harga ? ' — ' + rupiah(harga) : '') + ' …'));
  let r;
  try { r = await c.buy({ offerId: id, paymentMethod: method }); }
  catch (e) { return fail(Object.assign(new Error('Pembelian ditolak'), { code: e.code, details: String(e.details ?? e.message).slice(0, 300) })); }

  const x = r.data ?? {};
  const ok = String(x.reasoncode ?? '') === '00' || String(x.transactionstatus ?? '') === '00';
  line(ok ? C.green('✓ Tagihan dibuat') : C.yellow('Respons: ' + (x.transactiondesc ?? x.reason ?? '-')));
  if (x.orderid) line('  Order ID  : ' + x.orderid);
  if (x.qrURL) {
    line('  Berlaku   : ' + Math.round(Number(x.countDown ?? 0) / 60) + ' menit');
    line('  Admin fee : ' + rupiah(Number(x.adminFee ?? 0)));
    line('');
    line(C.bold('QR (buka di HP, lalu bayar dari aplikasi e-wallet / m-banking):'));
    line('  ' + C.cyan(x.qrURL));
  }
  line('');
  line(C.dim('Setelah dibayar, cek paket aktif: nyx-tsel status'));
  out({ ok, order: x });
}

async function doInfo() {
  const c = needSession();
  const d = await c.info();
  const W = 44;
  const row = (l) => BOX.v + ' ' + l + ' '.repeat(Math.max(1, W - 2 - vlen(l))) + ' ' + BOX.v;
  const judul = 'Pelanggan · ' + localNum(c.msisdn);
  line(BOX.tl + BOX.h + ' ' + judul + ' ' + BOX.h.repeat(Math.max(1, W - judul.length - 3)) + BOX.tr);
  line(row('Tier        ' + (d.profile_tier ?? '-')));
  line(row('LOS         ' + Number(d.profile_los ?? 0) + ' hari sejak aktivasi'));
  line(row('ARPU        ' + rupiah(Number(d.profile_arpu ?? 0)) + ' / bulan'));
  line(BOX.bl + BOX.h.repeat(W - 1) + BOX.br);
  out({ ok: true, msisdn: c.msisdn, ...d });
}

async function doProfil() {
  const c = needSession();
  const d = await c.profileFull();
  const p = d.profiles ?? {};
  const puk = flagValue('--puk') ? (p.puk1 ?? '-') + ' / ' + (p.puk2 ?? '-') : '••••••••';
  const W = 46;
  const row = (l) => BOX.v + ' ' + l + ' '.repeat(Math.max(1, W - 2 - vlen(l))) + ' ' + BOX.v;
  const judul = 'Profil · ' + localNum(c.msisdn);
  line(BOX.tl + BOX.h + ' ' + judul + ' ' + BOX.h.repeat(Math.max(1, W - judul.length - 3)) + BOX.tr);
  line(row('Brand       ' + (p.brand ?? '-')));
  line(row('Paket       ' + String(p.priceplan ?? '-').slice(0, 30)));
  line(row('Tipe        ' + (p.isPrepaid ? 'prabayar' : p.isPostpaid ? 'pascabayar' : '-')));
  line(row('Masa aktif  ' + (p.gracedate ?? '-')));
  line(row('Berakhir    ' + (p.cancel_date ?? '-')));
  line(row('PUK         ' + puk));
  line(BOX.bl + BOX.h.repeat(W - 1) + BOX.br);
  if (!flagValue('--puk')) line(C.dim('  PUK disamarkan — tampilkan dengan: nyx-tsel profil --puk'));
  out({ ok: true, msisdn: c.msisdn, ...p });
}

async function doPoin() {
  const c = needSession();
  const [loy, h] = await Promise.all([c.loyalty(), c.pointHistory(1)]);
  const p = loy.data?.profiles ?? {};
  line(C.bold('Telkomsel Poin  ' + (p.loyalty_points ?? 0)) + C.dim('  · tier ' + (p.loyalty_points_category ?? '-')));
  if (h.poinExpireDate && /\d/.test(String(h.poinExpireDate))) line(C.dim('  hangus: ' + h.poinExpireDate));

  const rows = [];
  for (const bulan of (h.list ?? [])) for (const e of (bulan.data ?? [])) rows.push(e);
  if (!rows.length) { line(C.dim('  Belum ada mutasi poin.')); return out({ ok: true, poin: p.loyalty_points ?? 0, riwayat: [] }); }
  line('');
  for (const e of rows.slice(0, 10)) {
    const v = String(e.value_poin ?? '');
    line('  ' + pad(e.transaction_date ?? '', 18) + ' ' + pad(e.transaction_desc ?? '-', 26) + ' ' + (v.startsWith('+') ? C.green(v) : C.red(v)));
  }
  out({ ok: true, poin: p.loyalty_points ?? 0, riwayat: rows });
}

async function doReward(halaman = 1, kata = '') {
  const c = needSession();
  const maks = flagValue('--maks') ? Number(flagValue('--maks')) : null;
  const kat = flagValue('--kategori') || '';
  let r = await c.rewards(halaman, kat);
  let list = r.list;
  let jejak = 'hal ' + r.page + '/' + r.pageCount;

  if (kata) list = list.filter((x) => String(x.title ?? '').toLowerCase().includes(kata.toLowerCase()));

  if (maks) {
    const sapu = Math.max(1, Number(flagValue('--sisir') || 5));
    const kumpul = list.filter((x) => Number(x.poin ?? 0) <= maks);
    for (let p = halaman + 1; p <= Math.min(r.pageCount, halaman + sapu - 1); p++) {
      const nx = await c.rewards(p, kat).catch(() => null);
      if (!nx) break;
      kumpul.push(...nx.list.filter((x) => Number(x.poin ?? 0) <= maks));
    }
    list = kumpul.sort((a, b) => Number(a.poin ?? 0) - Number(b.poin ?? 0)).slice(0, 20);
    jejak = sapu + ' halaman disisir';
  }

  line(C.bold('Katalog reward Telkomsel Poin') + C.dim('  ' + jejak + (kat ? ' · ' + kat : '') + (maks ? ' · ≤ ' + angka(maks) + ' poin' : '')));
  if (!list.length) { line(C.dim('  Tidak ada yang cocok.')); return out({ ok: true, rewards: [] }); }
  list.forEach((x, i) => {
    line('  ' + String(i + 1).padStart(2) + '. ' + pad(String(x.title ?? '-').slice(0, 40), 41) + ' ' + pad(angka(x.poin) + ' poin', 14) + ' ' + C.dim(String(x.category ?? '')));
  });
  line(C.dim('  halaman lain: nyx-tsel reward <n> · filter: --maks N · --kategori <nama>'));
  out({ ok: true, page: r.page, pageCount: r.pageCount, rewards: list });
}

async function doVoucher() {
  const c = needSession();
  const list = await c.vouchers();
  line(C.bold('Voucher fisik (' + list.length + ')') + C.dim('  harga jual gerai'));
  list.forEach((v) => line('  ' + pad(String(v.id), 3) + ' ' + pad(v.name, 20) + ' ' + pad(rupiah(v.cost), 11) + ' ' + pad(String(v.validity ?? '') + ' hari', 9) + ' ' + C.dim(v.points + ' poin')));
  line(C.dim('  Beli lewat aplikasi MyTelkomsel atau gerai.'));
  out({ ok: true, vouchers: list });
}

async function doGame() {
  const c = needSession();
  const list = await c.games();
  const kata = String(flagValue('--cari') || '').toLowerCase();
  const hasil = kata ? list.filter((g) => String(g.name).toLowerCase().includes(kata)) : list;
  line(C.bold('Voucher game (' + hasil.length + '/' + list.length + ')') + C.dim('  harga mulai'));
  for (const g of hasil.slice(0, 20)) {
    line('  ' + pad(String(g.name).slice(0, 28), 29) + ' ' + pad(g.price ? rupiah(g.price) : '-', 11) + ' ' + C.dim(String(g.ref ?? '').slice(0, 12)));
  }
  if (hasil.length > 20) line(C.dim('  … ' + (hasil.length - 20) + ' lagi, persempit: --cari <kata>'));
  out({ ok: true, games: hasil });
}

async function doRiwayat() {
  const c = needSession();
  const list = await c.history();
  if (!list.length) {
    line(C.dim('Belum ada transaksi tercatat di server untuk nomor ini.'));
    return out({ ok: true, msisdn: c.msisdn, transactions: [] });
  }
  line(C.bold('Riwayat transaksi (' + list.length + ')'));
  for (const t of list) {
    const tgl = t.date ?? t.createdAt ?? t.transactionDate ?? t.datetime ?? '';
    const nama = t.name ?? t.productname ?? t.productName ?? t.title ?? '-';
    const nilai = Number(t.amount ?? t.price ?? t.total ?? 0);
    const status = String(t.status ?? t.transactionStatus ?? '-');
    line('  ' + pad(String(tgl).slice(0, 19), 20) + ' ' + pad(nama, 24) + ' ' + pad(rupiah(nilai), 11) + ' ' + (/fail|gagal/i.test(status) ? C.red(status) : C.green(status)));
  }
  out({ ok: true, msisdn: c.msisdn, transactions: list });
}

const help = () => {
  line(C.bold('NYX TSEL — modul Telkomsel (satu file)'));
  line(C.dim('  ' + creditLine()));
  line('');
  line(C.dim('  Jalankan tanpa argumen untuk menu interaktif.'));
  line('');
  line(C.bold('Akun'));
  line('  login <nomor>        Kirim OTP (0812..., 62812..., +62812...)');
  line('  verify <otp>         Verifikasi OTP & simpan sesi');
  line('  status               Pulsa, masa aktif, poin, kuota');
  line('  profil [--puk]       Brand, paket, masa aktif, PUK');
  line('  info                 Tier, LOS, ARPU');
  line('  poin                 Telkomsel Poin + mutasi');
  line('  logout               Hapus sesi');
  line('');
  line(C.bold('Paket'));
  line('  paket                Penawaran paket + harga');
  line('  detail <id>          Detail satu paket');
  line('  beli <id> [qris]     Buat tagihan QRIS');
  line('');
  line(C.bold('Reward & voucher'));
  line('  reward [hal]         Katalog reward  --maks N --kategori X --sisir N');
  line('  voucher              Voucher fisik (13 nominal)');
  line('  game [--cari kata]   Voucher game (75)');
  line('');
  line(C.bold('Opsi'));
  line('  --json               Output JSON');
  line('  --dry                Tampilkan rencana tanpa mengirim (beli)');
  line('');
  line(C.dim('  Sesi: ' + TSEL_SESSION_PATH));
  line(C.dim('  ' + BRAND.name + ' v' + BRAND.version + ' · ' + BRAND.tagline));
};

/* ------------------------------------------------------------- menu */

async function runMenu() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  class Exit extends Error {}
  const antre = [];
  const tunggu = [];
  rl.on('line', (l) => { const w = tunggu.shift(); if (w) w.resolve(l); else antre.push(l); });
  rl.on('close', () => { while (tunggu.length) tunggu.shift().reject(new Exit()); });
  const ask = (q) => {
    process.stdout.write(q);
    if (antre.length) return Promise.resolve(antre.shift());
    return new Promise((resolve, reject) => tunggu.push({ resolve, reject }));
  };
  const pause = async () => { await ask(C.dim('\n  ↵ Enter untuk kembali ')); };

  const ART = [
    '  ███╗   ██╗██╗   ██╗██╗  ██╗',
    '  ████╗  ██║╚██╗ ██╔╝╚██╗██╔╝',
    '  ██╔██╗ ██║ ╚████╔╝  ╚███╔╝ ',
    '  ██║╚██╗██║  ╚██╔╝   ██╔██╗ ',
    '  ██║ ╚████║   ██║   ██╔╝ ██╗',
    '  ╚═╝  ╚═══╝   ╚═╝   ╚═╝  ╚═╝',
  ].join('\n');

  line(C.cyan(ART));
  line(C.dim('   NYX PROJECT  ·  modul tsel (Telkomsel)'));
  line(C.dim('   ' + creditLine()));
  line(C.dim('   detail: nyx-tsel help  ·  sesi: ' + TSEL_SESSION_PATH));
  line(C.dim('   ' + '─'.repeat(46)));

  if (!loadTselSession()?.accessToken) {
    line('');
    line('  ' + C.bold('Masuk ke akun Telkomsel'));
    const nomor = (await ask('  Nomor (0812...): ')).trim();
    if (!nomor) { line(C.dim('\n  Sampai jumpa.\n')); rl.close(); return; }
    try {
      await doLogin(nomor);
      const otp = (await ask('  Kode OTP: ')).trim();
      if (!otp) { line(C.dim('\n  Sampai jumpa.\n')); rl.close(); return; }
      await doVerify(otp);
    } catch (e) {
      console.error(C.red('  ✖ ' + (e.message || e)));
      rl.close();
      return;
    }
  }

  for (;;) {
    line('');
    line(C.bold('  ── Menu tsel ──'));
    line('   1. Ringkasan akun (pulsa, masa aktif, poin, kuota)');
    line('   2. Profil kartu (brand, masa aktif)');
    line('   3. Info pelanggan (tier, ARPU)');
    line('   4. Daftar paket');
    line('   5. Beli paket (QRIS)');
    line('   6. Telkomsel Poin & mutasi');
    line('   7. Katalog reward (tukar poin)');
    line('   8. Voucher fisik');
    line('   9. Voucher game');
    line('  10. Riwayat transaksi');
    line('  11. Login ulang / ganti nomor');
    line('   0. Keluar');

    const pick = (await ask('\n  Pilih: ')).trim();
    try {
      if (pick === '1') { await doStatus(); await pause(); }
      else if (pick === '2') { await doProfil(); await pause(); }
      else if (pick === '3') { await doInfo(); await pause(); }
      else if (pick === '4') { await doPaket(); await pause(); }
      else if (pick === '5') {
        await doPaket();
        const id = (await ask('\n  ID paket (kosong = batal): ')).trim();
        if (!id) { line(C.dim('  Dibatalkan.')); continue; }
        const yes = (await ask('  Buat tagihan QRIS? (y/N): ')).trim().toLowerCase();
        if (yes === 'y') await doBeli(id, 'qris'); else line(C.dim('  Dibatalkan.'));
        await pause();
      }
      else if (pick === '6') { await doPoin(); await pause(); }
      else if (pick === '7') { await doReward(1, ''); await pause(); }
      else if (pick === '8') { await doVoucher(); await pause(); }
      else if (pick === '9') { await doGame(); await pause(); }
      else if (pick === '10') { await doRiwayat(); await pause(); }
      else if (pick === '11') {
        line('');
        const nomor = (await ask('  Nomor (0812...): ')).trim();
        if (!nomor) continue;
        try {
          await doLogin(nomor);
          const otp = (await ask('  Kode OTP: ')).trim();
          if (otp) await doVerify(otp);
        } catch (e) { console.error(C.red('  ✖ ' + (e.message || e))); }
      }
      else if (pick === '0' || pick === '') break;
      else line(C.dim('  Pilihan tidak dikenal.'));
    } catch (e) {
      if (e instanceof Exit) break;
      console.error(C.red('\n  ✖ ' + (e.message || String(e))) + (e.code ? C.dim(' [' + e.code + ']') : ''));
    }
  }
  line('\n  ' + C.dim('Sampai jumpa.') + '\n');
  rl.close();
}

/* ------------------------------------------------------------- main */

try {
  switch (cmd) {
    case 'login': await doLogin(rest[0]); break;
    case 'verify': await doVerify(rest[0]); break;
    case 'status': await doStatus(); break;
    case 'profil': await doProfil(); break;
    case 'info': await doInfo(); break;
    case 'poin': await doPoin(); break;
    case 'paket': await doPaket(); break;
    case 'detail': await doDetail(rest[0]); break;
    case 'beli': await doBeli(rest[0], rest[1] || 'qris'); break;
    case 'reward': await doReward(Number(rest[0]) || 1, rest[1] ?? ''); break;
    case 'voucher': await doVoucher(); break;
    case 'game': await doGame(); break;
    case 'riwayat': await doRiwayat(); break;
    case 'logout': await doLogout(); break;
    case 'about': case 'tentang': case 'help': case '-h': case '--help': help(); break;
    case '': case 'menu': case 'i': await runMenu(); break;
    default: help();
  }
} catch (err) {
  fail(err);
}
