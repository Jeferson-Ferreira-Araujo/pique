import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type React from 'react'
import { Suspense, lazy, memo, useEffect, useMemo, useRef, type MutableRefObject, type PointerEvent } from 'react'
import * as THREE from 'three'
import type { Socket } from 'socket.io-client'
import { blocks, houses, rugs, spots, trees, isCrouched, eyeHeight, pique, neutralZone } from '../shared/map.mjs'
import type { Player, Outfit, Position, Room, Settings } from '../shared/protocol'
import { sound } from './sound'
import { INK, INK_T, steps } from './toon'
import {Backyard,backyardTree,shed} from './Backyard'
import {VirtualJoystick} from './VirtualJoystick'
import { CrateModel, TankModel, Hopscotch, TopAndMarbles, Clouds } from './props'
import * as Cartoon from './furniture'
import * as Real from './furniture-real'
import { planks } from './textures'
// Comparação de estilos: ?estilo=realista mostra a versão semi-realista.
const realistic=typeof location!=='undefined'&&new URLSearchParams(location.search).get('estilo')==='realista'
// ?luz=dourada: fim de tarde, com céu, sombras longas e pós-processamento.
const golden=typeof location!=='undefined'&&new URLSearchParams(location.search).get('luz')==='dourada'
const Effects=lazy(()=>import('./effects'))
const skyTexture=(()=>{
  if(!golden)return null
  const canvas=document.createElement('canvas');canvas.width=2;canvas.height=256
  const g=canvas.getContext('2d')!,gradient=g.createLinearGradient(0,0,0,256)
  gradient.addColorStop(0,'#4f9fe0');gradient.addColorStop(.55,'#a9d6ee');gradient.addColorStop(.85,'#fbe2b0');gradient.addColorStop(1,'#ffd08a')
  g.fillStyle=gradient;g.fillRect(0,0,2,256)
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;return t
})()
// Céu e névoa: dia limpo e azul por padrão, ou a versão de fim de tarde.
const gradientSky=(stops:[number,string][])=>{
  const canvas=document.createElement('canvas');canvas.width=2;canvas.height=256
  const g=canvas.getContext('2d')!,gradient=g.createLinearGradient(0,0,0,256)
  for(const [at,col] of stops)gradient.addColorStop(at,col)
  g.fillStyle=gradient;g.fillRect(0,0,2,256)
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;return t
}
const daySky=gradientSky([[0,'#3f9cf0'],[.5,'#86cdfb'],[.85,'#d3efff'],[1,'#eaf8ff']])
export function SkyFog({near,far}:{color?:string;fog?:string;near:number;far:number}){
  return <>
    {golden
      ?<><primitive attach="background" object={skyTexture!}/><fog attach="fog" args={['#f3cf9c',Math.max(near-8,24),far+8]}/></>
      :<><primitive attach="background" object={daySky}/><fog attach="fog" args={['#cfeaff',near+6,far+22]}/></>}
    <Clouds/>
  </>
}
export const GoldenEffects=({bloom=true}:{bloom?:boolean})=>golden?<Suspense fallback={null}><Effects bloom={bloom}/></Suspense>:null
const Style=realistic?Real:Cartoon
const {BedModel,ChairModel,RugModel,SofaModel,TableModel,WardrobeModel}=Style
const MixamoAvatar=lazy(()=>import('./MixamoAvatar').then(m=>({default:m.MixamoAvatar})))

