import React,{lazy,Suspense,useCallback,useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {io} from 'socket.io-client'
import { ArrowDownRight, ArrowLeft, ArrowRight, AudioLines, Check, ChevronRight, CircleHelp, Clock3, Copy, DoorOpen, Footprints, Gamepad2, Hash, House, Link2, LockKeyhole, MapPin, Play, Plus, Radio, ScanLine, Settings2, Shirt, Sparkles, Trophy, UsersRound, X } from 'lucide-react'
import { houses,spots,pique,neutralZone,nearbyCover } from '../shared/map.mjs'
import { defaults,type Outfit,type Position,type Profile,type Room,type Rules,type Settings } from '../shared/protocol'
import {enableSound,sound} from './sound'
import './style.css'

const AnimationLab=lazy(()=>import('./AnimationLab'))
const Vista=lazy(()=>import('./scene').then(m=>({default:m.Vista})))
const DrawLineup=lazy(()=>import('./scene').then(m=>({default:m.DrawLineup})))
const PlayScene=lazy(()=>import('./scene').then(m=>({default:m.PlayScene})))
const TouchControls=lazy(()=>import('./scene').then(m=>({default:m.TouchControls})))
const Wardrobe=lazy(()=>import('./scene').then(m=>({default:m.Wardrobe})))
const socket=io({autoConnect:false})
type RoundEvent={kind:'open'|'sighted'|'saved'|'found';message:string}
type RoundAlert=RoundEvent&{id:number;expires:number}
type Snap={positions:Position[];doors:string[];spotted:string[];marked?:boolean}
type Panel='create'|'join'|'nickname'|'style'|'ranking'|'history'|'settings'|'help'|'rules'
type History={code:string;round:number;date:string;role:string;won:boolean;xp:number}
const scheme=['#d99b42','#d15f52','#568f83','#799963','#7674a6','#4f729b']
const initialOutfit:Outfit={color:scheme[0],hair:0,style:0}
const initialRules:Rules={min:4,max:8,hide:30,hunt:180,tag:14}
const stored=(key:string)=>localStorage.getItem('pique:'+key)??''
const remember=(key:string,value:string)=>localStorage.setItem('pique:'+key,value)
const send=<T,>(name:string,data:unknown={})=>new Promise<T>((resolve,reject)=>socket.timeout(5000).emit(name,data,(err:Error|null,response:{data:T;error?:string})=>{
  if(err||response?.error)reject(Error(response?.error??'Sem resposta do servidor. Tente novamente.'))
  else resolve(response.data)
}))
async function copyCode(code:string){
  if(navigator.clipboard){
    try {await navigator.clipboard.writeText(code);return}catch{}
  }
  const field=document.createElement('textarea')
  field.value=code
  field.style.cssText='position:fixed;left:-9999px'
  document.body.append(field)
  field.select()
  try {if(!document.execCommand('copy'))throw Error('Selecione o código da sala para copiá-lo.')}
  finally {field.remove()}
}
const level=(profile?:Profile)=>Math.floor((profile?.xp??0)/250)+1

class FrameBoundary extends React.Component<{children:ReactNode},{failed:boolean}>{
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?<div className="scene-fallback">O navegador precisa de WebGL para exibir o bairro 3D.</div>:this.props.children}
}
function Mark(){return <div className="brand"><div className="brand-icon"><Footprints size={23} strokeWidth={2.6}/></div><div>Rua do <strong>Pique</strong><small>ESCONDE-ESCONDE 3D</small></div></div>}
function Modal({title,children,close}:{title:string;children:ReactNode;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{dialog.current?.showModal()},[])
  return <dialog className="modal" ref={dialog} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===dialog.current)close()}}>
    <section><header><h2>{title}</h2><button className="icon-button" aria-label="Fechar" onClick={close}><X size={21}/></button></header>{children}</section>
  </dialog>
}
function RulesForm({rules,set,host=false}:{rules:Rules;set:(r:Rules)=>void;host?:boolean}){
  const fields:[keyof Rules,string,number,number,number][]=[['min','Mínimo de jogadores',2,10,1],['max','Máximo de jogadores',4,10,1],['hide','Tempo para esconder (s)',3,120,1],['hunt','Tempo para procurar (s)',5,600,1],['tag','Alcance da identificação (m)',4,24,.5]]
  return <div className="rules-grid">{fields.map(([id,label,min,max,step])=><label key={id}>{label}<input type="number" min={min} max={max} step={step} required value={rules[id]||''} onChange={e=>set({...rules,[id]:Number(e.target.value)})}/></label>)}<p>{host?'As mudanças valem a partir da próxima rodada.':'Use mínimo 2 para testar com outra pessoa.'}</p></div>
}
function SettingsForm({settings,set}:{settings:Settings;set:(s:Settings)=>void}){
  return <div className="form-stack"><label><AudioLines size={17}/> Volume <span>{Math.round(settings.volume*100)}%</span><input type="range" min="0" max="1" step=".01" value={settings.volume} onChange={e=>set({...settings,volume:Number(e.target.value)})}/></label><label>Sensibilidade da câmera<input type="range" min=".3" max="2" step=".05" value={settings.sensitivity} onChange={e=>set({...settings,sensitivity:Number(e.target.value)})}/></label><label>Qualidade gráfica<select value={settings.quality} onChange={e=>set({...settings,quality:e.target.value})}><option value="high">Alta · com sombras</option><option value="low">Leve · sem sombras</option></select></label></div>
}
function RoleDraw({room,now,id,leave}:{room:Room;now:number;id:string;leave:()=>void}){
  const [mobile,setMobile]=useState(()=>window.matchMedia('(max-width:620px)').matches)
  useEffect(()=>{
    const media=window.matchMedia('(max-width:620px)')
    const change=()=>setMobile(media.matches)
    media.addEventListener('change',change)
    return ()=>media.removeEventListener('change',change)
  },[])
  const columns=Math.min(room.players.length,mobile?3:5)
  const picked=room.players.find(player=>player.role==='seeker')
  const eligible=room.drawPool.filter(id=>room.players.some(player=>player.id===id))
  const left=Math.max(0,room.drawRevealAt-now)
  const index=Math.max(0,Math.floor((2400-left)/150))%Math.max(1,eligible.length)
  return <main className="draw-screen">
    <section className="draw-card">
      <span className="draw-icon"><ScanLine size={25}/></span>
      <h1>Sorteio da rodada {room.round+1}</h1>
      <p aria-live="polite">{picked?picked.name+' vai procurar.':'Sorteando quem vai procurar…'}</p>
      <div className="draw-lineup">
        <ul className="draw-players" style={{gridTemplateColumns:'repeat('+columns+',minmax(0,1fr))'}}>
        {room.players.map(player=>{
          const highlighted=picked?player.id===picked.id:eligible[index]===player.id
          return <li key={player.id} className={highlighted?'draw-highlight':''}>
            <strong>{player.name}{player.id===id?' (você)':''}</strong>
            {picked&&<span className={highlighted?'draw-seeker':''}>{highlighted?'Procurador':'Vai se esconder'}</span>}
          </li>
        })}
        </ul>
        <div className="draw-avatars" aria-hidden="true">
          <FrameBoundary><Suspense><DrawLineup players={room.players} columns={columns} highlighted={picked?.id??eligible[index]}/></Suspense></FrameBoundary>
        </div>
      </div>
      <button className="text-button" onClick={leave}><ArrowLeft size={16}/> Voltar ao lobby</button>
    </section>
  </main>
}
function RoundCelebration({room,id,seconds,leave}:{room:Room;id:string;seconds:number;leave:()=>void}){
  const winners=room.players.filter(player=>room.winners.includes(player.id))
  const names=new Intl.ListFormat('pt-BR',{style:'long',type:'conjunction'}).format(winners.map(player=>player.name))
  const seekerWon=winners[0]?.role==='seeker'
  const title=names?(seekerWon?'Procurador '+names+' ganhou a rodada!':names+(winners.length===1?' ganhou a rodada!':' ganharam a rodada!')):'Rodada encerrada'
  return <section className="celebration" aria-label="Comemoração em terceira pessoa">
    <header><span><Trophy size={16}/> Fim da rodada!</span><h1>{title}</h1>
      {room.winners.includes(id)&&<p>Você venceu!</p>}
    </header>
    <div className="celebration-footer"><p>Voltando à sala em {seconds} s</p><button className="button secondary" onClick={leave}><ArrowLeft size={17}/> Voltar ao lobby</button></div>
  </section>
}
function App(){
  const [profile,setProfile]=useState<Profile>()
  const [count,setCount]=useState(0),[connected,setConnected]=useState(false),[room,setRoom]=useState<Room>(),[snap,setSnap]=useState<Snap>({positions:[],doors:[],spotted:[]})
  const [panel,setPanel]=useState<Panel>(),[name,setName]=useState(stored('name')),[code,setCode]=useState(new URLSearchParams(location.search).get('sala')??'')
  const [animationLab,setAnimationLab]=useState(false)
  const [id,setId]=useState(''),[outfit,setOutfit]=useState<Outfit>(initialOutfit),[settings,setSettings]=useState<Settings>(defaults)
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
  const [ranking,setRanking]=useState<Profile[]>([]),[history,setHistory]=useState<History[]>([]),[rules,setRules]=useState(initialRules)
  const [alerts,setAlerts]=useState<RoundAlert[]>([])
  const alertId=useRef(0)
  const [now,setNow]=useState(Date.now()),[paused,setPaused]=useState(false)
  const timer=useRef<number>(0), volume=useRef(settings.volume), pending=useRef<(()=>Promise<void>)|null>(null), joined=useRef(false), clockOffset=useRef(0), invite=useRef(/^[A-Z0-9]{6}$/.exec((new URLSearchParams(location.search).get('sala')??'').trim().toUpperCase())?.[0]??'')
  volume.current=settings.volume
  const refreshProfile=useCallback((p:Profile)=>{
    setProfile(p)
    if(p.outfit)setOutfit(p.outfit)
    if(p.settings)setSettings(p.settings)
  },[])
  const hello=useCallback(async(n:string)=>{
    const result=await send<{id:string;token:string;profile:Profile}>('hello',{name:n,token:stored('token')})
    remember('token',result.token);remember('name',result.profile.name)
    setName(result.profile.name);setId(result.id);refreshProfile(result.profile);joined.current=true
  },[refreshProfile])
  useEffect(()=>{
    const onConnect=()=>{
      setConnected(true)
      const invited=invite.current
      invite.current=''
      if(invited){const url=new URL(location.href);url.searchParams.delete('sala');window.history.replaceState(null,'',url)}
      const join=()=>enter('join',{code:invited})
      if(stored('name'))void hello(stored('name')).then(()=>{if(invited)void task(join)}).catch(e=>setError(e.message))
      else if(invited){setCode(invited);pending.current=join;open('nickname')}
    }
    const drop=()=>{setAlerts([]);setConnected(false);setRoom(undefined);joined.current=false;setSnap({positions:[],doors:[],spotted:[]});setCount(0)}
    const offline=()=>setError('Conexão indisponível. O navegador tentará reconectar.')
    const notice=({message,sound:effect}:{message:string;sound:string})=>{
      setMessage(message);sound(effect,volume.current)
      window.clearTimeout(timer.current);timer.current=window.setTimeout(()=>setMessage(''),3000)
    }
    const onRoom=(r:Room)=>{clockOffset.current=r.serverNow-Date.now();setNow(Date.now()+clockOffset.current);setRoom(r);if(r.phase==='results')setPaused(false)}
    const onEffect=(name:string)=>sound(name,volume.current)
    const onRoundEvent=(event:RoundEvent)=>{
      const now=Date.now()
      const id=++alertId.current
      setAlerts(items=>[...items.filter(item=>item.expires>now).slice(-2),{...event,id,expires:now+5500}])
      sound(event.kind,volume.current)
    }
    socket.on('connect',onConnect).on('disconnect',drop).on('connect_error',offline).on('online',setCount).on('room',onRoom).on('snapshot',setSnap).on('notice',notice).on('effect',onEffect).on('round-event',onRoundEvent).on('profile',refreshProfile)
    socket.connect()
    return ()=>{socket.off('connect',onConnect).off('disconnect',drop).off('connect_error',offline).off('online',setCount).off('room',onRoom).off('snapshot',setSnap).off('notice',notice).off('effect',onEffect).off('round-event',onRoundEvent).off('profile',refreshProfile);socket.disconnect();window.clearTimeout(timer.current)}
  },[hello,refreshProfile])
  useEffect(()=>{
    if(!alerts.length)return
    const expiry=Math.min(...alerts.map(item=>item.expires))
    const timeout=window.setTimeout(()=>setAlerts(items=>items.filter(item=>item.expires>Date.now())),Math.max(0,expiry-Date.now()))
    return ()=>window.clearTimeout(timeout)
  },[alerts])
  useEffect(()=>{setAlerts([])},[room?.code,room?.round])
  const seconds=Math.max(0,Math.ceil(((room?.deadline??0)-now)/1000))
  useEffect(()=>{
    if(!room?.deadline)return
    setNow(Date.now()+clockOffset.current)
    const interval=window.setInterval(()=>setNow(Date.now()+clockOffset.current),150)
    return ()=>clearInterval(interval)
  },[room?.deadline])
  useEffect(()=>{if((room?.phase==='hide'||room?.phase==='hunt')&&seconds>0&&seconds<=5)sound('tick',volume.current)},[seconds,room?.deadline,room?.phase])
  useEffect(()=>{if(room?.phase==='results')sound(room.winners.includes(id)?'win':'loss',volume.current)},[room?.phase,id])
  const close=()=>{setPanel(undefined);setError('');pending.current=null}
  const open=(p:Panel)=>{enableSound();setError('');setPanel(p)}
  const task=async(fn:()=>Promise<void>)=>{
    setError('');setBusy(true);enableSound()
    try{await fn()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  const authenticated=(fn:()=>Promise<void>)=>{
    if(joined.current){void task(fn);return}
    if(!socket.connected){setError('Aguarde a conexão com o servidor.');return}
    pending.current=fn;open('nickname')
  }
  const enter=async(action:string,data:unknown={})=>{await send(action,data);close()}
  const query=(p:'ranking'|'history')=>authenticated(async()=>{
    if(p==='ranking')setRanking(await send<Profile[]>(p))
    else setHistory(await send<History[]>(p))
    open(p)
  })
  const save=async()=>{
    await send('save',{outfit,settings})
    close()
  }
  const toggle=useCallback(()=>setPaused(p=>!p),[])
  const interact=useCallback(()=>{enableSound();socket.emit('interact')},[])
  const leave=()=>void task(async()=>{await send('leave');setRoom(undefined);setSnap({positions:[],doors:[],spotted:[]});setPaused(false);close()})
  const active=room?.phase==='hide'||room?.phase==='hunt'
  const ending=room?.phase==='ending'
  const celebrating=room?.phase==='results'
  const intermission=room?.phase==='intermission'
  const me=room?.players.find(p=>p.id===id)
  const own=snap.positions.find(p=>p.id===id)
  const spectating=me?.neutral==='arrived'
  const near=own&&spots.filter(s=>Math.hypot(own.x-s.x,own.z-s.z)<2.2).sort((a,b)=>Math.hypot(own.x-a.x,own.z-a.z)-Math.hypot(own.x-b.x,own.z-b.z))[0]
  const spotted=active&&room?.phase==='hunt'&&me?.role==='seeker'
    ?(snap.spotted??[]).map(id=>room.players.find(p=>p.id===id)?.name).filter(Boolean):[]
  const atPique=own&&Math.hypot(own.x-pique.x,own.z-pique.z)<=pique.radius&&Math.abs(own.y)<.45
  const interactLabel=atPique&&spotted.length?'Bater os nomes no pique':own?.cover?'Sair da cobertura':own?.hidden?'Sair do esconderijo':near?.kind==='door'?(snap.doors.includes(near.id)?'Fechar porta':'Abrir porta'):near?(me?.role==='seeker'?'Verificar ':'Entrar em ')+near.label:own&&nearbyCover(own)?'Encostar na parede':''
  const form=(e:FormEvent,fn:()=>void)=>{e.preventDefault();fn()}
  const titles:Record<Panel,string>={create:'Criar sala privada',join:'Entrar com código',nickname:'Qual é seu apelido?',style:'Seu personagem',ranking:'Ranking do bairro',history:'Histórico de partidas',settings:'Configurações',help:'Como jogar',rules:'Regras da sala'}
  const backdrop=<div className="vista"><FrameBoundary><Suspense fallback={<div className="scene-fallback">Preparando o bairro…</div>}><Vista/></Suspense></FrameBoundary></div>

  if(animationLab)return <FrameBoundary><Suspense fallback={<div className="scene-fallback">Carregando cenário…</div>}><AnimationLab exit={()=>setAnimationLab(false)}/></Suspense></FrameBoundary>

  return <>
    {room?.phase==='draw'?<RoleDraw room={room} now={now} id={id} leave={leave}/>:(active||ending||celebrating)&&room?<main className="game">
      <FrameBoundary><Suspense fallback={<div className="scene-fallback">Carregando cenário…</div>}><PlayScene snapshot={snap} room={room} id={id} socket={socket} settings={settings} paused={paused||!!panel} toggle={toggle} interact={interact}/></Suspense></FrameBoundary>
      {celebrating?<RoundCelebration room={room} id={id} seconds={seconds} leave={leave}/>:<>
      <div className="game-top"><div className="hud-chip"><MapPin size={17}/> Vila do Sol <span>{room.code}</span></div><div className="clock"><span>{ending?'RODADA ENCERRADA':room.phase==='hide'?'FASE DE ESCONDER':'FASE DE PROCURAR'}</span>{!ending&&<strong>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</strong>}</div><button className="hud-chip" onClick={toggle} aria-label="Menu"><Settings2 size={19}/><span>Esc</span></button></div>
      <div className="game-info"><div className="role"><ScanLine size={17}/>{me?.neutral==='walking'?'A caminho da zona neutra':me?.neutral==='arrived'?'Zona neutra':!me?.alive?'Espectador':me.role==='seeker'?'Procurador':'Escondido'}</div><div><UsersRound size={16}/> {room.remaining} restantes</div></div>
      {me?.role==='seeker'&&room.phase==='hide'?<div className="blind"><LockKeyhole size={37}/><h1>Prepare-se para procurar!</h1><p>Aguarde enquanto o pessoal se esconde.</p></div>:<>
        <svg className="minimap" viewBox="-20 -24 40 48" aria-label="Minimapa da Vila do Sol">
          <rect x="-19" y="-23" width="38" height="46" rx="2" fill="#9b9f68"/><path d="M0 -23V23" stroke="#d6b383" strokeWidth="8"/>
          {houses.map(h=><rect key={h.x+':'+h.z} x={h.x-3} y={h.z-3} width="6" height="6" rx=".6" fill={h.roof}/>)}
          <rect x={neutralZone.x-neutralZone.width/2} y={neutralZone.z-neutralZone.depth/2} width={neutralZone.width} height={neutralZone.depth} fill="#80b88e" stroke="#fff2a4" strokeWidth=".25"/>
          <circle cx={pique.x} cy={pique.z} r={pique.radius} fill="none" stroke="#fff2a4" strokeWidth=".55"/>
          {own&&<circle cx={own.x} cy={own.z} r="1.2" fill="#fff2a4" stroke="#463127" strokeWidth=".3"/>}
        </svg>
        <div className="reticle" aria-hidden="true"/>
        {(room.phase==='hunt'||ending)&&<aside className="pique-instruction" aria-label="Como capturar">
          {me?.neutral?<><strong>{me.saved?'Você se salvou!':'Você foi capturado.'}</strong><span>{me.neutral==='walking'?'Seu personagem está indo para a zona neutra.':ending?'Aguardando a chegada dos jogadores.':'Observe a partida em terceira pessoa.'}</span></>:ending?<span>Aguardando a chegada dos jogadores para a comemoração.</span>:me?.role==='hider'?<>{snap.marked&&<strong>Você foi avistado!</strong>}<span>{room.piqueOpen?'Corra para a luz do pique para se salvar.':'Espere o procurador sair do pique para poder voltar.'}</span></>:spotted.length>0?<><strong>{spotted.length===1?'Você viu '+spotted[0]+'!':'Você viu '+spotted.join(', ')+'!'}</strong><span>Volte à luz do pique para bater {spotted.length===1?'o nome':'os nomes'}.</span></>:<span>Mire na cabeça inteira para reconhecer um jogador.</span>}
        </aside>}
        {message&&<div className="game-notice" role="status">{message}</div>}
        {!ending&&me?.alive&&interactLabel&&<button className="interact" onClick={interact}><kbd>E</kbd>{interactLabel}</button>}
        {!ending&&(me?.alive||spectating)&&<><Suspense><TouchControls interact={interact} spectating={spectating}/></Suspense>
        <div className="desktop-controls"><kbd>W A S D</kbd> Mover {spectating?<><kbd>Mouse</kbd> Girar câmera</>:<><kbd>Shift</kbd> Correr <kbd>Ctrl</kbd> Agachar <kbd>Espaço</kbd> Pular <kbd>E</kbd> Interagir</>}</div></>}
      </>}
      <div className="round-alerts" role="log" aria-live="polite" aria-label="Acontecimentos da rodada">{alerts.map(alert=><div className={'round-alert '+alert.kind} key={alert.id}><span>{({open:'PIQUE ABERTO',sighted:'AVISTADO',saved:'SALVO',found:'CAPTURADO'})[alert.kind]}</span>{alert.message}</div>)}</div>
      {paused&&!panel&&<Modal title="Menu da partida" close={toggle}><div className="form-stack"><button className="button primary" onClick={toggle}>Voltar ao jogo <Play size={17}/></button><button className="button secondary" onClick={()=>open('settings')}>Configurações <Settings2 size={17}/></button><button className="button secondary" onClick={leave}>Sair da sala <DoorOpen size={17}/></button></div></Modal>}
      </>}
    </main>:<>
      <header className="site-header"><div className="shell nav"><a className="brand-link" href="/" onClick={e=>{e.preventDefault();if(room)leave();else close()}} aria-label="Rua do Pique, início"><Mark/></a><div className="nav-tools"><div className="presence"><i/>{count} {count===1?'jogador online':'jogadores online'}</div><button className="icon-button help-link" onClick={()=>open('help')} aria-label="Como jogar"><CircleHelp size={21}/></button><button className="icon-button" onClick={()=>open('settings')} aria-label="Configurações"><Settings2 size={21}/></button></div></div></header>
      <main className="shell content">
        {!room?<>
          <section className="hero">
            {backdrop}
            <div className="hero-wash"/>
            <div className="hero-content"><div className="eyebrow"><span><Radio size={13}/></span> MULTIPLAYER NO NAVEGADOR</div><h1>Rua do<br/><em>Pique<span>.</span></em></h1><p>O esconde-esconde da sua infância voltou. Chame a turma e descubra os cantinhos da Vila do Sol.</p><button className="button hero-button" disabled={busy} onClick={()=>authenticated(()=>enter('quick'))}><Play size={20} fill="currentColor"/> Jogar agora <ArrowRight size={19}/></button></div>
            <div className="map-tag"><MapPin size={16}/><div><small>MAPA DA PARTIDA</small><strong>Vila do Sol</strong></div></div>
            <div className="hero-index"><ArrowDownRight size={17}/></div>
          </section>
          {error&&!panel&&<div className="error" role="alert">{error}</div>}
          <section className="play-section"><div className="section-title"><div><span className="section-kicker">REÚNA A TURMA</span><h2>Seu próximo pique</h2></div><button className="text-button" onClick={()=>open('help')}>Como jogar <ArrowRight size={15}/></button></div>
            <div className="play-grid training-option">
              <button className="action-card" disabled={busy} onClick={()=>authenticated(()=>enter('training'))}><span className="card-icon gold"><Gamepad2 size={24}/></span><span className="card-copy"><strong>Treinar com 2 bots</strong><small>Comece sozinho e alterne entre procurar e se esconder.</small></span><ChevronRight className="card-arrow" size={19}/></button>
              <button className="action-card" disabled={busy} onClick={()=>{setRules(initialRules);open('create')}}><span className="card-icon peach"><Plus size={25}/></span><span className="card-copy"><strong>Criar sala privada</strong><small>Monte uma partida só para a sua turma.</small></span><ChevronRight className="card-arrow" size={19}/></button>
              <button className="action-card" disabled={busy} onClick={()=>open('join')}><span className="card-icon sage"><Hash size={24}/></span><span className="card-copy"><strong>Entrar com código</strong><small>Recebeu um convite? A sala está te esperando.</small></span><ChevronRight className="card-arrow" size={19}/></button>
            </div>
            <button className="button secondary" style={{marginTop:12}} onClick={()=>setAnimationLab(true)}><Play size={16}/> Testar animações</button>
          </section>
          <section className="quick-grid" aria-label="Perfil e progresso">
            <button onClick={()=>authenticated(async()=>open('style'))}><span className="quick-icon gold"><Shirt size={20}/></span><span>Personalizar<small>Seu personagem</small></span><ChevronRight size={16}/></button>
            <button onClick={()=>query('ranking')}><span className="quick-icon peach"><Trophy size={20}/></span><span>Ranking<small>Os craques do bairro</small></span><ChevronRight size={16}/></button>
            <button onClick={()=>query('history')}><span className="quick-icon sage"><Clock3 size={20}/></span><span>Histórico<small>Suas últimas partidas</small></span><ChevronRight size={16}/></button>
          </section>
        </>:<section className="room-page">
          <button className="text-button" onClick={leave}><ArrowLeft size={17}/> Voltar ao lobby</button>
          <div className="room-banner">{backdrop}<div className="hero-wash"/><div className="room-banner-content"><div className="eyebrow"><Radio size={16}/> {room.training?'TREINO COM BOTS':room.private?'SALA PRIVADA':'SALA PÚBLICA'}</div><h1>{intermission?'Próxima rodada':'Sua turma na Vila'}</h1><p>{intermission?'O sorteio começa em '+seconds+' s.':'Compartilhe o código e prepare a turma para jogar.'}</p>{!room.training&&<><button className="button hero-button" onClick={()=>void task(async()=>{await copyCode(room.code);setMessage('Código copiado!');window.clearTimeout(timer.current);timer.current=window.setTimeout(()=>setMessage(''),2400)})}>{room.code} <Copy size={18}/></button><button className="button button secondary" onClick={()=>void task(async()=>{await copyCode(location.origin+'/?sala='+room.code);setMessage('Link de convite copiado!');window.clearTimeout(timer.current);timer.current=window.setTimeout(()=>setMessage(''),2400)})}>Copiar link <Link2 size={18}/></button></>}{message==='Código copiado!'&&<p role="status">{message}</p>}</div></div>
          {error&&!panel&&<div className="error" role="alert">{error}</div>}
          <div className="room-grid"><section className="paper"><h2><UsersRound size={22}/> Jogadores <span>{room.players.length}/{room.rules.max}</span></h2>{room.players.map(p=><div className="player-row" key={p.id}><i style={{background:p.outfit.color}}/><strong>{p.name}{p.bot?' (bot)':p.id===id?' (você)':''}<small>{p.id===room.host?'Anfitrião':p.role==='seeker'?'Procurador':p.role==='hider'?'Escondido':'Participante'}</small></strong>{!room.training&&!intermission&&<span className={p.ready?'ready':''}>{p.ready?'Pronto':'Aguardando'}</span>}</div>)}</section>
          <section className="paper room-actions"><h2><Gamepad2 size={22}/> {intermission?'Sorteio automático':'Preparação'}</h2>{intermission?<p>A turma continua na mesma sala.</p>:room.training?<p>Nas próximas rodadas, os bots também podem procurar você.</p>:<><p>Mínimo de {room.rules.min} jogadores. Todos precisam ficar prontos para começar.</p><button className="button secondary" disabled={busy} onClick={()=>void task(async()=>{await send('ready')})}>{me?.ready?'Cancelar pronto':'Estou pronto'} <Check size={18}/></button></>}
          {!intermission&&room.host===id&&<><button className="button primary" disabled={busy||(!room.training&&(room.players.length<room.rules.min||room.players.some(p=>!p.ready)))} onClick={()=>void task(async()=>{await send('start');setMessage('')})}>Iniciar rodada <Play size={17}/></button>{!room.training&&<button className="text-button" onClick={()=>{setRules(room.rules);open('rules')}}>Editar regras <Settings2 size={17}/></button>}</>}
          <div className="room-times"><span><Clock3 size={15}/> {room.rules.hide}s para esconder</span><span><ScanLine size={15}/> {room.rules.hunt}s para procurar</span></div></section></div>
        </section>}
      </main>
      <footer className="site-footer"><div className="shell footer-row"><div><Footprints size={16}/> <strong>Rua do Pique</strong><span>·</span><span>Feito para quem sente saudade de brincar na rua.</span></div><span className={connected?'connected':'disconnected'}><i/>{connected?'Servidor conectado':'Conectando ao servidor'}</span></div></footer>
    </>}
    {panel&&<Modal title={titles[panel]} close={close}>
      {error&&<div className="error" role="alert">{error}</div>}
      {panel==='nickname'&&<form className="form-stack" onSubmit={e=>form(e,()=>void task(async()=>{const next=pending.current;await hello(name);close();await next?.()}))}><p>Entre como convidado para jogar com a turma.</p><label>Apelido<input autoFocus required minLength={2} maxLength={22} value={name} placeholder="Ex. Zé do Pique" onChange={e=>setName(e.target.value)}/></label><button disabled={busy} className="button primary">Continuar <ArrowRight size={17}/></button></form>}
      {panel==='create'&&<form className="form-stack" onSubmit={e=>form(e,()=>authenticated(()=>enter('create',{private:true,rules})))}><p>Crie uma sala e envie o código para os seus amigos.</p><button type="button" className="text-button" onClick={()=>setRules({...initialRules,min:2,hide:12,hunt:90})}>Usar regras de teste para 2 jogadores</button><RulesForm rules={rules} set={setRules}/><button disabled={busy} className="button primary">Criar sala <Plus size={17}/></button></form>}
      {panel==='join'&&<form className="form-stack" onSubmit={e=>form(e,()=>authenticated(()=>enter('join',{code})))}><p>Digite o código de seis caracteres que você recebeu.</p><label>Código da sala<input autoFocus className="code-input" pattern="[A-Z0-9]{6}" required maxLength={6} placeholder="ABC123" value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))}/></label><button disabled={busy} className="button primary">Entrar na sala <ArrowRight size={17}/></button></form>}
      {panel==='rules'&&<form className="form-stack" onSubmit={e=>form(e,()=>void task(async()=>{await send('rules',rules);close()}))}><RulesForm rules={rules} set={setRules} host/><button disabled={busy} className="button primary">Salvar regras <Check size={17}/></button></form>}
      {panel==='help'&&<div className="help-content"><p>Entre numa sala e marque que está pronto. Um jogador vira procurador e espera enquanto os demais se escondem.</p><p>Em primeira pessoa, mire na cabeça inteira do jogador, de qualquer lado. Quando o nome aparecer, volte ao círculo inicial para bater o nome. Use <kbd>E</kbd> para abrir portas ou verificar um esconderijo.</p><p>Quando o procurador sair do pique, os escondidos podem voltar à luz para se salvar, mesmo depois de avistados, se chegarem antes dele. O procurador vence ao capturar todos.</p><div className="key-grid"><span><kbd>W A S D</kbd> Mover</span><span><kbd>Mouse</kbd> Câmera</span><span><kbd>Shift</kbd> Correr</span><span><kbd>Ctrl</kbd> Agachar</span><span><kbd>Espaço</kbd> Pular</span><span><kbd>Esc</kbd> Menu</span></div><p>No celular, use o joystick, arraste o cenário para mover a câmera e toque nos botões.</p></div>}
      {panel==='settings'&&<div className="form-stack"><SettingsForm settings={settings} set={setSettings}/><button className="button primary" disabled={busy} onClick={()=>joined.current?void task(save):close()}>Salvar configurações <Check size={17}/></button></div>}
      {panel==='style'&&<div className="form-stack"><div className="wardrobe"><FrameBoundary><Suspense><Wardrobe outfit={outfit}/></Suspense></FrameBoundary></div><div className="progress"><Sparkles size={18}/><strong>Nível {level(profile)}</strong><span>{profile?.xp??0} XP</span></div><progress value={(profile?.xp??0)%250} max={250}/><label>Cor do perfil</label><div className="swatches">{scheme.map((color,i)=><button key={color} aria-label={['Amarelo','Terracota','Verde água','Verde','Lilás','Azul'][i]} aria-pressed={outfit.color===color} style={{background:color}} onClick={()=>setOutfit({...outfit,color})}>{outfit.color===color&&<Check size={16}/>}</button>)}</div><div className="achievement"><Trophy size={17}/> {(profile?.wins??0)>0?'Conquista desbloqueada · Primeira vitória':'Conquista · Vença a primeira rodada'}</div><div className="achievement"><Footprints size={17}/> {(profile?.games??0)>=5?'Conquista desbloqueada · Velho conhecido':'Conquista · Complete 5 rodadas'}</div><div className="achievement"><Sparkles size={17}/> {level(profile)>=3?'Conquista desbloqueada · Craque da Vila':'Conquista · Alcance o nível 3'}</div><button className="button primary" disabled={busy} onClick={()=>void task(save)}>Salvar personagem <Check size={17}/></button></div>}
      {panel==='ranking'&&(ranking.length?<div className="table-list">{ranking.map((p,i)=><div key={i}><span>{i+1}º</span><strong>{p.name}<small>{p.wins} vitórias · {p.games} rodadas</small></strong><b>{p.xp} XP</b></div>)}</div>:<div className="empty"><Trophy size={28}/><p>O ranking começa após a primeira rodada concluída.</p></div>)}
      {panel==='history'&&(history.length?<div className="table-list">{history.map((h,i)=><div key={i}><span>{h.won?'Vitória':'Rodada'}</span><strong>{h.code} · {h.round}<small>{h.role==='seeker'?'Procurador':'Escondido'} · {new Date(h.date).toLocaleDateString('pt-BR')}</small></strong><b>+{h.xp} XP</b></div>)}</div>:<div className="empty"><Clock3 size={28}/><p>Suas rodadas concluídas aparecerão aqui.</p></div>)}
    </Modal>}
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
