import { fileURLToPath } from 'node:url';

export const roxyEmbedColor = '#242429';
export const roxyBanner = {
  path: fileURLToPath(new URL('../../public/roxy-banner-wide.png', import.meta.url)),
  name: 'roxy-banner-wide.png',
  alt: 'Olá, eu sou o Roxy, o assistente da Venoy.',
};
export const venoyLogo = {
  path: fileURLToPath(new URL('../../public/venoy-logo.png', import.meta.url)),
  name: 'venoy-logo.png',
};
export const venoyWordmarkWhite = {
  path: fileURLToPath(new URL('../../public/venoy-wordmark-white.png', import.meta.url)),
  name: 'venoy-wordmark-white.png',
};
