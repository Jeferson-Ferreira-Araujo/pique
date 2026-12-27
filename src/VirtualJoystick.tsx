import {useRef,type PointerEvent} from 'react'

export function VirtualJoystick({onMove}:{onMove:(x:number,z:number,run:boolean)=>void}){
  const knob=useRef<HTMLSpanElement>(null)
  const pointer=useRef<number|null>(null)
  const running=useRef(false)
  const move=(e:PointerEvent<HTMLDivElement>)=>{
    const bounds=e.currentTarget.getBoundingClientRect()
    const x=(e.clientX-bounds.left-bounds.width/2)/(bounds.width*.38)
    const z=(e.clientY-bounds.top-bounds.height/2)/(bounds.height*.38)
    const radius=Math.hypot(x,z)
    const strength=Math.min(1,Math.max(0,(radius-.1)/.9))
    const scale=radius>0?strength/radius:0
    running.current=strength>=(running.current ? .72 : .82)
    onMove(x*scale,z*scale,running.current)
    if(knob.current){
      const travel=(bounds.width-knob.current.offsetWidth)/2
      knob.current.style.transform='translate('+x*scale*travel+'px,'+z*scale*travel+'px)'
    }
  }
  const release=(e:PointerEvent<HTMLDivElement>)=>{
    if(pointer.current!==e.pointerId)return
    pointer.current=null
    running.current=false
    onMove(0,0,false)
    if(knob.current)knob.current.style.transform=''
  }
  return <div className="joystick" aria-label="Joystick"
    onPointerDown={e=>{
      if(pointer.current!==null)return
      pointer.current=e.pointerId
      e.currentTarget.setPointerCapture(e.pointerId)
      move(e)
    }}
    onPointerMove={e=>{if(pointer.current===e.pointerId)move(e)}}
    onPointerUp={release} onLostPointerCapture={release} onPointerCancel={release}><span ref={knob}/></div>
}
