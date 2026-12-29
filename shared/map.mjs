export const blocks = []
export const spots = []
export const houses = []
export const trees = []
export const rugs = []
export const spawns = [[0,13],[-4,11],[4,11],[0,7],[-7,5],[7,5],[-4,-5],[4,-5],[0,-10],[0,-17]]
const block = (x,z,w,d,h,tone,kind='wall',y=h/2,facing=0) => blocks.push({x,z,w,d,h,y,tone,kind,facing})
const door = (id,x,z,w,tone) => spots.push({id,x,z,w,d:.18,h:2.15,tone,kind:'door',label:'porta'})
const hide = (id,x,z,w,d,h,tone,label) => {
  spots.push({id,x,z,w,d,h,tone,label,kind:'hide'})
  block(x,z,w,d,h,tone,label==='armário'?'wardrobe':label.startsWith('caixa')?'crate':'furniture')
}
const house = (id,x,z,tone,roof) => {
  houses.push({x,z,tone,roof})
  block(x-3,z,.23,6,3.2,tone,'house')
  block(x+3,z,.23,6,3.2,tone,'house')
  block(x,z-3,6,.23,3.2,tone,'house')
  block(x-2,z+3,2,.23,3.2,tone,'house')
  block(x+2,z+3,2,.23,3.2,tone,'house')
  block(x,z+3,2,.23,1.05,tone,'lintel',2.675)
  door(id,x,z+3,1.96,'#619181')
  hide(id+'a',x-1.65,z-1.85,1.42,.8,1.92,'#835334','armário')
  block(x+1.75,z-.9,1.32,.77,.94,'#be7956','sofa')
}
// Sala de jantar e quarto: mesa com duas cadeiras, cama e tapete (só visual).
// A frente das cadeiras (facing) é o ângulo em Y; 0 olha para +z.
const interior = (x,z) => {
  rugs.push({x:x-.3,z:z+.7,w:2.8,d:1.8,tone:'#ff7a5c'})
  block(x-1.7,z+1,1.3,.8,.76,'#9a6641','table')
  block(x-1.95,z+.15,.46,.46,.5,'#be7956','chair',undefined,0)
  block(x-1.95,z+1.85,.46,.46,.5,'#be7956','chair',undefined,Math.PI)
  block(x+2.2,z+1.85,1.2,2,.55,'#6d9e98','bed')
}
house('rosa',-10,-5,'#f4a98c','#e0743f')
interior(-10,-5)
house('azul',10,-7,'#7fc0cf','#d9683a')
house('verde',-11,-16,'#b4cf86','#e6844a')
house('solar',10,5,'#f6c26b','#d96a3d')
for (const [x,z] of [[-6,6],[5,-12],[-15,6],[14,-13],[-7,-11],[6,11],[15,10],[-14,-11],[-6,-20],[5,-21],[-6,0]]) {
  trees.push({x,z})
  block(x,z,.56,.56,2.9,'#80513a','trunk')
}
for (const [x,z,w,d] of [[-19,0,.45,46],[19,0,.45,46],[0,-23,38,.45],[0,23,38,.45],[-13,10,9,.28],[13,-1,7,.27],[-15,-1,.28,7],[14,-15,.28,8],[-13,-12,5,.25],[12,11,5,.27]]) block(x,z,w,d,1.45,'#c9c5bd')
hide('caixa',-4,6.6,1.25,1.15,1.1,'#a77142','caixa de madeira')
hide('caixa2',5,-4.8,1.35,1.15,1.12,'#ad7948','caixa de madeira')
hide('galpao',13,-18,3,2.4,2.6,'#8a7353','galpão')
hide('garagem',-10,3,2.4,1.35,1.25,'#976d4b','baú da garagem')
block(-11.4,4.5,.25,3.8,2.6,'#a48767')
block(-8.6,4.5,.25,3.8,2.6,'#a48767')
block(-10,4.5,3.1,4.1,.2,'#785749','awning',2.65)
block(-7.6,5.6,.9,.42,.7,'#504637','bicycle')
block(16.8,-9.5,1.1,1.1,3.7,'#3f7fbf','tank')
block(7.6,8.9,.9,.42,.7,'#504637','bicycle')

export const pique = {x:spawns[0][0],z:spawns[0][1],radius:1.2}
export const isCrouched = anim => anim.startsWith('crouch')||anim==='coverEnterLow'||anim==='coverExitLow'
export const eyeHeight = anim => isCrouched(anim)?1.27*.68:1.27

export const neutralZone = {x:10,z:18,width:6.5,depth:4.3}
export function neutralSpawn(index) {
  return [neutralZone.x+(index%5-2)*.95,neutralZone.z+(Math.floor(index/5)-.5)*1.2]
}

export function insideNeutral(point,padding=0) {
  return Math.abs(point.x-neutralZone.x)<=neutralZone.width/2+padding
    &&Math.abs(point.z-neutralZone.z)<=neutralZone.depth/2+padding
}

for (const side of [-1,1]) {
  block(neutralZone.x+side*neutralZone.width/2,neutralZone.z,.13,neutralZone.depth,.85,'#977458','neutral-fence')
  for (const end of [-1,1]) {
    block(neutralZone.x+side*(neutralZone.width/2-.29),neutralZone.z+end*neutralZone.depth/2,.58,.13,.85,'#977458','neutral-fence')
  }
}

const coverWalls=blocks.filter(block=>['wall','house'].includes(block.kind)&&Math.min(block.w,block.d)<.6)
export function nearbyCover(point){
  if(Math.abs(point.y)>.42)return null
  let closest=null
  let best=.8
  for(const wall of coverWalls){
    const vertical=wall.w<wall.d
    const lateral=vertical?point.z-wall.z:point.x-wall.x
    if(Math.abs(lateral)>(vertical?wall.d:wall.w)/2-.2)continue
    const offset=vertical?point.x-wall.x:point.z-wall.z
    const distance=Math.abs(offset)-(vertical?wall.w:wall.d)/2
    if(distance<0||distance>=best)continue
    best=distance
    closest={x:vertical?Math.sign(offset):0,z:vertical?0:Math.sign(offset)}
  }
  return closest
}
