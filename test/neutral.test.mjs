import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPhysics } from '../server/physics.mjs'
import { sendToNeutral, updateNeutral, moveInNeutralArea } from '../server/neutral.mjs'
import { neutralSpawn, spawns, insideNeutral } from '../shared/map.mjs'

test('salvos e capturados caminham de onde estavam e ocupam lugares separados',()=>{
  const physics=createPhysics()
  try{
    const rescued={body:physics.spawn(0,13),neutralSlot:2,saved:true}
    const captured={body:physics.spawn(-10,-4),neutralSlot:3,saved:false}
    const room={physics,doors:new Set(),phase:'hunt',players:new Map([[1,rescued],[2,captured]])}
    // This active player overlaps the walker's starting point.
    const active=physics.spawn(0,13)
    for(const p of room.players.values())sendToNeutral(p)
    assert.equal(rescued.body.translation().x,0)
    assert.equal(captured.body.translation().x,-10)
    for(let tick=0;tick<320;tick++){
      const before=[...room.players.values()].map(p=>p.body.translation())
      updateNeutral(room,tick*50)
      physics.update()
      for(const [index,p] of [...room.players.values()].entries()){
        const after=p.body.translation()
        assert.ok(Math.hypot(before[index].x-after.x,before[index].z-after.z)<=.22)
      }
    }
    for(const p of room.players.values()){
      assert.equal(p.neutral.stage,'arrived')
      const [x,z]=neutralSpawn(p.neutralSlot)
      assert.ok(Math.hypot(x-p.body.translation().x,z-p.body.translation().z)<.1)
    }
    assert.equal(active.translation().x,0)
    assert.equal(active.translation().z,13)
  }finally{physics.free()}
})

test('só colide com os outros personagens da zona neutra',()=>{
  const physics=createPhysics()
  try{
    const guest=physics.spawn(9,18)
    const another=physics.spawn(10,18)
    const motion={x:1,y:0,z:0}
    const x=()=>guest.translation().x
    physics.update()
    physics.move(guest,motion,{neutralBodies:new Set([another.handle]),passDoors:false})
    assert.ok(x()<9.5)
    physics.move(guest,motion,{neutralBodies:new Set(),passDoors:false})
    assert.ok(x()>10)
  }finally{physics.free()}
})


test('todas as vagas da zona neutra são acessíveis, inclusive junto a uma parede',()=>{
  const physics=createPhysics()
  try{
    const players=new Map(spawns.slice(1).map(([x,z],index)=>[index,{
      body:physics.spawn(x,z),neutralSlot:index+1,saved:true
    }]))
    const room={physics,doors:new Set(),phase:'ending',players}
    for(const p of players.values())sendToNeutral(p)
    for(let tick=0;tick<500;tick++){
      updateNeutral(room,tick*50)
      physics.update()
    }
    for(const p of players.values()){
      assert.equal(p.neutral.stage,'arrived')
      const [x,z]=neutralSpawn(p.neutralSlot)
      assert.ok(Math.hypot(x-p.body.translation().x,z-p.body.translation().z)<.1)
    }
  }finally{physics.free()}
})


test('o espectador pode se mover sem sair e bloqueia quem entra pela abertura',()=>{
  const physics=createPhysics()
  try{
    const spectator={body:physics.spawn(9,18),neutral:{stage:'arrived'}}
    const active={body:physics.spawn(9,15.4),alive:true}
    const room={physics,players:new Map([[1,spectator],[2,active]])}
    physics.update()
    for(let i=0;i<20;i++){
      moveInNeutralArea(room,active,{x:0,y:0,z:.2})
      physics.update()
    }
    assert.ok(active.body.translation().z>16&&active.body.translation().z<17.5)
    for(let i=0;i<30;i++){
      moveInNeutralArea(room,spectator,{x:0,y:0,z:.25})
      physics.update()
    }
    assert.ok(spectator.body.translation().z>19)
    assert.ok(insideNeutral(spectator.body.translation(),-.3))
  }finally{physics.free()}
})
