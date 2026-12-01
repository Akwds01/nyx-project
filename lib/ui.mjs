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
/* Mode interaktif: banner → login → menu bernomor. Dipakai oleh cli.mjs. */
import readline from 'node:readline/promises';

const ART = `
  ███╗   ██╗██╗   ██╗██╗  ██╗
  ████╗  ██║╚██╗ ██╔╝╚██╗██╔╝
  ██╔██╗ ██║ ╚████╔╝  ╚███╔╝
  ██║╚██╗██║  ╚██╔╝   ██╔██╗
  ██║ ╚████║   ██║   ██╔╝ ██╗
  ╚═╝  ╚═══╝   ╚═╝   ╚═╝  ╚═╝`;

export async function runInteractive(ctx) {
  const {
    C, pad, rupiah, localMsisdn, BimaClient, loadSession, saveSession,
    balanceOf, activePackagesOf, quotasOf, catalogOf, rewardsOf, ENDPOINTS,
  } = ctx;

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  class Exit extends Error {}
  // Antrean baris sendiri: readline.question() bisa menggantung saat stdin pipa/EOF.
  const antre = [];
  const tunggu = [];
  rl.on('line', (l) => {
    const w = tunggu.shift();
    if (w) w.resolve(l); else antre.push(l);
  });
  rl.on('close', () => {
    while (tunggu.length) tunggu.shift().reject(new Exit());
  });
  const ask = (q) => {
    process.stdout.write(q);
    if (antre.length) return Promise.resolve(antre.shift());
    return new Promise((resolve, reject) => tunggu.push({ resolve, reject }));
  };
  const OK = ctx.PLAIN ? '[ok]' : '✓';
  const pause = async () => { await ask(C.dim(ctx.PLAIN ? '\n  [Enter] kembali ' : '\n  ↵ Enter untuk kembali ')); };

  const banner = () => {
    if (ctx.PLAIN) {
      console.log('');
      console.log('   ================================');
      console.log('      N Y X   P R O J E C T');
      console.log('      terminal toolkit');
      console.log('   ================================');
    } else {
    console.log(C.cyan(ART));
    console.log(C.dim('   NYX PROJECT  ·  terminal toolkit'));
    console.log(C.dim('   modul: ' + (ctx.tsel ? 'bima (Tri/IOH)  ·  tsel (Telkomsel)' : 'bima (Tri/IOH)')));
    console.log(C.dim(`   ${ctx.creditLine()}`));
    const refs = ctx.BRAND.refs.map(([n]) => n).join(', ');
    console.log(C.dim('   sumber: ' + refs));
    console.log(C.dim('   detail: nyx about  ·  link: nyx links'));
    console.log(C.dim('   ' + (ctx.PLAIN ? '-'.repeat(46) : '─'.repeat(46))));
    }
  };

  /* -------------------------------------------------------- aksi menu */

  const showStatus = async (client) => {
    await ctx.statusCard(client);
  };

  const listPackages = async (client, buy) => {
    const catid = await pilihSub(client);
    if (!catid) return;
    const semua = await ambilKatalog(client, catid);
    if (!semua.length) { console.log(C.yellow('  Tidak ada paket di kategori ini untuk nomormu.')); return; }

    const judul = catid === '31' ? 'Semua paket data' : (subsCache?.find((x) => x.id === catid)?.title ?? 'Paket');
    let list = semua;
    let page = 0;
    const per = 12;
    let cari = '';

    for (;;) {
      const total = Math.max(1, Math.ceil(list.length / per));
      const shown = list.slice(page * per, page * per + per);
      console.log('\n' + C.bold(`  ${judul}${cari ? ` — cari "${cari}"` : ''}`) + C.dim(`  (${list.length} paket, urut termurah)`));
      shown.forEach((p, i) => {
        console.log(`  ${String(page * per + i + 1).padStart(3)}. ${pad(p.name, 26)} ${pad(rupiah(p.price), 11)} ${C.dim(p.validity ?? '')}`);
      });
      console.log(C.dim(`  hal ${page + 1}/${total} · nomor · n/p · s<kata> cari · k=ganti kategori · 0=kembali`));

      const pick = (await ask('\n  > ')).trim().toLowerCase();
      if (pick === '0' || pick === '') return;
      if (pick === 'n') { page = Math.min(page + 1, total - 1); continue; }
      if (pick === 'p') { page = Math.max(page - 1, 0); continue; }
      if (pick === 'k') { return listPackages(client, buy); }
      if (pick.startsWith('s')) {
        cari = pick.slice(1).trim();
        list = cari ? semua.filter((p) => p.name.toLowerCase().includes(cari)) : semua;
        page = 0;
        continue;
      }

      const idx = page * per + Number(pick) - 1;
      if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) { console.log(C.dim('  Pilihan tidak dikenal.')); continue; }
      const p = list[idx];

      if (!buy) {
        console.log(`\n  ${C.bold(p.name)}  ${rupiah(p.price)}  ${p.validity ?? ''}`);
        console.log(`  kode ${p.pvrCode}  ·  ${C.dim(p.channels || '-')}`);
        continue;
      }

      const yes = (await ask(`  Beli ${C.bold(p.name)} ${rupiah(p.price)} lewat QRIS? (y/N): `)).trim().toLowerCase();
      if (yes !== 'y') { console.log(C.dim('  Dibatalkan.')); return; }
      console.log('  ' + C.dim('Membuat tagihan QRIS…'));
      const validity = String(p.validity ?? '1').match(/\d+/)?.[0] ?? '1';
      const order = await client.buyQris({ pvrCode: p.pvrCode, keyword: p.keyword, packageName: p.name, price: p.price, validity, channel: 'QRIS' });
      console.log(C.green(`\n  ✓ Tagihan dibuat (${order.expiryMinutes} menit)`) + C.dim('  ' + order.transid));
      console.log('\n  ' + C.bold('QR — buka, screenshot, bayar dari galeri:'));
      console.log('  ' + C.cyan(order.imageUrl));
      console.log(C.dim('\n  e-wallet / m-banking → Scan QRIS → pilih gambar dari galeri.'));
      return;
    }
  };

  const showQris = async (client) => {
    const list = await client.pendingQrisOrders();
    if (!list.length) { console.log('\n  Tidak ada tagihan pending.'); return; }
    console.log('\n' + C.bold(`  Tagihan pending (${list.length})`));
    for (const o of list) {
      console.log(`   • ${pad(o.product ?? '-', 22)} ${pad(rupiah(o.amount), 12)} ${C.dim(o.createdAt ?? '')}`);
      console.log('     ' + C.cyan(o.imageUrl));
    }
  };

  const listDarurat = async (client, activate) => {
    const j = await client.emgList();
    const list = j.data?.servicelist ?? (j.data?.serviceList ?? []);
    console.log('\n' + C.bold('  Paket Darurat (SOS)') + C.dim('  biaya ditagih menyusul'));
    list.forEach((s, i) => {
      const ok = /eligible/i.test(String(s.sos?.eligible)) || String(s.sos?.eligibilitystatus).toUpperCase() === 'ELIGIBLE';
      console.log(`  ${String(i + 1).padStart(2)}. ${pad(s.name, 32)} ${pad(rupiah(s.price), 11)} ${ok ? C.green('eligible') : C.dim('—')}`);
    });
    if (!activate) return;

    const n = Number((await ask('\n  Nomor paket darurat (0 = batal): ')).trim());
    if (!n || n < 1 || n > list.length) { console.log(C.dim('  Dibatalkan.')); return; }
    const s = list[n - 1];
    const yes = (await ask(`  Aktifkan ${C.bold(s.name)} ${rupiah(s.price)}? ditagih menyusul (y/N): `)).trim().toLowerCase();
    if (yes !== 'y') { console.log(C.dim('  Dibatalkan.')); return; }
    const r = await client.activateEmergency({
      actioncode: s.actioncode, name: s.name, price: s.price,
      amount: s.sos?.amount, fee: s.sos?.fee, period: s.sos?.period, periodUnit: s.sos?.periodunit,
    });
    console.log(String(r.status) === '0' ? C.green('\n  ✓ Aktif: ' + s.name) : C.yellow('\n  Respons: ' + (r.message ?? '')));
    console.log(C.dim('  Cek lewat menu 1.'));
  };

  const showPoin = async (client) => {
    const d = (await client.points()).data ?? {};
    console.log('\n' + C.bold('  BonsTri'));
    console.log(`   Poin   : ${C.green(String(d.redeemablepoints ?? 0))}  ${C.dim('(tier ' + (d.tierlevel ?? '-') + ')')}`);
    console.log(`   Hangus : ${d.expireson ?? '-'} (${d.pointstoexpire ?? 0} poin)`);
    const rows = rewardsOf((await client.rewards()).data ?? {})
      .filter((x) => x.points > 0 && x.points <= Number(d.redeemablepoints ?? 0))
      .sort((a, b) => a.points - b.points);
    console.log('\n' + C.bold(`  Bisa ditukar (${rows.length})`));
    rows.slice(0, 8).forEach((x) => console.log(`   ${pad(x.points + ' poin', 9)} ${pad(x.name, 44)} ${C.dim('id ' + x.id)}`));
    console.log(C.dim('\n  Tukar di aplikasi bima+ (endpoint /lms/redeem sedang error di server).'));
  };

  const showNotif = async (client) => {
    const j = await client.notifications();
    const list = Array.isArray(j.data) ? j.data : (j.data?.notifications ?? []);
    console.log('\n' + C.bold(`  Notifikasi (${list.length})`));
    list.slice(0, 8).forEach((n) => console.log('   • ' + String(n.summary ?? n.title ?? '').replace(/\s+/g, ' ').slice(0, 88)));
  };

  const showRiwayat = async (client) => {
    const tx = (await client.history()).data?.transactions ?? [];
    console.log('\n' + C.bold(`  Riwayat (${tx.length})`));
    tx.slice(0, 8).forEach((t) => {
      const bad = /fail/i.test(String(t.status));
      console.log(`   ${pad(t.datetime ?? '', 19)} ${pad(t.productname || '-', 18)} ${pad(t.price ?? '', 8)} ${pad(t.paymentmethod ?? '', 7)} ${bad ? C.red(t.status) : C.green(t.status)}`);
    });
  };

  /* ------------------------------------------------------ onboarding */

  const loginFlow = async () => {
    console.log('\n  ' + C.bold('Masuk ke akun Tri'));
    const number = (await ask('  Nomor Tri (mis. 089612345678): ')).trim();
    if (!number) { console.log(C.red('  Nomor kosong.')); return null; }
    const client = new BimaClient({ msisdn: number });
    console.log('  ' + C.dim('Meminta OTP…'));
    const { transid } = await client.requestOtp();
    console.log(C.green('  ✓ OTP dikirim ke ') + localMsisdn(client.msisdn));
    const otp = (await ask('  Kode OTP: ')).trim();
    if (!otp) return null;
    await client.submitOtp(otp, transid);
    saveSession(client.session());
    console.log(C.green('  ✓ Login berhasil, sesi disimpan.'));
    return BimaClient.fromSession(client.session());
  };

  /* ------------------------------------------------------------ utama */

  banner();

  const bimaMenu = async () => {
  let client = null;
  const saved = loadSession();
  if (saved?.tokenId) {
    client = BimaClient.fromSession(saved);
    console.log('\n  ' + C.green(OK) + ' Sesi aktif: ' + C.bold(localMsisdn(saved.msisdn)));
    try {
      const d = (await client.dashboard()).data;
      console.log(C.dim(`    pulsa ${rupiah(balanceOf(d))} · ${activePackagesOf(d).length} paket aktif`));
    } catch {
      console.log(C.yellow('    Sesi tidak valid, login ulang diperlukan.'));
      client = null;
    }
  }
  if (!client) {
    try { client = await loginFlow(); } catch (e) { console.error(C.red('  ✖ ' + (e.message || e))); }
    if (!client) { console.log(C.dim('  Kembali ke pilihan modul.')); return; }
  }

  try {
  for (;;) {
    console.log('\n' + C.bold(ctx.PLAIN ? '  -- Menu --' : '  ── Menu ──'));
    console.log('   1. Ringkasan akun (pulsa, kuota, paket)');
    console.log('   2. Katalog paket');
    console.log('   3. Beli paket (QRIS)');
    console.log('   4. Tagihan QRIS pending');
    console.log('   5. Paket darurat (SOS)');
    console.log('   6. BonsTri & reward');
    console.log('   7. Notifikasi');
    console.log('   8. Riwayat transaksi');
    console.log('   9. Ganti nomor / login ulang');
    console.log('  10. Promo personal (diskon)');
    console.log('  11. Tentang NYX (author, sumber)');
    console.log('   0. Keluar');

    const pick = (await ask('\n  Pilih: ')).trim();
    try {
      switch (pick) {
        case '1': await showStatus(client); await pause(); break;
        case '2': await listPackages(client, false); await pause(); break;
        case '3': await listPackages(client, true); await pause(); break;
        case '4': await showQris(client); await pause(); break;
        case '5': await listDarurat(client, true); await pause(); break;
        case '6': await showPoin(client); await pause(); break;
        case '7': await showNotif(client); await pause(); break;
        case '8': await showRiwayat(client); await pause(); break;
        case '9': { const c2 = await loginFlow(); if (c2) client = c2; break; }
        case '11': {
          const B = ctx.BRAND;
          console.log('\n' + C.bold(`  ${B.name} v${B.version} · ${B.tagline}`));
          console.log(`  Author   : ${B.author}`);
          console.log(`  GitHub   : ${B.github || '—'}`);
          console.log(`  WhatsApp : ${B.waChannel || '— belum diisi'}`);
          console.log(`  Telegram : ${B.telegram || '—'}  (channel)`);
          if (B.telegramPersonal) console.log(`  Kontak   : ${B.telegramPersonal}`);
          console.log('\n  ' + C.bold('Sumber & referensi'));
          for (const [n, u] of B.refs) console.log(`   • ${n}\n     ${C.dim(u)}`);
          await pause();
          break;
        }
        case '10': {
          const list = await client.promotions();
          if (!list.length) { console.log('\n  Tidak ada penawaran personal.'); break; }
          console.log('\n' + C.bold(`  Penawaran khusus ${localMsisdn(client.msisdn)} (${list.length})`));
          list.forEach((x, i) => console.log(`  ${String(i + 1).padStart(2)}. ${pad(x.name, 28)} ${pad(rupiah(x.price), 11)} ${pad(x.validity ?? '', 9)} ${C.dim(x.pvrCode)}`));
          const n = Number((await ask('\n  Beli nomor (0 = batal): ')).trim());
          if (n >= 1 && n <= list.length) {
            const x = list[n - 1];
            const yes = (await ask(`  Beli ${C.bold(x.name)} ${rupiah(x.price)} lewat QRIS? (y/N): `)).trim().toLowerCase();
            if (yes === 'y') {
              const order = await client.buyQris({ pvrCode: x.pvrCode, keyword: x.keyword, packageName: x.name, price: x.price, validity: String(x.validity ?? '1').match(/\d+/)?.[0] ?? '1', channel: 'QRIS' });
              console.log(C.green(`\n  ✓ Tagihan dibuat (${order.expiryMinutes} menit)`) + C.dim('  ' + order.transid));
              console.log('  ' + C.cyan(order.imageUrl));
            } else console.log(C.dim('  Dibatalkan.'));
          }
          await pause();
          break;
        }
        case '0': case 'q': case 'exit':
          console.log(C.dim('  Kembali ke pilihan modul.'));
          rl.close();
          return;
        default: console.log(C.dim('  Pilihan tidak dikenal.'));
      }
    } catch (e) {
      if (e instanceof Exit) { console.log(C.dim('  Kembali ke pilihan modul.')); return; }
      console.error(C.red('\n  ✖ ' + (e.message || String(e))) + (e.code ? C.dim(` [${e.code}]`) : ''));
    }
  }

  } catch (e) {
    if (e instanceof Exit) throw e;
    throw e;
  }
  };

  /* ------------------------------------------------------ menu tsel */

  const tselMenu = async () => {
    const T = ctx.tsel;
    if (!T) { console.log(C.yellow('  Modul tsel tidak tersedia.')); return; }

    if (!T.hasSession()) {
      console.log('\n  ' + C.bold('Masuk ke akun Telkomsel'));
      const nomor = (await ask('  Nomor Telkomsel (mis. 081225126143): ')).trim();
      if (!nomor) return;
      try {
        await T.login(nomor);
        const otp = (await ask('  Kode OTP: ')).trim();
        if (!otp) return;
        await T.verify(otp);
      } catch (e) { console.log(C.red('  ✖ ' + (e.message || e))); return; }
    }

    for (;;) {
      console.log('\n' + C.bold(ctx.PLAIN ? '  -- Menu tsel --' : '  ── Menu tsel ──'));
      console.log('   1. Ringkasan akun (pulsa, masa aktif, poin, kuota)');
      console.log('   2. Daftar paket');
      console.log('   3. Beli paket (QRIS)');
      console.log('   4. Info pelanggan (tier, ARPU)');
      console.log('   5. Profil kartu (brand, masa aktif)');
      console.log('   6. Telkomsel Poin & mutasi');
      console.log('   7. Katalog reward (tukar poin)');
      console.log('   8. Voucher fisik');
      console.log('   9. Voucher game');
      console.log('  10. Riwayat transaksi');
      console.log('  11. Login ulang / ganti nomor');
      console.log('   0. Kembali ke pilihan modul');

      const pick = (await ask('\n  Pilih: ')).trim();
      try {
        if (pick === '1') { await T.status(); await pause(); }
        else if (pick === '2') { await T.paket(); await pause(); }
        else if (pick === '3') {
          await T.paket();
          const id = (await ask('\n  ID paket (kosong = batal): ')).trim();
          if (!id) { console.log(C.dim('  Dibatalkan.')); continue; }
          const yes = (await ask('  Buat tagihan QRIS? (y/N): ')).trim().toLowerCase();
          if (yes === 'y') await T.beli(id, 'qris'); else console.log(C.dim('  Dibatalkan.'));
          await pause();
        }
        else if (pick === '4') { await T.info(); await pause(); }
        else if (pick === '5') { await T.profil(); await pause(); }
        else if (pick === '6') { await T.poin(); await pause(); }
        else if (pick === '7') { await T.reward(1, ''); await pause(); }
        else if (pick === '8') { await T.voucher(); await pause(); }
        else if (pick === '9') { await T.game(); await pause(); }
        else if (pick === '10') { await T.riwayat(); await pause(); }
        else if (pick === '11') { T.logout(); console.log(C.dim('  Sesi dihapus. Login lagi lewat menu ini.')); return; }
        else if (pick === '0' || pick === '') return;
        else console.log(C.dim('  Pilihan tidak dikenal.'));
      } catch (e) {
        if (e instanceof Exit) throw e;
        console.error(C.red('\n  ✖ ' + (e.message || String(e))) + (e.code ? C.dim(' [' + e.code + ']') : ''));
      }
    }
  };

  /* --------------------------------------------------- pilih modul */

  const aboutBlock = () => {
    const B = ctx.BRAND;
    console.log('\n' + C.bold('  ' + B.name + ' v' + B.version + ' · ' + B.tagline));
    console.log('  Author   : ' + B.author);
    console.log('  GitHub   : ' + (B.github || '—'));
    console.log('  WhatsApp : ' + (B.waChannel || '—'));
    console.log('  Telegram : ' + (B.telegram || '—') + '  (channel)');
    if (B.telegramPersonal) console.log('  Kontak   : ' + B.telegramPersonal);
    console.log('\n  ' + C.bold('Sumber & referensi'));
    for (const [n, u] of B.refs) console.log('   • ' + n + '\n     ' + C.dim(u));
  };

  try {
    for (;;) {
      console.log('\n' + C.bold(ctx.PLAIN ? '  -- Pilih modul --' : '  ── Pilih modul ──'));
      console.log('   1. bima  — Tri / IOH (Bima+)');
      if (ctx.tsel) console.log('   2. tsel  — Telkomsel (MyTelkomsel)');
      console.log('   3. Tentang NYX (author, sumber)');
      console.log('   0. Keluar');
      const pick = (await ask('\n  Pilih: ')).trim();
      if (pick === '0' || pick === 'q' || pick === 'exit') break;
      if (pick === '1') await bimaMenu();
      else if (pick === '2' && ctx.tsel) await tselMenu();
      else if (pick === '3') { aboutBlock(); await pause(); }
      else console.log(C.dim('  Pilihan tidak dikenal.'));
    }
  } catch (e) {
    if (!(e instanceof Exit)) throw e;
  }
  console.log('\n  ' + C.dim('Sampai jumpa.') + '\n');
  rl.close();
}
