import express from 'express'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { Server } from 'socket.io'
import { createStore } from './store.mjs'
import { setupGame } from './game.mjs'

export async function createApplication({database=process.env.DATABASE_URL,dev=false}={}){
  const store=await createStore(database)
  const app=express()
  app.disable('x-powered-by')
  const server=createServer(app)
  const io=new Server(server,{
    maxHttpBufferSize:4096,
    allowRequest(req,callback){
      const origin=req.headers.origin
      const expected=process.env.PUBLIC_ORIGIN
      let allowed=!origin
      try {
        if(origin) {
          const preview=process.env.CODEX_PREVIEW_HOST
          allowed=expected?origin===expected:new URL(origin).host===req.headers.host||(preview&&origin==='https://'+preview)
        }
      } catch { allowed=false }
      callback(null,Boolean(allowed))
    }
  })
  const stopGame=setupGame(io,store)
  app.get('/health',(_req,res)=>res.json({ok:true}))
  let vite
  if(dev){
    const {createServer:createVite}=await import('vite')
    vite=await createVite({server:{middlewareMode:true,hmr:{server}},appType:'spa'})
    app.use(vite.middlewares)
  }else{
    const dist=fileURLToPath(new URL('../dist/',import.meta.url))
    app.use(express.static(dist))
    app.get('/{*path}',(_req,res)=>res.sendFile(dist+'index.html'))
  }
  return {server,async close(){ await io.close();stopGame();await vite?.close();await store.close() }}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const app=await createApplication({dev:process.argv.includes('--dev')})
  const port=Number(process.env.PORT||3000)
  app.server.listen(port,'0.0.0.0',()=>console.log('Rua do Pique na porta '+port))
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>void app.close())
}
