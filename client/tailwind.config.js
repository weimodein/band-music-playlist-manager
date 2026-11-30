/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        panel: 'var(--panel)',
        raised: 'var(--raised)',
        active: 'var(--active)',
        border: 'var(--border)',
        text: 'var(--text)',
        muted: 'var(--muted)',
        accent: 'var(--accent)',
        'accent-text': 'var(--accent-text)',
        // used by mockup A beyond the main table
        dim: 'var(--dim)',
        soft: 'var(--soft)',
        art: 'var(--art)',
        avatar: 'var(--avatar)',
        'node-current': 'var(--node-current)',
        invert: 'var(--invert)',
        'on-accent': 'var(--on-accent)',
        danger: 'var(--danger)',
        'on-danger': 'var(--on-danger)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        ctl: '10px', // buttons, inputs, rows
        card: '14px', // panels
      },
    },
  },
  plugins: [],
};
