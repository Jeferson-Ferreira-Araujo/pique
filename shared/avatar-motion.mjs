import animations from './animation-catalog.json' with {type:'json'}

export const animationDuration=state=>animations[state]?.duration??0

export function lateralAnimation(prefix,lateral){
  return prefix+(lateral<0?'Left':'Right')
}

export function crouchAnimation(lateral,forward){
  if(Math.hypot(lateral,forward)<=.05)return 'crouch'
  if(Math.abs(lateral)>Math.abs(forward))return lateralAnimation('crouchStrafe',lateral)
  return forward<0?'crouchBackward':'crouchForward'
}
