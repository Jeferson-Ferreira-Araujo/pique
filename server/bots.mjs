import {pique} from '../shared/map.mjs'
import {routeTo} from './navigation.mjs'
import {aimAt} from './sight.mjs'

const crateRoute=[[-2,10],[-4,8.35]]
const yardRoute=[[2,9],[2,-4.8],[3.35,-4.8]]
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

  const route=seeking?patrol:ai.index===0?crateRoute:yardRoute
  const next=returning?(ai.trail.at(-1)??[pique.x,pique.z]):route[ai.waypoint]
  const [x,z]=target?[target.x,target.z]:next
  const distance=Math.hypot(x-here.x,z-here.z)
  const arrived=distance<(target?2:.35)
  if(arrived&&returning) {
    if(ai.trail.length)ai.trail.pop()
    else interact(bot)
  } else if (arrived&&!target) {
    ai.waypoint=(ai.waypoint+1)%route.length
    if(seeking||ai.waypoint===0)interact(bot)
  }
  bot.look=aimAt(here,target??{x,y:here.y,z,anim:here.anim})
  bot.input={
    x:arrived?0:(x-here.x)/distance,
    z:arrived?0:(z-here.z)/distance,
    run:seeking&&Boolean(target||returning),
    crouch:!seeking&&arrived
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
