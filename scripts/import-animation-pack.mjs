import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {AnimationClip,PropertyBinding,Quaternion,Vector3} from 'three'
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js'
import catalog from '../shared/animation-catalog.json' with {type:'json'}

const folder=process.argv[2]
if(!folder)throw Error('Informe a pasta extraída do pacote de animações.')

function readFbx(path){
  const file=readFileSync(path)
  return new FBXLoader().parse(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
}

const model=readFbx(new URL('../public/models/idle.fbx',import.meta.url))
const reference=model.animations[0].tracks.find(track=>track.name==='mixamorigHips.position')
const sources=new Map(Object.entries(catalog).filter(([,entry])=>entry.file).map(([name,entry])=>{
  const [clip]=readFbx(join(folder,entry.file)).animations
  if(!clip)throw Error('Sem clipe: '+entry.file)
  for(const track of clip.tracks){
    if(!model.getObjectByName(PropertyBinding.parseTrackName(track.name).nodeName))throw Error('Osso incompatível: '+track.name+' em '+entry.file)
  }
  const hips=clip.tracks.find(track=>track.name===reference.name)
  if(!hips)throw Error('Sem trilha do quadril: '+entry.file)
  // This rig's root has its vertical motion on local Z. Gameplay owns horizontal movement.
  for(let i=0;i<hips.values.length;i+=3){
    hips.values[i]=reference.values[0]
    hips.values[i+1]=reference.values[1]
  }
  clip.name=name
  clip.optimize()
  return [name,clip]
}))

// Mixamo's cover clips face the other way. Turn the pelvis around its local vertical axis.
const vertical=new Vector3(0,0,1)
function rotateHeading(track,angle){
  const rotation=new Quaternion().setFromAxisAngle(vertical,angle)
  for(let i=0;i<track.values.length;i+=4){
    new Quaternion().fromArray(track.values,i).premultiply(rotation).toArray(track.values,i)
  }
}
const crouchPose=sources.get('crouchCover').tracks.map(track=>{
  const pose=track.clone()
  pose.times=Float32Array.of(0)
  pose.values=pose.values.slice(0,pose.getValueSize())
  if(pose.name==='mixamorigHips.quaternion')rotateHeading(pose,Math.PI-.08)
  return pose
})
const clips=Object.entries(catalog).map(([name,entry])=>{
  if(entry.file){
    const clip=sources.get(name)
    // The neutral idle FBX has a diagonal stance. Align it with the locomotion heading.
    if(name==='idle')rotateHeading(clip.tracks.find(track=>track.name==='mixamorigHips.quaternion'),.75)
    return AnimationClip.toJSON(clip)
  }
  if(entry.strafe){
    const clip=sources.get(entry.strafe).clone()
    clip.name=name
    rotateHeading(clip.tracks.find(track=>track.name==='mixamorigHips.quaternion'),Math.PI)
    return AnimationClip.toJSON(clip)
  }
  if(entry.pose)return AnimationClip.toJSON(new AnimationClip(name,entry.duration,crouchPose))

  const walk=sources.get(entry.gait)
  const tracks=crouchPose.map(pose=>{
    if(!/^mixamorig(?:Hips|(?:Left|Right)(?:UpLeg|Leg|Foot|ToeBase))\.quaternion$/.test(pose.name))return pose
    const track=walk.tracks.find(track=>track.name===pose.name).clone()
    const base=new Quaternion().fromArray(pose.values)
    const samples=track.values.slice()
    for(let i=0;i<track.times.length;i++){
      const sample=entry.reverse?track.times.length-1-i:i
      base.clone().slerp(new Quaternion().fromArray(samples,sample*4),.45).toArray(track.values,i*4)
    }
    if(entry.reverse)track.times=track.times.map((_,i)=>walk.duration-track.times[track.times.length-1-i])
    return track
  })
  return AnimationClip.toJSON(new AnimationClip(name,walk.duration,tracks).optimize())
})
writeFileSync(new URL('../public/models/animation-pack.json',import.meta.url),
  JSON.stringify(clips,(_,value)=>typeof value==='number'?Math.round(value*1e6)/1e6:value)+'\n')
console.log(clips.length+' clipes importados para o rig do jogo.')
