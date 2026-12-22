import RAPIER from '@dimforge/rapier3d-compat'
import {blocks,spots} from '../shared/map.mjs'
await RAPIER.init()
export function createPhysics() {
  const world = new RAPIER.World({x:0,y:-22,z:0})
  const box = ({x,y,z,w,h,d}) => world.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z))
  for (const block of blocks) box(block)
  box({x:0,y:-.25,z:0,w:39,h:.5,d:47})
  const doors = new Map(spots.filter(s=>s.kind==='door').map(s=>[s.id,box({...s,y:s.h/2})]))
  const sensors=new Set()
  const doorHandles=new Set([...doors.values()].map(door=>door.handle))
  const controller = world.createCharacterController(.025)
  controller.enableSnapToGround(.13)
  world.step()
  return {
    spawn(x,z) {
      const collider=world.createCollider(RAPIER.ColliderDesc.cuboid(.30,.75,.30).setTranslation(x,.78,z).setSensor(true))
      sensors.add(collider.handle)
      return collider
    },
    remove(collider) {
      sensors.delete(collider.handle)
      world.removeCollider(collider,true)
    },
    door(id,open) { doors.get(id).setEnabled(!open) },
    update() { world.step() },
    move(collider,motion,options) {
      if(options){
        const {neutralBodies,passDoors}=options
        controller.computeColliderMovement(collider,motion,0,undefined,obstacle=>{
          if(passDoors&&doorHandles.has(obstacle.handle))return false
          return !sensors.has(obstacle.handle)||neutralBodies.has(obstacle.handle)
        })
      } else controller.computeColliderMovement(collider,motion,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS)
      const p = collider.translation()
      const m = controller.computedMovement()
      collider.setTranslation({x:p.x+m.x,y:p.y+m.y,z:p.z+m.z})
      return controller.computedGrounded()
    },
    clear(a,b) {
      const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
      const length=Math.hypot(dx,dy,dz)
      if (length<.05) return true
      return !world.castRay(new RAPIER.Ray(a,{x:dx/length,y:dy/length,z:dz/length}),length-.025,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS)
    },
    free() { controller.free(); world.free() }
  }
}
