import assert from 'node:assert/strict'
import {chromium,devices} from 'playwright-core'

const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
  headless:true,
  args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
})
try{
  const base=process.env.TEST_URL||'http://127.0.0.1:3000'
  const page=await browser.newPage({viewport:{width:1366,height:800}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  const enter=async()=>{
    await page.getByRole('button',{name:'Testar animações'}).click()
    await page.getByRole('heading',{name:'Testar animações',exact:true}).waitFor()
    await page.locator('.animation-stage canvas').waitFor()
  }
  const state=name=>page.locator('.lab-current').getByText(name,{exact:true}).waitFor()
  await page.goto(base)
  await enter()
  await state('Parado (Idle)')
  const selectWalk=()=>page.getByRole('button',{name:'Caminhada (Walk)',exact:true}).click()
  await selectWalk()
  const walkRate=page.getByLabel('Velocidade de Caminhada (Walk)',{exact:true})
  assert.equal(await walkRate.inputValue(),'1.4')
  await walkRate.press('ArrowRight')
  assert.equal(await walkRate.inputValue(),'1.45')
  await page.keyboard.down('KeyW')
  await state('Caminhada (Walk)')
  await page.keyboard.down('Shift')
  await state('Corrida (Run)')
  await page.keyboard.up('Shift')
  await page.keyboard.up('KeyW')
  await state('Parado (Idle)')
  await page.keyboard.down('Control')
  await state('Agachado no lugar')
  for(const [key,label] of [
    ['KeyW','Andar agachado para frente'],['KeyS','Andar agachado para trás'],
    ['KeyA','Andar agachado à esquerda'],['KeyD','Andar agachado à direita']
  ]){
    await page.keyboard.down(key)
    await state(label)
    await page.keyboard.up(key)
    await state('Agachado no lugar')
  }
  await page.keyboard.up('Control')
  await state('Parado (Idle)')
  await page.keyboard.down('Space')
  await state('Salto (Jump)')
  await page.keyboard.up('Space')
  await state('Parado (Idle)')
  await page.getByRole('button',{name:'Salvar ajustes'}).click()
  await page.getByText('Ajustes salvos neste navegador.').waitFor()
  await page.getByRole('button',{name:'Voltar ao lobby'}).click()
  await page.reload()
  await enter()
  await selectWalk()
  assert.equal(await walkRate.inputValue(),'1.45')
  assert.equal(await page.locator('.lab-clip-button').count(),28)
  assert.equal(await page.locator('.lab-clip input').count(),3)
  assert.equal(await page.locator('.lab-touch .joystick').isVisible(),false)
  await page.getByRole('button',{name:'Queda com rolamento',exact:true}).click()
  await state('Queda com rolamento')
  await page.close()

  const mobile=await browser.newPage({...devices['Pixel 7']})
  mobile.on('pageerror',error=>errors.push(error.message))
  await mobile.goto(base)
  await mobile.getByRole('button',{name:'Testar animações'}).tap()
  const stick=mobile.getByLabel('Joystick',{exact:true})
  await stick.waitFor()
  assert.equal(await mobile.getByRole('button',{name:'Esquerda',exact:true}).count(),0)
  await mobile.getByRole('button',{name:'Corrida (Run)',exact:true}).tap()
  await mobile.locator('.lab-current').getByText('Corrida (Run)',{exact:true}).waitFor()
  await mobile.getByRole('button',{name:'Reposicionar',exact:true}).tap()
  assert.equal(await mobile.getByRole('button',{name:'Correr',exact:true}).count(),0)
  const bounds=await stick.boundingBox()
  assert.ok(bounds)
  const crouch=mobile.getByRole('button',{name:'Agachar',exact:true})
  assert.equal(await crouch.evaluate(button=>getComputedStyle(button).userSelect),'none')
  assert.equal(await mobile.locator('.animation-stage button').count(),0)
  await crouch.tap()
  await mobile.locator('.lab-current').getByText('Agachado no lugar',{exact:true}).waitFor()
  assert.equal(await crouch.getAttribute('aria-pressed'),'true')
  const protocol=await mobile.context().newCDPSession(mobile)
  const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2
  await protocol.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  await protocol.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+26,y}]})
  await mobile.locator('.lab-current').getByText('Andar agachado à esquerda',{exact:true}).waitFor()
  await protocol.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await mobile.locator('.lab-current').getByText('Agachado no lugar',{exact:true}).waitFor()
  await crouch.tap()
  await mobile.locator('.lab-current').getByText('Parado (Idle)',{exact:true}).waitFor()
  await protocol.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  const mobileState=name=>mobile.locator('.lab-current').getByText(name,{exact:true}).waitFor()
  const drag=(dx,dy)=>protocol.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y:y+dy}]})
  await drag(15,0)
  await mobileState('Caminhada (Walk)')
  for(const [dx,dy] of [[30,0],[-30,0],[0,-30],[0,30],[23,23]]){
    await drag(dx,dy)
    await mobileState('Corrida (Run)')
    await drag(dx/2,dy/2)
    await mobileState('Caminhada (Walk)')
  }
  await protocol.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await mobileState('Parado (Idle)')
  await mobile.getByRole('button',{name:'Queda com rolamento',exact:true}).tap()
  await mobile.getByLabel('Velocidade de Queda com rolamento',{exact:true}).waitFor()
  await mobile.locator('.lab-current').getByText('Queda com rolamento',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('WASD, Shift, catálogo, ajustes e transição entre caminhada e corrida pelo analógico validados.')
}finally{await browser.close()}
