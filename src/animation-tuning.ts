import catalog from '../shared/animation-catalog.json'

const key='pique:animation-tuning:v1'

export const animationNames={
  ...Object.fromEntries(Object.entries(catalog).map(([state,info])=>[state,info.label])),
  celebrate:'Comemoração'
} as Record<AnimationState,string>

export type AnimationState=keyof typeof catalog|'celebrate'
type Playback={rate:number;blend:number}
export type AnimationTuning={
  playback:Record<AnimationState,Playback>
  travel:{walk:number;run:number;jumpHeight:number}
}
export const animationStates=Object.keys(animationNames) as AnimationState[]
export const animationDefaults:AnimationTuning={
  playback:Object.fromEntries(animationStates.map(state=>[state,{
    rate:state==='walk'?1.4:1,
    blend:state==='celebrate'?0:state==='jump'||state==='fall'?.08:.16
  }])) as AnimationTuning['playback'],
  travel:{walk:3.2,run:6,jumpHeight:.85}
}

const clamp=(value:unknown,min:number,max:number,fallback:number)=>
  typeof value==='number'&&Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback

export function readAnimationTuning():AnimationTuning{
  try{
    const saved=JSON.parse(localStorage.getItem(key)??'null')
    if(!saved)return animationDefaults
    const playback={...animationDefaults.playback}
    for(const state of animationStates){
      const preset=animationDefaults.playback[state]
      playback[state]={
        rate:clamp(saved.playback?.[state]?.rate,.25,2.5,preset.rate),
        blend:clamp(saved.playback?.[state]?.blend,0,.6,preset.blend)
      }
    }
    return {playback,travel:{
      walk:clamp(saved.travel?.walk,1,6,animationDefaults.travel.walk),
      run:clamp(saved.travel?.run,2,10,animationDefaults.travel.run),
      jumpHeight:clamp(saved.travel?.jumpHeight,.2,1.8,animationDefaults.travel.jumpHeight)
    }}
  }catch{return animationDefaults}
}

export function saveAnimationTuning(tuning:AnimationTuning){
  localStorage.setItem(key,JSON.stringify(tuning))
}
