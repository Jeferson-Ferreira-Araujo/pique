import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
// Pós-processamento do visual "luz dourada": brilho suave nas partes claras,
// cor mais viva, contraste leve e vinheta. Carregado só quando o estilo é usado.
export default function Effects({bloom=true}:{bloom?:boolean}){
  return <EffectComposer multisampling={0}>
    <>{bloom&&<Bloom intensity={.32} luminanceThreshold={.82} luminanceSmoothing={.4} mipmapBlur/>}</>
    <HueSaturation saturation={.04}/>
    <BrightnessContrast brightness={.015} contrast={.06}/>
    <Vignette offset={.32} darkness={.5}/>
    <ToneMapping mode={ToneMappingMode.ACES_FILMIC}/>
  </EffectComposer>
}
