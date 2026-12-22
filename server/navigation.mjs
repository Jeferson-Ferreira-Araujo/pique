import {blocks,spots} from '../shared/map.mjs'

const margin=.39
const walls=blocks.filter(b=>b.y-b.h/2<1.55)
const doors=spots.filter(s=>s.kind==='door')
const offsets=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
const key=(x,z)=>x+':'+z
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const blocksPoint=(block,x,z,clearance)=>Math.abs(block.x-x)<block.w/2+clearance&&Math.abs(block.z-z)<block.d/2+clearance

export function routeTo(from,goal,openDoors,exposure=()=>0,clearance=margin) {
  const barriers=[...walls,...doors.filter(door=>!openDoors.has(door.id))]
  const openPoint=(x,z)=>!barriers.some(block=>blocksPoint(block,x,z,clearance))
  const penetration=(block,x,z)=>Math.min(block.w/2+clearance-Math.abs(block.x-x),block.d/2+clearance-Math.abs(block.z-z))
  const clear=(a,b,allowExit=false)=>{
    // The first segment may start closer to a wall than the navigation clearance.
    const overlapped=allowExit?barriers.filter(block=>blocksPoint(block,a.x,a.z,clearance)):[]
    const depths=overlapped.map(block=>penetration(block,a.x,a.z))
    const steps=Math.max(1,Math.ceil(distance(a,b)/.22))
    for(let i=1;i<=steps;i++){
      const t=i/steps
      const x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t
      if(openPoint(x,z))continue
      for(const block of barriers){
        if(!blocksPoint(block,x,z,clearance))continue
        const index=overlapped.indexOf(block)
        const depth=penetration(block,x,z)
        if(index<0||depth>=depths[index]-1e-6||i===steps)return false
        depths[index]=depth
      }
    }
    return true
  }
  const start={...from,g:0,f:distance(from,goal),parent:null}
  const frontier=[start],best=new Map()
  while(frontier.length){
    let lowest=0
    for(let i=1;i<frontier.length;i++)if(frontier[i].f<frontier[lowest].f)lowest=i
    const current=frontier[lowest]
    frontier[lowest]=frontier.at(-1)
    frontier.pop()
    if(current.parent&&best.get(key(current.x,current.z))<current.g)continue
    if(distance(current,goal)<1.1&&clear(current,goal,!current.parent)){
      const route=[[goal.x,goal.z]]
      for(let node=current;node.parent;node=node.parent)route.push([node.x,node.z])
      return route.reverse()
    }
    const candidates=current.parent?offsets.map(([x,z])=>({x:current.x+x,z:current.z+z})):
      offsets.concat([[0,0]]).map(([x,z])=>({x:Math.round(from.x)+x,z:Math.round(from.z)+z}))
    for(const next of candidates){
      const id=key(next.x,next.z)
      if(Math.abs(next.x)>18||Math.abs(next.z)>22||!clear(current,next,!current.parent))continue
      const g=current.g+distance(current,next)+exposure(next)
      if(g>=(best.get(id)??Infinity))continue
      best.set(id,g)
      frontier.push({...next,g,f:g+distance(next,goal),parent:current})
    }
  }
  return []
}
