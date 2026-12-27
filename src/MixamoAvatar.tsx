import {useEffect,useMemo,useRef,useState,type MutableRefObject} from 'react'
import {useFrame,useLoader} from '@react-three/fiber'
import * as THREE from 'three'
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import catalog from '../shared/animation-catalog.json'
import {animationNames,readAnimationTuning,type AnimationState,type AnimationTuning} from './animation-tuning'

const avatarHeight=1.6
const packUrl='/models/animation-pack.json'
let parsedPack:THREE.AnimationClip[]|undefined
useLoader.preload(THREE.FileLoader,packUrl)

function celebrationClip(model:THREE.Object3D,idle:THREE.AnimationClip){
  const duration=1
  const bones=['LeftUpLeg','RightUpLeg','LeftArm','RightArm']
  const times=[0,.25,.5,.75,1].map(time=>time*duration)
  const tracks=bones.flatMap((suffix,index)=>{
    const bone=model.getObjectByName('mixamorig'+suffix)
    if(!bone)return []
    const axis=new THREE.Vector3(0,0,1)
      .applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert())
    const values=times.flatMap((_,step)=>{
      const direction=index%2===0?1:-1
      const swing=Math.sin(step*Math.PI/2)
      const angle=(index<2?.16*swing:2.25+.18*swing)*direction
      return bone.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis,angle)).toArray()
    })
    return [new THREE.QuaternionKeyframeTrack(bone.name+'.quaternion',times,values)]
  })
  const animated=new Set(tracks.map(track=>track.name))
  const rest=idle.tracks.filter(track=>!animated.has(track.name)).map(track=>{
    const copy=track.clone()
    copy.times=copy.times.slice(0,1)
    copy.values=copy.values.slice(0,track.getValueSize())
    return copy
  })
  return new THREE.AnimationClip('celebrate',duration,[...tracks,...rest])
}

export function MixamoAvatar({motion,still=false,tuning,replay}:{motion?:MutableRefObject<string>;still?:boolean;tuning?:AnimationTuning;replay?:MutableRefObject<number>}){
  const [saved]=useState(readAnimationTuning)
  const playback=(tuning??saved).playback
  const asset=useLoader(FBXLoader,'/models/idle.fbx')
  const pack=useLoader(THREE.FileLoader,packUrl) as string
  const sourceClips=parsedPack??=JSON.parse(pack).map((data:THREE.AnimationClipJSON)=>THREE.AnimationClip.parse(data)) as THREE.AnimationClip[]
  const replayed=useRef(0)
  const shell=useRef<THREE.Group>(null)
  const current=useRef<THREE.AnimationAction|null>(null)
  const animations=useMemo(()=>{
    const model=clone(asset)
    const mixer=new THREE.AnimationMixer(model)
    const idleClip=asset.animations[0]
    const idle=mixer.clipAction(idleClip).play()
    mixer.update(0)
    model.updateMatrixWorld(true)
    const bounds=new THREE.Box3().setFromObject(model,true)
    const scale=avatarHeight/(bounds.max.y-bounds.min.y)
    const clips=Object.fromEntries(sourceClips.map(clip=>{
      const action=mixer.clipAction(clip)
      if((catalog[clip.name as keyof typeof catalog] as {once?:boolean}).once){
        action.setLoop(THREE.LoopOnce,1)
        action.clampWhenFinished=true
      }
      return [clip.name,action]
    })) as Record<AnimationState,THREE.AnimationAction>
    clips.celebrate=mixer.clipAction(celebrationClip(model,idleClip))
    idle.stop()
    clips.idle.play()
    mixer.update(0)
    model.traverse(object=>{
      if(object instanceof THREE.Mesh){object.castShadow=true;object.receiveShadow=true}
    })
    return {model,mixer,clips,offset:-bounds.min.y*scale,scale}
  },[asset,sourceClips])

  useEffect(()=>{
    animations.clips.idle.reset().play()
    current.current=animations.clips.idle
    return ()=>{
      animations.mixer.stopAllAction()
      current.current=null
    }
  },[animations])

  useFrame((_,dt)=>{
    if(still)return
    const requested=motion?.current??'idle'
    const state:AnimationState=Object.hasOwn(animationNames,requested)?requested as AnimationState:'idle'
    const action=animations.clips[state]
    const restart=(replay?.current??0)!==replayed.current
    if(restart)replayed.current=replay?.current??0
    const {rate,blend}=playback[state]
    if(action!==current.current||restart){
      const transition=blend
      if(transition&&action!==current.current)current.current?.fadeOut(transition)
      else current.current?.stop()
      action.reset().setEffectiveWeight(1).setEffectiveTimeScale(rate).play()
      if(transition)action.fadeIn(transition)
      current.current=action
    }
    if(action.timeScale!==rate&&!action.paused)action.setEffectiveTimeScale(rate)
    animations.mixer.update(dt)
    if(shell.current){
      shell.current.position.y=state==='celebrate'?Math.max(0,Math.sin(action.time*Math.PI*2))*.41:0
    }
  })

  return <group ref={shell} name="Avatar Mixamo">
    <group position-y={animations.offset} scale={animations.scale}>
      <primitive object={animations.model}/>
    </group>
  </group>
}
