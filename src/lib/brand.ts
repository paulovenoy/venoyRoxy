import { fileURLToPath } from 'node:url';

export const roxyBlue = '#148AFF';
export const roxyBanner = {
  path: fileURLToPath(new URL('../../public/roxy-banner.png', import.meta.url)),
  name: 'roxy-banner.png',
  alt: 'Olá, eu sou o Roxy, o assistente da Venoy.',
};
export const venoyLogo = {
  path: fileURLToPath(new URL('../../public/venoy-logo.png', import.meta.url)),
  name: 'venoy-logo.png',
};
