'use strict'
const resource = 'https://agent.tinyfish.ai/mcp'
const protocol = '2025-11-25'

// The desktop client talks directly to the provider without cookies or redirects.
function transport(url,body,headers,signal) {
  const content=Buffer.from(body.toString())
  return new Promise((resolve,reject)=>{
    const request=require('node:https').request(url,{
      method:'POST',headers:{...headers,'Content-Length':content.length},
      signal:signal&&AbortSignal.any?AbortSignal.any([signal,AbortSignal.timeout(45000)]):AbortSignal.timeout(45000)
    },res=>{
      const data=[]
      let total=0
      res.on('error',reject)
      res.on('data',chunk=>{
        total+=chunk.length
        if(total>32*1024*1024) res.destroy(Error('Response too large'))
        else data.push(chunk)
      })
      res.on('end',()=>resolve({
        status:res.statusCode,ok:res.statusCode>=200 && res.statusCode<300,
        headers:{get:key=>res.headers[key.toLowerCase()]},
        text:()=>Buffer.concat(data).toString('utf8'),
        json:()=>JSON.parse(Buffer.concat(data).toString('utf8'))
      }))
    })
    request.on('error',reject)
    request.end(content)
  })
}

async function send(url,body,headers,signal) {
  let response
  try {
    response = await transport(url,body,headers,signal)
  } catch {
    throw Error('Could not reach TinyFish. Check your connection and try again.')
  }
  if ([401,403].includes(response.status)) throw Error('Reconnect TinyFish in Settings → Still True?.')
  if ([402,429].includes(response.status)) throw Error('Check your TinyFish credits or try again later.')
  if (!response.ok) throw Error('TinyFish returned HTTP '+response.status+'. Try again or use an API key.')
  return response
}

// Only search and page retrieval are exposed to the checker.
function accountRequest(getToken,signal) {
  let session, id=0, started=false
  async function rpc(method,params,notify=false) {
    signal?.throwIfAborted()
    const message={jsonrpc:'2.0',method,params}
    if (!notify) message.id=++id
    const headers={
      'Content-Type':'application/json',Accept:'application/json, text/event-stream',
      Authorization:'Bearer '+await getToken(),'MCP-Protocol-Version':protocol
    }
    if (session) headers['Mcp-Session-Id']=session
    signal?.throwIfAborted()
    const response = await send(resource,JSON.stringify(message),headers,signal)
    session=response.headers.get('mcp-session-id') || session
    if (notify) return
    const raw=await response.text()
    const events=response.headers.get('content-type')?.includes('text/event-stream')
      ? raw.split(/\r?\n/).filter(s=>s.startsWith('data:')).map(s=>s.slice(5)) : [raw]
    for (const event of events) {
      let data
      try {data=JSON.parse(event)} catch {continue}
      if (data.id!==message.id) continue
      if (data.error || data.result?.isError) throw Error('TinyFish could not complete this request. Check account limits and try again.')
      return data.result
    }
    throw Error('No response from TinyFish. Try again.')
  }
  return async (url,body) => {
    let name,args
    if (url.startsWith('https://api.search.tinyfish.ai?query=')) {
      name='search';args={query:new URL(url).searchParams.get('query')}
    } else if (url==='https://api.fetch.tinyfish.ai') {
      name='fetch_content';args=body
    } else throw Error('TinyAgent requires an API key.')
    if (!started) {
      await rpc('initialize',{protocolVersion:protocol,clientInfo:{name:'Still True for Obsidian',version:require('./manifest.json').version},capabilities:{}})
      await rpc('notifications/initialized',{},true)
      started=true
    }
    const result=await rpc('tools/call',{name,arguments:args})
    if (Array.isArray(result?.structuredContent?.results)) return result.structuredContent
    try {return JSON.parse(result.content.find(c=>c.type==='text').text)}
    catch {throw Error('TinyFish returned unreadable search or page data.')}
  }
}
module.exports={accountRequest,send,resource,transport}
