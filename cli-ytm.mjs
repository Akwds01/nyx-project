#!/usr/bin/env node
// NYX PROJECT — CLI modul ytm (YouTube Music)
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// License : MIT (2026, Akwila Dimas)
//
// Perintah:
//   cari <kata>        cari lagu
//   tangga             tangga lagu dan daftar dari halaman charts
//   lagu <videoId>     detail satu lagu
//   lirik <videoId>    lirik lagu
//   artis <nama>       bio, lagu teratas, album
//   album <judul>      daftar lagu dalam album
//   genre [nama]      suasana & genre, atau isi satu genre
//   baru              rilis baru: album, single, video
//   terkait <id>      lagu terkait, playlist, artis serupa
//   mix <id>          radio 50 lagu dari satu lagu
//   saran <kata>      saran pencarian
//   bantuan            menu ini
//
// Flag: --json, --maks N

import { BRAND, creditLine } from './lib/brand.mjs';
import { cari, cariJenis, tangga, lagu, lirik, artis, album, genre, baru, terkait, mix, saran, playlist, jelajah, diskografi, beranda, videoArtis, YtmError } from './lib/ytm.mjs';

const argv = process.argv.slice(2);
const ambilFlag = (nama, bawaan = null) => {
  const i = argv.findIndex((a) => a === `--${nama}` || a.startsWith(`--${nama}=`));
  if (i < 0) return bawaan;
  const a = argv[i];
  if (a.includes('=')) return a.split('=').slice(1).join('=');
  const next = argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
};
const posisi = () => {
  const keluar = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      if (!a.includes('=') && argv[i + 1] && !argv[i + 1].startsWith('--')) i++;
      continue;
    }
    keluar.push(a);
  }
  return keluar;
};

const JSON_OUT = argv.includes('--json');
const MAKS = Number(ambilFlag('maks', 10)) || 10;
const W = Math.min(process.stdout.isTTY ? (process.stdout.columns || 76) : 76, 86);
const garis = (c = '─') => c.repeat(W);
const bingkai = (judul, baris) => [garis('─'), ` ${judul}`, garis('─'), ...baris, garis('─')].join('\n');

const bantuan = () => console.log(`
${BRAND.name} · ytm ${BRAND.tagline}
${garis('─')}

  cari <kata>        cari lagu          --jenis lagu|video|album|artis|playlist
  saran <kata>       saran pencarian
  lagu <videoId>     detail satu lagu
  lirik <videoId>    lirik penuh
  artis <nama>       bio + rak teratas
  diskografi <nama>  semua album & single artis
  video <nama>       semua video musik artis
  album <judul>      tracklist + durasi
  playlist <id|url>  seluruh isi playlist
  genre [nama]       27 suasana & genre, atau isi satu
  jelajah            rilisan baru, genre, trending
  beranda            rak beranda (tanpa login)
  baru               rilis baru album & single
  terkait <videoId>  lagu terkait, playlist, artis serupa
  mix <videoId>      radio 50 lagu
  tangga             tangga lagu (wilayah koneksi)

  --json   keluaran mentah      --maks N   batas hasil (bawaan 10)

  ${creditLine()}
`);

const cmdCari = async (kata) => {
  const jenis = String(ambilFlag('jenis', 'lagu')).toLowerCase();
  const r = jenis && jenis !== 'lagu' ? await cariJenis(kata, jenis, { jumlah: MAKS }) : await cari(kata, { jumlah: MAKS });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log(`Tidak ada hasil untuk "${kata}".`);
  const baris = [];
  r.forEach((x, i) => {
    const kanan = [x.durasi, x.album, x.pemutaran].filter(Boolean).join(' · ');
    baris.push(` ${String(i + 1).padStart(2)}. ${x.judul.slice(0, 44)}`);
    baris.push(`     ${(x.artis || '—').slice(0, 40)}${kanan ? '  ·  ' + kanan : ''}`);
    if (x.videoId) baris.push(`     music.youtube.com/watch?v=${x.videoId}`);
  });
  console.log(bingkai(`Hasil "${kata}" — ${r.length} lagu`, baris));
};

const cmdTangga = async () => {
  const r = await tangga();
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log('Halaman charts tidak mengembalikan daftar.');
  const baris = [];
  for (const rak of r.slice(0, 4)) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 8)) {
      const ket = it.sub || it.artis || '';
      baris.push(`   ${(it.judul || '').slice(0, 38).padEnd(38)} ${ket.slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Tangga lagu — YouTube Music ID', baris.slice(0, -1)));
};

const cmdLirik = async (id) => {
  const r = await lirik(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.judul || r.videoId}`, garis('·')];
  for (const l of r.teks.split('\n')) baris.push(' ' + l.slice(0, W - 2));
  console.log(bingkai('Lirik · YouTube Music', baris));
};

