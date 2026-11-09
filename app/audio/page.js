'use client'
import { useEffect, useRef, useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'

const providers = ['ElevenLabs','MiniMax','Play.ht']
const voices = {
  ElevenLabs:['Rachel','Adam','Antoni','Elli','Josh','Aria','Nova'],
  MiniMax:['Aria','Jony','Nova','Aria · F','Jony · M','Nova · F'],
  'Play.ht':['Aria','Jony','Nova'],
}
const tones = ['Sombras','Sussurro','Tenso','Neutro']

export default function Audio(){
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [titulo, setTitulo] = useState('')
  const [canal, setCanal] = useState('')
  const [roteiro, setRoteiro] = useState('')
  const [provider, setProvider] = useState('ElevenLabs')
  const [voz, setVoz] = useState(voices.ElevenLabs[0])
  const [velocidade, setVelocidade] = useState(1)
  const [tomSelecionado, setTomSelecionado] = useState('Sombras')
  const [gerando, setGerando] = useState(false)
  const [ultimo, setUltimo] = useState(null)
  const [hist, setHist] = useState([])
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const timer = useRef(null)

  useEffect(()=>()=>clearInterval(timer.current), [])

  const clean = ()=>{ setTitulo(''); setCanal(''); setRoteiro(''); setUltimo(null); setPos(0); setPlaying(false) }
  const gerar = ()=>{
    if(!titulo.trim() || !roteiro.trim()) return notify('Campos obrigatórios','Informe o título e o roteiro.','warn')
    if(!canal.trim()) return notify('Canal obrigatório','Informe o canal para vincular o áudio.','warn')
    setGerando(true)
    setTimeout(()=>{
      const dur = `${3+Math.floor(Math.random()*3)}:${String(Math.floor(Math.random()*60)).padStart(2,'0')}`
      const item = { id: Date.now(), titulo, canal, prov:provider, voz, dur, state:'Concluído', time:new Date().toTimeString().slice(0,5) }
      setHist(h=>[item,...h]); setUltimo(item); setGerando(false); setPos(0)
      notify('Áudio gerado', `${titulo} — gerado localmente.`)
    }, 1800)
  }
  const play = ()=>{
    if(!ultimo) { notify('Nenhum áudio','Gere um áudio para reproduzir.','warn'); return }
    setPlaying(p=>{
      const next=!p
      clearInterval(timer.current)
      if(next){ timer.current=setInterval(()=>setPos(x=>{ if(x>=48){ clearInterval(timer.current); setPlaying(false); return 48 } return x+1 }),100) }
      return next
    })
  }

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="page-head">
        <div><h1>Voiceover Studio</h1><p className="sub">Geração profissional de narração sintetizada localmente — sem integrações externas.</p></div>
      </div>

      <section className="card" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ display:'grid', gridTemplateColumns:'300px 1fr' }}>
          <aside style={{ borderRight:'1px solid var(--line)', padding:20 }}>
            <div className="field"><label>Título</label><input className="input" value={titulo} onChange={e=>setTitulo(e.target.value)} placeholder="O Último Trem da Meia-Noite" /></div>
            <div className="field"><label>Canal</label><input className="input" value={canal} onChange={e=>setCanal(e.target.value)} placeholder="Nome do canal" /></div>
            <div className="field"><label>Provedor</label>
              <div className="sel-row" style={{ flexDirection:'column', alignItems:'stretch' }}>
                {providers.map(p=>(<button type="button" key={p} className={`pill ${provider===p?'on':''}`} onClick={()=>{ setProvider(p); setVoz(voices[p][0]) }}>{p}</button>))}
              </div>
            </div>
            <div className="field"><label>Voz</label>
              <select className="input" value={voz} onChange={e=>setVoz(e.target.value)}>{voices[provider].map(v=><option key={v}>{v}</option>)}</select>
            </div>
            <div className="field"><label>Estabilidade · {velocidade.toFixed(2)}x</label>
              <input type="range" min="0.5" max="2" step="0.05" value={velocidade} onChange={e=>setVelocidade(+e.target.value)} style={{ width:'100%' }} />
              <div style={{ display:'flex', justifyContent:'space-between' }} className="dim"><span>0.5x</span><span>2.0x</span></div>
            </div>
            <div className="field"><label>Tom / Estilo</label>
              <div className="sel-row">{tones.map(t=>(<button type="button" key={t} className={`pill ${tomSelecionado===t?'on':''}`} onClick={()=>setTomSelecionado(t)}>{t}</button>))}</div>
            </div>
            <button className="btn btn-primary" style={{ width:'100%', justifyContent:'center', padding:'12px' }} disabled={gerando} onClick={gerar}>
              {gerando ? 'Sintetizando...' : 'Sintetizar narração'}
            </button>
          </aside>
          <div style={{ padding:20 }}>
            <div className="field"><label>Roteiro</label><textarea className="input" rows="7" value={roteiro} onChange={e=>setRoteiro(e.target.value)} placeholder="Cole o roteiro completo aqui..." /></div>
            <div style={{ display:'flex', alignItems:'center', gap:12, marginTop:12 }}>
              <button className="icon-btn" style={{ width:42, height:42, borderRadius:9 }} onClick={play} aria-label="Reproduzir">{playing?<I.pause />:<I.play />}</button>
              <button className="icon-btn" onClick={clean} aria-label="Limpar roteiro"><I.trash /></button>
              <span className="dim">{pos} / 48 · Waveform preview</span>
              {ultimo && <span style={{ marginLeft:'auto' }} className="badge lime">{ultimo.dur}</span>}
            </div>
            <div className="wave" style={{ marginTop:14 }}>{Array.from({ length:54 }).map((_,i)=>(<i key={i} className={ultimo && Math.round(pos/48*36)>i?'on':''} style={{ height:`${12+((i*13)%34)}px` }} />))}</div>
          </div>
        </div>
      </section>
      <section className="card" style={{ marginTop:16 }}>
        <div className="card-title"><h3>Histórico de gerações</h3><span className="badge">{hist.length}</span></div>
        {hist.length===0 && <div className="empty" style={{ padding:'18px 0' }}><b>No generated audio yet</b>Gere uma narração para começar.</div>}
        {hist.map(h=>(
          <div className="hrow" key={h.id}>
            <div><b style={{ display:'block', fontSize:12.5 }}>{h.titulo}</b><span className="dim">{h.canal} · {h.prov} · {h.voz} · {h.time}</span></div>
            <span style={{ display:'flex', gap:8 }}><span className="dim">{h.dur}</span><span className="badge lime">{h.state}</span></span>
          </div>
        ))}
      </section>
    </Shell>
  )
}
