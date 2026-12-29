import {useLayoutEffect,useMemo,useRef} from 'react'
import * as THREE from 'three'
import {spots} from '../shared/map.mjs'
import {INK,steps} from './toon'

type Point=[number,number,number]
export const backyardView:Point=[12.2,0,-15.65]
export const backyardTree={x:14,z:-13}
export const shed=spots.find(spot=>spot.id==='galpao')!
const soilCenter:Point=[12.6,.012,-16.8]
const crowns:Point[]=[[-1.45,3.95,-.1],[1.4,4.3,.25],[-.15,4.85,-.7],[.7,4.45,-1.25],[-.55,4.5,.88]]

function seeded(seed:number){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
}

function useSurface(paint:(ctx:CanvasRenderingContext2D)=>void){
  const texture=useMemo(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=256
    paint(canvas.getContext('2d')!)
    const map=new THREE.CanvasTexture(canvas)
    map.colorSpace=THREE.SRGBColorSpace
    map.anisotropy=4
    return map
  },[paint])
  useLayoutEffect(()=>()=>texture.dispose(),[texture])
  return texture
}

function paintSoil(ctx:CanvasRenderingContext2D){
  const random=seeded(27)
  ctx.fillStyle='#e29a6c'
  ctx.fillRect(0,0,256,256)
  for(let i=0;i<460;i++){
    const x=random()*256,y=random()*256,r=5+random()*27
    const grain=ctx.createRadialGradient(x,y,0,x,y,r)
    grain.addColorStop(0,i%2?'#f2b88e55':'#c87a5236')
    grain.addColorStop(1,'#a3654200')
    ctx.fillStyle=grain
    ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  for(let i=0;i<3900;i++){
    ctx.fillStyle=i%2?'#ffd9b030':'#a5603a26'
    ctx.fillRect(random()*256,random()*256,.5+random()*1.4,.5+random())
  }
  // Soft canopy shading stays visible when real-time shadows are disabled.
  for(let i=0;i<42;i++){
    const angle=random()*Math.PI*2
    const distance=random()*35
    const x=151+Math.cos(angle)*distance
    const y=182+Math.sin(angle)*distance*.68
    const radius=5+random()*10
    const shade=ctx.createRadialGradient(x,y,0,x,y,radius)
    shade.addColorStop(0,'#7a3f2a30')
    shade.addColorStop(1,'#7a3f2a00')
    ctx.fillStyle=shade
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
  }
  const edge=ctx.createRadialGradient(128,128,69,128,128,126)
  edge.addColorStop(0,'#000')
  edge.addColorStop(1,'#0000')
  ctx.globalCompositeOperation='destination-in'
  ctx.fillStyle=edge
  ctx.fillRect(0,0,256,256)
}

function paintWood(ctx:CanvasRenderingContext2D){
  const random=seeded(19)
  ctx.fillStyle='#835237'
  ctx.fillRect(0,0,256,256)
  for(let i=0;i<230;i++){
    const x=random()*256,y=random()*256
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.bezierCurveTo(x+random()*6,y+30,x-4,y+54,x+1,y+34+random()*99)
    ctx.strokeStyle=i%3?'#f7b47726':'#29150d68'
    ctx.lineWidth=.4+random()*2.4
    ctx.stroke()
  }
  for(const [x,y] of [[65,63],[176,182]]){
    for(let line=0;line<4;line++){
      ctx.beginPath()
      ctx.ellipse(x,y,2+line*2.5,5+line*4,.13,0,2*Math.PI)
      ctx.strokeStyle='#39221458'
      ctx.lineWidth=1
      ctx.stroke()
    }
  }
}

type Instance={position:Point;scale:Point;color:string;rotation?:Point}
function Pieces({items,shape,shadow=true,ink=true}:{items:Instance[];shape:'box'|'leaf';texture?:THREE.Texture;shadow?:boolean;ink?:boolean}){
  const mesh=useRef<THREE.InstancedMesh>(null),outline=useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(()=>{
    if(!mesh.current)return
    const object=new THREE.Object3D()
    const edge=shape==='leaf'?.045:.03
    items.forEach(({position,scale,rotation,color},index)=>{
      object.position.set(...position)
      object.rotation.set(...(rotation??[0,0,0]))
      object.scale.set(...scale)
      object.updateMatrix()
      mesh.current!.setMatrixAt(index,object.matrix)
      mesh.current!.setColorAt(index,new THREE.Color(color))
      if(outline.current){
        object.scale.set(...scale.map(v=>v+(shape==='leaf'?edge*1.6:edge)) as Point)
        object.updateMatrix()
        outline.current.setMatrixAt(index,object.matrix)
      }
    })
    for(const m of [mesh.current,outline.current]){
      if(!m)continue
      m.instanceMatrix.needsUpdate=true
      if(m.instanceColor)m.instanceColor.needsUpdate=true
      m.computeBoundingSphere()
    }
  },[items,shape])
  const geometry=shape==='box'?<boxGeometry/>:<icosahedronGeometry args={[1,2]}/>
  return <>
    <instancedMesh ref={mesh} args={[undefined,undefined,items.length]} castShadow={shadow} receiveShadow>
      {geometry}<meshToonMaterial gradientMap={steps}/>
    </instancedMesh>
    {ink&&<instancedMesh ref={outline} args={[undefined,undefined,items.length]}>
      {geometry}<meshBasicMaterial color={INK} side={THREE.BackSide}/>
    </instancedMesh>}
  </>
}

function Shed(){
    const planks=useMemo(()=>{
    const pieces:Instance[]=[]
    const shades=['#f0b070','#e69a58','#f7c386','#dc9050']
    for(const sign of [-1,1]){
      const doorWidth=1.12
      for(let i=0;i<15;i++){
        const x=(i+.5)*shed.w/15-shed.w/2
        const door=sign===1&&Math.abs(x)<doorWidth/2
        pieces.push({position:[x,door?1.02:shed.h/2,sign*(shed.d/2+(door ? .025 : 0))],
          scale:[shed.w/15-.008,door?2.04:shed.h,.09],color:door?'#d98a4e':shades[i%4]})
      }
      for(let i=0;i<15;i++){
        const x=(i+.5)*shed.w/15-shed.w/2
        const height=.69-Math.abs(x)*.34
        pieces.push({position:[x,shed.h+height/2,sign*shed.d/2],
          scale:[shed.w/15-.008,height,.085],color:shades[(i+2)%4]})
      }
      for(let i=0;i<12;i++)pieces.push({
        position:[sign*shed.w/2,shed.h/2,(i+.5)*shed.d/12-shed.d/2],
        scale:[shed.d/12-.006,shed.h,.09],rotation:[0,Math.PI/2,0],color:shades[(i+1)%4]})
    }
    for(const x of [-shed.w/2+.04,shed.w/2-.04,-.62,.62]){
      pieces.push({position:[x,1.25,shed.d/2+.085],scale:[.12,2.5,.12],color:'#b8703c'})
    }
    for(const y of [.3,1.82])pieces.push({position:[0,y,shed.d/2+.085],scale:[1.12,.14,.11],color:'#c07a44'})
    pieces.push({position:[0,1.06,shed.d/2+.095],scale:[.16,1.63,.09],rotation:[0,0,-.58],color:'#c98350'})
    for(const x of [-.42,.42])pieces.push({position:[x,1.08,shed.d/2+.17],scale:[.09,.17,.055],color:'#644b3c'})
    return pieces
  },[])
  const tiles=useMemo(()=>[-1,1].flatMap(sign=>Array.from({length:17},(_,i):Instance=>({
    position:[sign*.91,shed.h+.39,(i-8)*.176],
    scale:[1.98,.11,.183],rotation:[0,0,-sign*.34],
    color:['#e0743f','#ea8450','#d96a3d','#e6784a'][i%4]
  }))),[])
  return <group position={[shed.x,0,shed.z]}>
    <Pieces items={planks} shape="box"/>
    <Pieces items={tiles} shape="box"/>
    <mesh position={[0,shed.h+.73,0]} rotation={[Math.PI/2,0,0]} castShadow>
      <cylinderGeometry args={[.105,.105,3.12,10]}/><meshToonMaterial color="#c4552f" gradientMap={steps}/>
    </mesh>
  </group>
}

function Limb({from,to,base,tip,texture}:{from:Point;to:Point;base:number;tip:number;texture:THREE.Texture}){
  const start=new THREE.Vector3(...from),end=new THREE.Vector3(...to)
  const direction=end.clone().sub(start)
  return <mesh position={start.addScaledVector(direction,.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0,1,0),direction.clone().normalize())} castShadow receiveShadow>
    <cylinderGeometry args={[tip,base,direction.length(),9]}/><meshToonMaterial color="#a65f35" gradientMap={steps}/>
  </mesh>
}

