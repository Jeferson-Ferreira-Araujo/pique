import assert from 'node:assert/strict'
import { test } from 'node:test'
import { routeTo } from '../server/navigation.mjs'
import { createPhysics } from '../server/physics.mjs'

test('a rota contorna a casa e respeita as paredes',()=>{
  const physics=createPhysics()
  try {
    const from={x:-10,z:-1},goal={x:-10,z:-9}
    const route=routeTo(from,goal,new Set())
    assert.deepEqual(route.at(-1),[goal.x,goal.z])
    assert.ok(route.some(([x])=>Math.abs(x-from.x)>3))
    let previous={...from,y:1.25}
    for(const [x,z] of route){
      const next={x,z,y:1.25}
      assert.ok(physics.clear(previous,next))
      previous=next
    }
  }finally{physics.free()}
})