type Vec=[number,number,number]
type Snap={positions:Position[];doors:string[]}
const defaults={color:'#d99b42',hair:0,style:0}
const grow=(size:Vec)=>size.map(v=>(v+INK_T*2)/v) as Vec
function Box({at,size,color,shadow=true}:{at:Vec;size:Vec;color:string;shadow?:boolean}){
  const ink=shadow&&Math.min(...size)>=.08
  return <group position={at}>
    <mesh castShadow={shadow} receiveShadow><boxGeometry args={size}/><meshToonMaterial color={color} gradientMap={steps}/></mesh>
    {ink&&<mesh scale={grow(size)}><boxGeometry args={size}/><meshBasicMaterial color={INK} side={THREE.BackSide}/></mesh>}
  </group>
}
function Ball({at,size,color,detail=1}:{at:Vec;size:Vec;color:string;detail?:number}){
  const ink=Math.min(...size)>=.12
  return <group position={at} scale={size}>
    <mesh castShadow receiveShadow><icosahedronGeometry args={[1,detail+1]}/><meshToonMaterial color={color} gradientMap={steps}/></mesh>
    {ink&&<mesh scale={size.map(v=>1+INK_T/v) as Vec}><icosahedronGeometry args={[1,detail+1]}/><meshBasicMaterial color={INK} side={THREE.BackSide}/></mesh>}
  </group>
}
function Roof({at,color,width=6.5,depth=6.65}:{at:Vec;color:string;width?:number;depth?:number}){
  const geo=useMemo(()=>{
    const shape=new THREE.Shape()
    shape.moveTo(-width/2,0);shape.lineTo(width/2,0);shape.lineTo(0,1.65);shape.closePath()
    return new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false})
  },[width,depth])
  const tiles=useMemo(()=>Array.from({length:Math.floor(depth/.27)},(_,i)=>(i+1)*.27),[depth])
  return <group position={at}>
    <mesh geometry={geo} position={[0,0,-depth/2]} castShadow receiveShadow><meshToonMaterial color={color} gradientMap={steps}/></mesh>
    {[-1,1].map(side=><group key={side} position={[side*width/4,.85,0]} rotation={[0,0,-side*Math.atan(3.3/width)]}>
      {tiles.map((z,i)=><Box key={z} at={[0,.035,z-depth/2]} size={[width*.56,.055,.07]} color={i%3===0?'#b76649':color} shadow={false}/>)}
    </group>)}
  </group>
}
function Window({x,z}:{x:number;z:number}){
  return <group position={[x,1.85,z]}>
    <Box at={[0,0,0]} size={[1.13,.99,.14]} color="#eee0bc"/>
    <Box at={[0,0,.085]} size={[.91,.77,.06]} color="#4f6867"/>
    <Box at={[0,0,.13]} size={[.048,.78,.05]} color="#eedcaa"/>
    <Box at={[0,0,.13]} size={[.96,.048,.05]} color="#eedcaa"/>
    <Box at={[0,-.51,.12]} size={[1.2,.12,.26]} color="#b87252"/>
  </group>
}
function Tree({x,z,i}:{x:number;z:number;i:number}){
  return <group position={[x,0,z]}>
    <mesh position={[0,1.25,0]} castShadow><cylinderGeometry args={[.13,.28,2.5,8]}/><meshToonMaterial color="#a65f35" gradientMap={steps}/></mesh>
    <Ball at={[0,3.1,0]} size={[1.38,1.38,1.27]} color={i%2?'#6fbf45':'#58ab3a'} />
    <Ball at={[-.84,2.83,.12]} size={[1.04,.84,.9]} color="#63b63e"/>
    <Ball at={[.69,3.35,.18]} size={[.96,1,.98]} color="#86cc4f"/>
    <Ball at={[.05,3.92,-.32]} size={[.84,.76,.87]} color="#9bd757"/>
  </group>
}
function Ground(){
  const dotted=useRef<THREE.InstancedMesh>(null)
  const shadow=useRef<THREE.InstancedMesh>(null)
  useEffect(()=>{
    let seed=37
    const random=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
    const m=new THREE.Object3D()
    for(let i=0;i<740;i++){
      const x=(random()-.5)*37,z=(random()-.5)*46
      m.position.set(x,.013,z);m.rotation.y=random()*7
      m.scale.setScalar(.32+random()*.9);m.updateMatrix()
      dotted.current?.setMatrixAt(i,m.matrix)
      dotted.current?.setColorAt(i,new THREE.Color(Math.abs(x)<3.6?(i%2?'#d9885b':'#eaa97a'):(i%2?'#6fb34a':'#9ad45f')))
    }
    for(let i=0;i<90;i++){
      m.position.set((i%2?1:-1)*4.55,.078,Math.floor(i/2)-22)
      m.rotation.set(0,0,0);m.scale.setScalar(1);m.updateMatrix();shadow.current?.setMatrixAt(i,m.matrix)
    }
    if(dotted.current){dotted.current.instanceMatrix.needsUpdate=true;dotted.current.computeBoundingSphere()}
    if(shadow.current){shadow.current.instanceMatrix.needsUpdate=true;shadow.current.computeBoundingSphere()}
  },[])
  return <>
    <Box at={[0,-.26,0]} size={[110,.45,110]} color="#86c75a" shadow={false}/>
    <Box at={[0,-.055,0]} size={[8,.1,48]} color="#e0905f" shadow={false}/>
    <instancedMesh ref={dotted} args={[undefined,undefined,740]} receiveShadow><boxGeometry args={[.16,.013,.07]}/><meshToonMaterial gradientMap={steps}/></instancedMesh>
    <instancedMesh ref={shadow} args={[undefined,undefined,90]} receiveShadow><boxGeometry args={[1.14,.16,.973]}/><meshToonMaterial color="#e6d4b8" gradientMap={steps}/></instancedMesh>
    {[-5.2,5.2].map(x=><Box key={x} at={[x,.06,0]} size={[.13,.13,45]} color="#aa9c83" shadow={false}/>)}
  </>
}
function Bicycle({at}:{at:Vec}){
  return <group position={at} rotation={[0,.36,0]}>
    {[-.45,.45].map(x=><mesh key={x} position={[x,.28,0]} castShadow><torusGeometry args={[.25,.035,6,16]}/><meshToonMaterial color="#504637" gradientMap={steps}/></mesh>)}
    <Box at={[0,.43,0]} size={[.82,.07,.07]} color="#e0463a"/>
    <Box at={[.29,.55,0]} size={[.06,.47,.07]} color="#e0463a"/>
    <Box at={[.29,.76,0]} size={[.06,.07,.29]} color="#504637"/>
    <Box at={[-.23,.62,0]} size={[.23,.065,.12]} color="#504637"/>
  </group>
}
function PiqueBeacon(){
  const marker=useRef<THREE.Group>(null)
  useFrame(({clock})=>{
    if(!marker.current)return
    const t=clock.elapsedTime
    marker.current.position.y=5.5+Math.sin(t*2)*.23
    marker.current.rotation.y=t*.9
  })
  return <group position={[pique.x,0,pique.z]}>
    <mesh position={[0,2.5,0]} renderOrder={2}>
      <cylinderGeometry args={[pique.radius*.62,pique.radius,5,32,1,true]}/>
      <meshBasicMaterial color="#ffe47c" transparent opacity={.17} side={THREE.DoubleSide} depthWrite={false}/>
    </mesh>
    <mesh position={[0,2.5,0]} renderOrder={2}>
      <cylinderGeometry args={[.12,.36,5,20,1,true]}/>
      <meshBasicMaterial color="#fff9b0" transparent opacity={.44} side={THREE.DoubleSide} depthWrite={false}/>
    </mesh>
    <group ref={marker}>
      <mesh><octahedronGeometry args={[.43]}/><meshBasicMaterial color="#fff3ae"/></mesh>
      <mesh scale={1.35}><octahedronGeometry args={[.43]}/><meshBasicMaterial color="#ffc152" wireframe transparent opacity={.8}/></mesh>
    </group>
  </group>
}