function Canopy(){
  const bark=useSurface(paintWood)
  const foliage=useMemo(()=>{
    const random=seeded(51)
    const colors=['#58ab3a','#6fbf45','#4f9d35','#86cc4f','#63b63e']
    return crowns.flatMap(([x,y,z],cluster)=>Array.from({length:13},(_,i):Instance=>{
      const radius=.43+random()*.4
      return {position:[x+(random()-.5)*1.8,y+(random()-.5)*.96,z+(random()-.5)*1.8],
        scale:[radius,radius*.69,radius*.91],rotation:[0,random()*6,.3],color:colors[(cluster+i)%colors.length]}
    }))
  },[])
  return <group position={[backyardTree.x,0,backyardTree.z]}>
    <Limb from={[0,.02,0]} to={[0,1.65,0]} base={.29} tip={.24} texture={bark}/>
    <Limb from={[0,1.59,0]} to={[-.23,3.66,-.23]} base={.245} tip={.13} texture={bark}/>
    {crowns.map((point,i)=><Limb key={i} from={[-.1,2.47+i%2*.37,-.12]} to={point} base={.14} tip={.024} texture={bark}/>)}
    <Pieces items={foliage} shape="leaf"/>
  </group>
}

function Garden(){
  const foliage=useMemo(()=>{
    const random=seeded(91)
    const patches:Point[]=[[14.3,0,-15.1],[15.4,0,-18.8],[11.05,0,-18.55],[16.25,0,-20.1],[8,0,-19.1],[14.4,0,-22.45]]
    return patches.flatMap(([x,_,z],patch)=>Array.from({length:11},(_,i):Instance=>{
      const angle=i*2.4,r=.07+random()*.48
      const bloom=i%4===0
      const leaf=bloom ? .079 : .15+random()*.115
      return {position:[x+Math.cos(angle)*r,.1+random()*.24+(bloom ? .14 : 0),z+Math.sin(angle)*r],
        scale:[leaf,leaf*(bloom?1:1.58),leaf*.8],rotation:[0,angle,.58],
        color:bloom?['#ce6580','#f2bd66','#e38189'][patch%3]:['#58ab3a','#6fbf45','#86cc4f'][i%3]}
    }))
  },[])
  return <Pieces items={foliage} shape="leaf" shadow={false} ink={false}/>
}

export function Backyard(){
  const soil=useSurface(paintSoil)
  return <>
    <mesh position={soilCenter} rotation={[-Math.PI/2,0,0]} receiveShadow>
      <planeGeometry args={[15.5,14]}/><meshToonMaterial map={soil} color="#ffffff" transparent depthWrite={false} gradientMap={steps}/>
    </mesh>
    <Shed/>
    <Canopy/>
    <Garden/>
  </>
}
