// Móveis do cenário. Cada peça usa só caixas e esferas achatadas, com a mesma
// paleta quente do restante da vila. A colisão fica em shared/map.mjs e deve
// ter as mesmas medidas (w, d, h) usadas aqui.
type Vec=[number,number,number]
function Box({at,size,color,shadow=true}:{at:Vec;size:Vec;color:string;shadow?:boolean}){
  return <mesh position={at} castShadow={shadow} receiveShadow><boxGeometry args={size}/><meshStandardMaterial color={color}/></mesh>
}
function Ball({at,size,color}:{at:Vec;size:Vec;color:string}){
  return <mesh position={at} scale={size} castShadow receiveShadow><icosahedronGeometry args={[1,1]}/><meshStandardMaterial color={color} flatShading/></mesh>
}

const wood={dark:'#6e4429',base:'#835334',light:'#9a6641',trim:'#5a3823'}
const brass='#e7bc76'

// Guarda-roupa de duas portas. A frente aponta para +z.
export function WardrobeModel({w,d,h}:{w:number;d:number;h:number}){
  const door=(w-.12)/2
  return <group>
    <Box at={[0,.06,0]} size={[w+.04,.12,d+.04]} color={wood.trim}/>
    <Box at={[0,h/2+.06,0]} size={[w,h-.12,d]} color={wood.base}/>
    <Box at={[0,h-.03,0]} size={[w+.1,.1,d+.08]} color={wood.dark}/>
    <Box at={[0,h-.12,d/2+.02]} size={[w+.02,.05,.04]} color={wood.trim}/>
    {[-1,1].map(side=><group key={side} position={[side*(door/2+.01),h/2,d/2+.012]}>
      <Box at={[0,0,0]} size={[door,h-.34,.045]} color={wood.light}/>
      <Box at={[0,.42,.03]} size={[door-.2,h*.33,.02]} color={wood.base}/>
      <Box at={[0,-.42,.03]} size={[door-.2,h*.33,.02]} color={wood.base}/>
      <Box at={[-side*(door/2-.1),0,.05]} size={[.045,.2,.05]} color={brass}/>
    </group>)}
    <Box at={[0,h/2,d/2+.03]} size={[.03,h-.34,.03]} color={wood.trim}/>
  </group>
}

// Mesa retangular com um jarro de flores e dois pratos.
export function TableModel({w,d,h}:{w:number;d:number;h:number}){
  const lx=w/2-.1,lz=d/2-.1
  return <group>
    <Box at={[0,h-.035,0]} size={[w,.07,d]} color={wood.light}/>
    <Box at={[0,h-.11,0]} size={[w-.16,.09,d-.16]} color={wood.dark}/>
    {[-1,1].flatMap(x=>[-1,1].map(z=><Box key={x+':'+z} at={[x*lx,(h-.07)/2,z*lz]} size={[.09,h-.07,.09]} color={wood.base}/>))}
    <Box at={[0,h+.002,0]} size={[.6,.012,.28]} color="#efe2c7" shadow={false}/>
    {[-1,1].map(x=><Ball key={x} at={[x*.32,h+.03,.0]} size={[.1,.02,.1]} color="#f4ead0"/>)}
    <Box at={[0,h+.09,0]} size={[.1,.15,.1]} color="#4d8c83"/>
    <Ball at={[0,h+.22,0]} size={[.1,.08,.1]} color="#e6846e"/>
    <Ball at={[.08,h+.2,.02]} size={[.07,.07,.07]} color="#efcd66"/>
  </group>
}

// Cadeira. O encosto fica em -z; use rotation para virar para a mesa.
export function ChairModel({w,d,h}:{w:number;d:number;h:number}){
  const lx=w/2-.04,lz=d/2-.04
  return <group>
    <Box at={[0,h-.03,0]} size={[w,.06,d]} color="#be7956"/>
    <Box at={[0,h+.2,-d/2+.03]} size={[w,.4,.06]} color={wood.light}/>
    <Box at={[0,h+.1,-d/2+.03]} size={[w-.14,.05,.07]} color={wood.base}/>
    {[-1,1].flatMap(x=>[-1,1].map(z=><Box key={x+':'+z} at={[x*lx,(h-.06)/2,z*lz]} size={[.05,h-.06,.05]} color={wood.base}/>))}
  </group>
}

// Cama de solteiro. A cabeceira fica em +z.
export function BedModel({w,d,h}:{w:number;d:number;h:number}){
  return <group>
    <Box at={[0,.12,0]} size={[w,.24,d]} color={wood.base}/>
    <Box at={[0,.4,.05]} size={[w-.1,.24,d-.14]} color="#efe2c7"/>
    <Box at={[0,h-.02,-.28]} size={[w-.12,.1,d*.55]} color="#6d9e98"/>
    <Box at={[0,h-.075,-d*.55/2-.28]} size={[w-.12,.04,.22]} color="#4d8c83" shadow={false}/>
    <Ball at={[0,h+.04,d/2-.32]} size={[w*.34,.07,.2]} color="#fbf3df"/>
    <Box at={[0,h*.9,d/2-.04]} size={[w,h+.45,.08]} color={wood.dark}/>
    <Box at={[0,.22+h*.45,-d/2+.04]} size={[w,.5,.08]} color={wood.base}/>
  </group>
}

// Tapete: só visual, sem colisão.
export function RugModel({w,d,color}:{w:number;d:number;color:string}){
  return <group>
    <Box at={[0,.012,0]} size={[w,.024,d]} color={color} shadow={false}/>
    <Box at={[0,.026,0]} size={[w-.28,.012,d-.28]} color="#efe2c7" shadow={false}/>
    <Box at={[0,.034,0]} size={[w-.6,.012,d-.6]} color={color} shadow={false}/>
  </group>
}