function NeutralZone(){
  return <group position={[neutralZone.x,0,neutralZone.z]}>
    <Box at={[0,-.015,0]} size={[neutralZone.width,.065,neutralZone.depth]} color="#82a17f" shadow={false}/>
    {[-1,1].map(side=><group key={side}>
      <Box at={[side*3.18,.035,0]} size={[.095,.04,neutralZone.depth]} color="#f4dc9c" shadow={false}/>
      <Box at={[0,.035,side*2.09]} size={[neutralZone.width,.04,.095]} color="#f4dc9c" shadow={false}/>
      <Box at={[side*3.18,1.2,-2.05]} size={[.12,2.4,.12]} color="#806149"/>
      <Box at={[side*3.18,2.12,-2.05]} size={[.45,.44,.06]} color="#ffcf68"/>
    </group>)}
  </group>
}
const furnitureModels:Record<string,(p:{w:number;d:number;h:number})=>React.JSX.Element>={sofa:SofaModel,crate:CrateModel,tank:TankModel,wardrobe:WardrobeModel,table:TableModel,chair:ChairModel,bed:BedModel}
export const World=memo(function World({open=[]}:{open?:string[]}){
  return <>
    <Ground/><NeutralZone/><Backyard/><Hopscotch at={[-.6,.06,-9]}/><TopAndMarbles at={[14.2,1.53,-1]}/>
    {rugs.map((r,i)=><group key={i} position={[r.x,0,r.z]}><RugModel w={r.w} d={r.d} color={r.tone}/></group>)}
    {blocks.filter(b=>furnitureModels[b.kind]).map((b,i)=>{
      const Model=furnitureModels[b.kind]
      return <group key={i} position={[b.x,0,b.z]} rotation={[0,b.facing??0,0]}><Model w={b.w} d={b.d} h={b.h}/></group>
    })}
    {blocks.filter(b=>b.kind!=='trunk'&&b.kind!=='bicycle'&&!furnitureModels[b.kind]&&!(b.kind==='furniture'&&b.x===shed.x&&b.z===shed.z)).map((b,i)=><group key={i}>
      <Box at={[b.x,b.y,b.z]} size={[b.w,b.h,b.d]} color={b.tone}/>
      {b.kind==='wall'&&b.h===1.45&&<Box at={[b.x,1.46,b.z]} size={[b.w+.07,.13,b.d+.07]} color="#ab8263"/>}
      {b.kind==='furniture'&&b.h<1.5&&[-.29,0,.29].map(d=><Box key={d} at={[b.x,b.h*(.52+d),b.z+b.d/2+.012]} size={[b.w,.045,.04]} color="#80502f"/>)}
    </group>)}
    {houses.map(h=><group key={h.x+':'+h.z} position={[h.x,0,h.z]}>
      {realistic
        ?<mesh position={[0,.034,0]} rotation={[-Math.PI/2,0,0]} receiveShadow><planeGeometry args={[5.76,5.76]}/><meshStandardMaterial map={planks('#c89a62','#5a3a1c')} roughness={.55}/></mesh>
        :<><Box at={[0,.015,0]} size={[5.76,.03,5.76]} color="#e9c283" shadow={false}/>
        {[-2.4,-1.2,0,1.2,2.4].map(z=><Box key={z} at={[0,.032,z+.6]} size={[5.76,.006,.04]} color="#cfa465" shadow={false}/>)}</>}
      <Roof at={[0,3.15,0]} color={h.roof}/>
      <Box at={[0,3.14,3.12]} size={[6.55,.16,.2]} color="#945038"/>
      <Window x={-1.9} z={3.11}/><Window x={1.9} z={3.11}/>
      {[-2.06,1.7].map(x=><group key={x} position={[x,0,3.5]}>
        <Box at={[0,.16,0]} size={[.74,.28,.45]} color="#97674a"/>
        {[-.24,0,.24].map((a,i)=><group key={a}><Ball at={[a,.37,0]} size={[.18,.24,.17]} color="#658546"/><Ball at={[a,.52,0]} size={[.073,.08,.075]} color={i%2?'#efcd66':'#e6846e'}/></group>)}
      </group>)}
    </group>)}
    {spots.filter(s=>s.kind==='door').map(s=><group key={s.id} position={[s.x-s.w/2,s.h/2,s.z]} rotation={[0,open.includes(s.id)?-Math.PI/2:0,0]}>
      <Box at={[s.w/2,0,0]} size={[s.w,s.h,s.d]} color={s.tone}/>
      {[.25,.75,1.25,1.75].map(x=><Box key={x} at={[x,0,.101]} size={[.034,s.h,.022]} color="#527a68"/>)}
      <Ball at={[s.w-.2,0,.15]} size={[.075,.07,.055]} color="#e2b65e" detail={0}/>
    </group>)}
    {spots.filter(s=>s.kind==='hide'&&s.h>1.5&&s.label!=='armário'&&s.id!=='galpao').map(s=><group key={s.id} position={[s.x,0,s.z]}>
      <Box at={[0,s.h*.5,s.d*.51]} size={[.035,s.h,.026]} color="#594332"/>
      <Box at={[.13,s.h*.51,s.d*.53]} size={[.055,.19,.042]} color="#e7bc76"/>
    </group>)}
    {trees.map((t,i)=>t.x===backyardTree.x&&t.z===backyardTree.z?null:<Tree key={i} {...t} i={i}/>)}
    {[[-12,6],[12,9],[-12,-9],[12,-11]].map(([x,z],i)=><group key={x+':'+z}>
      {[-1.7,1.7].map(d=><Box key={d} at={[x+d,1,z]} size={[.09,2,.09]} color="#846b53"/>)}
      <Box at={[x,1.88,z]} size={[3.45,.026,.026]} color="#f4dfb7" shadow={false}/>
      {[-.98,-.3,.48,1.1].map((d,j)=><mesh key={d} position={[x+d,1.6,z]} rotation={[.14*(j%2),0,.1*(-1)**j]} castShadow><boxGeometry args={[.4+j*.043,.53,.035]}/><meshToonMaterial color={['#efcf7a','#df8b7d','#6d9e98','#efe2c7'][(i+j)%4]} gradientMap={steps}/></mesh>)}
    </group>)}
    <Bicycle at={[-7.6,0,5.6]}/><Bicycle at={[7.6,0,8.9]}/>
    {[[0,0],[-5,2],[5,-5],[-13,1],[14,3],[-12,14],[13,13]].map(([x,z],i)=><group key={i} position={[x,0,z]}>
      {Array.from({length:6},(_,j)=><Ball key={j} at={[(j%3)*.34,.22+(j%2)*.13,Math.floor(j/3)*.28]} size={[.29,.28,.25]} color={j%2?'#7d9849':'#9aa557'} detail={0}/>)}
    </group>)}
  </>
},(prev,next)=>(prev.open??[]).join(',')===(next.open??[]).join(','))
const skin='#b8724e'
function ProceduralAvatar({outfit=defaults,motion,still=false}:{outfit?:Outfit;motion?:MutableRefObject<string>;still?:boolean}){
  const left=useRef<THREE.Group>(null),right=useRef<THREE.Group>(null), armL=useRef<THREE.Group>(null), armR=useRef<THREE.Group>(null), torso=useRef<THREE.Group>(null)
  const cheerOffset=useRef(Math.random()*Math.PI*2)
  useFrame(({clock},dt)=>{
    if(still)return
    const anim=motion?.current??'idle'
    const cheering=anim==='celebrate'
    const pace=anim==='run'?13:anim==='walk'?8:anim==='crouch'?4:1.8
    const amount=anim==='run'?.85:anim==='walk'?.51:anim==='crouch'?.19:.035
    const cheerTime=clock.elapsedTime*6+cheerOffset.current
    const hop=cheering?Math.max(0,Math.sin(cheerTime)):0
    const swing=Math.sin(clock.elapsedTime*pace)*amount
    if(left.current&&right.current&&armL.current&&armR.current){
      left.current.rotation.x=cheering?-.28*hop:swing;right.current.rotation.x=cheering?.24*hop:-swing
      armL.current.rotation.x=-swing*.75;armR.current.rotation.x=swing*.75
      const wave=cheering?Math.sin(clock.elapsedTime*8)*.22:0
      armL.current.rotation.z=cheering?-2.62+wave:-.23
      armR.current.rotation.z=cheering?2.62+wave:.23
    }
    if(torso.current){
      torso.current.position.y=hop*.41
      torso.current.scale.y=THREE.MathUtils.damp(torso.current.scale.y,isCrouched(anim)?.68:1,15,dt)
      torso.current.rotation.x=THREE.MathUtils.damp(torso.current.rotation.x,anim==='run'?.13:isCrouched(anim)?.24:0,10,dt)
    }
  })
  return <group ref={torso}>
    <Ball at={[0,.73,0]} size={[.29,.35,.21]} color={outfit.color}/>
    {outfit.style===1&&<Box at={[0,.76,.195]} size={[.37,.09,.045]} color="#f5e4b7"/>}
    <Ball at={[0,.47,0]} size={[.25,.17,.19]} color="#485c61"/>
    {[-1,1].map(side=><group key={side}>
      <group ref={side<0?left:right} position={[side*.14,.43,0]}>
        <Ball at={[0,-.15,0]} size={[.107,.23,.105]} color="#485c61"/>
        <Ball at={[0,-.34,.058]} size={[.13,.088,.185]} color="#f3dfb0"/>
      </group>
      <group ref={side<0?armL:armR} position={[side*.24,.89,0]} rotation={[0,0,side*.23]}>
        <Ball at={[0,-.085,0]} size={[.115,.15,.115]} color={outfit.color}/>
        <Ball at={[0,-.235,0]} size={[.081,.13,.087]} color={skin}/>
      </group>
      <Ball at={[side*.106,1.27,.259]} size={[.03,.042,.023]} color="#3c2925"/>
      <Ball at={[side*.272,1.21,.006]} size={[.065,.09,.065]} color={skin}/>
    </group>)}
    <Ball at={[0,1.25,0]} size={[.287,.289,.267]} color={skin}/>
    <Ball at={[0,1.438,-.066]} size={[.297,.172,.247]} color={['#423029','#382c26','#6c4530'][outfit.hair]}/>
    {outfit.hair===1&&[-.19,0,.19].map(x=><Ball key={x} at={[x,1.51,.08]} size={[.12,.14,.12]} color="#382c26"/>)}
    {outfit.hair===2&&<Ball at={[-.07,1.52,.12]} size={[.22,.14,.18]} color="#6c4530"/>}
    <Ball at={[0,1.2,.266]} size={[.054,.043,.05]} color="#ca8864"/>
    <Ball at={[0,1.145,.24]} size={[.065,.024,.026]} color="#673e35"/>
  </group>
}
function Avatar({outfit=defaults,motion,still=false}:{outfit?:Outfit;motion?:MutableRefObject<string>;still?:boolean}){
  const fallback=<ProceduralAvatar outfit={outfit} motion={motion} still={still}/>
  return <Suspense fallback={fallback}><MixamoAvatar motion={motion} still={still}/></Suspense>
}

