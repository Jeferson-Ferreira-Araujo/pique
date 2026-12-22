import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
const base=process.env.TEST_URL||'http://127.0.0.1:3000'
const contextA=await browser.newContext({viewport:{width:1440,height:1000}})
const contextB=await browser.newContext({...devices['Pixel 7']})
const a=await contextA.newPage(),b=await contextB.newPage()
const errors=[]
const reduceQuality=async page=>{
  await page.getByRole('button',{name:'Configurações',exact:true}).click()
  await page.getByLabel('Qualidade gráfica').selectOption('low')
  await page.getByRole('button',{name:'Salvar configurações'}).click()
}
for(const page of [a,b])page.on('pageerror',error=>errors.push(error.message))
try{
  await Promise.all([a.goto(base),b.goto(base)])
  await a.locator('.hero canvas').waitFor()
  await b.locator('.hero canvas').waitFor()
  if(process.env.SCREENSHOT_PATH)await a.screenshot({path:process.env.SCREENSHOT_PATH})
  assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await a.getByRole('button',{name:'Criar sala privada'}).click()
  await a.getByLabel('Mínimo de jogadores').fill('2')
  await a.getByLabel('Tempo para esconder (s)').fill('3')
  await a.getByLabel('Tempo para procurar (s)').fill('55')
  await a.getByRole('button',{name:'Criar sala',exact:true}).click()
  await a.getByLabel('Apelido').fill('Ana')
  await a.getByRole('button',{name:'Continuar'}).click()
  const code=(await a.locator('.room-banner .hero-button').innerText()).trim()
  await b.getByRole('button',{name:'Entrar com código'}).click()
  await b.getByLabel('Código da sala').fill(code)
  await b.getByRole('button',{name:'Entrar na sala'}).click()
  await b.getByLabel('Apelido').fill('Gui')
  await b.getByRole('button',{name:'Continuar'}).click()
  await a.getByText('2 jogadores online').waitFor()
  await Promise.all([reduceQuality(a),reduceQuality(b)])
  await Promise.all([a.getByRole('button',{name:'Estou pronto'}).click(),b.getByRole('button',{name:'Estou pronto'}).click()])
  await a.getByRole('button',{name:'Iniciar rodada'}).click()
  await Promise.all([a,b].map(page=>page.getByRole('heading',{name:'Sorteio da rodada 1'}).waitFor()))
  await Promise.all([a,b].map(page=>page.locator('.draw-avatars canvas').waitFor()))
  await Promise.all([a,b].map(page=>page.locator('.draw-seeker').waitFor()))
  await Promise.all([a.locator('.game canvas').waitFor(),b.locator('.game canvas').waitFor()])
  await Promise.all([a.getByText('FASE DE PROCURAR').waitFor({timeout:15000}),b.getByText('FASE DE PROCURAR').waitFor({timeout:15000})])
  const aSeeks=(await a.locator('.role').innerText()).includes('Procurador')
  const seeker=aSeeks?a:b, hider=aSeeks?b:a
  const hiderName=aSeeks?'Gui':'Ana'
  await b.locator('.joystick').waitFor()
  const walk=async(page,key,axis,threshold)=>{
    await page.keyboard.down(key)
    try{
      await page.waitForFunction(({axis,threshold,key})=>{
        const own=document.querySelector('.minimap circle:last-child')
        const current=Number(own?.getAttribute(axis))
        return key==='KeyW'?current<=threshold:current>=threshold
      },{axis,threshold,key},{timeout:9000})
    }finally{await page.keyboard.up(key)}
  }
  await walk(hider,'KeyW','cy',9)
  await walk(hider,'KeyD','cx',-.16)
  await hider.waitForTimeout(180)
  const hiderMarker=hider.locator('.minimap circle:last-child')
  for(let i=0;i<12;i++){
    const x=Number(await hiderMarker.getAttribute('cx'))
    if(Math.abs(x)<.38)break
    await hider.keyboard.press(x>0?'KeyA':'KeyD',{delay:85})
    await hider.waitForTimeout(120)
  }
  assert.ok(Math.abs(Number(await hiderMarker.getAttribute('cx')))<.55)
  await seeker.bringToFront()
  await seeker.getByText('Você viu '+hiderName+'!',{exact:true}).waitFor()
  await hider.getByText('Você foi avistado!',{exact:true}).waitFor()
  await hider.getByText('AVISTADO',{exact:true}).waitFor()
  await walk(seeker,'KeyW','cy',11.5)
  await Promise.all([seeker,hider].map(page=>page.getByLabel('Direção do pique').waitFor()))
  await hider.getByText('PIQUE ABERTO',{exact:true}).waitFor()
  await seeker.keyboard.down('KeyS')
  try{
    await hider.getByText('Seu personagem está indo para a zona neutra.').waitFor()
    await seeker.getByRole('region',{name:'Comemoração em terceira pessoa'}).waitFor({timeout:12000})
  }finally{await seeker.keyboard.up('KeyS')}
  await hider.getByRole('region',{name:'Comemoração em terceira pessoa'}).waitFor()
  await seeker.getByText('Você venceu!',{exact:true}).waitFor()
  await seeker.getByRole('button',{name:'Voltar ao lobby'}).waitFor()
  await Promise.all([a,b].map(page=>page.getByRole('heading',{name:'Próxima rodada'}).waitFor()))
  await Promise.all([a,b].map(page=>page.getByRole('heading',{name:'Sorteio da rodada 2'}).waitFor()))
  await hider.locator('.draw-seeker').getByText('Procurador').waitFor()
  await Promise.all([a,b].map(page=>page.getByText('FASE DE PROCURAR').waitFor({timeout:15000})))
  await walk(hider,'KeyW','cy',10.8)
  await seeker.getByLabel('Direção do pique').waitFor()
  await walk(seeker,'KeyS','cy',12.85)
  await seeker.waitForTimeout(180)
  const ownMarker=seeker.locator('.minimap circle:last-child')
  for(let i=0;i<10;i++){
    const z=Number(await ownMarker.getAttribute('cy'))
    if(Math.abs(z-13)<.5)break
    await seeker.keyboard.press(z>13?'KeyW':'KeyS',{delay:90})
    await seeker.waitForTimeout(120)
  }
  assert.ok(Math.abs(Number(await ownMarker.getAttribute('cy'))-13)<.65)
  await seeker.keyboard.down('KeyD')
  try{
    await seeker.getByText('Seu personagem está indo para a zona neutra.').waitFor()
    await seeker.getByRole('region',{name:'Comemoração em terceira pessoa'}).waitFor({timeout:12000})
  }finally{await seeker.keyboard.up('KeyD')}
  await seeker.getByText('Você venceu!',{exact:true}).waitFor()
  await seeker.getByRole('heading',{name:hiderName==='Gui'?'Ana ganhou a rodada!':'Gui ganhou a rodada!'}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Dois contextos Chromium confirmaram o sorteio, as duas comemorações e a transição automática.')
}catch(error){
  for(const [label,page] of [['desktop',a],['móvel',b]]){
    console.error(label,await page.locator('body').innerText({timeout:4000}).catch(()=>''))
  }
  throw error
}finally{await browser.close()}
