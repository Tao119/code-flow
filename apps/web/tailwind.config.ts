import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        'editor-bg': '#1e1e1e',
        'panel-bg': '#252526',
        'panel-border': '#3c3c3c',
        'highlight-line': 'rgba(255, 255, 0, 0.1)',
        'highlight-changed': 'rgba(0, 255, 0, 0.15)',
        'accent': '#007acc',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
}

export default config
