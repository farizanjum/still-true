'use strict'
const http=require('node:http')
const {randomBytes,createHash}=require('node:crypto')
const {send,resource,accountRequest}=require('./mcp')
// Issuer advertised by https://agent.tinyfish.ai/.well-known/oauth-protected-resource/mcp
const issuer='https://clerk.tinyfish.ai'
const scope='openid offline_access'
const sessionName='still-true-account'
const clientName='still-true-client'
const random=()=>randomBytes(32).toString('base64url')

async function tokens(client,fields) {
  const form=new URLSearchParams({client_id:client,resource,...fields})
  const r=await send(issuer+'/oauth/token',form,{'Content-Type':'application/x-www-form-urlencoded'})
  const data=await r.json()
  if (!data.access_token) throw Error('Sign-in expired. Reconnect TinyFish.')
  return {
    client,access:data.access_token,refresh:data.refresh_token || fields.refresh_token,
    expires:Date.now()+1000*(Number(data.expires_in)||3600)
  }
}

// Only listen on the local machine, for the duration of this sign-in.
function listen(port,state,signal) {
  return new Promise((resolve,reject)=>{
    let finish,fail
    const code=new Promise((ok,no)=>{finish=ok;fail=no})
    code.catch(()=>{})
    const server=http.createServer((req,res)=>{
      res.setHeader('Content-Type','text/plain; charset=utf-8')
      res.setHeader('Cache-Control','no-store')
      res.setHeader('Referrer-Policy','no-referrer')
      const uri=new URL('http://127.0.0.1:'+server.address().port+'/callback')
      if (req.method!=='GET'||req.headers.host!==uri.host||req.url.split('?')[0]!==uri.pathname) {
        res.writeHead(404);res.end();return
      }
      const q=new URL(req.url,uri).searchParams
      if (q.get('state')!==state||(q.has('iss')&&q.get('iss')!==issuer)) {
        res.writeHead(400);res.end('This sign-in does not match. Return to Obsidian.');return
      }
      if (q.get('error')||!q.get('code')) {
        res.end('Sign-in cancelled. Return to Obsidian.')
        fail(Error('Sign-in cancelled.'))
      } else {
        res.end('Return to Obsidian to finish connecting TinyFish. You can close this tab.')
        finish(q.get('code'))
      }
      server.close()
    })
    const close=()=>{
      signal.removeEventListener('abort',cancel)
      server.close()
      server.closeAllConnections()
    }
    const cancel=()=>{close();fail(Error('Sign-in cancelled or timed out.'));reject(Error('Sign-in cancelled.'))}
    server.on('error',()=>{close();reject(Error('Local sign-in port unavailable. Try again or use an API key.'))})
    server.listen(port,'127.0.0.1',()=>resolve({code,close,port:server.address().port}))
    signal.addEventListener('abort',cancel,{once:true})
    if (signal.aborted) cancel()
  })
}

function stored(storage,name=sessionName) {
  try {return JSON.parse(storage.getSecret(name)||'null')} catch {return null}
}

async function connect(storage,openBrowser,signal) {
  const state=random(), verifier=random()
  let client=stored(storage,clientName)
  const local=await listen(client?.port||0,state,signal)
  try {
    const redirect_uri='http://127.0.0.1:'+local.port+'/callback'
    if (!client) {
      const response=await send(issuer+'/oauth/register',JSON.stringify({
        client_name:'Still True for Obsidian',redirect_uris:[redirect_uri],
        grant_types:['authorization_code','refresh_token'],response_types:['code'],
        token_endpoint_auth_method:'none',scope
      }),{'Content-Type':'application/json'})
      const registration=await response.json()
      if (!registration.client_id||registration.client_secret)
        throw Error('TinyFish requires a different sign-in method. Use an API key.')
      client={id:registration.client_id,port:local.port}
      signal.throwIfAborted()
      storage.setSecret(clientName,JSON.stringify(client))
    }
    const query=new URLSearchParams({
      client_id:client.id,redirect_uri,scope,state,resource,response_type:'code',
      code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')
    })
    signal.throwIfAborted()
    await openBrowser(issuer+'/oauth/authorize?'+query)
    const code=await local.code
    signal.throwIfAborted()
    const account=await tokens(client.id,{grant_type:'authorization_code',code,redirect_uri,code_verifier:verifier})
    signal.throwIfAborted()
    storage.setSecret(sessionName,JSON.stringify(account))
  } finally {local.close()}
}

async function accessToken(storage) {
  const saved=stored(storage)
  if (!saved) throw Error('Connect TinyFish in Settings → Still True?.')
  if (saved.expires>Date.now()+60000) return saved.access
  if (!saved.refresh) throw Error('Sign-in expired. Reconnect TinyFish in settings.')
  const fresh=await tokens(saved.client,{grant_type:'refresh_token',refresh_token:saved.refresh})
  if (stored(storage)?.access!==saved.access) throw Error('Account changed. Start a new check.')
  storage.setSecret(sessionName,JSON.stringify(fresh))
  return fresh.access
}

// Two simultaneous checks must not rotate the same refresh token twice.
const pending=new WeakMap()
function account(storage,signal) {
  return accountRequest(()=>{
    if(!pending.has(storage))pending.set(storage,accessToken(storage).finally(()=>pending.delete(storage)))
    return pending.get(storage)
  },signal)
}
module.exports={connect,account,sessionName,stored,listen}
