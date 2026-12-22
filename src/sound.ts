let audio:AudioContext|undefined
const tones:Record<string,number[]>={step:[110,67],door:[130,92,54],tick:[615],start:[420,554,660],sighted:[560,744],open:[395,588],saved:[440,590,780],found:[440,245],win:[392,494,588,784],loss:[370,294,220]}
export function enableSound(){try{audio??=new AudioContext();void audio.resume()}catch{}}
export function sound(name:string,volume:number){
  if(!audio||volume<=0||!tones[name])return
  const step=name==='step', door=name==='door'
  for(const [i,note] of tones[name].entries()){
    const t=audio.currentTime+i*(step?.022:door?.047:.105)
    const oscillator=audio.createOscillator(), gain=audio.createGain()
    oscillator.type=step||door?'triangle':'sine'
    oscillator.frequency.setValueAtTime(note,t)
    gain.gain.setValueAtTime(.001,t)
    gain.gain.exponentialRampToValueAtTime(Math.max(.0011,volume*(step?.053:.13)),t+.012)
    gain.gain.exponentialRampToValueAtTime(.001,t+(step?.065:.16))
    oscillator.connect(gain);gain.connect(audio.destination);oscillator.start(t);oscillator.stop(t+.18)
  }
}
