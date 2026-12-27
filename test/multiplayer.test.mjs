import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { test } from 'node:test'
import { io } from 'socket.io-client'
import { neutralZone } from '../shared/map.mjs'
import { aimAt } from '../server/sight.mjs'
import { createApplication } from '../server/index.mjs'

async function until(predicate,timeout=5000){
  const deadline=Date.now()+timeout
  while(Date.now()<deadline){
    const result=predicate()
    if(result)return result
    await wait(25)
  }
  assert.fail('Estado esperado não foi recebido dentro do prazo.')
}
const command=(client,event,data={})=>new Promise((resolve,reject)=>{
  client.socket.timeout(2500).emit(event,data,(error,reply)=>{
    if(error||reply?.error)reject(Error(reply?.error??error.message))
    else resolve(reply.data)
  })
})
async function connect(url,name){
  const socket=io(url,{transports:['websocket'],autoConnect:false,forceNew:true,reconnection:false})
  const client={socket,online:0,room:null,snapshot:null}
  client.events=[]
  socket.on('round-event',event=>client.events.push(event))
  client.phases=[]
  socket.on('room',room=>{client.room=room;client.phases.push(room.phase)})
  socket.on('profile',profile=>{client.profile=profile})
  socket.on('snapshot',snapshot=>{client.snapshot=snapshot})
  socket.on('online',count=>{client.online=count})
  const connected=once(socket,'connect')
  socket.connect()
  await connected
  const {id,token}=await command(client,'hello',{name})
  client.id=id
  client.token=token
  client.position=()=>client.snapshot?.positions.find(p=>p.id===id)
  return client
}
async function move(client,x,z,predicate,timeout){
  const send=()=>client.socket.emit('input',{x,z,pitch:-1.45})
  send()
  const interval=setInterval(send,60)
  try{await until(()=>client.position()&&predicate(client.position()),timeout)}
  finally{clearInterval(interval);client.socket.emit('input',{x:0,z:0,pitch:-1.45})}
}
async function aim(client,target,timeout=3000){
  const send=()=>client.socket.emit('input',{x:0,z:0,...aimAt(client.position(),target())})
  send()
  const interval=setInterval(send,50)
  try{await until(()=>client.snapshot.spotted.length,timeout)}
  finally{clearInterval(interval)}
}
async function returnToPique(client){
  const done=()=>client.room.phase!=='hunt'||!client.room.players.find(player=>player.id===client.id)?.alive
  if(!done()&&client.position().z<12.8)await move(client,0,1,p=>p.z>=12.8||done())
  if(!done()&&Math.abs(client.position().x)>1)await move(client,-Math.sign(client.position().x),0,p=>Math.abs(p.x)<1||done())
}
test('clientes WebSocket criam sala, escondem, encontram, pontuam e alternam o procurador',async t=>{
  const app=await createApplication({database:process.env.TEST_DATABASE_URL||''})
  app.server.listen(0,'127.0.0.1')
  await once(app.server,'listening')
  const url='http://127.0.0.1:'+app.server.address().port
  const clients=[]
  t.after(async()=>{for(const c of clients)c.socket.disconnect();await app.close()})
  const a=await connect(url,'Duda');clients.push(a)
  const b=await connect(url,'Beto');clients.push(b)
  await until(()=>a.online===2)
  const {code}=await command(a,'create',{private:true,rules:{min:2,max:4,hide:4,hunt:13}})
  await assert.rejects(command(b,'join',{code:'XXXXXX'}),/não encontrada/)
  await command(b,'join',{code:code.toLowerCase()})
  await assert.rejects(command(b,'start'),/anfitrião/)
  await assert.rejects(command(a,'start'),/mínimo/)
  await Promise.all([command(a,'ready'),command(b,'ready')])
  await command(a,'start')
  await until(()=>a.room.phase==='draw'&&b.room.phase==='draw')
  assert.ok(a.room.players.every(p=>!p.role))
  assert.equal(a.room.drawPool.length,2)
  await until(()=>a.room.phase==='draw'&&a.room.players.some(p=>p.role==='seeker'))
  await until(()=>a.room.phase==='hide'&&b.room.phase==='hide')
  const seeker=a.room.players.find(p=>p.role==='seeker').id===a.id?a:b
  const hider=seeker===a?b:a
  await until(()=>seeker.snapshot?.positions.length===1&&hider.position()?.x===-4)
  seeker.socket.emit('input',{x:-1,z:-1,run:true})
  await wait(130)
  assert.equal(seeker.position().z,13)
  assert.equal(seeker.snapshot.positions.some(p=>p.id===hider.id),false)
  await move(hider,0,-1,p=>p.z<8.35)
  hider.socket.emit('interact')
  await until(()=>hider.position()?.hidden==='caixa')
  await until(()=>seeker.room.phase==='hunt')
  assert.equal(seeker.snapshot.positions.some(p=>p.id===hider.id),false)
  hider.socket.emit('interact')
  await until(()=>seeker.snapshot.positions.some(p=>p.id===hider.id))
  await Promise.all([move(seeker,-1,0,p=>p.x< -3.7),move(hider,0,1,p=>p.z>9.0)])
  await until(()=>seeker.snapshot.positions.find(p=>p.id===hider.id)?.z>9)
  await move(seeker,0,-1,p=>p.z<10.2)
  seeker.socket.emit('input',{yaw:Math.PI})
  await wait(300)
  assert.deepEqual(seeker.snapshot.spotted,[])
  await move(seeker,0,1,p=>p.z>11.5)
  await aim(seeker,()=>hider.position())
  assert.deepEqual(seeker.snapshot.spotted,[hider.id])
  assert.deepEqual(hider.snapshot.spotted,[])
  await until(()=>hider.events.some(event=>event.kind==='sighted'&&event.message.includes(hider.room.players.find(p=>p.id===hider.id).name)))
  seeker.socket.emit('interact')
  await wait(150)
  assert.equal(seeker.room.remaining,1)
  const phaseStart=hider.phases.length
  await returnToPique(seeker)
  await until(()=>a.room.phase==='results'&&b.room.phase==='results')
  assert.equal(hider.room.players.find(p=>p.id===hider.id).neutral,null)
  assert.ok(!hider.phases.slice(phaseStart).includes('ending'))
  assert.deepEqual(a.room.winners,[seeker.id])
  const celebrationDeadline=a.room.deadline
  assert.ok(celebrationDeadline-a.room.serverNow>=4900)
  await until(()=>seeker.position()?.anim==='celebrate')
  const victorySpot=seeker.position()
  seeker.socket.emit('input',{x:1,z:-1,run:true})
  await wait(160)
  assert.equal(seeker.position().anim,'celebrate')
  assert.equal(seeker.position().x,victorySpot.x)
  assert.equal(seeker.position().z,victorySpot.z)
  await until(()=>seeker.profile?.wins>=1)
  const rank=await command(a,'ranking')
  assert.equal(rank[0].wins,1)
  assert.equal(rank[0].xp,100)
  assert.equal((await command(hider,'history'))[0].won,false)
  await until(()=>a.room.phase==='intermission',6500)
  assert.ok(a.room.serverNow>=celebrationDeadline)
  await until(()=>a.room.phase==='draw',4500)
  await until(()=>a.room.round===2)
  assert.equal(a.room.players.find(p=>p.role==='seeker').id,hider.id)
  b.socket.disconnect()
  await until(()=>a.online===1&&a.room.players.length===1)
})

