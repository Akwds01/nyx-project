// Identitas & kredit NYX PROJECT. Isi link di sini — otomatis muncul di
// `nyx about`, banner, dan README. Bisa juga lewat env: NYX_AUTHOR, NYX_GITHUB,
// NYX_WA, NYX_TG, NYX_TG_PERSONAL.
export const BRAND = {
  name: 'NYX PROJECT',
  tagline: 'terminal toolkit',
  version: '1.0.0',
  author: process.env.NYX_AUTHOR || 'Akwila Dimas',
  github: process.env.NYX_GITHUB || 'https://github.com/Akwds01',
  waChannel: process.env.NYX_WA || 'https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y',
  telegram: process.env.NYX_TG || 'https://t.me/nyx_projectss',            // channel NYX
  telegramPersonal: process.env.NYX_TG_PERSONAL || 'https://t.me/NYX_PROJECTS', // kontak/akun
  refs: [
    ['vermaysha/bima-plus', 'https://github.com/vermaysha/bima-plus'],
    ['0xtbug/telbot', 'https://github.com/0xtbug/telbot'],
    ['Najihh/EnQuota', 'https://github.com/Najihh/EnQuota'],
    ['gist myIM3 (ayashiiiyo)', 'https://gist.github.com/ayashiiiyo/e2561dddd66e1259a17b3eac28c47b55'],
  ],
};

/** Baris kredit ringkas untuk banner/help. */
export const creditLine = () => {
  const bits = [`by ${BRAND.author}`];
  if (BRAND.github) bits.push(BRAND.github.replace(/^https?:\/\//, ''));
  if (BRAND.telegram) bits.push('t.me/nyx_projectss');
  return bits.join(' · ');
};
