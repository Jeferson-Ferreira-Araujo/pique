import {useEffect,useRef,useState,type MutableRefObject} from 'react'
import {Canvas,useFrame} from '@react-three/fiber'
import {ArrowLeft,Check,RotateCcw} from 'lucide-react'
import * as THREE from 'three'
import {blocks,pique,spots,nearbyCover} from '../shared/map.mjs'
import {backyardView} from './Backyard'
import {Lighting,World} from './scene'
import {MixamoAvatar} from './MixamoAvatar'
import {VirtualJoystick} from './VirtualJoystick'
import {animationDuration,crouchAnimation,lateralAnimation} from '../shared/avatar-motion.mjs'
import {animationDefaults,animationNames,animationStates,readAnimationTuning,saveAnimationTuning,type AnimationState,type AnimationTuning} from './animation-tuning'
import './animation-lab.css'

const barriers=[
  ...blocks.map(block=>({...block,bottom:block.y-block.h/2,top:block.y+block.h/2})),
  ...spots.filter(spot=>spot.kind==='door').map(door=>({...door,bottom:0,top:door.h}))
]
const gameKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space','ControlLeft','ControlRight','KeyE'])
type Controls={keys:Set<string>;reset:[number,number,number]|null;crouch:boolean;coverRequested:boolean;preview:AnimationState|null;axis:{x:number;z:number;run:boolean}}
const spawn:[number,number,number]=[pique.x,0,pique.z]
function canMove(x:number,y:number,z:number){
  const radius=.3
  return Math.abs(x)<18.5&&Math.abs(z)<22.5&&!barriers.some(block=>
    Math.abs(x-block.x)<block.w/2+radius&&Math.abs(z-block.z)<block.d/2+radius&&
    y+.12<block.top&&y+1.5>block.bottom)
}
function TestCharacter({tuning,controls,onState,replay}:{tuning:AnimationTuning;controls:MutableRefObject<Controls>;onState:(state:AnimationState)=>void;replay:MutableRefObject<number>}){
  const body=useRef<THREE.Group>(null)
  const motion=useRef<AnimationState>('idle')
  const velocity=useRef(0)
  const jumping=useRef(false)
  const coverKey=useRef(false)
  const cover=useRef<{x:number;z:number;low:boolean}|null>(null)
  const previewPath=useRef({revision:-1,origin:0,direction:1})
  const gesture=useRef<{state:AnimationState;remaining:number}|null>(null)
  const cameraTarget=useRef(new THREE.Vector3(pique.x,0,pique.z))

  useFrame(({camera},delta)=>{
    const actor=body.current
    if(!actor)return
    const dt=Math.min(delta,.05)
    const {keys,preview}=controls.current

    if(controls.current.reset){
      actor.position.set(...controls.current.reset)
      controls.current.reset=null
      actor.rotation.y=0
      cameraTarget.current.copy(actor.position)
      velocity.current=0
      jumping.current=false
      cover.current=null
      gesture.current=null
    }

    let x=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+controls.current.axis.x
    let z=Number(keys.has('KeyS'))-Number(keys.has('KeyW'))+controls.current.axis.z
    if(preview==='walk'||preview==='run'){
      const route=previewPath.current
      if(route.revision!==replay.current){
        route.revision=replay.current
        route.origin=actor.position.x
        route.direction=1
      }
      if(Math.abs(actor.position.x-route.origin)>2.5&&Math.sign(actor.position.x-route.origin)===route.direction||
         !canMove(actor.position.x+route.direction*.35,actor.position.y,actor.position.z)){
        route.direction*=-1
      }
      x=route.direction
      z=0
    }
    const running=preview==='run'||controls.current.axis.run||keys.has('ShiftLeft')||keys.has('ShiftRight')
    const crouching=controls.current.crouch||keys.has('ControlLeft')||keys.has('ControlRight')
    if(controls.current.coverRequested||(keys.has('KeyE')&&!coverKey.current)){
      controls.current.coverRequested=false
      const wall=nearbyCover(actor.position)
      if(cover.current){
        const state=cover.current.low?'coverExitLow':'coverExit'
        gesture.current={state,remaining:animationDuration(state)}
        cover.current=null
      }else if(wall){
        const state=crouching?'coverEnterLow':'coverEnter'
        cover.current={...wall,low:crouching}
        gesture.current={state,remaining:animationDuration(state)}
      }
    }
    coverKey.current=keys.has('KeyE')
    const wall=cover.current
    const lateral=wall?x*wall.z-z*wall.x:x
    if(wall){
      const near=nearbyCover(actor.position)
      if(!near||near.x!==wall.x||near.z!==wall.z||x*wall.x+z*wall.z>.65||keys.has('Space')){
        const state=wall.low?'coverExitLow':'coverExit'
        cover.current=null
        gesture.current={state,remaining:animationDuration(state)}
      }else{
        x=lateral*wall.z
        z=-lateral*wall.x
      }
    }
    let crouchState=crouchAnimation(x,-z)
    if(crouching&&!wall){
      const yaw=actor.rotation.y
      if(controls.current.axis.x||controls.current.axis.z){
        crouchState=crouchAnimation(-x*Math.cos(yaw)+z*Math.sin(yaw),x*Math.sin(yaw)+z*Math.cos(yaw))
      }else{
        const lateral=x
        x=-lateral*Math.cos(yaw)-z*Math.sin(yaw)
        z=lateral*Math.sin(yaw)-z*Math.cos(yaw)
      }
    }
    const length=Math.hypot(x,z)
    const jump=keys.has('Space')||preview==='jump'
    if(jump&&!jumping.current&&actor.position.y===0&&!crouching){
      velocity.current=Math.sqrt(44*tuning.travel.jumpHeight)
      if(preview==='jump')controls.current.preview=null
    }
    jumping.current=jump
    if(actor.position.y>0||velocity.current>0){
      velocity.current-=22*dt
      actor.position.y=Math.max(0,actor.position.y+velocity.current*dt)
      if(actor.position.y===0)velocity.current=0
    }
    if(length){
      const distance=(cover.current?1.35:crouching?1.65:running?tuning.travel.run:tuning.travel.walk)*dt/Math.max(1,length)
      const nextX=actor.position.x+x*distance
      const nextZ=actor.position.z+z*distance
      if(canMove(nextX,actor.position.y,actor.position.z))actor.position.x=nextX
      if(canMove(actor.position.x,actor.position.y,nextZ))actor.position.z=nextZ
      const targetYaw=cover.current?Math.atan2(cover.current.x,cover.current.z):Math.atan2(x,z)
      const diff=targetYaw-actor.rotation.y
      if(cover.current||!crouching)actor.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-17*dt))
    }
    if(cover.current&&!length)actor.rotation.y=Math.atan2(cover.current.x,cover.current.z)
    if(!length&&!preview&&!cover.current&&!gesture.current&&!crouching&&motion.current==='run'){
      gesture.current={state:'runStop',remaining:animationDuration('runStop')}
    }
    if(gesture.current){
      gesture.current.remaining-=dt
      if(gesture.current.remaining<=0||((length>.05||crouching)&&gesture.current.state==='runStop'))gesture.current=null
    }
    const low=cover.current?.low??crouching
    const next:AnimationState=actor.position.y>0?(velocity.current>0?'jump':'fall'):
      preview&&preview!=='jump'?preview:gesture.current?.state??
        (cover.current?(length?lateralAnimation(low?'crouch':'cover',lateral) as AnimationState:low?'crouchCover':'coverIdle'):
          crouching?crouchState as AnimationState:
            length?(running?'run':'walk'):'idle')
    if(next!==motion.current){
      motion.current=next
      onState(next)
    }
    cameraTarget.current.lerp(actor.position,1-Math.exp(-8*dt))
    const center=cameraTarget.current
    camera.position.set(center.x,center.y+2.75,center.z+5.2)
    camera.lookAt(center.x,center.y+.85,center.z)
  })
  return <group ref={body} position={spawn}>
    <MixamoAvatar motion={motion} tuning={tuning} replay={replay}/>
  </group>
}

