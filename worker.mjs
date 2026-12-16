import { Tokenizer } from '@huggingface/tokenizers'
import * as ort from 'onnxruntime-web/wasm'

self.onmessage = async ({data}) => {
  let session, loader, binary
  try {
    const tokenizer = new Tokenizer(JSON.parse(data.tokenizer), {})
    ort.env.wasm.numThreads = 1
    ort.env.wasm.proxy = false
    loader = URL.createObjectURL(new Blob([__LOADER__],{type:'text/javascript'}))
    binary = URL.createObjectURL(new Blob([data.wasm],{type:'application/wasm'}))
    ort.env.wasm.wasmPaths = {mjs:loader, wasm:binary}
    session = await ort.InferenceSession.create(data.weights, {executionProviders:['wasm']})
    const scores = []
    for (const sentence of data.passages) {
      const pair = tokenizer.encode(sentence, {text_pair:data.claim, return_token_type_ids:true})
      if (pair.ids.length > 512) {
        scores.push([0,0,1])
        continue
      }
      const feed = {}
      for (const name of session.inputNames) {
        const values = name === 'input_ids' ? pair.ids : pair[name]
        feed[name] = new ort.Tensor('int64', BigInt64Array.from(values, BigInt), [1,values.length])
      }
      const output = await session.run(feed)
      const logits = output[session.outputNames[0]].data
      const exps = Array.from(logits, n => Math.exp(n - Math.max(...logits)))
      const sum = exps.reduce((a,b) => a + b, 0)
      scores.push(exps.map(n => n / sum))
    }
    self.postMessage({scores})
  } catch {
    self.postMessage({error:true})
  } finally {
    if (binary) URL.revokeObjectURL(binary)
    if (loader) URL.revokeObjectURL(loader)
    if (session) await session.release()
  }
}
