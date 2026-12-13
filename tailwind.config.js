/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: ["./app/**/*.{js,jsx,mdx}", "./components/**/*.{js,jsx,mdx}"],
  corePlugins: { preflight: false },
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-jakarta)', '"Plus Jakarta Sans"', '"Segoe UI"', 'Arial', 'sans-serif'],
        display: ['var(--font-sora)', '"Sora"', '"Segoe UI"', 'Arial', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', '"JetBrains Mono"', 'ui-monospace', 'Menlo', 'monospace'],
      },
      colors: {
        paper: '#0B0B09',
        ink: '#ECE4D4',
        now: '#D6FF3F',
        vermilion: '#F04A2B',
        border: 'hsl(var(--sd-border) / <alpha-value>)',
        input: 'hsl(var(--sd-input) / <alpha-value>)',
        ring: 'hsl(var(--sd-ring) / <alpha-value>)',
        background: 'hsl(var(--sd-background) / <alpha-value>)',
        foreground: 'hsl(var(--sd-foreground) / <alpha-value>)',
        primary: {
          DEFAULT: 'hsl(var(--sd-primary) / <alpha-value>)',
          foreground: 'hsl(var(--sd-primary-foreground) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'hsl(var(--sd-secondary) / <alpha-value>)',
          foreground: 'hsl(var(--sd-secondary-foreground) / <alpha-value>)',
        },
        destructive: {
          DEFAULT: 'hsl(var(--sd-destructive) / <alpha-value>)',
          foreground: 'hsl(var(--sd-destructive-foreground) / <alpha-value>)',
        },
        muted: {
          DEFAULT: 'hsl(var(--sd-muted) / <alpha-value>)',
          foreground: 'hsl(var(--sd-muted-foreground) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'hsl(var(--sd-accent) / <alpha-value>)',
          foreground: 'hsl(var(--sd-accent-foreground) / <alpha-value>)',
        },
        popover: {
          DEFAULT: 'hsl(var(--sd-popover) / <alpha-value>)',
          foreground: 'hsl(var(--sd-popover-foreground) / <alpha-value>)',
        },
        card: {
          DEFAULT: 'hsl(var(--sd-card) / <alpha-value>)',
          foreground: 'hsl(var(--sd-card-foreground) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'hsl(var(--sd-success) / <alpha-value>)',
          foreground: 'hsl(var(--sd-success-foreground) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'hsl(var(--sd-warning) / <alpha-value>)',
          foreground: 'hsl(var(--sd-warning-foreground) / <alpha-value>)',
        },
      },
      borderRadius: {
        // Escala própria: não sobrescreve o `--radius` legado (22px) usado por .card/.col.
        sm: 'var(--sd-radius-sm)',
        DEFAULT: 'var(--sd-radius-sm)',
        md: 'var(--sd-radius-md)',
        lg: 'var(--sd-radius-md)',
        xl: 'var(--sd-radius-lg)',
        '2xl': 'var(--sd-radius-lg)',
      },
      keyframes: {
        'sd-pulse-soft': { '0%,100%': { opacity: '1' }, '50%': { opacity: '.45' } },
      },
      animation: {
        'sd-pulse-soft': 'sd-pulse-soft 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
}
