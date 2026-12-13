import localFont from 'next/font/local'
import './globals.css'
import './system.css'
import './ops-ui.css'
import './design-system.css'
import './content-os.css'
import './studio-os.css'
import { MotionFX } from '@/components/MotionFX'

/* Tipografia do produto, self-hosted para o build não depender de CDN.
   UI = Plus Jakarta Sans (leitura confortável em telas densas),
   display = Sora (títulos com personalidade), mono = JetBrains Mono. */
const plusJakarta = localFont({
  src: './fonts/plus-jakarta-sans.woff2',
  weight: '400 800',
  style: 'normal',
  variable: '--font-jakarta',
  display: 'swap',
  fallback: ['Segoe UI', 'Arial', 'Helvetica', 'sans-serif'],
})

const sora = localFont({
  src: './fonts/sora.woff2',
  weight: '400 800',
  style: 'normal',
  variable: '--font-sora',
  display: 'swap',
  fallback: ['Segoe UI', 'Arial', 'Helvetica', 'sans-serif'],
})

const jetbrainsMono = localFont({
  src: './fonts/jetbrains-mono.woff2',
  weight: '400 600',
  style: 'normal',
  variable: '--font-jetbrains-mono',
  display: 'swap',
  fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
})

export const metadata = {
  title: 'Staghorn · Operações de conteúdo',
  description: 'Gerencie, produza e publique nos seus canais.',
}

/* Aplica o tema antes do primeiro paint. Sem isso, a página nasce no tema
   padrão e "pisca" ao hidratar. */
const themeBootstrap = `(function(){try{var allowed=['copper','slate','noir','papel'];var saved=null;try{saved=localStorage.getItem('staghorn-theme')}catch(e){}if(!saved||allowed.indexOf(saved)<0){saved='copper'}document.documentElement.setAttribute('data-theme',saved)}catch(e){document.documentElement.setAttribute('data-theme','copper')}})()`

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${plusJakarta.variable} ${sora.variable} ${jetbrainsMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body>
        <MotionFX />
        {children}
      </body>
    </html>
  )
}
