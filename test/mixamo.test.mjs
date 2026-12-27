import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {AnimationClip, AnimationMixer, PropertyBinding} from 'three'
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import catalog from '../shared/animation-catalog.json' with {type:'json'}

test('os clipes do pacote e suas derivações reproduzem no mesmo rig e mantêm o movimento no lugar',()=>{
  const bytes=readFileSync(new URL('../public/models/idle.fbx',import.meta.url))
  const source=new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  const clips=JSON.parse(readFileSync(new URL('../public/models/animation-pack.json',import.meta.url),'utf8')).map(data=>AnimationClip.parse(data))
  assert.deepEqual(clips.map(clip=>clip.name),Object.keys(catalog))
  const pelvis=state=>clips.find(clip=>clip.name===state).tracks.find(track=>track.name==='mixamorigHips.position')
  const standing=pelvis('idle').values
  const crouching=pelvis('crouch').values
  assert.deepEqual(crouching.slice(0,2),standing.slice(0,2))
  assert.ok(crouching[2]<standing[2])
  for(const clip of clips){
    const model=clone(source)
    const hips=clip.tracks.find(track=>track.name==='mixamorigHips.position')
    assert.ok(hips)
    for(let i=3;i<hips.values.length;i+=3){
      assert.equal(hips.values[i],hips.values[0])
      assert.equal(hips.values[i+1],hips.values[1])
    }
    for(const track of clip.tracks)assert.ok(model.getObjectByName(PropertyBinding.parseTrackName(track.name).nodeName))
    const mixer=new AnimationMixer(model)
    const action=mixer.clipAction(clip).play()
    mixer.update(clip.duration*.43)
    assert.ok(action.time>0&&action.time<clip.duration)
    assert.ok(model.getObjectByName('mixamorigHead').quaternion.length()>.99)
  }
})
