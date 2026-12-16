'use strict'
const path = require('node:path')
const fs = require('node:fs')
const {createHash} = require('node:crypto')
const assets = require('./assets.json')

function modelDir(plugin) {
  const root = plugin.app.vault.adapter.getBasePath?.()
  if (!root || !plugin.manifest.dir) return null
  const folder = path.join(root, plugin.manifest.dir)
  return Object.keys(assets).every(name => fs.existsSync(path.join(folder,name))) ? folder : null
}

async function readAsset(folder, name) {
  const bytes = await fs.promises.readFile(path.join(folder,name))
  if (createHash('sha256').update(bytes).digest('hex') !== assets[name])
    throw Error('Local files failed verification. Reinstall the complete Still True? folder.')
  return bytes
}

async function analyze(folder, claim, passages, signal) {
  signal?.throwIfAborted()
  const [tokenizer,weights,wasm] = await Promise.all(
    ['model/tokenizer.json','model/model_quantized.onnx','runtime.wasm'].map(name => readAsset(folder,name))
  )
  signal?.throwIfAborted()
  // Give each check its own worker. No API key or vault access is needed.
  const url = URL.createObjectURL(new Blob([__WORKER_SOURCE__],{type:'text/javascript'}))
  let worker, timer, cancel
  try {
    worker = new Worker(url,{type:'module'})
    return await new Promise((resolve,reject) => {
      cancel = () => reject(Error('Check stopped.'))
      signal?.addEventListener('abort',cancel,{once:true})
      timer = setTimeout(() => reject(Error('Local comparison timed out. Try one shorter claim.')),60000)
      const failed = () => reject(Error('Local comparison failed. Update Obsidian and reinstall the complete plugin folder.'))
      worker.onerror = failed
      worker.onmessageerror = failed
      worker.onmessage = ({data}) => data.scores?.length === passages.length ? resolve(data.scores) : failed()
      worker.postMessage({tokenizer:tokenizer.toString('utf8'),weights,wasm,claim,passages},[weights.buffer,wasm.buffer])
    })
  } finally {
    clearTimeout(timer)
    if (cancel) signal?.removeEventListener('abort',cancel)
    worker?.terminate()
    URL.revokeObjectURL(url)
  }
}

const words=s=>new Set((s.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(t=>t.length>2&&!/^(and|the|for|with|our|can|its|are|this|that|have|their|any|every|all|from|you|your|they|has|was|had|will|should|not|but|may|must)$/.test(t)))
function candidates(claim,body){
  const keys=[...words(claim)]
  const names=claim.split(/\s+/).slice(1).filter(w=>/^[A-Z][A-Za-z]{2,}/.test(w)).map(w=>w.toLowerCase().replace(/[^a-z0-9]/g,''))
  const rows=[]
  const unique=new Set()
  for(let text of body.slice(0,200000).split(/(?<=[.!?])\s+|\n+/)){
    text=text.replace(/^\s*[-*+]\s+/,'').replace(/\s+/g,' ').trim()
    if(text.length<12||text.length>420||!/[.?!]$/.test(text)||/https?:|\]\(|[<>]/.test(text)||unique.has(text))continue
    const set=words(text),hits=keys.filter(k=>set.has(k)).length
    if(hits<2||hits/keys.length<.28||names.some(n=>!set.has(n)))continue
    unique.add(text);rows.push({text,hits})
  }
  return rows.sort((a,b)=>b.hits-a.hits).slice(0,8)
}
async function localDecision(claim,body,run){
  const rows=candidates(claim,body),unclear={verdict:'unclear',quote:''}
  if(!rows.length)return unclear
  // Less relevant sentences often discuss unrelated policies on the same page.
  const best=rows.filter(r=>r.hits===rows[0].hits)
  const scores=await run(claim,best.map(r=>r.text))
  const viable=[]
  best.forEach(({text},i)=>{
    const [no,yes]=scores[i]||[]
    if(Math.max(no,yes)>=.92)viable.push({quote:text,verdict:no>yes?'changed':'supported'})
  })
  if(!viable.length)return unclear
  if(new Set(viable.map(v=>v.verdict)).size>1)return {...unclear,conflict:true}
  return viable[0]
}
// Collect all candidate passages before starting the worker so the model is
// loaded just once, even if more than one URL has useful evidence.
async function comparePages(claim,bodies,run){
  const pool=[],batches=bodies.map(body=>{
    const rows=candidates(claim,body)
    return rows.filter(row=>row.hits===rows[0].hits).map(row=>{
      let index=pool.indexOf(row.text)
      if(index===-1){index=pool.length;pool.push(row.text)}
      return index
    })
  })
  const predictions=pool.length?await run(claim,pool):[]
  return Promise.all(bodies.map((body,i)=>localDecision(claim,body,async()=>batches[i].map(j=>predictions[j]))))
}

module.exports={comparePages,localDecision,modelDir,analyze,candidates}
