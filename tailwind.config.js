/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'] },
      colors: {
        // Superficies y texto: variables CSS para que el modo oscuro no requiera clases dark: en cada elemento.
        bg: 'rgb(var(--bg) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        fg: 'rgb(var(--fg) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        nav: 'rgb(var(--nav) / <alpha-value>)',
        brand: {
          50: '#ecfdf5', 100: '#d1fae5', 200: '#a7f3d0', 300: '#6ee7b7', 400: '#34d399',
          500: '#10b981', 600: '#059669', 700: '#047857', 800: '#065f46', 900: '#064e3b',
        },
      },
      boxShadow: { soft: '0 1px 2px rgb(15 34 55 / 0.05), 0 2px 8px rgb(15 34 55 / 0.05)' },
      borderRadius: { xl: '0.75rem' },
    },
  },
  plugins: [],
};
