import { createHash, randomInt, randomUUID } from 'node:crypto'
import { isIP } from 'node:net'
import { spots, spawns, pique } from '../shared/map.mjs'
import { animateMovement, coverMotion, toggleCover } from './avatar-motion.mjs'
import { driveBot } from './bots.mjs'
import { aimAt, headPosition, seesWholeHead } from './sight.mjs'
import { sendToNeutral, updateNeutral, moveInNeutralArea } from './neutral.mjs'
import { createPhysics } from './physics.mjs'

const empty = {x:0,z:0,yaw:0,run:false,crouch:false,jump:false}
const token = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
// O token é o segredo da sessão e só vai para o próprio cliente. O id público
// (enviado a todos na sala) é derivado dele por hash e não permite recuperá-lo.
const publicId = secret => {
  const h=createHash('sha256').update('pique:'+secret).digest()
  h[6]=(h[6]&0x0f)|0x40
  h[8]=(h[8]&0x3f)|0x80
  const x=h.subarray(0,16).toString('hex')
  return `${x.slice(0,8)}-${x.slice(8,12)}-${x.slice(12,16)}-${x.slice(16,20)}-${x.slice(20,32)}`
}
const palette = ['#d99b42','#d15f52','#568f83','#799963','#7674a6','#4f729b']
const limit = (n,min,max,fallback) => Number.isFinite(n) ? Math.max(min,Math.min(max,n)) : fallback
const rulesFor = (r={}) => {
  const max=Math.round(limit(r.max,4,10,8))
  return {max,min:Math.round(limit(r.min,2,max,4)),hide:Math.round(limit(r.hide,3,120,30)),hunt:Math.round(limit(r.hunt,5,600,180)),tag:limit(r.tag,4,24,14)}
}
const position = p => {
  const {x,y,z}=p.body.translation()
  return {id:p.id,x,y:y-.775,z,yaw:p.yaw,anim:p.anim,hidden:p.hidden,cover:Boolean(p.cover)}
}
const atPique = point => distance(point,pique)<=pique.radius&&Math.abs(point.y)<.45
const DRAW_REVEAL_MS=2400
const DRAW_MS=4200
const CELEBRATION_MS=5000
const INTERMISSION_MS=3000
const active = room => room.phase==='hide'||room.phase==='hunt'
const socketAddress = socket => {
  const forwarded=socket.handshake.headers['x-real-ip']
  return process.env.TRUST_PROXY==='1'&&typeof forwarded==='string'&&isIP(forwarded)?forwarded:socket.handshake.address
}
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)

