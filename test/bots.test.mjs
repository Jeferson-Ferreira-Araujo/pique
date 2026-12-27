import assert from 'node:assert/strict'
import {test} from 'node:test'
import {chooseHideout} from '../server/bots.mjs'
import {createPhysics} from '../server/physics.mjs'

test('bots variam esconderijos alcançáveis e respeitam a reserva de outro bot',()=>{
  const physics=createPhysics()
  try{
    const a={bot:{}},b={bot:{}}
    const room={doors:new Set(),deadline:12000,physics,players:new Map([[1,a],[2,b]])}
    const start={x:-4,z:11}
    const first=chooseHideout(room,a,start,0,()=>.5)
    assert.ok(first?.route.length)
    assert.notEqual(first.id,'caixa')
    a.bot.hidePlan=first
    const second=chooseHideout(room,b,{x:4,z:11},0,()=>.5)
    assert.ok(second?.route.length)
    assert.notEqual(second.id,first.id)
    a.bot.lastHide=first.id
    a.bot.hidePlan=null
    const next=chooseHideout(room,a,start,0,()=>.5)
    assert.ok(next?.route.length)
    assert.notEqual(next.id,first.id)
  }finally{physics.free()}
})
