/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // slate 色阶接入 CSS 变量（借鉴 shadcn/ui 主题模式），
        // 每套皮肤在 index.css 中以 [data-theme='…'] 覆盖变量即可整体换肤
        slate: {
          100: 'rgb(var(--c-slate-100) / <alpha-value>)',
          200: 'rgb(var(--c-slate-200) / <alpha-value>)',
          300: 'rgb(var(--c-slate-300) / <alpha-value>)',
          400: 'rgb(var(--c-slate-400) / <alpha-value>)',
          500: 'rgb(var(--c-slate-500) / <alpha-value>)',
          600: 'rgb(var(--c-slate-600) / <alpha-value>)',
          700: 'rgb(var(--c-slate-700) / <alpha-value>)',
          800: 'rgb(var(--c-slate-800) / <alpha-value>)',
          900: 'rgb(var(--c-slate-900) / <alpha-value>)',
        },
        // Jinger 点睛橙（Logo 上 i 的橙点 #F97316）。键名 tomato 为历史遗留，
        // 全局主按钮/强调文字均引用此色，各主题共享同一品牌橙
        tomato: {
          light: '#fb923c',
          DEFAULT: '#f97316',
          dark: '#ea580c',
        },
        sky: {
          light: '#74b9ff',
          DEFAULT: '#0984e3',
          dark: '#06528c',
        }
      },
      animation: {
        'pulse-slow': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'bounce-slow': 'bounce 2s infinite',
        'spin-slow': 'spin 3s linear infinite',
      }
    },
  },
  plugins: [],
}
