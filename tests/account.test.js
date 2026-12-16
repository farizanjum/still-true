'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {EventEmitter} = require('node:events')
const https = require('node:https')
const {connect,account,stored,listen,sessionName} = require('../account')
const {resource} = require('../mcp')

function storage() {
  const secrets = new Map()
  return {getSecret:k=>secrets.get(k),setSecret:(k,v)=>secrets.set(k,v)}
}

function upstream(t,respond) {
  t.mock.method(https,'request',(url,options,callback)=>{
    const request = new EventEmitter()
    request.end = body=>{
      const reply = respond(url,options.headers,body.toString())
      const res = new EventEmitter()
      res.statusCode=reply.status||200
      res.headers=reply.headers||{}
      callback(res)
      res.emit('data',Buffer.from(JSON.stringify(reply.data||{})))
      res.emit('end')
    }
    return request
  })
}

test('browser approval validates callback, exchanges PKCE and keeps only the required tokens',async t=>{
  const db=storage()
  let challenge,redirect
  upstream(t,(url,headers,body)=>{
    if (url.endsWith('/register')) {
      const client=JSON.parse(body)
      assert.equal(client.token_endpoint_auth_method,'none')
      redirect=client.redirect_uris[0]
      return {data:{client_id:'test'}}
    }
    assert.equal(url,'https://clerk.tinyfish.ai/oauth/token')
    const fields=new URLSearchParams(body)
    assert.equal(fields.get('resource'),resource)
    assert.equal(fields.get('redirect_uri'),redirect)
    assert.equal(fields.get('code'),'test-code')
    assert.equal(createHash('sha256').update(fields.get('code_verifier')).digest('base64url'),challenge)
    return {data:{access_token:'first',refresh_token:'refresh',id_token:'discard'}}
  })
  await connect(db,async url=>{
    const params=new URL(url).searchParams
    assert.equal(params.get('code_challenge_method'),'S256')
    challenge=params.get('code_challenge')
    const bad=await fetch(redirect+'?state=wrong&code=ignored')
    assert.equal(bad.status,400)
    const ok=await fetch(redirect+'?code=test-code&state='+params.get('state'))
    assert.equal(ok.status,200)
  },AbortSignal.timeout(4000))
  assert.equal(stored(db).access,'first')
  assert.equal(stored(db).refresh,'refresh')
  assert.equal(db.getSecret(sessionName).includes('discard'),false)
})

test('a cancelled sign-in closes its loopback listener',async()=>{
  const stop=new AbortController()
  const local=await listen(0,'expected',stop.signal)
  stop.abort()
  await assert.rejects(local.code,/cancelled/)
  await assert.rejects(fetch('http://127.0.0.1:'+local.port+'/callback'))
})

test('refresh rotates tokens and MCP routes only search and fetch',async t=>{
  const db=storage(),tools=[]
  db.setSecret(sessionName,JSON.stringify({access:'old',refresh:'refresh',expires:0,client:'test'}))
  upstream(t,(url,headers,body)=>{
    if(url.endsWith('/token')) {
      assert.equal(new URLSearchParams(body).get('grant_type'),'refresh_token')
      return {data:{access_token:'new',refresh_token:'next'}}
    }
    assert.equal(url,resource)
    assert.equal(headers.Authorization,'Bearer new')
    const {method,id,params}=JSON.parse(body)
    if(method==='initialize')return {headers:{'mcp-session-id':'session'},data:{id,result:{}}}
    assert.equal(headers['Mcp-Session-Id'],'session')
    if(method==='notifications/initialized')return {status:204}
    tools.push(params.name)
    return {data:{id,result:{content:[{type:'text',text:JSON.stringify({results:[params.arguments]})}]}}}
  })
  const ask=account(db)
  assert.deepEqual(await ask('https://api.search.tinyfish.ai?query=hello%20world'),{results:[{query:'hello world'}]})
  await ask('https://api.fetch.tinyfish.ai',{urls:['https://example.org/']})
  await assert.rejects(ask('https://example.org/'),/API key/)
  assert.deepEqual(tools,['search','fetch_content'])
  assert.equal(stored(db).refresh,'next')
})
