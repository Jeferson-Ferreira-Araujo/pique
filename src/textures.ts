import * as THREE from 'three'
// Texturas geradas por código (sem arquivos de imagem), usadas no estilo semi-realista.
const cache=new Map<string,THREE.CanvasTexture>()
const rand=(seed:number)=>{let s=seed;return()=>((s=Math.imul(1664525,s)+1013904223|0)>>>0)/4294967296}
function make(key:string,size:number,draw:(g:CanvasRenderingContext2D,r:()=>number)=>void,repeat:[number,number]=[1,1]){
  const hit=cache.get(key);if(hit)return hit
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size
  const g=canvas.getContext('2d')!
  draw(g,rand(key.length*7919+size))
  const t=new THREE.CanvasTexture(canvas)
  t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...repeat);t.anisotropy=4
  cache.set(key,t);return t
}
export const wood=(base:string,dark:string)=>make('wood'+base+dark,256,(g,r)=>{
  g.fillStyle=base;g.fillRect(0,0,256,256)
  for(let i=0;i<70;i++){
    const x=r()*256,w=1+r()*3
    g.strokeStyle=dark;g.globalAlpha=.05+r()*.16;g.lineWidth=w
    g.beginPath();g.moveTo(x,0)
    for(let y=0;y<=256;y+=32)g.lineTo(x+Math.sin(y*.04+x)*3*r()+Math.sin(y*.012+i)*4,y)
    g.stroke()
  }
  g.globalAlpha=.07
  for(let i=0;i<500;i++){g.fillStyle=r()>.5?dark:'#ffffff';g.fillRect(r()*256,r()*256,1,2+r()*6)}
  g.globalAlpha=1
})
export const planks=(base:string,dark:string)=>make('planks'+base+dark,512,(g,r)=>{
  const n=6,h=512/n
  for(let i=0;i<n;i++){
    const shade=(r()-.5)*.14
    g.fillStyle=base;g.fillRect(0,i*h,512,h)
    g.fillStyle=shade>0?'#ffffff':'#000000';g.globalAlpha=Math.abs(shade);g.fillRect(0,i*h,512,h);g.globalAlpha=1
    for(let k=0;k<26;k++){
      g.strokeStyle=dark;g.globalAlpha=.05+r()*.12;g.lineWidth=1+r()*2
      const y=i*h+r()*h;g.beginPath();g.moveTo(0,y);g.bezierCurveTo(170,y+r()*6-3,340,y+r()*6-3,512,y);g.stroke()
    }
    g.globalAlpha=.5;g.fillStyle=dark;g.fillRect(0,i*h,512,2)
    const cut=r()*512;g.fillRect(cut,i*h,2,h);g.globalAlpha=1
  }
},[2,2])
export const fabric=(color:string,weave='#00000022')=>make('fabric'+color+weave,128,(g)=>{
  g.fillStyle=color;g.fillRect(0,0,128,128)
  g.fillStyle=weave
  for(let i=0;i<128;i+=4){g.fillRect(i,0,1,128);g.fillRect(0,i,128,1)}
},[4,4])
export const rugPattern=(main:string,accent:string,cream:string)=>make('rug'+main+accent+cream,512,(g,r)=>{
  g.fillStyle=cream;g.fillRect(0,0,512,512)
  g.fillStyle=main;g.fillRect(24,24,464,464)
  g.fillStyle=cream;g.fillRect(52,52,408,408)
  g.fillStyle=accent;g.fillRect(70,70,372,372)
  g.fillStyle=cream
  for(let i=0;i<5;i++)for(let j=0;j<5;j++){
    const cx=110+i*73,cy=110+j*73
    g.beginPath();g.moveTo(cx,cy-24);g.lineTo(cx+24,cy);g.lineTo(cx,cy+24);g.lineTo(cx-24,cy);g.closePath()
    g.globalAlpha=(i+j)%2?.9:.5;g.fill()
  }
  g.globalAlpha=.08
  for(let i=0;i<512;i+=3){g.fillStyle=i%2?'#000':'#fff';g.fillRect(i,0,1,512)}
  g.globalAlpha=1
})