const cmdArtis = async (nama) => {
  const r = await artis(nama);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.nama}`];
  if (r.bio) {
    baris.push('');
    const bio = r.bio.replace(/\s+/g, ' ').trim();
    baris.push(...wrap(bio, W - 3).slice(0, 5).map((l) => ' ' + l));
  }
  for (const rak of r.rak.slice(0, 4)) {
    baris.push('', ` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 5)) {
      const ket = it.sub || it.artis || '';
      baris.push(`   ${String(it.judul || '').slice(0, 34).padEnd(34)} ${String(ket).slice(0, 30)}`);
    }
  }
  console.log(bingkai('Artis · YouTube Music', baris));
};

const cmdAlbum = async (judul) => {
  const r = await album(judul);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.judul}${r.sub ? '  ·  ' + r.sub : ''}`, ''];
  r.lagu.slice(0, 20).forEach((x, i) => {
    const ket = [x.durasi, x.pemutaran].filter(Boolean).join(' · ');
    baris.push(` ${String(i + 1).padStart(2)}. ${String(x.judul).slice(0, 40).padEnd(40)} ${ket}`);
  });
  console.log(bingkai(`Album · ${r.jumlah} lagu`, baris));
};

const wrap = (teks, lebar) => {
  const kata = String(teks).split(/\s+/);
  const hasil = [];
  let baris = '';
  for (const k of kata) {
    if ((baris + ' ' + k).trim().length > lebar) { if (baris) hasil.push(baris.trim()); baris = k; }
    else baris += ' ' + k;
  }
  if (baris.trim()) hasil.push(baris.trim());
  return hasil;
};

const cmdGenre = async (nama) => {
  const r = await genre(nama);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (r.daftar) {
    const baris = [];
    for (let i = 0; i < r.daftar.length; i += 3) {
      baris.push('  ' + r.daftar.slice(i, i + 3).map((x) => x.nama.padEnd(18).slice(0, 18)).join(''));
    }
    return console.log(bingkai(`Suasana & genre — ${r.total} pilihan`, baris));
  }
  const baris = [` ${r.nama}`];
  for (const rak of r.rak.slice(0, 4)) {
    baris.push('', ` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 6)) {
      baris.push(`   ${String(it.judul || '').slice(0, 36).padEnd(36)} ${String(it.sub || it.artis || '').slice(0, 26)}`);
    }
  }
  console.log(bingkai('Genre · YouTube Music', baris));
};

const cmdBaru = async () => {
  const r = await baru();
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [];
  for (const rak of r) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 8)) {
      baris.push(`   ${String(it.judul || '').slice(0, 36).padEnd(36)} ${String(it.sub || it.artis || '').slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Rilis baru', baris.slice(0, -1)));
};

const cmdTerkait = async (id) => {
  const r = await terkait(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [];
  for (const rak of r.slice(0, 4)) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 6)) {
      baris.push(`   ${String(it.judul || '').slice(0, 36).padEnd(36)} ${String(it.sub || it.artis || '').slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Terkait · YouTube Music', baris.slice(0, -1)));
};

const cmdMix = async (id) => {
  const r = await mix(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.jumlah} lagu dalam mix`, ''];
  r.lagu.slice(0, 15).forEach((x, i) => {
    baris.push(` ${String(i + 1).padStart(2)}. ${String(x.judul).slice(0, 38).padEnd(38)} ${String(x.artis || '').slice(0, 22)} ${x.durasi || ''}`);
  });
  console.log(bingkai('Mix radio', baris));
};

const cmdSaran = async (kata) => {
  const r = await saran(kata);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log('Tidak ada saran.');
  console.log(bingkai(`Saran untuk "${kata}"`, r.map((x) => ' ' + x)));
};

const cmdPlaylist = async (masukan) => {
  const r = await playlist(masukan);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.judul || r.browseId}`];
  if (r.sub) baris.push(` ${r.sub}`);
  baris.push(` ${r.jumlah} lagu`, '');
  r.lagu.slice(0, 25).forEach((x, i) => {
    const ket = [x.durasi, x.pemutaran].filter(Boolean).join(' · ');
    baris.push(` ${String(i + 1).padStart(2)}. ${String(x.judul).slice(0, 40).padEnd(40)} ${ket}`);
  });
  if (r.jumlah > 25) baris.push(` … ${r.jumlah - 25} lagu lagi (pakai --json)`);
  console.log(bingkai('Playlist · YouTube Music', baris));
};

const cmdJelajah = async () => {
  const r = await jelajah();
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [];
  for (const rak of r) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 7)) {
      baris.push(`   ${String(it.judul || '').slice(0, 36).padEnd(36)} ${String(it.sub || it.artis || '').slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Jelajah · YouTube Music', baris.slice(0, -1)));
};

const cmdDiskografi = async (nama) => {
  const r = await diskografi(nama, { maks: MAKS > 10 ? MAKS : 30 });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.artis}  ·  ${r.total} rilis`, ''];
  for (const x of r.rilis) {
    baris.push(` ${String(x.jenis || '').padEnd(8)} ${String(x.tahun || '').padEnd(6)} ${String(x.judul).slice(0, 44)}`);
  }
  if (r.total > r.rilis.length) baris.push(` … ${r.total - r.rilis.length} lagi (pakai --maks)`);
  console.log(bingkai('Diskografi', baris));
};

