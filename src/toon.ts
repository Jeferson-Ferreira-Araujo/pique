import * as THREE from 'three'
// Sombreamento em degraus e cor do contorno, compartilhados pelo mundo todo.
export const steps=(()=>{
  const data=new Uint8Array([165,165,165,255,225,225,225,255,255,255,255,255])
  const texture=new THREE.DataTexture(data,3,1,THREE.RGBAFormat)
  texture.minFilter=texture.magFilter=THREE.NearestFilter
  texture.needsUpdate=true
  return texture
})()
export const INK='#3b2a22'
export const INK_T=.022
