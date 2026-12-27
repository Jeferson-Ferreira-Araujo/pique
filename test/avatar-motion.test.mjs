import assert from 'node:assert/strict'
import {test} from 'node:test'
import {animateMovement,coverMotion,toggleCover} from '../server/avatar-motion.mjs'

const input={x:0,z:0,run:false,jump:false,crouch:false}
const here={x:-6.5,y:0,z:-5}
const tick=(p,action,now,overrides={})=>animateMovement(p,action,{
  now,spectator:false,length:Math.hypot(action.x,action.z),here,wasGrounded:true,...overrides
})

test('cobertura entra, permite deslocamento lateral e sai ao se afastar',()=>{
  const p={grounded:true,look:{yaw:0},input:{...input,crouch:true},yaw:0,lastInput:0}
  toggleCover(p,here,0)
  assert.ok(p.cover)
  tick(p,input,100)
  assert.equal(p.anim,'coverEnterLow')
  const lateral=coverMotion(p,{...input,z:1},here,1600)
  assert.equal(Math.abs(lateral.x),0)
  tick(p,lateral,1600)
  assert.match(p.anim,/crouch(Left|Right)/)
  coverMotion(p,{...input,x:1},here,1800)
  assert.equal(p.cover,null)
  tick(p,input,1820)
  assert.equal(p.anim,'coverExitLow')
})

test('o movimento distingue salto, queda, aterrissagem e parada da corrida',()=>{
  const p={grounded:false,look:{yaw:0},yaw:0,lastInput:0,vy:4}
  tick(p,input,100,{here:{...here,y:.8}})
  assert.equal(p.anim,'jump')
  p.vy=-4
  tick(p,input,200,{here:{...here,y:1.5}})
  assert.equal(p.anim,'fall')
  p.grounded=true
  tick(p,input,600,{wasGrounded:false})
  assert.equal(p.anim,'land')
  tick(p,{...input,x:1,run:true},700)
  assert.equal(p.anim,'land')
  tick(p,{...input,x:1,run:true},4000)
  assert.equal(p.anim,'run')
  tick(p,input,4100)
  assert.equal(p.anim,'runStop')
  p.airPeak=1.5
  tick(p,{...input,x:1,run:true},4200,{wasGrounded:false})
  assert.equal(p.anim,'roll')
})

test('parado usa o idle neutro e agachado combina postura e direção',()=>{
  const p={grounded:true,look:{yaw:Math.PI/2},yaw:0,lastInput:0,anim:'idle'}
  tick(p,input,30000)
  assert.equal(p.anim,'idle')
  for(const [x,z,expected] of [
    [0,0,'crouch'],[-1,0,'crouchForward'],[1,0,'crouchBackward'],
    [0,-1,'crouchStrafeRight'],[0,1,'crouchStrafeLeft'],[0,0,'crouch']
  ]){
    tick(p,{...input,x,z,crouch:true},30001)
    assert.equal(p.anim,expected)
  }
})
