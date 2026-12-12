import './globals.css'
import './system.css'
import './ops-ui.css'
import './design-system.css'

export const metadata = { title: 'Crouton Alpha · Dark Channels SaaS', description: 'Manage, produce and scale dark channels.' }

export default function RootLayout({ children }){
  return (
    <html lang="en">
      <body style={{fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'}}>{children}</body>
    </html>
  )
}
