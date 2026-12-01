#!/usr/bin/env node
// NYX PROJECT — CLI modul steam
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// License : MIT (2026, Akwila Dimas)
//
// Perintah:
//   cari <kata>            cari aplikasi di toko
//   info <appid>           detail satu aplikasi
//   diskon [--maks N]      yang sedang diskon
//   pantau <appid>         catat harga, opsional --target
//   daftar                 semua yang dipantau
//   hapus <appid>          berhenti memantau
//   berita <appid> [--n N] berita terbaru
//   pemain <appid>         jumlah pemain online sekarang
//   pasar <appid> <item>   harga item Community Market
//   profil <steamid|nama>  profil publik Steam
//   terlaris / baru / segera
//   bantuan                menu ini
//
// Flag umum: --json, --cc=<kode negara>

import { BRAND, creditLine } from './lib/brand.mjs';
import {
  search, appInfo, specials, news, pantau, daftarPantau, hapusPantau,
  pemainSekarang, hargaPasar, profil, daftarToko,
  bacaApiKey, simpanApiKey, profilApi, daftarGame, daftarTeman, capaian,
  fmtMoney, SteamError, NYX_DIR, WATCH_PATH,
} from './lib/steam.mjs';

const argv = process.argv.slice(2);
const flag = (name, def = null) => {
  const i = argv.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (i < 0) return def;
  const a = argv[i];
  if (a.includes('=')) return a.split('=').slice(1).join('=');
  const next = argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
};

const JSON_OUT = argv.includes('--json');
const CC = String(flag('cc', process.env.STEAM_CC || 'id'));

const W = Math.min(process.stdout.isTTY ? (process.stdout.columns || 74) : 74, 82);
const garis = (ch = '─') => ch.repeat(W);
const box = (title, lines) => {
  const out = [garis('─'), ` ${title}`, garis('─'), ...lines, garis('─')];
  return out.join('\n');
};
const rp = (n) => 'Rp' + new Intl.NumberFormat('id-ID').format(Math.round((n ?? 0) / 100));

const help = () => {
  console.log(`
${BRAND.name} · steam ${BRAND.tagline}
${garis('─')}

  cari <kata>              cari aplikasi di toko Steam
  info <appid>             harga, genre, platform, skor
  diskon [--maks 10]       daftar yang sedang diskon
  pantau <appid>           catat harga sekarang
        --target 150000    tandai batas harga (Rupiah penuh)
  daftar                   semua yang dipantau
  hapus <appid>            berhenti memantau
  berita <appid> [--n 5]   kabar terbaru dari game
  pemain <appid>           jumlah pemain online sekarang
  pasar <appid> <item>     harga item Community Market
  profil <steamid|nama>    profil publik Steam
  terlaris / baru / segera daftar dari toko

  --- dengan API key (gratis di steamcommunity.com/dev/apikey) ---
  api <kunci>              simpan API key (mode 600)
  akun <steamid64>         profil resmi + sedang main apa
  game <steamid64>         daftar game + jam main
  teman <steamid64>        daftar teman
  capaian <steamid64> <appid>

  Flag umum: --json  --cc=id|us|sg  (default: id)

  Contoh:
    node cli-steam.mjs cari hades
    node cli-steam.mjs info 1245620
    node cli-steam.mjs diskon --maks 5
    node cli-steam.mjs pantau 1245620 --target 350000

  Riwayat harga: ${WATCH_PATH}
  ${creditLine()}
`);
};

const tulisHasil = (teks) => console.log(teks);

const cmdCari = async (kata) => {
  const r = await search(kata, { cc: CC });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.items.length) return console.log(`Tidak ada hasil untuk "${kata}".`);
  const lines = r.items.slice(0, 12).map((it) => {
    const harga = it.price
      ? (it.price.discount > 0
        ? `${rp(it.price.final)} (${it.price.discount}% dari ${rp(it.price.initial)})`
        : rp(it.price.final))
      : 'gratis / tanpa harga';
    return ` ${String(it.appid).padEnd(8)} ${it.name.slice(0, 38).padEnd(38)} ${harga}`;
  });
  tulisHasil(box(`Hasil untuk "${kata}" — ${r.total} entri (${CC})`, lines));
};

