const test=require('node:test')
const assert=require('node:assert/strict')
const {autoCheck,check,proposal,passageChoices,correction}=require('../core')

const claim="openai skydive is only available for windows users. it's not available on macos and Linux as of now."
const quote='Skydive is available only in the ChatGPT desktop app for Mac.'
const url='https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac'
const date='2026-12-16'
async function compare(text,...pages){
  const docs=pages.map((body,i)=>({text:body,url:i?url+'-'+i:url}))
  return autoCheck(docs,text,async()=>({results:docs}),()=>assert.fail('Unexpected model call'),()=>{})
}

test('two related sentences are corrected with one verified quote without touching surrounding text',async()=>{
  const result=await compare(claim,'# Availability\n\n'+quote+' Read the guide.', 'A comment mentions Linux.')
  assert.equal(result.verdict,'changed')
  assert.equal(result.quote,quote)
  assert.equal(result.url,url)
  const prefix='Test setup. ',suffix=' Keep this reminder.'
  const edit=correction([prefix+claim+suffix],0,{start:prefix.length,end:prefix.length+claim.length},claim,claim,result,date)
  assert.equal(edit.text.split('\n')[0],prefix+"openai skydive is only available for macos users. it's not available on windows and Linux as of now."+suffix)
  assert.ok(!edit.text.includes(url))
  assert.equal(proposal(claim+' Call Sam.',result),null)
  assert.equal(passageChoices(claim.replace("it's","It's")).length,1)
})
test('linked and unlinked platform checks agree, including Mac and macOS aliases',async()=>{
  const statement='Skydive is not available on macOS.'
  const linked=await check({url,claim:statement},async()=>({results:[{url,text:quote}]}),undefined,undefined,undefined,()=>assert.fail())
  assert.equal(linked.verdict,'changed')
  assert.equal((await compare('Skydive is available on macOS.',quote)).verdict,'supported')
  assert.equal((await compare('Skydive is only available on macOS.',quote)).verdict,'supported')
})
test('other products, ambiguous availability, qualifications and speculation cannot justify an edit',async()=>{
  for(const evidence of [
    'Skydive Pro is only available on Mac.',
    'Skydive is available on Windows.',
    'Skydive is available only on Mac for beta testers.',
    'We hope Skydive is available only on Mac.',
    'Skydive may be available on macOS.',
    'Is Skydive available on Mac?',
    'Previously, Skydive was available only for Mac.'
  ]){
    const result=await compare(claim,evidence)
    assert.equal(result.verdict,'unclear',evidence)
    assert.equal(proposal(claim,result),null)
  }
})
test('other tools work too and a partial contradiction cannot replace both sentences',async()=>{
  const text="DemoApp runs only on Android. It's not available on iOS."
  const result=await compare(text,'DemoApp is available for iOS.')
  assert.equal(result.verdict,'changed')
  assert.equal(proposal(text,result),null)
  assert.equal((await compare('DemoApp is only available on Android.','DemoApp runs on Android and iOS.')).verdict,'changed')
})
test('conflicting platform evidence on one page or across pages blocks rewriting',async()=>{
  const opposite='Skydive is only available for Windows.'
  for(const result of [await compare(claim,quote,opposite),await compare(claim,quote+' '+opposite)]){
    assert.equal(result.conflict,true)
    assert.equal(result.verdict,'unclear')
    assert.equal(proposal(claim,result),null)
  }
})