export default function AnimationLab({exit}:{exit:()=>void}){
  const [tuning,setTuning]=useState(readAnimationTuning)
  const [active,setActive]=useState<AnimationState>('idle')
  const [selected,setSelected]=useState<AnimationState>('idle')
  const [crouch,setCrouch]=useState(false)
  const parameters=useRef<HTMLElement>(null)
  const catalog=useRef<HTMLElement>(null)
  const [status,setStatus]=useState('')
  const replay=useRef(0)
  const controls=useRef<Controls>({keys:new Set(),reset:null,crouch:false,coverRequested:false,preview:null,axis:{x:0,z:0,run:false}})
  useEffect(()=>{
    const down=(event:KeyboardEvent)=>{
      if(!gameKeys.has(event.code))return
      event.preventDefault()
      controls.current.preview=null
      controls.current.keys.add(event.code)
    }
    const up=(event:KeyboardEvent)=>controls.current.keys.delete(event.code)
    const blur=()=>{controls.current.keys.clear();controls.current.axis={x:0,z:0,run:false}}
    window.addEventListener('keydown',down)
    window.addEventListener('keyup',up)
    window.addEventListener('blur',blur)
    return ()=>{
      window.removeEventListener('keydown',down)
      window.removeEventListener('keyup',up)
      window.removeEventListener('blur',blur)
    }
  },[])

  function changePlayback(state:AnimationState,field:'rate'|'blend',value:number){
    setStatus('')
    setTuning(t=>({...t,playback:{...t.playback,[state]:{...t.playback[state],[field]:value}}}))
  }
  function changeTravel(field:keyof AnimationTuning['travel'],value:number){
    setStatus('')
    setTuning(t=>({...t,travel:{...t.travel,[field]:value}}))
  }
  function save(){
    try{
      saveAnimationTuning(tuning)
      setStatus('Ajustes salvos neste navegador.')
    }catch{setStatus('O navegador não permitiu salvar os ajustes.')}
  }
  function toggleCrouch(){
    controls.current.preview=null
    controls.current.crouch=!controls.current.crouch
    setCrouch(controls.current.crouch)
  }

  function previewClip(state:AnimationState){
    controls.current.keys.clear()
    controls.current.crouch=false
    setCrouch(false)
    controls.current.preview=state
    replay.current++
    setSelected(state)
    parameters.current?.scrollIntoView({block:'start'})
  }
  const state=selected

  return <main className="animation-lab">
    <header className="animation-lab-header">
      <button className="lab-back" onClick={exit}><ArrowLeft size={18}/> Voltar ao lobby</button>
      <h1>Testar animações</h1>
      <button className="button primary" onClick={save}><Check size={17}/> Salvar ajustes</button>
    </header>
    <div className="animation-lab-grid">
      <div className="lab-stage-panel">
      <section className="animation-stage" aria-label="Cenário de teste na Vila do Sol">
        <Canvas camera={{position:[0,2.75,18.2],fov:44,near:.1,far:95}} shadows dpr={[1,1.5]}>
          <color attach="background" args={['#bfd9d5']}/>
          <fog attach="fog" args={['#cbdccd',37,75]}/>
          <Lighting high/>
          <World/>
          <TestCharacter tuning={tuning} controls={controls} onState={setActive} replay={replay}/>
        </Canvas>
        <div className="lab-stage-top">
          <span className="lab-current" role="status">{animationNames[active]}</span>
        </div>
      </section>
      <div className="lab-movement" aria-label="Controles de movimento">
        <p className="lab-keyboard"><kbd>W A S D</kbd> Mover <kbd>Shift</kbd> Correr <kbd>Espaço</kbd> Pular <kbd>Ctrl</kbd> Agachar <kbd>E</kbd> Cobertura</p>
        <div className="lab-touch">
          <VirtualJoystick onMove={(x,z,run)=>{
            controls.current.axis={x,z,run}
            if(x||z)controls.current.preview=null
          }}/>
          <div className="lab-touch-actions">
            <button onPointerDown={event=>{
              event.currentTarget.setPointerCapture(event.pointerId)
              controls.current.preview=null
              controls.current.keys.add('Space')
            }} onLostPointerCapture={()=>controls.current.keys.delete('Space')}>Pular</button>
            <button aria-pressed={crouch} onClick={toggleCrouch}>Agachar</button>
            <button onClick={()=>{
              controls.current.preview=null
              controls.current.coverRequested=true
            }}>Cobertura</button>
          </div>
        </div>
        <div className="lab-location-buttons">
        <button className="lab-reset-position" onClick={()=>{controls.current.preview=null;controls.current.reset=backyardView}}>Ver quintal</button>
        <button className="lab-reset-position" onClick={()=>{controls.current.preview=null;controls.current.reset=spawn}}>
          <RotateCcw size={15}/> Reposicionar
        </button>
        </div>
      </div>
      </div>
      <section className="lab-catalog" aria-labelledby="lab-catalog-heading" ref={catalog}>
        <h2 id="lab-catalog-heading">Animações</h2>
        <div className="lab-clip-grid">
          {animationStates.map(state=><button className="lab-clip-button" key={state} aria-pressed={selected===state}
            onClick={()=>previewClip(state)}>{animationNames[state]}</button>)}
        </div>
      </section>
      <section className="animation-controls" aria-labelledby="lab-parameters-heading" ref={parameters}>
        <div className="lab-parameters-heading">
          <div><h2 id="lab-parameters-heading">Parâmetros</h2><h3>{animationNames[state]}</h3></div>
          <button className="lab-reset-position" onClick={()=>catalog.current?.scrollIntoView({block:'start'})}>Todas as animações</button>
        </div>
        <section className="lab-clip">
          <label>Velocidade <output>{tuning.playback[state].rate.toFixed(2)}×</output>
            <input type="range" min=".25" max="2.5" step=".05" value={tuning.playback[state].rate}
              aria-label={'Velocidade de '+animationNames[state]} onChange={e=>changePlayback(state,'rate',Number(e.target.value))}/>
          </label>
          <label>Transição <output>{tuning.playback[state].blend.toFixed(2)} s</output>
            <input type="range" min="0" max=".6" step=".01" value={tuning.playback[state].blend}
              aria-label={'Transição de '+animationNames[state]} onChange={e=>changePlayback(state,'blend',Number(e.target.value))}/>
          </label>
          {(state==='walk'||state==='run')&&<label>Deslocamento <output>{tuning.travel[state].toFixed(1)} m/s</output>
            <input type="range" min={state==='walk'?1:2} max={state==='walk'?6:10} step=".1" value={tuning.travel[state]}
              aria-label={'Deslocamento de '+animationNames[state]} onChange={e=>changeTravel(state,Number(e.target.value))}/>
          </label>}
          {state==='jump'&&<label>Altura <output>{tuning.travel.jumpHeight.toFixed(2)} m</output>
            <input type="range" min=".2" max="1.8" step=".05" value={tuning.travel.jumpHeight}
              aria-label="Altura do salto" onChange={e=>changeTravel('jumpHeight',Number(e.target.value))}/>
          </label>}
        </section>
        <button className="button secondary" onClick={()=>{setTuning(animationDefaults);setStatus('Padrões restaurados. Salve para manter.')}}>
          <RotateCcw size={16}/> Restaurar padrões
        </button>
        <p className="lab-save-status" role="status">{status}</p>
      </section>
    </div>
  </main>
}
