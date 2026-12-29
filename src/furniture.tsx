// Móveis do cenário em estilo cartoon: formas arredondadas e "gordinhas",
// cores vivas, sombreamento em degraus (toon) e contorno escuro.
// A colisão fica em shared/map.mjs e deve ter as mesmas medidas (w, d, h).
import { useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
type Vec=[number,number,number]

const steps=(()=>{
  const data=new Uint8Array([150,150,150,255,215,215,215,255,255,255,255,255])
  const texture=new THREE.DataTexture(data,3,1,THREE.RGBAFormat)
  texture.minFilter=texture.magFilter=THREE.NearestFilter
  texture.needsUpdate=true
  return texture
})()
const INK='#3b2a22'
const OUTLINE=.022

export function Part({at,size,color,round=.05,rot=[0,0,0],ink=true}:{at:Vec;size:Vec;color:string;round?:number;rot?:Vec;ink?:boolean}){
  const geometry=useMemo(()=>new RoundedBoxGeometry(size[0],size[1],size[2],3,Math.min(round,Math.min(...size)/2-.001)),[size[0],size[1],size[2],round])
  const grow=size.map(s=>(s+OUTLINE*2)/s) as Vec
  return <group position={at} rotation={rot}>
    <mesh geometry={geometry} castShadow receiveShadow><meshToonMaterial color={color} gradientMap={steps}/></mesh>
    {ink&&<mesh geometry={geometry} scale={grow}><meshBasicMaterial color={INK} side={THREE.BackSide}/></mesh>}
  </group>
}
export function Blob({at,size,color}:{at:Vec;size:Vec;color:string}){
  return <group position={at} scale={size}>
    <mesh castShadow receiveShadow><sphereGeometry args={[1,16,12]}/><meshToonMaterial color={color} gradientMap={steps}/></mesh>
    <mesh scale={size.map(v=>(v+OUTLINE)/v) as Vec}><sphereGeometry args={[1,16,12]}/><meshBasicMaterial color={INK} side={THREE.BackSide}/></mesh>
  </group>
}
export function Post({at,r,h,color}:{at:Vec;r:number;h:number;color:string}){
  return <group position={at}>
    <mesh castShadow receiveShadow><cylinderGeometry args={[r*.78,r,h,10]}/><meshToonMaterial color={color} gradientMap={steps}/></mesh>
    <mesh scale={[1+OUTLINE/r,1+OUTLINE/h,1+OUTLINE/r]}><cylinderGeometry args={[r*.78,r,h,10]}/><meshBasicMaterial color={INK} side={THREE.BackSide}/></mesh>
  </group>
}

export const c={wood:'#e0954f',woodDark:'#b86a35',woodLight:'#f2b673',gold:'#ffd35c',teal:'#3fb8a8',tealDark:'#2c8f84',red:'#ee5b47',cream:'#fff0cf',pink:'#ff8fa3',yellow:'#ffc93c'}

// Guarda-roupa de duas portas, barriguinha e pés redondos. A frente aponta para +z.
export function WardrobeModel({w,d,h}:{w:number;d:number;h:number}){
  const door=(w-.1)/2
  return <group>
    {[-1,1].flatMap(x=>[-1,1].map(z=><Blob key={x+':'+z} at={[x*(w/2-.12),.07,z*(d/2-.1)]} size={[.1,.09,.1]} color={c.woodDark}/>))}
    <Part at={[0,h/2+.07,0]} size={[w,h-.14,d]} color={c.wood} round={.12}/>
    <Part at={[0,h-.02,0]} size={[w+.14,.16,d+.1]} color={c.woodDark} round={.07}/>
    <Blob at={[0,h+.1,0]} size={[.2,.11,.14]} color={c.gold}/>
    {[-1,1].map(side=><group key={side} position={[side*(door/2+.01),h/2+.02,d/2+.01]}>
      <Part at={[0,0,0]} size={[door-.02,h-.5,.1]} color={c.woodLight} round={.06}/>
      <Part at={[0,h*.15,.06]} size={[door-.24,h*.26,.04]} color={c.wood} round={.03} ink={false}/>
      <Part at={[0,-h*.17,.06]} size={[door-.24,h*.26,.04]} color={c.wood} round={.03} ink={false}/>
      <Blob at={[-side*(door/2-.14),0,.1]} size={[.075,.075,.06]} color={c.gold}/>
    </group>)}
  </group>
}

// Mesa com toalha vermelha, pernas grossas e um vasinho de flores. 
export function TableModel({w,d,h}:{w:number;d:number;h:number}){
  const lx=w/2-.14,lz=d/2-.14
  return <group>
    {[-1,1].flatMap(x=>[-1,1].map(z=><Post key={x+':'+z} at={[x*lx,(h-.08)/2,z*lz]} r={.07} h={h-.08} color={c.woodDark}/>))}
    <Part at={[0,h-.06,0]} size={[w,.12,d]} color={c.woodLight} round={.055}/>
    <Part at={[0,h+.005,0]} size={[w-.06,.05,d-.06]} color={c.red} round={.025} ink={false}/>
    <Part at={[0,h-.04,d/2-.02]} size={[w*.8,.18,.04]} color={c.red} round={.02} ink={false}/>
    {[-1,1].map(x=><Blob key={x} at={[x*.3,h+.05,.05]} size={[.11,.03,.11]} color={c.cream}/>)}
    <Post at={[0,h+.14,0]} r={.07} h={.2} color={c.teal}/>
    <Blob at={[0,h+.32,0]} size={[.12,.1,.12]} color={c.pink}/>
    <Blob at={[.1,h+.29,.03]} size={[.08,.08,.08]} color={c.yellow}/>
  </group>
}

// Cadeira com encosto arredondado e almofada. O encosto fica em -z.
export function ChairModel({w,d,h}:{w:number;d:number;h:number}){
  const lx=w/2-.06,lz=d/2-.06
  return <group>
    {[-1,1].flatMap(x=>[-1,1].map(z=><Post key={x+':'+z} at={[x*lx,(h-.08)/2,z*lz]} r={.04} h={h-.08} color={c.woodDark}/>))}
    <Part at={[0,h-.05,0]} size={[w,.1,d]} color={c.wood} round={.045}/>
    <Part at={[0,h+.02,.02]} size={[w-.08,.06,d-.1]} color={c.teal} round={.03} ink={false}/>
    <Part at={[0,h+.28,-d/2+.04]} size={[w,.5,.08]} color={c.wood} round={.04}/>
    <Part at={[0,h+.3,-d/2+.09]} size={[w-.16,.3,.03]} color={c.tealDark} round={.015} ink={false}/>
  </group>
}

// Cama fofa com cabeceira alta e travesseiro grande. A cabeceira fica em +z.
export function BedModel({w,d,h}:{w:number;d:number;h:number}){
  return <group>
    {[-1,1].flatMap(x=>[-1,1].map(z=><Blob key={x+':'+z} at={[x*(w/2-.1),.08,z*(d/2-.1)]} size={[.1,.1,.1]} color={c.woodDark}/>))}
    <Part at={[0,.24,0]} size={[w,.3,d]} color={c.wood} round={.09}/>
    <Part at={[0,.46,.04]} size={[w-.1,.22,d-.16]} color={c.cream} round={.1}/>
    <Part at={[0,h-.06,-.3]} size={[w-.06,.2,d*.58]} color={c.teal} round={.1}/>
    {[-.28,0,.28].map((z,i)=><Part key={z} at={[0,h+.045,-.3+z*d*.5]} size={[w-.02,.035,.12]} color={i%2?c.tealDark:'#52cdbd'} round={.015} ink={false}/>)}
    <Part at={[0,h+.07,d/2-.32]} size={[w*.72,.17,.34]} color="#ffffff" round={.085}/>
    <Part at={[0,h+.34,d/2-.05]} size={[w+.06,.95,.12]} color={c.woodDark} round={.07}/>
    <Blob at={[-w/2+.1,h+.86,d/2-.05]} size={[.1,.1,.08]} color={c.gold}/>
    <Blob at={[w/2-.1,h+.86,d/2-.05]} size={[.1,.1,.08]} color={c.gold}/>
  </group>
}

// Sofá de dois lugares com braços e almofadas. O encosto fica em -z.
export function SofaModel({w,d,h}:{w:number;d:number;h:number}){
  return <group>
    <Part at={[0,.22,0]} size={[w,.34,d]} color={c.red} round={.1}/>
    <Part at={[0,h/2+.1,-d/2+.1]} size={[w,h-.1,.22]} color={c.red} round={.1}/>
    {[-1,1].map(x=><Part key={x} at={[x*(w/2-.1),.45,0]} size={[.22,.5,d]} color="#d44a38" round={.1}/>)}
    {[-1,1].map(x=><Part key={x} at={[x*(w/4-.02),.46,.06]} size={[w/2-.24,.2,d-.3]} color="#ff7a63" round={.09}/>)}
    <Part at={[-w/4+.1,.74,-d/2+.28]} size={[.34,.3,.12]} color={c.yellow} round={.06} rot={[-.25,.2,.12]}/>
  </group>
}

// Tapete oval com anéis coloridos: só visual, sem colisão.
export function RugModel({w,d,color}:{w:number;d:number;color:string}){
  const ring=(k:number,col:string,y:number)=><mesh key={k} position={[0,y,0]} scale={[w/2*k,1,d/2*k]} receiveShadow><cylinderGeometry args={[1,1,.03,32]}/><meshToonMaterial color={col} gradientMap={steps}/></mesh>
  return <group>
    <mesh position={[0,.012,0]} scale={[w/2+.03,1,d/2+.03]}><cylinderGeometry args={[1,1,.024,32]}/><meshBasicMaterial color={INK}/></mesh>
    {ring(1,color,.02)}{ring(.82,c.cream,.028)}{ring(.6,c.yellow,.036)}{ring(.36,color,.044)}
  </group>
}
