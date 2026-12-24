/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      // The library and editor share the studio's paper and ink. See globals.css.
      colors: {
        background: { DEFAULT: '#f3f3ef' },
        surface: { DEFAULT: '#ffffff', hover: '#f1f1ec', active: '#e8e8e1' },
        border: { DEFAULT: '#dddcd6', subtle: '#e7e6e0', accent: '#a9a9a3' },
        text: { DEFAULT: '#111113', muted: '#595a5f', subtle: '#717277' },
        primary: { DEFAULT: '#111113', hover: '#2e2e33', muted: '#11111312' },
        success: { DEFAULT: '#3d6600' },
        warning: { DEFAULT: '#8f5600' },
        error: { DEFAULT: '#d5281c' },
      },
      fontFamily: {
        sans: ['var(--geist)', 'var(--plex-arabic)', 'system-ui', 'sans-serif'],
        mono: ['var(--geist-mono)', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