const cmdInfo = async (appid) => {
  const d = await appInfo(appid, { cc: CC });
  if (JSON_OUT) return console.log(JSON.stringify(d, null, 1));
  const harga = d.price
    ? (d.price.discount > 0
      ? `${rp(d.price.final)}  — diskon ${d.price.discount}% dari ${rp(d.price.initial)}`
      : rp(d.price.final))
    : 'gratis';
  const lines = [
    ` ${d.name}`,
    ` appid ${d.appid} · ${d.type}${d.comingSoon ? ' · belum rilis' : ''}`,
    '',
    ` Harga      ${harga}`,
    ` Rilis      ${d.releaseDate || '—'}`,
    ` Pengembang ${d.developers.join(', ') || '—'}`,
    ` Penerbit   ${d.publishers.join(', ') || '—'}`,
    ` Genre      ${d.genres.join(', ') || '—'}`,
    ` Platform   ${[d.platforms.windows && 'Windows', d.platforms.mac && 'macOS', d.platforms.linux && 'Linux'].filter(Boolean).join(' · ') || '—'}`,
    ` Metacritic ${d.metascore ?? '—'}`,
    ` Ulasan     ${d.recommendations ? new Intl.NumberFormat('id-ID').format(d.recommendations) : '—'}`,
  ];
  if (d.dlcCount) lines.push(` DLC        ${d.dlcCount} item`);
  if (d.shortDescription) {
    lines.push('', ...wrap(d.shortDescription, W - 3).map((l) => ' ' + l));
  }
  tulisHasil(box(`Steam · ${d.appid}`, lines));
};

const cmdDiskon = async () => {
  const maks = Number(flag('maks', 10));
  const r = await specials({ cc: CC });
  if (JSON_OUT) return console.log(JSON.stringify(r.slice(0, maks), null, 1));
  if (!r.length) return console.log('Tidak ada diskon saat ini.');
  const lines = r.slice(0, maks).map((it) =>
    ` -${String(it.discount).padStart(2)}%  ${it.name.slice(0, 34).padEnd(34)} ${rp(it.final)}`);
  tulisHasil(box(`Sedang diskon — ${CC.toUpperCase()} (${r.length} item)`, lines));
};

const cmdPantau = async (appid) => {
  const target = flag('target', null);
  const r = await pantau(appid, { target: target ? Number(target) : null, cc: CC });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const harga = r.price ? `${rp(r.price.final)}${r.price.discount ? ` (−${r.price.discount}%)` : ''}` : 'gratis';
  const lines = [
    ` ${r.name}`,
    '',
    ` Harga kini  ${harga}`,
    ` Terendah    ${r.terendah != null ? rp(r.terendah) : '—'} (dari ${r.poin} catatan)`,
  ];
  if (r.target != null) {
    lines.push(` Target      ${r.targetText} → ${r.terpenuhi ? 'TERCAPAI' : 'belum'}`);
  }
  if (r.riwayat.length > 1) {
    lines.push('', ' Riwayat terakhir:');
    for (const h of r.riwayat.slice(-4)) {
      lines.push(`   ${h.at.slice(0, 10)}  ${rp(h.final)}${h.discount ? ` (−${h.discount}%)` : ''}`);
    }
  }
  tulisHasil(box(`Pantau · ${r.appid}`, lines));
  process.exitCode = r.terpenuhi ? 0 : 1;
};

const cmdDaftar = () => {
  const list = daftarPantau();
  if (JSON_OUT) return console.log(JSON.stringify(list, null, 1));
  if (!list.length) return console.log(`Belum ada yang dipantau. Mulai: pantau <appid>`);
  const lines = list.map((e) => {
    const now = e.last?.final != null ? rp(e.last.final) : '—';
    const tgt = e.target != null ? 'Rp' + new Intl.NumberFormat('id-ID').format(e.target) : '—';
    return ` ${String(e.appid).padEnd(8)} ${e.name.slice(0, 30).padEnd(30)} ${now.padEnd(12)} target ${tgt}`;
  });
  tulisHasil(box(`Dipantau — ${list.length} aplikasi`, lines));
};

