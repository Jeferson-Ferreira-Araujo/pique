import {neutralSpawn,neutralZone,spots,insideNeutral} from '../shared/map.mjs'
import {routeTo} from './navigation.mjs'

const WALK_PER_TICK=.16
const SLOT_TOLERANCE=.09
const allDoors=new Set(spots.filter(spot=>spot.kind==='door').map(spot=>spot.id))
const distanceTo=(point,goal)=>Math.hypot(point.x-goal.x,point.z-goal.z)
export function moveInNeutralArea(room,player,motion,passDoors=false) {
  const here=player.body.translation()
  const confined=player.neutral?.stage==='arrived'
  const xLimit=neutralZone.width/2-.4
  const zLimit=neutralZone.depth/2-.4
  const bound=(number,center,limit)=>Math.max(center-limit,Math.min(center+limit,number))
  const next={
    x:confined?bound(here.x+motion.x,neutralZone.x,xLimit):here.x+motion.x,
    z:confined?bound(here.z+motion.z,neutralZone.z,zLimit):here.z+motion.z
  }
  const collides=insideNeutral(next,.31)
  if(!collides&&!passDoors&&player.neutral)return room.physics.move(player.body,motion)
  const neutralBodies=new Set()
  for(const other of room.players.values()){
    if(other===player)continue
    const sameZone=collides&&insideNeutral(other.body.translation())
    if(sameZone&&(other.neutral||other.alive)){
      neutralBodies.add(other.body.handle)
    } else if(!player.neutral&&other.alive){
      neutralBodies.add(other.body.handle)
    }
  }
  return room.physics.move(player.body,{x:next.x-here.x,y:motion.y,z:next.z-here.z},{neutralBodies,passDoors})
}

export function sendToNeutral(player) {
  if(player.neutral)return
  const [x,z]=neutralSpawn(player.neutralSlot)
  const side=Math.sign(z-neutralZone.z)
  const entry={x,z:neutralZone.z+side*(neutralZone.depth/2+.58)}
  player.neutral={stage:'approach',goal:{x,z},entry,route:[],planAt:0,passDoors:false}
  player.alive=false
  player.hidden=null
  player.cover=null
  player.gesture=null
  player.anim='walk'
}

export function updateNeutral(room,now){
  const walkers=[...room.players.values()].filter(player=>player.neutral)
  let arrived=false

  for(const player of walkers){
    const walk=player.neutral
    if(walk.stage==='arrived'){
      if(player.anim==='celebrate'&&room.phase!=='results'&&now>=walk.cheerUntil)player.anim='idle'
      continue
    }
    const here=player.body.translation()
    if(walk.stage==='approach'&&distanceTo(here,walk.entry)<=SLOT_TOLERANCE&&
        !walkers.some(other=>other.neutral.stage==='enter')){
      walk.stage='enter'
      walk.movedAt=now
      walk.route=[[walk.goal.x,walk.goal.z]]
      walk.passDoors=false
    }
    if(walk.stage==='enter'&&(distanceTo(here,walk.goal)<=SLOT_TOLERANCE
      ||(insideNeutral(here,-.4)&&now-(walk.movedAt??now)>900))){
      walk.stage='arrived'
      arrived=true
      walk.cheerUntil=now+1800
      player.anim=player.saved?'celebrate':'idle'
      player.yaw=Math.PI+.55
      continue
    }
    if(walk.stage==='approach'&&distanceTo(here,walk.entry)>SLOT_TOLERANCE&&now>=walk.planAt){
      const avoidZone=point=>insideNeutral(point,.2)?10:0
      walk.planAt=now+650
      if(!walk.passDoors){
        walk.route=routeTo(here,walk.entry,room.doors,avoidZone,.33)
        // Keep a required door pass for this approach, including during replans.
        walk.passDoors=!walk.route.length
      }
      if(walk.passDoors)walk.route=routeTo(here,walk.entry,allDoors,avoidZone,.31)
    }
    while(walk.route.length&&distanceTo(here,{x:walk.route[0][0],z:walk.route[0][1]})<=SLOT_TOLERANCE)walk.route.shift()
    const [x,z]=walk.route[0]??[here.x,here.z]
    const dx=x-here.x,dz=z-here.z
    const fraction=WALK_PER_TICK/Math.max(WALK_PER_TICK,Math.hypot(dx,dz))
    const next={x:here.x+dx*fraction,z:here.z+dz*fraction}
    player.vy=Math.max(-14,(player.vy??0)-1.1)
    player.grounded=moveInNeutralArea(room,player,{x:next.x-here.x,y:player.vy*.05,z:next.z-here.z},walk.passDoors)
    if(distanceTo(here,player.body.translation())>.03)walk.movedAt=now
    if(player.grounded)player.vy=0
    player.anim=dx||dz?'walk':'idle'
    if(dx||dz)player.yaw=Math.atan2(dx,dz)
  }
  return arrived
}
