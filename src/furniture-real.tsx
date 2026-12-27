// Móveis em estilo semi-realista: madeira com veios, tecidos com trama, metal
// escovado e bordas chanfradas. Mesmas medidas de colisão do estilo cartoon.
import { useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { fabric, rugPattern, wood } from './textures'
type Vec=[number,number,number]
type Mat={color?:string;map?:THREE.Texture;rough?:number;metal?:number}

const oak=()=>wood('#b9824f','#6b4524')
const walnut=()=>wood('#7a4a2b','#3d2314')
function M({color='#ffffff',map,rough=.6,metal=0}:Mat){return <meshStandardMaterial color={color} map={map} roughness={rough} metalness={metal}/>}
function Part({at,size,mat,round=.012,rot=[0,0,0]}:{at:Vec;size:Vec;mat:Mat;round?:number;rot?:Vec}){
  const geometry=useMemo(()=>new RoundedBoxGeometry(size[0],size[1],size[2],2,Math.min(round,Math.min(...size)/2-.001)),[size[0],size[1],size[2],round])
  return <mesh geometry={geometry} position={at} rotation={rot} castShadow receiveShadow><M {...mat}/></mesh>
}
function Cyl({at,r,r2,h,mat,rot=[0,0,0],seg=14}:{at:Vec;r:number;r2?:number;h:number;mat:Mat;rot?:Vec;seg?:number}){
  return <mesh position={at} rotation={rot} castShadow receiveShadow><cylinderGeometry args={[r2??r,r,h,seg]}/><M {...mat}/></mesh>
}
const brass:Mat={color:'#c9a45c',rough:.32,metal:.85}

export function WardrobeModel({w,d,h}:{w:number;d:number;h:number}){
  const door=(w-.06)/2
  const body={map:walnut(),rough:.5}
  return <group>
    <Part at={[0,.05,0]} size={[w+.02,.1,d+.02]} mat={{...body,color:'#d9d2cb'}} round={.01}/>
    <Part at={[0,h/2+.05,0]} size={[w,h-.14,d]} mat={body} round={.014}/>
    <Part at={[0,h-.04,0]} size={[w+.06,.08,d+.05]} mat={body} round={.016}/>
    <Part at={[0,h-.1,d/2+.02]} size={[w+.01,.035,.03]} mat={{...body,color:'#e8d9c8'}} round={.008}/>
    {[-1,1].map(side=><group key={side} position={[side*(door/2+.005),h/2+.03,d/2+.004]}>
      <Part at={[0,0,0]} size={[door-.01,h-.3,.03]} mat={{map:oak(),rough:.5}} round={.01}/>
      <Part at={[0,h*.17,.02]} size={[door-.2,h*.28,.012]} mat={{...body,color:'#e6d5c2'}} round={.008}/>
      <Part at={[0,-h*.19,.02]} size={[door-.2,h*.28,.012]} mat={{...body,color:'#e6d5c2'}} round={.008}/>
      <Cyl at={[-side*(door/2-.1),0,.055]} r={.014} h={.055} rot={[Math.PI/2,0,0]} mat={brass}/>
      <Cyl at={[-side*(door/2-.1),0,.085]} r={.026} h={.014} rot={[Math.PI/2,0,0]} mat={brass}/>
    </group>)}
  </group>
}

export function TableModel({w,d,h}:{w:number;d:number;h:number}){
  const lx=w/2-.08,lz=d/2-.08
  return <group>
    {[-1,1].flatMap(x=>[-1,1].map(z=><mesh key={x+':'+z} position={[x*lx,(h-.1)/2,z*lz]} castShadow receiveShadow><cylinderGeometry args={[.026,.04,h-.1,4,1]}/><M map={walnut()} rough={.55}/></mesh>))}
    <Part at={[0,h-.075,0]} size={[w-.18,.07,d-.18]} mat={{map:walnut(),rough:.55}}/>
    <Part at={[0,h-.015,0]} size={[w,.03,d]} mat={{map:oak(),rough:.35}} round={.012}/>
    <Part at={[0,h+.006,0]} size={[.7,.004,.3]} mat={{map:fabric('#f1ece1'),rough:.95}} round={.002}/>
    {[-1,1].map(x=><group key={x}>
      <Cyl at={[x*.27,h+.014,.02]} r={.1} r2={.07} h={.02} mat={{color:'#f7f4ee',rough:.18}} seg={24}/>
      <Cyl at={[x*.27,h+.025,.02]} r={.055} h={.004} mat={{color:'#e9e2d3',rough:.25}} seg={24}/>
    </group>)}
    <Cyl at={[0,h+.095,-.02]} r={.055} r2={.04} h={.19} mat={{color:'#d8e7ea',rough:.06,metal:.05}} seg={20}/>
    {[[-.025,.24,.0,'#c24a3a'],[.03,.26,.015,'#e8b83f'],[.0,.3,-.02,'#d98aa0'],[.045,.22,-.03,'#f4efe3']].map(([x,y,z,col],i)=><group key={i}>
      <Cyl at={[x as number,h+(y as number)-.06,z as number]} r={.003} h={.2} mat={{color:'#4c7a3a'}} seg={5}/>
      <mesh position={[x as number,h+(y as number)+.03,z as number]} castShadow><icosahedronGeometry args={[.034,1]}/><M color={col as string} rough={.8}/></mesh>
    </group>)}
  </group>
}

export function ChairModel({w,d,h}:{w:number;d:number;h:number}){
  const lx=w/2-.04,lz=d/2-.04
  return <group>
    {[-1,1].flatMap(x=>[-1,1].map(z=><mesh key={x+':'+z} position={[x*lx,(h-.06)/2,z*lz]} castShadow><cylinderGeometry args={[.018,.026,h-.06,6]}/><M map={walnut()} rough={.55}/></mesh>))}
    <Part at={[0,h-.04,0]} size={[w,.05,d]} mat={{map:oak(),rough:.5}} round={.01}/>
    <Part at={[0,h-.005,.01]} size={[w-.05,.04,d-.06]} mat={{map:fabric('#5f7d8c'),rough:.95}} round={.018}/>
    {[-1,1].map(x=><Part key={x} at={[x*(w/2-.03),h+.22,-d/2+.03]} size={[.04,.46,.04]} mat={{map:walnut(),rough:.55}}/>)}
    {[.12,.27,.42].map(y=><Part key={y} at={[0,h+y,-d/2+.03]} size={[w-.08,.07,.025]} mat={{map:oak(),rough:.5}} round={.008}/>)}
  </group>
}

export function BedModel({w,d,h}:{w:number;d:number;h:number}){
  const frame={map:walnut(),rough:.5}
  return <group>
    {[-1,1].flatMap(x=>[-1,1].map(z=><Part key={x+':'+z} at={[x*(w/2-.05),.1,z*(d/2-.05)]} size={[.07,.2,.07]} mat={frame}/>))}
    <Part at={[0,.24,0]} size={[w,.14,d]} mat={frame} round={.014}/>
    <Part at={[0,.4,.02]} size={[w-.06,.2,d-.1]} mat={{map:fabric('#ece6da'),rough:.95}} round={.05}/>
    <Part at={[0,h-.03,-.28]} size={[w-.04,.14,d*.62]} mat={{map:fabric('#4f6f86','#0000002a'),rough:.95}} round={.06}/>
    <Part at={[0,h-.01,-d*.62/2-.28+.03]} size={[w-.04,.1,.12]} mat={{map:fabric('#ece6da'),rough:.95}} round={.04}/>
    {[-1,1].map(x=><Part key={x} at={[x*w*.22,h+.06,d/2-.3]} size={[w*.4,.13,.34]} mat={{map:fabric('#f6f2ea'),rough:.95}} round={.06} rot={[-.08,x*.04,0]}/>)}
    <Part at={[0,h+.32,d/2-.04]} size={[w+.04,.86,.07]} mat={frame} round={.016}/>
    <Part at={[0,h+.78,d/2-.04]} size={[w+.08,.06,.09]} mat={frame} round={.02}/>
  </group>
}

export function SofaModel({w,d,h}:{w:number;d:number;h:number}){
  const f='#8a5a44'
  const mat:Mat={map:fabric(f,'#00000030'),rough:.95}
  return <group>
    {[-1,1].map(x=><Cyl key={x} at={[x*(w/2-.1),.04,d/2-.1]} r={.03} r2={.02} h={.08} mat={{map:walnut()}}/>)}
    <Part at={[0,.2,0]} size={[w,.26,d]} mat={mat} round={.05}/>
    <Part at={[0,h/2+.12,-d/2+.1]} size={[w,h-.1,.2]} mat={mat} round={.07}/>
    {[-1,1].map(x=><Part key={x} at={[x*(w/2-.09),.44,0]} size={[.18,.4,d]} mat={mat} round={.07}/>)}
    {[-1,1].map(x=><Part key={x} at={[x*(w/4-.02),.4,.07]} size={[w/2-.2,.16,d-.26]} mat={{...mat,color:'#f0d9cc'}} round={.06}/>)}
    <Part at={[-w/4+.08,.66,-d/2+.28]} size={[.3,.3,.1]} mat={{map:fabric('#d6a24a'),rough:.95}} round={.05} rot={[-.28,.2,.14]}/>
  </group>
}

export function RugModel({w,d,color}:{w:number;d:number;color:string}){
  const map=useMemo(()=>{const t=rugPattern(color,'#5b7189','#efe6d2').clone();t.needsUpdate=true;t.repeat.set(1,1);return t},[color])
  return <mesh position={[0,.04,0]} rotation={[-Math.PI/2,0,0]} receiveShadow>
    <planeGeometry args={[w,d]}/><meshStandardMaterial map={map} roughness={1}/>
  </mesh>
}