const cmdHapus = (appid) => {
  const ok = hapusPantau(appid);
  console.log(ok ? `Dihapus dari pantauan: ${appid}` : `Tidak ada di pantauan: ${appid}`);
};

const cmdApi = (kunci) => {
  simpanApiKey(kunci);
  console.log('API key tersimpan di ~/.nyx/steam-apikey (mode 600).');
};

const cmdAkun = async (id) => {
  const r = (await profilApi(id))[0];
  if (!r) return console.log('Profil tidak ditemukan.');
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const lines = [
    ` ${r.nama}  (${r.steamId64})`,
    '',
    ` Dibuat      ${r.dibuat || '—'}`,
    ` Terakhir    ${r.terakhirOnline || '—'}`,
    ` Negara      ${r.negara || '—'}`,
    ` Status      ${r.sedangMain ? `sedang main ${r.sedangMain.nama}` : 'tidak sedang main'}`,
  ];
  tulisHasil(box('Akun Steam', lines));
};

const cmdGame = async (id) => {
  const r = await daftarGame(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const lines = [` ${r.jumlah} game · ${new Intl.NumberFormat('id-ID').format(r.totalJam)} jam total`, ''];
  r.items.slice(0, 15).forEach((g) => lines.push(` ${String(g.jam).padStart(6)} jam  ${g.name.slice(0, 40)}`));
  tulisHasil(box('Koleksi Steam', lines));
};

const cmdTeman = async (id) => {
  const r = await daftarTeman(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const profilTeman = r.length ? await profilApi(r.slice(0, 30)).catch(() => []) : [];
  const lines = [` ${r.length} teman`, ''];
  profilTeman.forEach((t) => lines.push(` ${t.nama.slice(0, 34).padEnd(34)} ${t.sedangMain ? t.sedangMain.nama.slice(0, 24) : ''}`));
  tulisHasil(box('Teman', lines));
};

const cmdCapaian = async (id, appid) => {
  const r = await capaian(id, appid);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const persen = r.total ? Math.round((r.terbuka / r.total) * 100) : 0;
  const lines = [` ${r.terbuka}/${r.total} terbuka (${persen}%)`, ''];
  r.items.filter((a) => a.achieved === 1).slice(0, 10).forEach((a) => lines.push(` ✔ ${a.name || a.apiname}`));
  tulisHasil(box(`Pencapaian · appid ${r.appid}`, lines));
};

const cmdPemain = async (appid) => {
  const r = await pemainSekarang(appid);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  let nama = `appid ${r.appid}`;
  try { nama = (await appInfo(r.appid, { cc: CC })).name; } catch {}
  tulisHasil(box(`Pemain online · ${nama}`,
    [` ${new Intl.NumberFormat('id-ID').format(r.pemain)} orang sedang bermain`, ` dicatat ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`]));
};

const cmdPasar = async (appid, namaItem) => {
  const r = await hargaPasar(appid, namaItem, { currency: Number(flag('cur', 1)) });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const lines = [
    ` ${r.item}`,
    '',
    ` Terendah  ${r.lowest ?? '—'}`,
    ` Median    ${r.median ?? '—'}`,
    ` Terjual   ${r.volume != null ? new Intl.NumberFormat('id-ID').format(r.volume) : '—'} dalam 24 jam`,
  ];
  tulisHasil(box(`Pasar · appid ${r.appid}`, lines));
};

const cmdProfil = async (id) => {
  const r = await profil(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const lines = [
    ` ${r.nama || '—'}  (${r.steamId64 || '—'})`,
    '',
    ` Status    ${r.online || '—'}${r.status ? ' · ' + r.status : ''}`,
    ` Privasi   ${r.privasi || '—'}`,
    ` Level     ${r.level ?? '—'}`,
    ` Terdaftar ${r.terdaftar || '—'}`,
    ` Lokasi    ${r.lokasi || '—'}`,
  ];
  if (r.ringkasan) lines.push('', ...wrap(r.ringkasan, W - 3).map((l) => ' ' + l));
  tulisHasil(box('Profil Steam', lines));
};

const cmdDaftarToko = async (jenis) => {
  const maks = Number(flag('maks', 10));
  const r = await daftarToko(jenis, { cc: CC });
  if (JSON_OUT) return console.log(JSON.stringify(r.slice(0, maks), null, 1));
  const judul = { top_sellers: 'Terlaris', new_releases: 'Rilis baru', coming_soon: 'Segera hadir', specials: 'Diskon' }[jenis];
  if (!r.length) return console.log(`Tidak ada data untuk ${judul.toLowerCase()}.`);
  const lines = r.slice(0, maks).map((it) =>
    ` ${String(it.appid).padEnd(8)} ${it.name.slice(0, 36).padEnd(36)} ${it.hargaText ?? (it.rilis || '—')}`);
  tulisHasil(box(`${judul} — ${CC.toUpperCase()}`, lines));
};

const cmdBerita = async (appid, n) => {
  const r = await news(appid, { count: n });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.items.length) return console.log('Belum ada berita untuk appid ini.');
  const lines = [];
  r.items.forEach((it, i) => {
    lines.push(` ${i + 1}. ${it.title.slice(0, W - 6)}`);
    lines.push(`    ${it.at.slice(0, 10)} · ${it.feed}`);
    if (it.excerpt) lines.push(...wrap(it.excerpt, W - 5).map((l) => '   ' + l));
    lines.push('');
  });
  tulisHasil(box(`Berita · appid ${r.appid}`, lines.slice(0, -1)));
};

function wrap(text, width) {
  const kata = String(text).split(/\s+/);
  const out = [];
  let baris = '';
  for (const k of kata) {
    if ((baris + ' ' + k).trim().length > width) {
      if (baris) out.push(baris.trim());
      baris = k;
    } else baris += ' ' + k;
  }
  if (baris.trim()) out.push(baris.trim());
  return out;
}

const main = async () => {
  const cmd = (argv.find((a) => !a.startsWith('--')) || 'bantuan').toLowerCase();
  const sisa = argv.filter((a) => !a.startsWith('--'));
  const arg1 = sisa[1];
  try {
    if (cmd === 'cari' || cmd === 'search') return await cmdCari(sisa.slice(1).join(' '));
    if (cmd === 'info') return await cmdInfo(arg1);
    if (cmd === 'diskon' || cmd === 'promo') return await cmdDiskon();
    if (cmd === 'pantau') return await cmdPantau(arg1);
    if (cmd === 'daftar') return cmdDaftar();
    if (cmd === 'hapus') return cmdHapus(arg1);
    if (cmd === 'berita' || cmd === 'news') return await cmdBerita(arg1, Number(flag('n', 5)));
    if (cmd === 'pemain' || cmd === 'players') return await cmdPemain(arg1);
    if (cmd === 'pasar' || cmd === 'market') return await cmdPasar(arg1, sisa.slice(2).join(' '));
    if (cmd === 'profil' || cmd === 'profile') return await cmdProfil(arg1);
    if (cmd === 'terlaris') return await cmdDaftarToko('top_sellers');
    if (cmd === 'baru') return await cmdDaftarToko('new_releases');
    if (cmd === 'segera') return await cmdDaftarToko('coming_soon');
    if (cmd === 'api') return cmdApi(arg1);
    if (cmd === 'akun') return await cmdAkun(arg1);
    if (cmd === 'game') return await cmdGame(arg1);
    if (cmd === 'teman') return await cmdTeman(arg1);
    if (cmd === 'capaian') return await cmdCapaian(arg1, sisa[2]);
    if (cmd === 'bantuan' || cmd === 'help' || cmd === 'about') return help();
    // kalau bukan perintah yang dikenal, anggap kata kunci pencarian
    return await cmdCari(sisa.join(' '));
  } catch (err) {
    if (err instanceof SteamError) {
      console.error(`Gagal: ${err.message}`);
      process.exitCode = 2;
    } else {
      console.error(`Gagal: ${err.message}`);
      process.exitCode = 3;
    }
  }
};

main();