export function setupGame(io,store) {
  const rooms=new Map(), online=new Map(), ips=new Map()
  const presence=()=>io.emit('online',online.size)
  const tell=(p,message,sound)=>p.socket?.emit('notice',{message,sound})
  const announce=(room,kind,message)=>io.to(room.code).emit('round-event',{kind,message})
  const hiders=room=>[...room.players.values()].filter(p=>p.role==='hider')
  const activeHiders=room=>hiders(room).filter(p=>p.alive)
  const savedHiders=room=>[...room.rescued]
  const canStart=room=>room.players.size>=room.rules.min
  const state=room=>({
    code:room.code,phase:room.phase,remaining:activeHiders(room).length,piqueOpen:Boolean(room.piqueOpen),
    players:[...room.players.values()].map(({id,name,outfit,ready,role,alive,bot,saved,neutral})=>({id,name,outfit,ready,role:room.phase==='draw'&&!room.drawRevealed?'':role,alive,bot:Boolean(bot),saved:Boolean(saved),neutral:neutral?.stage==='arrived'?'arrived':neutral?'walking':null})),
    host:room.host,rules:room.rules,private:room.private,training:room.training,round:room.round,winners:room.winners,drawPool:room.phase==='draw'?room.drawPool:[],drawRevealAt:room.phase==='draw'?room.drawRevealAt:0,deadline:room.deadline,serverNow:Date.now()
  })
  const publish=room=>io.to(room.code).emit('room',state(room))
  function showCelebration(room){
    room.phase='results'
    room.deadline=Date.now()+CELEBRATION_MS
    for(const p of room.players.values()){
      p.input=empty
      p.lastInput=0
      if(!room.winners.includes(p.id)||(p.neutral&&p.neutral.stage!=='arrived'))continue
      p.anim='celebrate'
      p.yaw=0
    }
    publish(room)
  }
  const stillWalking=room=>[...room.players.values()].some(p=>p.neutral&&p.neutral.stage!=='arrived')
  async function finish(room,winners,{immediate=false}={}) {
    if (!active(room)) return
    room.phase='ending'
    room.saving=!room.training
    room.deadline=0
    room.winners=winners
    for (const p of room.players.values()) {
      p.ready=false
      p.hidden=null
      if(p.role==='hider'&&winners.includes(p.id))sendToNeutral(p)
    }
    if(!immediate&&stillWalking(room))publish(room)
    else showCelebration(room)
    if (room.training) return
    try {
      await store.results({id:randomUUID(),code:room.code,round:room.round,date:new Date()},[...room.participants].map(([id,role])=>{
        const won=winners.includes(id)
        return {id,role,won,xp:won?100:30}
      }))
      await Promise.all([...room.players.values()].map(async p=>p.socket.emit('profile',await store.get(p.id,p.name))))
    } catch (error) {
      console.error('Saving results:',error.message)
      for (const p of room.players.values()) tell(p,'Falha ao salvar o resultado.','')
    }
    room.saving=false
  }
  function leave(p) {
    const room=p.room
    if (!room) return
    p.room=null
    p.socket.leave(room.code)
    room.players.delete(p.id)
    room.spotted?.delete(p.id)
    room.focus?.delete(p.id)
    room.physics.remove(p.body)
    if (room.training||!room.players.size) {
      rooms.delete(room.code)
      room.physics.free()
    } else {
      if (room.host===p.id) room.host=room.players.keys().next().value
      if(room.phase==='draw'&&(!canStart(room)||p.id===room.seeker)){
        if(canStart(room))startDraw(room)
        else resetLobby(room)
      } else if (active(room)) {
        if (p.role==='seeker') void finish(room,[...savedHiders(room),...activeHiders(room).map(other=>other.id)])
        else if (!activeHiders(room).length) void finish(room,savedHiders(room).length?savedHiders(room):[room.seeker])
      }
      publish(room)
    }
  }
  function resetLobby(room){
    room.phase='lobby'
    room.deadline=0
    for(const p of room.players.values())p.ready=false
    publish(room)
  }
  function startDraw(room){
    const list=[...room.players.values()]
    let choices=list.filter(p=>!room.rotation.has(p.id))
    if(!choices.length){
      room.rotation.clear()
      choices=list.filter(p=>p.id!==room.previousSeeker)
    }
    const seeker=choices[randomInt(choices.length)]
    room.seeker=seeker.id
    room.drawPool=choices.map(p=>p.id)
    room.drawRevealed=false
    room.drawRevealAt=Date.now()+DRAW_REVEAL_MS
    room.deadline=Date.now()+DRAW_MS
    room.phase='draw'
    room.winners=[]
    room.piqueOpen=false
    for(const p of list)p.role=p.id===seeker.id?'seeker':'hider'
    publish(room)
  }
  function start(room) {
    const list=[...room.players.values()]
    const seeker=room.players.get(room.seeker)
    room.rotation.add(seeker.id)
    room.previousSeeker=seeker.id
    room.round++
    room.phase='hide'
    room.deadline=Date.now()+room.rules.hide*1000
    room.winners=[]
    room.deadline=Date.now()+room.rules.hide*1000
    room.participants=new Map()
    room.spotted=new Set()
    room.rescued=new Set()
    room.focus=new Map()
    room.wasAtPique=true
    room.piqueOpen=false
    room.piqueOpenedAt=0
    for (const id of room.doors) room.physics.door(id,false)
    room.doors.clear()
    let spawn=1
    for (const [neutralSlot,p] of list.entries()) {
      const [x,z]=spawns[p===seeker?0:spawn++]
      room.physics.remove(p.body)
      p.body=room.physics.spawn(x,z)
      Object.assign(p,{role:p===seeker?'seeker':'hider',alive:true,saved:false,hidden:null,neutral:null,neutralSlot,cover:null,gesture:null,airPeak:null,input:empty,yaw:0,anim:'idle',vy:0,grounded:true,lastInput:0,look:{yaw:0,pitch:0}})
      if(p.bot)Object.assign(p.bot,{waypoint:0,trail:[],returning:false,escaping:false,route:[],planAt:0,hidePlan:null,hidePlanAt:0,failedHides:new Set()})
      room.participants.set(p.id,p.role)
      tell(p,p===seeker?'PREPARE-SE PARA PROCURAR!':'ESCONDA-SE!','start')
    }
    room.physics.update()
    publish(room)
  }
  function join(p,room) {
    if (p.room) throw Error('Saia da sala atual primeiro.')
    if (room.phase!=='lobby'||room.players.size>=room.rules.max) throw Error('A sala está cheia ou em partida.')
    const [x,z]=spawns[room.players.size]
    Object.assign(p,{room,role:'',ready:false,alive:true,hidden:null,body:room.physics.spawn(x,z),input:empty,lastInput:0,yaw:0,anim:'idle',vy:0,grounded:true})
    room.players.set(p.id,p)
    p.socket?.join(room.code)
    if (!room.training) publish(room)
    return {code:room.code}
  }
  function make(p,isPrivate,options,training=false) {
    if (p.room) throw Error('Saia da sala atual primeiro.')
    let code
    do { code=randomInt(36**5,36**6).toString(36).toUpperCase() } while(rooms.has(code))
    const room={code,private:isPrivate,training,rules:rulesFor(options||{}),host:p.id,players:new Map(),physics:createPhysics(),phase:'lobby',round:0,winners:[],deadline:0,rotation:new Set(),doors:new Set()}
    rooms.set(code,room)
    const result=join(p,room)
    if (training) {
      for (const [index,name] of ['Bia','Zeca'].entries()) {
        join({id:randomUUID(),name,bot:{index,waypoint:0},outfit:{color:palette[index+1],hair:index,style:0}},room)
      }
      startDraw(room)
    }
    return result
  }
  function interact(p) {
    const room=p.room
    if (!room||!active(room)||!p.alive||(room.phase==='hide'&&p.role==='seeker')) return
    const here=position(p)
    const eye={...here,y:here.y+1.02}
    const near=spots.filter(s=>{
      if(distance(s,here)>=2.2)return false
      const edge=(value,center,size)=>Math.max(center-size/2-.045,Math.min(center+size/2+.045,value))
      return room.physics.clear(eye,{x:edge(here.x,s.x,s.w),y:Math.min(eye.y,s.h*.85),z:edge(here.z,s.z,s.d)})
    }).sort((a,b)=>distance(a,here)-distance(b,here))
    if (p.hidden) {p.hidden=null;return}
    if (p.role==='seeker'&&room.phase==='hunt'&&atPique(here)&&room.spotted.size) {
      claim(room,p)
      return
    }
    const spot=near[0]
    if(p.cover||!spot){toggleCover(p,here,Date.now());return}
    if (spot.kind==='door') {
      const open=!room.doors.has(spot.id)
      if (!open&&[...room.players.values()].some(other=>distance(position(other),spot)<.85)) return
      if (open) room.doors.add(spot.id)
      else room.doors.delete(spot.id)
      room.physics.door(spot.id,open)
      io.to(room.code).emit('effect','door')
    } else if (room.phase==='hunt'&&p.role==='seeker') {
      const occupant=[...room.players.values()].find(other=>other.alive&&other.hidden===spot.id)
      if (occupant) {
        occupant.hidden=null
        tell(occupant,'Seu esconderijo foi aberto!','')
      }
    } else if (active(room)&&p.role==='hider'&&p.grounded) {
      if ([...room.players.values()].some(other=>other.hidden===spot.id)) tell(p,'Este esconderijo está ocupado.','')
      else p.hidden=spot.id
    }
  }
  function claim(room,seeker) {
    const captured=[...room.spotted].map(id=>room.players.get(id)).filter(p=>p?.alive)
    room.spotted.clear()
    if(!captured.length)return
    const finalCapture=captured.length===activeHiders(room).length
    for(const p of captured){
      if(finalCapture){p.alive=false;p.hidden=null}
      else sendToNeutral(p)
    }
    announce(room,'found',seeker.name+' bateu o nome de '+captured.map(p=>p.name).join(', ')+'!')
    if(finalCapture)void finish(room,savedHiders(room).length?savedHiders(room):[seeker.id],{immediate:true})
    else publish(room)
  }
  function updateHunt(room,now) {
    const seeker=room.players.get(room.seeker)
    if(!seeker)return
    const here=position(seeker)
    const inside=atPique(here)
    if(inside&&!room.wasAtPique&&room.spotted.size){
      claim(room,seeker)
      if(room.phase!=='hunt')return
    }
    room.wasAtPique=inside
    if(!inside&&!room.piqueOpen){
      room.piqueOpen=true
      room.piqueOpenedAt=now
      publish(room)
      announce(room,'open','Pique liberado! Os escondidos já podem correr para se salvar.')
    }
    const hasLook=now-seeker.lastInput<=300
    if(!hasLook)room.focus.clear()
    for(const p of activeHiders(room)){
      if(!hasLook||room.spotted.has(p.id))continue
      const visible=!p.hidden&&seesWholeHead(room.physics,here,position(p),seeker.look,room.rules.tag)
      if(!visible){room.focus.delete(p.id);continue}
      const since=room.focus.get(p.id)??now
      room.focus.set(p.id,since)
      if(now-since<200)continue
      room.focus.delete(p.id)
      room.spotted.add(p.id)
      announce(room,'sighted',seeker.name+' avistou '+p.name+'!')
    }

    if(!room.piqueOpen)return
    const escaping=activeHiders(room).filter(p=>!p.hidden&&atPique(position(p))&&(!inside||!room.spotted.has(p.id)))
    if(!escaping.length)return
    for(const p of escaping){
      p.saved=true
      sendToNeutral(p)
      room.rescued.add(p.id)
      room.spotted.delete(p.id)
      room.focus.delete(p.id)
      announce(room,'saved',p.name+' se salvou no pique!')
    }
    if(activeHiders(room).length)publish(room)
    else void finish(room,savedHiders(room))
  }
  io.use((socket,next)=>{
    const ip=socketAddress(socket)
    if ((ips.get(ip)||0)>=32||io.engine.clientsCount>300) return next(Error('Limite de conexões atingido.'))
    ips.set(ip,(ips.get(ip)||0)+1)
    next()
  })
  io.on('connection',socket=>{
    const ip=socketAddress(socket)
    let p, greeting=false
    let inputTokens=50, actionTokens=22
    let last=Date.now()
    const consume=(movement)=>{
      const now=Date.now(), elapsed=(now-last)/1000
      last=now
      inputTokens=Math.min(50,inputTokens+elapsed*32)
      actionTokens=Math.min(22,actionTokens+elapsed*5)
      if (movement) {if(inputTokens<1)return false;inputTokens--}
      else {if(actionTokens<1)return false;actionTokens--}
      return true
    }
    const event=(name,fn,auth=true)=>socket.on(name,async(data,ack)=>{
      if (typeof ack!=='function') return
      if (!consume(false)) return ack({error:'Muitas ações. Tente novamente.'})
      if (auth&&!p) return ack({error:'Entre com um apelido primeiro.'})
      try {ack({data:await fn(data??{})})}
      catch(error) {ack({error:error.message})}
    })
    socket.emit('online',online.size)
    event('hello',async data=>{
      if (p||greeting) throw Error('Sessão já iniciada.')
      greeting=true
      try {
        const secret=typeof data.token==='string'&&token.test(data.token)?data.token:randomUUID()
        const id=publicId(secret)
        const name=String(typeof data.name==='string'?data.name:'').trim().replace(/[\p{Cc}\p{Cf}]/gu,'').slice(0,22)
        if (name.length<2) throw Error('Digite um apelido com pelo menos 2 caracteres.')
        const profile=await store.get(id,name)
        if (!socket.connected) return
        online.get(id)?.socket.disconnect(true)
        p={id,name,socket,outfit:profile.outfit??{color:palette[0],hair:0,style:0},settings:profile.settings}
        online.set(id,p)
        presence()
        return {id,token:secret,profile}
      } finally {greeting=false}
    },false)
    event('create',data=>make(p,data.private!==false,data.rules))
    event('training',()=>make(p,true,{min:3,max:4,hide:12,hunt:90},true))
    event('quick',()=> {
      const room=[...rooms.values()].find(r=>!r.private&&r.phase==='lobby'&&r.players.size<r.rules.max)
      return room?join(p,room):make(p,false)
    })
    event('join',data=>{
      const room=rooms.get(typeof data.code==='string'?data.code.trim().toUpperCase():'')
      if (!room||room.training) throw Error('Sala não encontrada. Confira o código.')
      return join(p,room)
    })
    event('leave',()=>leave(p))
    event('ready',()=>{
      if (!p.room||p.room.phase!=='lobby') throw Error('Disponível entre rodadas.')
      p.ready=!p.ready
      publish(p.room)
    })
    event('start',()=>{
      const room=p.room
      if (!room||room.host!==p.id||room.phase!=='lobby') throw Error('Apenas o anfitrião pode iniciar a rodada.')
      if (room.saving) throw Error('Aguarde o resultado da rodada anterior.')
      if (!room.training&&(room.players.size<room.rules.min||[...room.players.values()].some(other=>!other.ready))) throw Error('Aguarde o mínimo de jogadores e todos ficarem prontos.')
      startDraw(room)
    })
    event('rules',data=>{
      const room=p.room
      if (!room||room.training||room.host!==p.id||room.phase!=='lobby') throw Error('Apenas o anfitrião pode alterar as regras entre rodadas.')
      const rules=rulesFor(data)
      if (room.players.size>rules.max) throw Error('A sala já possui mais jogadores que o limite informado.')
      room.rules=rules
      publish(room)
    })
    event('ranking',()=>store.ranking())
    event('history',()=>store.history(p.id))
    event('save',async data=>{
      const profile=await store.get(p.id,p.name)
      const outfit=data.outfit
      const settings=data.settings
      if (outfit&&palette.includes(outfit.color)&&Number.isInteger(outfit.hair)&&outfit.hair>=0&&outfit.hair<=(profile.xp>=250?2:1)&&[0,1].includes(outfit.style)&&(outfit.style===0||profile.xp>=100)) p.outfit={color:outfit.color,hair:outfit.hair,style:outfit.style}
      if (settings) p.settings={volume:limit(settings.volume,0,1,.45),quality:['low','high'].includes(settings.quality)?settings.quality:'high',sensitivity:limit(settings.sensitivity,.3,2,1)}
      await store.save(p.id,p.outfit,p.settings)
      if (p.room) publish(p.room)
      return {outfit:p.outfit,settings:p.settings}
    })
    socket.on('input',data=>{
      if (!consume(true)||!p?.room||!active(p.room)||(!p.alive&&p.neutral?.stage!=='arrived')||!data||typeof data!=='object') return
      p.input={x:limit(data.x,-1,1,0),z:limit(data.z,-1,1,0),yaw:limit(data.yaw,-Math.PI,Math.PI,0),run:data.run===true,crouch:data.crouch===true,jump:data.jump===true}
      p.look={yaw:limit(data.yaw,-Math.PI,Math.PI,0),pitch:limit(data.pitch,-1.45,1.45,0)}
      p.lastInput=Date.now()
    })
    socket.on('interact',()=>{if(p&&consume(false))interact(p)})
    socket.on('disconnect',()=>{
      if (ips.get(ip)===1) ips.delete(ip)
      else ips.set(ip,(ips.get(ip)||1)-1)
      if (p) {leave(p);if(online.get(p.id)===p) online.delete(p.id);presence()}
    })
  })
  const tick=setInterval(()=>{
    const now=Date.now()
    for(const room of rooms.values()){
      if(room.phase==='draw'){
        if(!room.drawRevealed&&now>=room.drawRevealAt){
          room.drawRevealed=true
          publish(room)
        }
        if(now>=room.deadline)start(room)
      } else if(room.phase==='results'&&now>=room.deadline){
        if(canStart(room)){
          room.phase='intermission'
          room.deadline=now+INTERMISSION_MS
          publish(room)
        } else resetLobby(room)
      } else if(room.phase==='intermission'&&now>=room.deadline&&!room.saving){
        if(canStart(room))startDraw(room)
        else resetLobby(room)
      } else if(room.phase==='hide'&&now>=room.deadline){
        room.phase='hunt'
        room.deadline=now+room.rules.hunt*1000
        for(const p of room.players.values()) tell(p,p.role==='seeker'?'VÁ PROCURAR!':'O PROCURADOR ESTÁ SOLTO!','start')
        publish(room)
      } else if(room.phase==='hunt'&&now>=room.deadline){
        void finish(room,savedHiders(room))
      }
      for(const p of room.players.values()){
        if (p.bot&&active(room)) {
          driveBot(p,position(p),room.players.values(),position,
            (from,to)=>seesWholeHead(room.physics,from,to,aimAt(from,to),room.rules.tag),interact,now)
        }
        const spectator=p.neutral?.stage==='arrived'
        if(!active(room)||(!p.alive&&!spectator)||p.hidden||(room.phase==='hide'&&p.role==='seeker')) continue
        if(spectator&&p.anim==='celebrate'&&now<p.neutral.cheerUntil)continue
        const raw=now-p.lastInput<300?p.input:empty
        const input=coverMotion(p,raw,position(p),now)
        const length=Math.hypot(input.x,input.z)
        const speed=spectator?2.8:p.cover?1.35:input.crouch?1.65:input.run?6:3.2
        if(!spectator&&p.grounded&&input.jump&&!p.jumpHeld&&!input.crouch)p.vy=6.5
        p.jumpHeld=input.jump
        p.vy=Math.max(-14,p.vy-22*.05)
        const wasGrounded=p.grounded
        p.grounded=moveInNeutralArea(room,p,{x:input.x/Math.max(1,length)*speed*.05,y:p.vy*.05,z:input.z/Math.max(1,length)*speed*.05})
        if(p.grounded)p.vy=0
        animateMovement(p,input,{now,spectator,length,here:position(p),wasGrounded})
      }
      room.physics.update()
      if(room.phase==='hunt')updateHunt(room,now)
      if(active(room)||room.phase==='ending'||room.phase==='results'){
        const pending=stillWalking(room)
        const arrived=updateNeutral(room,now)
        if(pending)room.physics.update()
        if(room.phase==='ending'&&!stillWalking(room))showCelebration(room)
        else if(arrived)publish(room)
      }
      const all=[...room.players.values()].map(p=>({p,pos:position(p)}))
      for(const {p,pos} of all){
        if (p.bot) continue
        const visible=all.filter(({p:other,pos:target})=>{
          if(room.phase==='draw')return false
          if(room.phase==='results')return room.winners.includes(other.id)
          if(other===p)return true
          if(other.neutral||!active(room))return true
          if(room.phase==='hide'&&p.role==='seeker')return false
          if(!other.alive||other.hidden)return false
          if(p.role!=='seeker')return true
          if(distance(pos,target)>=26)return false
          const eye=headPosition(pos)
          const head=headPosition(target)
          return [head,{...target,y:target.y+.68},{...target,y:target.y+.2}].some(point=>room.physics.clear(eye,point))
        }).map(({pos:target})=>target)
        const spotted=room.phase==='hunt'&&p.role==='seeker'?[...room.spotted]:[]
        p.socket.volatile.emit('snapshot',{positions:visible,doors:[...room.doors],at:now,spotted,marked:room.phase==='hunt'&&room.spotted.has(p.id)})
      }
    }
  },50)
  return ()=>{ clearInterval(tick); for(const room of rooms.values())room.physics.free();rooms.clear() }
}
