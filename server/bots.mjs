import {pique} from '../shared/map.mjs'
import {routeTo} from './navigation.mjs'
import {aimAt} from './sight.mjs'

const hideouts=[
  {id:'caixa',x:-4,z:8.35,container:true},
  {id:'caixa2',x:3.35,z:-4.8,container:true},
  {id:'garagem',x:-10,z:4.6,container:true},
  {id:'galpao',x:11,z:-18,container:true},
  {id:'muro-oeste',x:-12.2,z:8.7},
  {id:'quintal-azul',x:7.8,z:-10.9},
  {id:'arvore-norte',x:5,z:-13.1},
  {id:'muro-leste',x:12,z:9.8}
]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

export function chooseHideout(room,bot,here,now,random=Math.random){
  const ai=bot.bot
  const occupied=new Set([...room.players.values()]
    .filter(player=>player!==bot)
    .flatMap(player=>[player.hidden,player.bot?.hidePlan?.id]))
  const candidates=hideouts.filter(spot=>!occupied.has(spot.id)&&!ai.failedHides?.has(spot.id))
  const budget=Math.max(5,(room.deadline-now)/1000*4.8)
  const ranked=candidates.map(spot=>{
    const cover=!room.physics.clear({...pique,y:1.27},{...spot,y:.85})
    return {spot,score:Math.min(17,distance(pique,spot))*.45-distance(here,spot)*.15+
      (cover?3:0)+(spot.container?1:0)+(spot.id===ai.lastHide?-9:0)+random()*3}
  }).sort((a,b)=>b.score-a.score)
  for(const {spot} of ranked){
    const route=routeTo(here,spot,room.doors)
    if(!route.length)continue
    let previous=here,cost=0
    for(const [x,z] of route){
      const next={x,z}
      cost+=distance(previous,next)
      previous=next
    }
    if(cost<=budget)return {...spot,route}
  }
  return null
}

function driveHider(bot,here,interact,now){
  const ai=bot.bot
  if(!ai.hidePlan&&now>=ai.hidePlanAt){
    ai.hidePlan=chooseHideout(bot.room,bot,here,now)
    ai.hidePlanAt=now+850
    ai.hideProgressAt=now
    ai.hideProgress=here
  }
  const plan=ai.hidePlan
  if(plan&&distance(here,ai.hideProgress)>.4){
    ai.hideProgress=here
    ai.hideProgressAt=now
  }
  if(plan&&distance(here,plan)<.31){
    ai.lastHide=plan.id
    if(plan.container&&!bot.hidden){
      interact(bot)
      if(!bot.hidden){
        ai.failedHides.add(plan.id)
        ai.hidePlan=null
      }
    }
  }else if(plan&&now-ai.hideProgressAt>1500){
    ai.failedHides.add(plan.id)
    ai.hidePlan=null
  }
  const route=ai.hidePlan?.route??[]
  while(route.length&&distance(here,{x:route[0][0],z:route[0][1]})<.28)route.shift()
  const [x,z]=route[0]??[here.x,here.z]
  const length=distance(here,{x,z})
  bot.input={x:length?(x-here.x)/Math.max(length,.3):0,z:length?(z-here.z)/Math.max(length,.3):0,run:length>.6,crouch:!length}
  if(length)bot.look=aimAt(here,{x,y:here.y,z,anim:here.anim})
  bot.lastInput=now
}
const patrol=[
  [-2,10],[-4,8.35],[-2,7],[0,0],[2,-4.8],[3.35,-4.8],
  [2,-8],[0,-15],[-3,-9],[-2,1],[-6,3],[-8.45,3],[-6,3],[0,9]
]

export function driveBot(bot,here,players,position,visible,interact,now) {
  const room=bot.room
  const ai=bot.bot
  if (!bot.alive) return
  if (room.phase==='hide'&&bot.role==='seeker') return

  const seeking=bot.role==='seeker'
  if(!seeking&&room.phase==='hunt'&&room.piqueOpen){
    const seeker=room.players.get(room.seeker)
    const threat=position(seeker)
    const distance=Math.hypot(threat.x-here.x,threat.z-here.z)
    const imminent=distance<7||room.spotted.has(bot.id)
    const chance=now-room.piqueOpenedAt>11000+ai.index*4500&&Math.hypot(threat.x-pique.x,threat.z-pique.z)>6
    if(!ai.escaping&&(imminent||chance)){
      ai.escaping=true
      if(bot.hidden)interact(bot)
    }
    if(ai.escaping){
      escape(bot,here,threat,now)
      return
    }
  }
  if(bot.hidden)return
  if(!seeking){driveHider(bot,here,interact,now);return}
  const returning=seeking&&room.spotted.size>0
  let target
  if (seeking&&!returning) {
    if(ai.returning)ai.trail.length=0
    const last=ai.trail.at(-1)??[pique.x,pique.z]
    if(Math.hypot(last[0]-here.x,last[1]-here.z)>.55)ai.trail.push([here.x,here.z])
    let closest=room.rules.tag
    for (const player of players) {
      if (!player.alive||player.role!=='hider'||player.hidden) continue
      const pos=position(player)
      const distance=Math.hypot(pos.x-here.x,pos.z-here.z)
      if (distance>=closest||!visible(here,pos)) continue
      target=pos
      closest=distance
    }
  }
  ai.returning=returning

  const route=patrol
  const next=returning?(ai.trail.at(-1)??[pique.x,pique.z]):route[ai.waypoint]
  const [x,z]=target?[target.x,target.z]:next
  const distance=Math.hypot(x-here.x,z-here.z)
  const arrived=distance<(target?2:.35)
  if(arrived&&returning) {
    if(ai.trail.length)ai.trail.pop()
    else interact(bot)
  } else if (arrived&&!target) {
    ai.waypoint=(ai.waypoint+1)%route.length
    interact(bot)
  }
  bot.look=aimAt(here,target??{x,y:here.y,z,anim:here.anim})
  bot.input={
    x:arrived?0:(x-here.x)/distance,
    z:arrived?0:(z-here.z)/distance,
    run:Boolean(target||returning)
  }
  bot.lastInput=now
}

function escape(bot,here,threat,now) {
  const {room,bot:ai}=bot
  if(now>=ai.planAt){
    ai.planAt=now+650
    ai.route=routeTo(here,pique,room.doors,node=>{
      const d=Math.hypot(threat.x-node.x,threat.z-node.z)
      if(d>=10)return 0
      const exposed=room.physics.clear({...threat,y:threat.y+1.25},{...node,y:1.25})
      return exposed?(10-d)*.32:0
    })
  }
  while(ai.route.length&&Math.hypot(here.x-ai.route[0][0],here.z-ai.route[0][1])<.31)ai.route.shift()
  const [x,z]=ai.route[0]??[here.x,here.z]
  const length=Math.hypot(x-here.x,z-here.z)
  bot.input={x:length?(x-here.x)/length:0,z:length?(z-here.z)/length:0,run:true}
  if(length)bot.look=aimAt(here,{x,y:here.y,z,anim:here.anim})
  bot.lastInput=now
}
