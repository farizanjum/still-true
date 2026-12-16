const test=require('node:test')
const assert=require('node:assert/strict')
const {autoCheck,scanClaims,fullPassage,passageChoices,proposal}=require('../core')
const {review}=require('../groq')
const facts=require('../facts')
const url='https://example.org/doc'
test('stop returns the completed snapshot while the other lookup is pending',async()=>{
  const c=new AbortController()
  let release
  const held=new Promise(resolve=>{release=resolve})
  const pending=scanClaims(passageChoices('Alpha is a game.\nBeta is a game.'),async({claim})=>{
    if(claim.startsWith('Beta'))await held
    return {verdict:'supported'}
  },c.signal,()=>c.abort())
  const result=await Promise.race([pending,new Promise(resolve=>setImmediate(()=>resolve([])))])
  release()
  assert.equal(result.length,1)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(result.length,1)
})
test('progress distinguishes failures and includes duplicate occurrences',async()=>{
  const steps=[]
  await scanClaims(passageChoices('Alpha is a game.\nAlpha is a game.\nBeta is a game.'),async({claim})=>{
    if(claim.startsWith('Beta'))throw Error('offline')
    return {verdict:'supported'}
  },new AbortController().signal,(done,total,state)=>steps.push([done,total,state]))
  assert.deepEqual(steps,[[2,3,'done'],[3,3,'failed']])
})
test('contradictory proposed amounts block preselection even if both disagree',async()=>{
  const docs=['An ETA costs £20.','An ETA costs £25.'].map((text,i)=>({url:url+i,text}))
  const r=await autoCheck(docs,'A UK ETA costs £16.',async()=>({results:docs}),
    async()=>docs.map(d=>({verdict:'changed',quote:d.text})),()=>{},null,()=>assert.fail('conflict sent to Groq'))
  assert.equal(r.conflict,true)
  assert.equal(r.verdict,'unclear')
})
test('a different fee cannot supply the corrected amount',()=>{
  assert.equal(proposal('A UK ETA costs £16.',{verdict:'changed',quote:'The train ticket costs £20.'}),null)
})
for(const text of ['Nova 2 launches in India on December 17, 2026.','Nova launches in India on December 17, 2026, but that date has been postponed.']){
  test('ignore mismatched or withdrawn releases: '+text,()=>{
    const r=facts.evidence(facts.fact('Nova releases in India on December 20, 2026.'),{text})
    assert.equal(r.verdict,'unclear')
  })
}
test('generated answer must come from its chosen sentence',async()=>{
  const text='The capital of Denmark is Copenhagen.'
  const result=await review('What is the capital of Denmark?',[{text,url}],'fixture',null,fullPassage,async()=>({id:0,verdict:'answered',answer:'Berlin'}))
  assert.equal(result.answer,text)
})
