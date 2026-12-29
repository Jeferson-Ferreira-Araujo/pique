// Objetos de cena em estilo cartoon plano (ver AGENTS.md e docs/referencia-estilo.webp).
import { useMemo } from 'react'
import * as THREE from 'three'
import { INK, steps } from './toon'
import { Blob, Part, Post, c } from './furniture'
type Vec=[number,number,number]

// Caixote de feira (esconderijo). Ripas na frente e cantoneiras.
export function CrateModel({w,d,h}:{w:number;d:number;h:number}){
  const slat=(y:number,hh:number,col:string)=><Part key={y} at={[0,y,0]} size={[w,hh,d]} color={col} round={.035}/>
  return <group>
    {slat(h*.17,h*.32,'#e8a35f')}{slat(h*.5,h*.3,'#f0b673')}{slat(h*.83,h*.3,'#e8a35f')}
    {[-1,1].flatMap(x=>[-1,1].map(z=><Part key={x+':'+z} at={[x*(w/2-.03),h/2,z*(d/2-.03)]} size={[.09,h+.02,.09]} color={c.woodDark} round={.03}/>))}
    <Part at={[0,h/2,d/2+.01]} size={[w*.9,.07,.03]} color={c.woodDark} round={.01} rot={[0,0,.45]}/>
  </group>
}

// Caixa d'água azul sobre pernas de madeira. Ocupa o mesmo espaço da colisão (w, d, h).
export function TankModel({w,d,h}:{w:number;d:number;h:number}){
  const r=w/2
  return <group>
    {[-1,1].flatMap(x=>[-1,1].map(z=><Post key={x+':'+z} at={[x*(r-.12),(h-1.2)/2,z*(r-.12)]} r={.07} h={h-1.2} color={c.woodDark}/>))}
    <Part at={[0,h-1.2,0]} size={[w+.1,.12,d+.1]} color={c.woodDark} round={.05}/>
    <group position={[0,h-.55,0]}>
      <Post at={[0,0,0]} r={r+.05} h={1.0} color="#3f8fe0"/>
      <Post at={[0,.52,0]} r={r-.05} h={.1} color="#2f6fb8"/>
      <Post at={[0,-.45,0]} r={r+.07} h={.12} color="#2f6fb8"/>
    </group>
    <Blob at={[0,h+.02,0]} size={[.22,.12,.22]} color="#2f6fb8"/>
  </group>
}

// Amarelinha riscada no chão: só visual.
export function Hopscotch({at}:{at:Vec}){
  const cells=useMemo(()=>[[0,0,1],[0,1,1],[-.5,2,1],[.5,2,1],[0,3,1],[-.5,4,1],[.5,4,1],[0,5.1,1.5]] as [number,number,number][],[])
  return <group position={at} rotation={[-Math.PI/2,0,0]}>
    {cells.map(([x,y,s],i)=><mesh key={i} position={[x*.62,-y*.62,.02]}>
      <planeGeometry args={[.56*s,.56]}/><meshBasicMaterial color="#fff6e0" transparent opacity={.9} depthWrite={false}/>
    </mesh>)}
    {cells.map(([x,y,s],i)=><mesh key={'b'+i} position={[x*.62,-y*.62,.018]}>
      <planeGeometry args={[.6*s,.6]}/><meshBasicMaterial color="#b96d45" transparent opacity={.55} depthWrite={false}/>
    </mesh>)}
  </group>
}

// Pião listrado e três bolinhas de gude, para pousar sobre um muro.
export function TopAndMarbles({at}:{at:Vec}){
  return <group position={at}>
    <group rotation={[0,0,.25]} position={[0,.14,0]}>
      <mesh castShadow><coneGeometry args={[.13,.28,16]}/><meshToonMaterial color="#f0b04a" gradientMap={steps}/></mesh>
      <mesh position={[0,.02,0]} scale={1.01}><cylinderGeometry args={[.133,.075,.07,16]}/><meshToonMaterial color="#e05a47" gradientMap={steps}/></mesh>
      <mesh position={[0,.15,0]}><sphereGeometry args={[.13,16,12,0,Math.PI*2,0,Math.PI/2]}/><meshToonMaterial color="#f0b04a" gradientMap={steps}/></mesh>
      <mesh position={[0,.15,0]} scale={1.1} ><sphereGeometry args={[.13,16,12,0,Math.PI*2,0,Math.PI/2]}/><meshBasicMaterial color={INK} side={THREE.BackSide}/></mesh>
    </group>
    {([[.28,.05,'#3b8fe0'],[.4,.04,'#4fbf62'],[.5,.07,'#e5483a']] as [number,number,string][]).map(([x,z,col],i)=><Blob key={i} at={[x,.05,z]} size={[.05,.05,.05]} color={col}/>)}
  </group>
}

// Nuvens: bolhas brancas chapadas, longe do jogo.
export function Clouds(){
  const clouds=useMemo(()=>[[-24,24,-34,1.3],[10,27,-44,1.6],[34,22,-18,1.1],[-36,26,10,1.4],[22,25,34,1.2],[-8,28,40,1.5],[0,30,-10,1.8]] as [number,number,number,number][],[])
  return <group>
    {clouds.map(([x,y,z,k],i)=><group key={i} position={[x,y,z]} scale={k}>
      {([[0,0,0,4.2,1.9],[-3.3,-.3,.3,3,1.5],[3.4,-.35,-.2,3.2,1.5],[1,1,.2,2.6,1.5]] as [number,number,number,number,number][]).map(([dx,dy,dz,w,h],j)=>
        <mesh key={j} position={[dx,dy,dz]} scale={[w,h,1.9]}><sphereGeometry args={[1,16,12]}/><meshBasicMaterial color="#ffffff" fog={false} toneMapped={false}/></mesh>)}
    </group>)}
  </group>
}