export function Lighting({high}:{high:boolean}){
  if(golden)return <>
    <hemisphereLight args={['#cfe2ff','#d9a56b',2.3]}/>
    <directionalLight position={[-17,11,9]} intensity={2.9} color="#ffc27a" castShadow={high} shadow-mapSize={[2048,2048]} shadow-camera-left={-27} shadow-camera-right={27} shadow-camera-top={27} shadow-camera-bottom={-27} shadow-camera-far={70} shadow-normalBias={.04} shadow-bias={-.0003} shadow-radius={3}/>
    <directionalLight position={[14,8,-9]} intensity={.9} color="#a9cdff"/>
  </>
  return <>
    <hemisphereLight args={['#ffffff','#d6c6a0',2.5]}/>
    <directionalLight position={[-13,19,9]} intensity={2.1} color="#fff1d0" castShadow={high} shadow-mapSize={[1024,1024]} shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={24} shadow-camera-bottom={-24} shadow-normalBias={.035} shadow-bias={-.00025}/>
    <directionalLight position={[14,7,-8]} intensity={.35} color="#b4d9df"/>
  </>
}
export function Vista(){
  const view=useRef<THREE.Group>(null)
  return <Canvas aria-label="Vista 3D do bairro" shadows dpr={[1,1.5]} camera={{position:[11,8,19],fov:42}} gl={{antialias:true}} frameloop="demand">
    <SkyFog near={34} far={73}/>
    <VistaCamera/>
    <Lighting high/><GoldenEffects/>
    <group ref={view}><World/>
      <group position={[-.25,0,8.3]} rotation={[0,.68,0]} scale={1.55}><Avatar outfit={defaults} still/></group>
      <group position={[-.4,0,4.5]} rotation={[0,.83,0]} scale={1.31}><Avatar outfit={{color:'#568f83',hair:1,style:0}} still/></group>
      <group position={[2.4,0,2.9]} rotation={[0,.12,0]} scale={1.4}><Avatar outfit={{color:'#d15f52',hair:2,style:0}} still/></group>
      <Pennants/>
    </group>
  </Canvas>
}
function Pennants(){
  return <group position={[0,4.65,2.7]}>
    {[-5.2,5.2].map(x=><Box key={x} at={[x,-2.35,0]} size={[.1,4.7,.1]} color="#77523e"/>)}
    <Box at={[0,0,0]} size={[10.45,.018,.018]} color="#e8d2aa" shadow={false}/>
    {Array.from({length:13},(_,i)=><mesh key={i} position={[(i-6)*.72,-.15,0]} rotation={[0,.1,Math.PI+.12*(-1)**i]}>
      <coneGeometry args={[.26,.4,3]}/><meshToonMaterial color={['#e1a747','#bc5a48','#e8d1a0','#649585'][i%4]} gradientMap={steps} side={THREE.DoubleSide}/>
    </mesh>)}
  </group>
}
function VistaCamera(){
  const {camera}=useThree()
  useEffect(()=>{camera.lookAt(-2,1,-3);camera.updateMatrixWorld()},[camera])
  return null
}
export function Wardrobe({outfit}:{outfit:Outfit}){
  return <Canvas dpr={[1,1.4]} camera={{position:[0,1.05,3.55],fov:35}} gl={{alpha:true}}>
    <Lighting high={false}/><group position={[0,-.04,0]} rotation={[0,-.35,0]}><Avatar outfit={outfit}/></group>
  </Canvas>
}
function LineupCamera({columns,rows}:{columns:number;rows:number}){
  const {camera}=useThree()
  useFrame(()=>{
    if(!(camera instanceof THREE.OrthographicCamera))return
    camera.left=-columns
    camera.right=columns
    camera.top=rows*1.24
    camera.bottom=-rows*1.24
    camera.updateProjectionMatrix()
  })
  return null
}
export function DrawLineup({players,columns,highlighted}:{players:Player[];columns:number;highlighted?:string}){
  const rows=Math.ceil(players.length/columns)
  return <Canvas aria-label="Avatares em pé no sorteio" orthographic camera={{position:[0,0,8],near:.1,far:30}} dpr={[1,1.5]} frameloop="demand" gl={{alpha:true}}>
    <LineupCamera columns={columns} rows={rows}/>
    <Lighting high={false}/>
    {players.map((player,i)=><group key={player.id} position={[(i%columns+.5)*2-columns,(rows/2-Math.floor(i/columns))*2.48-1.72,0]}>
      <mesh position={[0,-.025,0]} rotation={[-Math.PI/2,0,0]} scale={[1,.85,1]}>
        <circleGeometry args={[.59,36]}/>
        <meshBasicMaterial color={highlighted===player.id?'#c98a32':'#dac6a9'}/>
      </mesh>
      <group rotation={[0,.08,0]}><Avatar outfit={player.outfit} still/></group>
    </group>)}
  </Canvas>
}
function Puppet({p,outfit}:{p:Position;outfit?:Outfit}){
  const group=useRef<THREE.Group>(null), motion=useRef(p.anim)
  const initial=useRef<Vec>([p.x,p.y,p.z])
  const target=useMemo(()=>new THREE.Vector3(),[])
  useFrame((_,dt)=>{
    if(!group.current)return
    target.set(p.x,p.y,p.z)
    if(group.current.position.distanceTo(target)>3)group.current.position.copy(target)
    else group.current.position.lerp(target,1-Math.exp(-17*dt))
    const diff=Math.atan2(Math.sin(p.yaw-group.current.rotation.y),Math.cos(p.yaw-group.current.rotation.y))
    group.current.rotation.y+=diff*(1-Math.exp(-16*dt))
    motion.current=p.anim
  })
  return <group ref={group} position={initial.current} visible={!p.hidden}><Avatar outfit={outfit} motion={motion}/></group>
}
const keys:Record<string,boolean>={}
const axes={x:0,z:0,run:false}
const touch={crouch:false,jump:false}
function Follow({target,view,socket,settings,paused,guide,walking,spectating}:{target?:Position;view:MutableRefObject<{yaw:number;pitch:number}>;socket:Socket;settings:Settings;paused:boolean;guide:MutableRefObject<HTMLSpanElement|null>;walking:boolean;spectating:boolean}){
  const time=useRef(0),steps=useRef(0)
  const focus=useRef(new THREE.Vector3(pique.x,1.27,pique.z))
  const desired=useMemo(()=>new THREE.Vector3(),[])
  const gaze=useMemo(()=>new THREE.Vector3(),[])
  useFrame(({camera},dt)=>{
    const yaw=walking&&target?Math.atan2(-Math.sin(target.yaw),-Math.cos(target.yaw)):view.current.yaw
    const pitch=walking?0:view.current.pitch
    if(target){
      desired.set(target.x,target.y+eyeHeight(target.anim),target.z)
      if(focus.current.distanceTo(desired)>2)focus.current.copy(desired)
      else focus.current.lerp(desired,1-Math.exp(-25*dt))
    }
    gaze.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
    if(spectating){
      const rise=Math.max(2.25,3.35+pitch)
      camera.position.set(focus.current.x-gaze.x*4.5,focus.current.y+rise,focus.current.z-gaze.z*4.5)
      camera.lookAt(focus.current.x+gaze.x*2.5,focus.current.y-.4,focus.current.z+gaze.z*2.5)
    } else {
      camera.position.copy(focus.current)
      camera.lookAt(gaze.add(camera.position))
    }
    if(guide.current){
      const bearing=Math.atan2(focus.current.x-pique.x,focus.current.z-pique.z)
      guide.current.style.transform='rotate('+(yaw-bearing)+'rad)'
    }
    time.current+=dt
    if(time.current>=.048){
      time.current=0
      const s=paused?0:(Number(!!keys.KeyD)-Number(!!keys.KeyA)+axes.x)
      const f=paused?0:(Number(!!keys.KeyW)-Number(!!keys.KeyS)-axes.z)
      socket.volatile.emit('input',{x:Math.cos(yaw)*s-Math.sin(yaw)*f,z:-Math.sin(yaw)*s-Math.cos(yaw)*f,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),pitch,run:!paused&&(keys.ShiftLeft||keys.ShiftRight||axes.run),crouch:!paused&&(keys.ControlLeft||keys.ControlRight||touch.crouch),jump:!paused&&(keys.Space||touch.jump)})
    }
    if(target&&['walk','run','crouchLeft','crouchRight','crouchStrafeLeft','crouchStrafeRight','crouchForward','crouchBackward','coverLeft','coverRight'].includes(target.anim)){
      steps.current+=dt
      if(steps.current>(target.anim==='run'?.26:.42)){steps.current=0;sound('step',settings.volume)}
    }
  })
  return null
}
function CelebrationCamera({winners,team}:{winners:Position[];team:boolean}){
  useFrame(({camera,clock})=>{
    const center=team?neutralZone:(winners[0]??pique)
    const swing=Math.sin(clock.elapsedTime*.8)*.7
    camera.position.set(center.x+swing,2.45,center.z+(team?4.6:3.7))
    camera.lookAt(center.x,.95,center.z)
    if(camera instanceof THREE.PerspectiveCamera){
      const needed=team?THREE.MathUtils.radToDeg(2*Math.atan(2.35/(4.6*camera.aspect))):53
      const fov=Math.max(55,needed)
      if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    }
  })
  return null
}
export function PlayScene({snapshot,room,id,socket,settings,paused,toggle,interact}:{snapshot:Snap;room:Room;id:string;socket:Socket;settings:Settings;paused:boolean;toggle:()=>void;interact:()=>void}){
  const view=useRef({yaw:0,pitch:0}), root=useRef<HTMLDivElement>(null)
  const locked=useRef(false)
  const guide=useRef<HTMLSpanElement>(null)
  const celebrating=room.phase==='results'
  const blocked=room.phase==='hide'&&room.players.find(p=>p.id===id)?.role==='seeker'
  const me=room.players.find(p=>p.id===id)
  const [own,other]=[snapshot.positions.find(p=>p.id===id),snapshot.positions.find(p=>p.id!==id&&!room.players.find(m=>m.id===p.id)?.saved)]
  const spectating=me?.neutral==='arrived'
  const followed=me?.alive||me?.neutral||!other?own:other
  const winners=snapshot.positions.filter(p=>room.winners.includes(p.id)).map(p=>
    celebrating&&room.players.find(player=>player.id===p.id)?.neutral!=='walking'
      ?{...p,anim:'celebrate',yaw:0}:p
  )
  useEffect(()=>{
    const down=(e:KeyboardEvent)=>{
      if((e.target as HTMLElement).matches('input,select,button')&&e.code!=='Escape')return
      if(['KeyW','KeyA','KeyS','KeyD','Space','ControlLeft','ControlRight'].includes(e.code))e.preventDefault()
      keys[e.code]=true
      if(!e.repeat&&e.code==='KeyE'&&!paused&&!celebrating)interact()
      if(!e.repeat&&e.code==='Escape'&&!locked.current&&!celebrating)toggle()
    }
    const up=(e:KeyboardEvent)=>{keys[e.code]=false}
    const blur=()=>{for(const key of Object.keys(keys))keys[key]=false;axes.x=axes.z=0;axes.run=false}
    const move=(e:MouseEvent)=>{
      if(document.pointerLockElement!==root.current)return
      look(e.movementX,e.movementY)
    }
    const look=(dx:number,dy:number)=>{
      view.current.yaw-=dx*.003*settings.sensitivity
      view.current.pitch=Math.max(-1.45,Math.min(1.45,view.current.pitch-dy*.003*settings.sensitivity))
    }
    const pointerChange=()=>{
      const captured=document.pointerLockElement===root.current
      if(locked.current&&!captured&&!paused&&!blocked&&!celebrating)toggle()
      locked.current=captured
    }
    document.addEventListener('pointerlockchange',pointerChange)
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);window.addEventListener('mousemove',move)
    return ()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);window.removeEventListener('mousemove',move);document.removeEventListener('pointerlockchange',pointerChange);blur()}
  },[paused,blocked,celebrating,settings.sensitivity,toggle,interact])
  useEffect(()=>{view.current={yaw:0,pitch:0}},[room.round])
  useEffect(()=>{if(me?.neutral==='arrived')view.current={yaw:.55,pitch:0}},[me?.neutral])
  useEffect(()=>{if(paused||blocked||celebrating)document.exitPointerLock?.()},[paused,blocked,celebrating])
  const drag=useRef<{id:number;x:number;y:number}|null>(null)
  const pointer=(e:PointerEvent<HTMLDivElement>)=>{
    if(paused||blocked||celebrating)return
    if(e.pointerType==='mouse'){try{void root.current?.requestPointerLock()?.catch(()=>{})}catch{};return}
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)
  }
  return <div ref={root} className="game-canvas" onPointerDown={pointer} onPointerMove={e=>{
    const last=drag.current
    if(last?.id===e.pointerId){
      view.current.yaw-=(e.clientX-last.x)*.007*settings.sensitivity
      view.current.pitch=Math.max(-1.45,Math.min(1.45,view.current.pitch-(e.clientY-last.y)*.007*settings.sensitivity))
      drag.current={id:e.pointerId,x:e.clientX,y:e.clientY}
    }
  }} onLostPointerCapture={()=>{drag.current=null}}>
    <Canvas shadows={settings.quality==='high'} dpr={settings.quality==='high'?[1,1.5]:1} camera={{fov:56,near:.08,far:96}} gl={{antialias:settings.quality==='high'}}>
      <SkyFog near={37} far={75}/>
      {!blocked&&<><Lighting high={settings.quality==='high'}/><GoldenEffects bloom={settings.quality==='high'}/><World open={snapshot.doors}/>{room.piqueOpen&&!celebrating&&<PiqueBeacon/>}
      {(celebrating?winners:snapshot.positions.filter(p=>spectating||p.id!==followed?.id)).map(p=><Puppet key={p.id+(celebrating?'-results':'')} p={p} outfit={room.players.find(m=>m.id===p.id)?.outfit}/>)}
      </>}
      {celebrating?<CelebrationCamera winners={winners} team={room.players.some(p=>p.role==='hider'&&room.winners.includes(p.id))}/>:<Follow target={followed} view={view} guide={guide} walking={me?.neutral==='walking'} spectating={spectating} socket={socket} paused={paused||blocked||(!me?.alive&&!spectating)||room.phase==='ending'} settings={settings}/>}
    </Canvas>
    {room.piqueOpen&&!me?.neutral&&!celebrating&&room.phase!=='ending'&&<div className="pique-guide" aria-label="Direção do pique"><span ref={guide} aria-hidden="true">↑</span><strong>Pique</strong></div>}
  </div>
}
export function TouchControls({interact,spectating=false}:{interact:()=>void;spectating?:boolean}){
  useEffect(()=>()=>{axes.x=axes.z=0;axes.run=false},[])
  return <div className="touch-controls">
    <VirtualJoystick onMove={(x,z,run)=>{axes.x=x;axes.z=z;axes.run=run}}/>
    {!spectating&&<div className="touch-buttons">{([['jump','Pular'],['crouch','Agachar']] as const).map(([key,label])=><button key={key} onPointerDown={e=>{touch[key]=true;e.currentTarget.setPointerCapture(e.pointerId)}} onLostPointerCapture={()=>{touch[key]=false}}>{label}</button>)}<button onClick={interact}>Interagir</button></div>}
  </div>
}
