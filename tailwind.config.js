/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      // The library and editor share the fulfillment studio palette.
      colors: {
        background: { DEFAULT: '#0e1017' },
        surface: { DEFAULT: '#15171f', hover: '#1d202a', active: '#28243c' },
        border: { DEFAULT: '#2b2e3c', subtle: '#232632', accent: '#424759' },
        text: { DEFAULT: '#f1f1f8', muted: '#abb1c4', subtle: '#8d94aa' },
        primary: { DEFAULT: '#b4a0ff', hover: '#cebfff', muted: '#b4a0ff20' },
        success: { DEFAULT: '#72dfbb' },
        warning: { DEFAULT: '#efc176' },
        error: { DEFAULT: '#ffa394' },
      },
      fontFamily: {
        sans: ['var(--font-cairo)', 'Cairo', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
};