test('treino solo inclui dois bots que se escondem e procuram sem entrar no ranking',async t=>{
  const app=await createApplication({database:''})
  app.server.listen(0,'127.0.0.1')
  await once(app.server,'listening')
  const client=await connect('http://127.0.0.1:'+app.server.address().port,'Lia')
  t.after(async()=>{client.socket.disconnect();await app.close()})
  await command(client,'training')
  await until(()=>client.room?.phase==='draw')
  assert.equal(client.online,1)
  assert.equal(client.room.players.filter(p=>p.bot).length,2)
  assert.equal(client.room.drawPool.length,3)
  await until(()=>client.room.phase==='hide')
  const seeker=client.room.players.find(p=>p.role==='seeker')
  await until(()=>client.room.phase==='hunt',14000)
  if(seeker.id===client.id){
    await move(client,-1,0,p=>p.x< -10)
    await until(()=>client.room.phase==='results',30000)
    assert.equal(client.room.winners.length,2)
    assert.ok(client.room.players.filter(p=>p.bot).every(p=>p.saved))
  } else {
    await until(()=>client.room.piqueOpen)
    await returnToPique(client)
    await until(()=>!client.room.players.find(p=>p.id===client.id).alive)
    const player=client.room.players.find(p=>p.id===client.id)
    assert.ok(client.events.some(event=>event.kind===(player.saved?'saved':'found')))
  }
  assert.deepEqual(await command(client,'ranking'),[])
  assert.deepEqual(await command(client,'history'),[])
})



