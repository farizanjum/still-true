const {test}=require('node:test')
const assert=require('node:assert/strict')
const {parse,searchQuery,discover,check,block}=require('../core')
test('plain or selected multiline text needs no link',()=>{
  assert.deepEqual(parse('  A UK ETA\n costs £16.  '),{claim:'A UK ETA costs £16.',url:null})
  assert.deepEqual(parse('Mars'),{claim:'Mars',url:null})
  assert.throws(()=>parse('x'.repeat(501)))
})
test('search avoids the old price and keeps versions in context',()=>{
  assert.equal(searchQuery('A UK ETA costs £16.'),'A UK ETA costs official current')
  assert.equal(searchQuery('Django 6.0 supports Python 3.11.'),'Django 6.0 supports Python 3.11 official current')
})
test('search sends only the reviewed query and filters returned URLs',async()=>{
  const urls=['file:///a','http://x.org','https://127.0.0.1','https://192.168.0.9','https://foo.local','https://test:password@host.org/','https://www.gov.uk/eta','https://www.gov.uk/eta']
  const rows=await discover('fee & rules',async u=>{
    assert.equal(u,'https://api.search.tinyfish.ai?query=fee%20%26%20rules')
    return {results:urls.map(url=>({url,title:'Result',snippet:'ignored'}))}
  })
  assert.deepEqual(rows,[{url:urls[6],title:'Result'}])
})
test('no sources or no chosen source cannot produce a verdict',async()=>{
  await assert.rejects(discover('query',async()=>({results:[]})),/No usable/)
  await assert.rejects(check(parse('The fee is £16.'),()=>assert.fail()),/Choose a source/)
})
test('an unlinked claim is checked against fresh page text, not the snippet',async()=>{
  const claim='The ticket costs £16.',quote='The ticket costs £20.'
  const [choice]=await discover(searchQuery(claim),async()=>({results:[{url:'https://example.org/fees',snippet:claim}]}))
  const result=await check({...parse(claim),url:choice.url},async(url,body)=>{
    assert.deepEqual(body.urls,[choice.url]);assert.equal(body.ttl,0)
    return {results:[{url:choice.url,text:quote}]}
  },undefined,undefined,undefined,async(c,body)=>{assert.equal(c,claim);assert.equal(body,quote);return {verdict:'changed',quote}})
  assert.equal(result.quote,quote)
  assert.match(block(result,choice.url,'2026-12-16'),/https:\/\/example.org\/fees/)
})