const cmdBeranda = async () => {
  const r = await beranda();
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log('Beranda kosong tanpa sesi.');
  const baris = [];
  for (const rak of r) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 7)) {
      baris.push(`   ${String(it.judul || '').slice(0, 36).padEnd(36)} ${String(it.sub || it.artis || '').slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Beranda · YouTube Music', baris.slice(0, -1)));
};

const cmdVideo = async (nama) => {
  const r = await videoArtis(nama, { maks: Math.max(MAKS, 20) });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [` ${r.artis}  ·  ${r.total} video`, ''];
  r.video.slice(0, 20).forEach((x, i) => {
    baris.push(` ${String(i + 1).padStart(2)}. ${String(x.judul).slice(0, 40).padEnd(40)} ${String(x.durasi || '').slice(0, 8)}`);
  });
  if (r.total > 20) baris.push(` … ${r.total - 20} lagi (pakai --maks)`);
  console.log(bingkai('Video musik', baris));
};

const cmdLagu = async (id) => {
  const r = await lagu(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [
    ` ${r.judul || '(tanpa judul)'}`,
    '',
    ` Artis   ${r.artis || '—'}`,
    ` Durasi  ${r.durasi || '—'}`,
    ` Tautan  ${r.url}`,
  ];
  if (r.album) baris.push('', ...String(r.album).split('\n').slice(0, 3).map((l) => ' ' + l.slice(0, W - 3)));
  console.log(bingkai('YouTube Music', baris));
};

const main = async () => {
  const cmd = (argv.find((a) => !a.startsWith('--')) || 'bantuan').toLowerCase();
  const sisa = posisi();
  try {
    if (cmd === 'cari' || cmd === 'search') return await cmdCari(sisa.slice(1).join(' '));
    if (cmd === 'tangga' || cmd === 'charts') return await cmdTangga();
    if (cmd === 'lagu' || cmd === 'song') return await cmdLagu(sisa[1]);
    if (cmd === 'lirik' || cmd === 'lyrics') return await cmdLirik(sisa[1]);
    if (cmd === 'artis' || cmd === 'artist') return await cmdArtis(sisa.slice(1).join(' '));
    if (cmd === 'album') return await cmdAlbum(sisa.slice(1).join(' '));
    if (cmd === 'genre') return await cmdGenre(sisa.slice(1).join(' ') || null);
    if (cmd === 'baru' || cmd === 'new') return await cmdBaru();
    if (cmd === 'terkait' || cmd === 'related') return await cmdTerkait(sisa[1]);
    if (cmd === 'mix' || cmd === 'radio') return await cmdMix(sisa[1]);
    if (cmd === 'saran' || cmd === 'suggest') return await cmdSaran(sisa.slice(1).join(' '));
    if (cmd === 'playlist' || cmd === 'pl') return await cmdPlaylist(sisa[1]);
    if (cmd === 'jelajah' || cmd === 'explore') return await cmdJelajah();
    if (cmd === 'diskografi' || cmd === 'discography') return await cmdDiskografi(sisa.slice(1).join(' '));
    if (cmd === 'video') return await cmdVideo(sisa.slice(1).join(' '));
    if (cmd === 'beranda' || cmd === 'home') return await cmdBeranda();
    if (cmd === 'bantuan' || cmd === 'help') return bantuan();
    return await cmdCari(sisa.join(' '));
  } catch (err) {
    console.error(`Gagal: ${err.message}`);
    process.exitCode = err instanceof YtmError ? 2 : 3;
  }
};

main();
