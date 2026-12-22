import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPhysics } from '../server/physics.mjs'

test('Rapier bloqueia parede e permite entrar pela porta somente quando aberta',()=>{
  const physics=createPhysics()
  try{
    const player=physics.spawn(-10,0)
    const step=()=>{
      physics.move(player,{x:0,y:-.035,z:-.18})
      physics.update()
    }
    for(let i=0;i<25;i++)step()
    assert.ok(player.translation().z>-2)
    assert.equal(physics.clear({x:-10,y:1.1,z:-1},{x:-10,y:1.1,z:-3}),false)
    physics.door('rosa',true)
    physics.update()
    assert.equal(physics.clear({x:-10,y:1.1,z:-1},{x:-10,y:1.1,z:-3}),true)
    for(let i=0;i<22;i++)step()
    assert.ok(player.translation().z<-4)
    assert.ok(player.translation().y>.73)
  }finally{physics.free()}
})
