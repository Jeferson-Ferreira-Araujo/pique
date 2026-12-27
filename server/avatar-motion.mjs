import {animationDuration,crouchAnimation,lateralAnimation} from '../shared/avatar-motion.mjs'
import {nearbyCover} from '../shared/map.mjs'

function gesture(player,state,now){
  player.gesture={state,until:now+animationDuration(state)*1000}
}

export function toggleCover(player,here,now){
  if(!player.grounded||player.bot)return
  if(player.cover){
    gesture(player,player.cover.low?'coverExitLow':'coverExit',now)
    player.cover=null
    return
  }
  const normal=nearbyCover(here)
  if(!normal)return
  const low=player.input.crouch
  player.cover={...normal,low}
  gesture(player,low?'coverEnterLow':'coverEnter',now)
}

export function coverMotion(player,input,here,now){
  const cover=player.cover
  if(!cover)return input
  const wall=nearbyCover(here)
  const lateral=input.x*cover.z-input.z*cover.x
  const normalMotion=input.x*cover.x+input.z*cover.z
  if(!wall||wall.x!==cover.x||wall.z!==cover.z||normalMotion>.6||input.jump){
    toggleCover(player,here,now)
    return input
  }
  return {...input,x:lateral*cover.z,z:-lateral*cover.x,run:false,crouch:cover.low}
}

export function animateMovement(p,input,{now,spectator,length,here,wasGrounded}){
  const previousYaw=p.yaw
  if(p.cover)p.yaw=Math.atan2(p.cover.x,p.cover.z)
  else if(now-p.lastInput<300)p.yaw=Math.atan2(-Math.sin(p.look.yaw),-Math.cos(p.look.yaw))
  const moving=length>.05
  const delta=p.yaw-previousYaw
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta))
  if(!spectator&&!p.grounded&&here.y>.08){
    p.airPeak=Math.max(p.airPeak??here.y,here.y)
    p.gesture=null
    p.anim=p.vy>0?'jump':'fall'
    return
  }
  if(p.grounded){
    const drop=(p.airPeak??here.y)-here.y
    if(!spectator&&!wasGrounded&&drop>1.05){
      gesture(p,moving&&input.run?'roll':'land',now)
    }
    p.airPeak=null
  }

  if(p.gesture?.until<=now)p.gesture=null
  if(!moving&&!p.cover&&!input.crouch&&!p.gesture){
    if(p.anim==='run')gesture(p,'runStop',now)
    else if(Math.abs(turn)>.58)gesture(p,turn<0?'turnRight':'turnLeft',now)
  }
  if((moving||input.crouch)&&p.gesture&&['runStop','turnLeft','turnRight'].includes(p.gesture.state))p.gesture=null

  if(p.gesture){
    p.anim=p.gesture.state
    return
  }
  const lateral=p.cover?input.x*p.cover.z-input.z*p.cover.x:
    input.x*Math.cos(p.look.yaw)-input.z*Math.sin(p.look.yaw)
  if(p.cover){
    p.anim=moving?lateralAnimation(p.cover.low?'crouch':'cover',lateral):p.cover.low?'crouchCover':'coverIdle'
  }else if(input.crouch&&!spectator){
    const forward=-input.x*Math.sin(p.look.yaw)-input.z*Math.cos(p.look.yaw)
    p.anim=crouchAnimation(lateral,forward)
  }else{
    p.anim=moving?(input.run&&!spectator?'run':'walk'):'idle'
  }
}
