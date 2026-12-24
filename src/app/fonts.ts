import localFont from 'next/font/local';

// Next.js would add Arial as a stand-in to every family. Arial has Arabic letters, so Arabic
// text would stop there and never reach the Arabic typefaces.

export const sans = localFont({ src: './fonts/geist.woff2', weight: '100 900', variable: '--geist', display: 'swap', adjustFontFallback: false });
export const mono = localFont({ src: './fonts/geist-mono.woff2', weight: '100 900', variable: '--geist-mono', display: 'swap', adjustFontFallback: false });
/** Arabic headlines. */
export const display = localFont({ src: './fonts/alexandria.woff2', weight: '100 900', variable: '--alexandria', display: 'swap', adjustFontFallback: false, preload: false });
/** Arabic text. */
export const arabic = localFont({
  src: [
    { path: './fonts/plex-arabic-400.woff2', weight: '400' },
    { path: './fonts/plex-arabic-500.woff2', weight: '500' },
    { path: './fonts/plex-arabic-600.woff2', weight: '600' },
  ],
  variable: '--plex-arabic',
  display: 'swap',
  adjustFontFallback: false,
  preload: false,
});
