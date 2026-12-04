import './globals.css'
import './system.css'
import './ops-ui.css'
import { Plus_Jakarta_Sans } from 'next/font/google'

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--jakarta',
  display: 'swap',
  fallback: ['Arial', 'sans-serif'],
})

export const metadata = { title: 'Crouton Alpha · Dark Channels SaaS', description: 'Gerencie, produza e escale canais dark.' }

export default function RootLayout({ children }){
  return (
    <html lang="pt-BR" className={jakarta.variable}>
      <body className={jakarta.className}>{children}</body>
    </html>
  )
}