test('jogadores salvos observam da zona neutra e comemoram juntos',async t=>{
  const app=await createApplication({database:''})
  app.server.listen(0,'127.0.0.1')
  await once(app.server,'listening')
  const url='http://127.0.0.1:'+app.server.address().port
  const players=await Promise.all(['Dani','Nico','Lu'].map(name=>connect(url,name)))
  t.after(async()=>{for(const p of players)p.socket.disconnect();await app.close()})
  const [host,...guests]=players
  const {code}=await command(host,'create',{private:true,rules:{min:3,hide:3,hunt:22}})
  for(const guest of guests)await command(guest,'join',{code})
  await Promise.all(players.map(player=>command(player,'ready')))
  await command(host,'start')
  await until(()=>players.every(player=>player.room.phase==='hunt'),9000)
  const seeker=players.find(p=>p.room.players.find(user=>user.id===p.id).role==='seeker')
  const hider=players.find(p=>p.position()?.x===-4)
  const other=players.find(p=>p!==seeker&&p!==hider)
  assert.equal(seeker.room.piqueOpen,false)
  await move(seeker,0,-1,p=>p.z<10.5)
  await until(()=>hider.room.piqueOpen&&hider.events.some(event=>event.kind==='open'))
  await aim(seeker,()=>hider.position())
  assert.deepEqual(seeker.snapshot.spotted,[hider.id])
  await returnToPique(hider)
  await until(()=>hider.room.players.find(p=>p.id===hider.id).neutral==='walking')
  assert.ok(hider.position().x<neutralZone.x-5)
  await until(()=>hider.room.players.find(p=>p.id===hider.id).neutral==='arrived',9000)
  assert.ok(hider.position()?.z>neutralZone.z-1)
  assert.equal(hider.room.phase,'hunt')
  assert.equal(hider.room.remaining,1)
  const neutral=hider.position()
  hider.socket.emit('input',{x:-1,z:-1,run:true})
  hider.socket.emit('interact')
  await wait(350)
  assert.equal(hider.position().x,neutral.x)
  assert.equal(hider.position().z,neutral.z)
  assert.ok(hider.snapshot.positions.some(p=>p.id===seeker.id))
  assert.ok(other.snapshot.positions.some(p=>p.id===hider.id))
  await returnToPique(other)
  await until(()=>players.every(player=>player.room.phase==='results'),10000)
  assert.deepEqual(new Set(seeker.room.winners),new Set([hider.id,other.id]))
  await until(()=>seeker.snapshot.positions.length===2&&seeker.snapshot.positions.every(p=>p.anim==='celebrate'))
  assert.ok(seeker.events.some(event=>event.kind==='saved'))
})

test('o id público não permite assumir a sessão de outro jogador',async t=>{
  const app=await createApplication({database:''})
  app.server.listen(0,'127.0.0.1')
  await once(app.server,'listening')
  const url='http://127.0.0.1:'+app.server.address().port
  const clients=[]
  t.after(async()=>{for(const c of clients)c.socket.disconnect();await app.close()})
  const victim=await connect(url,'Vitima');clients.push(victim)
  const attacker=await connect(url,'Intruso');clients.push(attacker)
  const {code}=await command(victim,'create',{private:true})
  await command(attacker,'join',{code})
  await until(()=>attacker.room?.players.length===2)
  const seen=attacker.room.players.find(p=>p.name==='Vitima')
  assert.equal(seen.id,victim.id)
  assert.equal(JSON.stringify(attacker.room).includes(victim.token),false)
  const raw=()=>{
    const socket=io(url,{transports:['websocket'],forceNew:true,reconnection:false})
    clients.push({socket})
    return once(socket,'connect').then(()=>socket)
  }
  const hello=(socket,data)=>new Promise(r=>socket.emit('hello',data,r))
  const fake=await raw()
  const again=(await hello(fake,{name:'Outro',token:seen.id})).data
  assert.notEqual(again.id,victim.id)
  assert.equal(victim.socket.connected,true)
  const same=await hello(await raw(),{name:'Vitima',token:victim.token})
  assert.equal(same.data.id,victim.id)
  await until(()=>!victim.socket.connected)
})
