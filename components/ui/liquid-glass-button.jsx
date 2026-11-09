'use client'
import Link from 'next/link'

/* Liquid Glass Button adaptado do material fornecido para JavaScript.
   Versão simplificada Full Black Premium: vidro preto + reflexo prata,
   sem gradientes coloridos e sem filtro SVG complexo. */
export default function LiquidGlassButton({ href, children, className = '' }){
  return (
    <Link href={href} className={`liquid-glass-btn ${className}`}>
      <span className="liquid-glass-btn-inner">{children}</span>
    </Link>
  )
}
