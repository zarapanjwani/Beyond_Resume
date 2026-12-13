/** Colors come from CSS variables (src/styles/tokens.css) so Light, Dark and System themes share one set of classes. */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'), surface: v('surface'), 'surface-2': v('surface-2'), border: v('border'), rule: v('rule'),
        fg: v('fg'), muted: v('muted'), primary: v('primary'), 'primary-fg': v('primary-fg'), 'primary-soft': v('primary-soft'),
        gilt: v('gilt'), 'gilt-ink': v('gilt-ink'), 'gilt-soft': v('gilt-soft'), oxblood: v('oxblood'), 'oxblood-soft': v('oxblood-soft'),
        success: v('success'), 'success-soft': v('success-soft'), 'success-fg': v('success-fg'),
        warning: v('warning'), 'warning-soft': v('warning-soft'), 'warning-fg': v('warning-fg'),
        danger: v('danger'), 'danger-soft': v('danger-soft'), 'danger-fg': v('danger-fg'),
        'brand-navy': '#0E1C38', 'brand-green': '#1B6B45', ring: v('ring'), scrim: v('scrim'), sidebar: v('sidebar'), 'sidebar-fg': v('sidebar-fg'), 'sidebar-muted': v('sidebar-muted'),
      },
      fontFamily: {
        sans: ['Public Sans Variable', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Libre Caslon Display', 'Libre Caslon Text', 'Georgia', 'serif'],
        serif: ['Libre Caslon Text', 'Georgia', 'serif'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
      },
      borderRadius: { lg: '0.5rem', xl: '0.75rem', '2xl': '0.875rem', '3xl': '1.25rem' },
      boxShadow: {
        card: '0 1px 0 rgb(var(--shadow) / 0.05), 0 2px 6px -1px rgb(var(--shadow) / 0.09)',
        lift: '0 2px 4px rgb(var(--shadow) / 0.06), 0 16px 32px -10px rgb(var(--shadow) / 0.22)',
        pop: '0 18px 48px -12px rgb(var(--shadow) / 0.28), 0 2px 6px rgb(var(--shadow) / 0.08)',
        inset: 'inset 0 0 0 1px rgb(var(--gilt) / 0.45)',
      },
      transitionTimingFunction: { ledger: 'cubic-bezier(.22,.8,.24,1)' },
      keyframes: {
        'fade-in': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'pulse-ring': { '0%,100%': { transform: 'scale(1)', opacity: '0.5' }, '50%': { transform: 'scale(1.15)', opacity: '0.15' } },
        caret: { '0%,49%': { opacity: '1' }, '50%,100%': { opacity: '0' } },
        bell: { '0%,60%,100%': { transform: 'rotate(0)' }, '10%,30%': { transform: 'rotate(12deg)' }, '20%,40%': { transform: 'rotate(-10deg)' } },
      },
      animation: { 'fade-in': 'fade-in .32s cubic-bezier(.22,.8,.24,1) both', 'pulse-ring': 'pulse-ring 1.6s ease-in-out infinite', caret: 'caret 1s steps(1) infinite' },
    },
  },
  plugins: [],
};
