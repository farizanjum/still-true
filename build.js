'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {zipSync} = require('fflate')
const esbuild = require('esbuild')
const assets = require('./assets.json')
const manifest = require('./manifest.json')

const model = 'https://huggingface.co/Xenova/nli-deberta-v3-xsmall/resolve/a2db1fbc458c1a799feb7e3e21467998ad734a0c/'
const ort = 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/'
const runtime = path.dirname(require.resolve('onnxruntime-web/wasm'))
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8').trim()
const hash = bytes => createHash('sha256').update(bytes).digest('hex')

async function download(name,url,digest) {
  const file = path.join(__dirname,'.cache',name)
  if (fs.existsSync(file) && hash(fs.readFileSync(file)) === digest) return fs.readFileSync(file)
  const r = await fetch(url,{signal:AbortSignal.timeout(180000)})
  if (!r.ok) throw Error('Download failed for '+name+' (HTTP '+r.status+')')
  const bytes = Buffer.from(await r.arrayBuffer())
  if (hash(bytes) !== digest) throw Error('Unexpected checksum for '+name)
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,bytes)
  return bytes
}

async function build() {
  if (manifest.version !== require('./package.json').version) throw Error('Version mismatch')
  // Electron exposes Node globals in some workers. Compile the browser loader
  // explicitly so it never tries to import Node's worker_threads module.
  const loader = esbuild.transformSync(
    fs.readFileSync(path.join(runtime,'ort-wasm-simd-threaded.mjs'),'utf8'),
    {define:{'globalThis.process':'undefined',process:'undefined'},format:'esm',minify:true}
  ).code
  const worker = esbuild.buildSync({
    entryPoints:[path.join(__dirname,'worker.mjs')],bundle:true,format:'esm',
    platform:'browser',minify:true,write:false,conditions:['onnxruntime-web-use-extern-wasm'],
    define:{__LOADER__:JSON.stringify(loader)}
  }).outputFiles[0].text
  const bundle = esbuild.buildSync({
    entryPoints:[path.join(__dirname,'plugin.js')],bundle:true,format:'cjs',
    platform:'node',external:['obsidian','electron'],define:{__WORKER_SOURCE__:JSON.stringify(worker)},write:false
  }).outputFiles[0].contents

  const [tokenizer,weights,license,notices] = await Promise.all([
    download('tokenizer.json',model+'tokenizer.json',assets['model/tokenizer.json']),
    download('model_quantized.onnx',model+'onnx/model_quantized.onnx',assets['model/model_quantized.onnx']),
    download('LICENSE',ort+'LICENSE','2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c'),
    download('ThirdPartyNotices.txt',ort+'ThirdPartyNotices.txt','e9e90971a8e75a9a8ac0c6412e29c1202d079998389915aa485f46c816c3b4cc')
  ])
  const wasm = fs.readFileSync(path.join(runtime,'ort-wasm-simd-threaded.wasm'))
  if (hash(wasm) !== assets['runtime.wasm']) throw Error('Unexpected ONNX runtime')
  const credits = [
    'Still True? for Obsidian '+manifest.version+' by Fariz Anjum',
    'TinyFish and Obsidian marks identify the products this independent plugin connects.',
    'English classifier by cross-encoder (Apache 2.0)\nhttps://huggingface.co/cross-encoder/nli-deberta-v3-xsmall',
    'Quantized ONNX export by Xenova, distributed unchanged\n'+model,
    'Apache 2.0 license for the classifier and Hugging Face Tokenizers 0.2.0\nhttps://github.com/huggingface/tokenizers.js',
    read('node_modules/@huggingface/tokenizers/LICENSE'),
    'ONNX Runtime Web 1.22.0',license,notices
  ].join('\n\n')
  const files = {
    'main.js':bundle,'manifest.json':Buffer.from(read('manifest.json')+'\n'),
    'styles.css':Buffer.from(read('styles.css')+'\n'),'NOTICE.txt':Buffer.from(credits),
    'runtime.wasm':wasm,'model/tokenizer.json':tokenizer,'model/model_quantized.onnx':weights
  }
  const entries = {}
  for (const [name,bytes] of Object.entries(files)) entries['still-true/'+name] = bytes
  const target = path.join(__dirname,'dist','still-true-'+manifest.version+'.zip')
  fs.mkdirSync(path.dirname(target),{recursive:true})
  fs.writeFileSync(target,zipSync(entries,{level:4,mtime:new Date(2000,0,1)}))
  console.log(target)
}
build().catch(e => {console.error(e.message);process.exitCode=1})
