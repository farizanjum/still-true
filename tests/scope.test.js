const {test}=require('node:test')
const assert=require('node:assert/strict')
const {parse,check,proposal,passageChoices,batchEdits,autoCheck,scanClaims,passagePlan}=require('../core')
const name='sample-owner/example-addon'
const api='https://api.github.com/repos/'+name
const meta={full_name:name,language:'JavaScript',default_branch:'main',visibility:'public',private:false,stargazers_count:15}
const request=data=>async (url,{urls})=>({results:urls.map(url=>({url,text:JSON.stringify(data)}))})
const run=(input,data=meta)=>check(input,request(data),undefined,null,null,()=>assert.fail())
test('GitHub fields use the exact repository and edit only the captured value',async()=>{
 const originals=[name+' is written primarily in Python.','The default branch of '+name+' is master.',name+' is a private repository.',name+' has 99 stars.']
 const note=originals.join('\n')+'\n> Stay here.'
 const items=passagePlan(passageChoices(note)).claims
 assert.equal(items.length,4)
 const results=await scanClaims(items,i=>run(i),new AbortController().signal)
 assert.ok(results.every(x=>x.result?.url===api))
 assert.equal(batchEdits(note,results),note.replace('Python','JavaScript').replace('master','main').replace('private','public').replace('99','15'))
})
test('GitHub repository URL and Obsidian manifest stay attached to the right project',async()=>{
 const input=parse('https://github.com/'+name+' requires Obsidian 1.0.0 or newer.')
 assert.equal(input.url,'https://raw.githubusercontent.com/'+name+'/HEAD/manifest.json')
 assert.equal(proposal(input.claim,await run(input,{minAppVersion:'1.11.4'})),input.claim.replace('1.0.0','1.11.4'))
})
test('wrong repository, unsupported values, invalid files and redirects never create edits',async()=>{
 const input=parse(name+' is written in Python.')
 for(const data of [{...meta,full_name:'other/'+name},{...meta,language:'go\n# heading'},{message:'Not Found'},null]){
  const r=await run(input,data)
  assert.equal(proposal(input.claim,r),null)
 }
 for(const str of [name+' was originally written in Python.',name+' is written in Python and Java.',name+' used to have 123 stars.'])
  assert.equal(parse(str).url,null)
 await assert.rejects(check(input,async()=>({results:[{url:api,final_url:api+'-fork',text:JSON.stringify(meta)}]})))
})
test('reporting a historical incident is different from giving security advice',async()=>{
 const quote='You should always keep API keys on the backend.'
 const doc={url:'https://learn.microsoft.com/example',text:quote}
 for(const claim of ['The API keys were sitting in the frontend.','The Supabase service role key was sitting in the client-side JavaScript bundle.','The CEO of an AI company shipped 1.5 million tokens in a frontend bundle.']){
  assert.equal(passagePlan(passageChoices(claim)).claims.length,0)
  const r=await autoCheck([doc],claim,async()=>({results:[doc]}),async()=>[{verdict:'changed',quote}],()=>{},null,()=>assert.fail())
  assert.equal(r.verdict,'unclear')
  assert.equal(proposal(claim,r),null)
 }
})
test('generic recommendations are not counterevidence to a reported event, including via Groq',async()=>{
 const claim='The example app stored 3 files locally.'
 const quote='The example app should store 5 files locally.'
 const doc={url:'https://learn.microsoft.com/example',text:quote}
 const prediction={verdict:'changed',quote,url:doc.url}
 const result=await autoCheck([doc],claim,async()=>({results:[doc]}),async()=>[prediction],()=>{},null,async()=>prediction)
 assert.equal(result.verdict,'unclear')
 assert.equal(proposal('The Atlas plan costs $10.',{...prediction,quote:'The Orion plan costs $12.'}),null)
})
