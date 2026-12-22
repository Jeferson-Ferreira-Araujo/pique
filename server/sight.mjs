import {eyeHeight} from '../shared/map.mjs'

export function headPosition(player) {
  return {x:player.x,y:player.y+eyeHeight(player.anim),z:player.z}
}

export function seesWholeHead(physics,observer,target,look,range) {
  const eye=headPosition(observer)
  const center=headPosition(target)
  const dx=center.x-eye.x, dy=center.y-eye.y, dz=center.z-eye.z
  const distance=Math.hypot(dx,dy,dz)
  const horizontal=Math.hypot(dx,dz)
  if(distance<.1||distance>range||horizontal<.01)return false

  const forwardX=-Math.sin(look.yaw)*Math.cos(look.pitch)
  const forwardY=Math.sin(look.pitch)
  const forwardZ=-Math.cos(look.yaw)*Math.cos(look.pitch)
  const scale=target.anim==='crouch'?.68:1
  const sideX=dz/horizontal*.27,sideZ=-dx/horizontal*.27
  const points=[
    center,
    {...center,y:center.y+.31*scale},
    {...center,y:center.y-.28*scale},
    {x:center.x+sideX,y:center.y,z:center.z+sideZ},
    {x:center.x-sideX,y:center.y,z:center.z-sideZ}
  ]
  return points.every(point=>{
    const x=point.x-eye.x,y=point.y-eye.y,z=point.z-eye.z
    const alignment=(x*forwardX+y*forwardY+z*forwardZ)/Math.hypot(x,y,z)
    return alignment>=Math.cos(Math.PI/9)&&physics.clear(eye,point)
  })
}

export function aimAt(observer,target) {
  const eye=headPosition(observer), head=headPosition(target)
  const x=head.x-eye.x,z=head.z-eye.z
  return {yaw:Math.atan2(-x,-z),pitch:Math.atan2(head.y-eye.y,Math.hypot(x,z))}
}
