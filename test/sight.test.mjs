import assert from 'node:assert/strict'
import { test } from 'node:test'
import {aimAt, seesWholeHead} from '../server/sight.mjs'
import {createPhysics} from '../server/physics.mjs'

test('avistamento exige a cabeça inteira na mira, de qualquer lado',()=>{
  const open={clear:()=>true}
  const standing={x:0,y:0,z:5,anim:'idle'}
  const target={x:0,y:0,z:0,anim:'idle'}
  assert.equal(seesWholeHead(open,standing,target,aimAt(standing,target),14),true)
  const behind={...standing,z:-5}
  assert.equal(seesWholeHead(open,behind,target,aimAt(behind,target),14),true)
  assert.equal(seesWholeHead(open,standing,target,{yaw:Math.PI,pitch:0},14),false)
  assert.equal(seesWholeHead(open,standing,target,{yaw:0,pitch:-.48},14),false)
  assert.equal(seesWholeHead({clear:(_,point)=>point.y>1.15},standing,target,aimAt(standing,target),14),false)
})

test('paredes e portas fechadas bloqueiam a identificação',()=>{
  const physics=createPhysics()
  try{
    const seeker={x:-10,y:0,z:0,anim:'idle'}
    const hider={x:-10,y:0,z:-3.5,anim:'idle'}
    const look=aimAt(seeker,hider)
    assert.equal(seesWholeHead(physics,seeker,hider,look,14),false)
    physics.door('rosa',true)
    physics.update()
    assert.equal(seesWholeHead(physics,seeker,hider,look,14),true)
  }finally{physics.free()}
})
