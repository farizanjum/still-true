const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {passageChoices,correction,batchEdits}=require('../core')
const a='A UK ETA costs £16.',b='Django 6.0 supports Python 3.11.'
const date='2026-12-16'
const prices={verdict:'changed',quote:'An ETA costs £20.',url:'https://www.gov.uk/eta'}
const versions={verdict:'changed',quote:'Django 6.0 supports Python 3.12, 3.13, and 3.14.',url:'https://docs.djangoproject.com/en/6.1/releases/6.0/'}
for(const [name,needle,result] of [['London in spring',a,prices],['Project setup',b,versions]]){
 test('realistic '+name+' note preserves unrelated content, formatting, lists and tables',()=>{
   const raw=fs.readFileSync(path.join(__dirname,'../examples',name+'.md'),'utf8')
   const items=passageChoices(raw),top=items[0],lines=raw.split('\n')
   assert.ok(raw.length>2500);assert.ok(items.length>25)
   assert.equal(top.text,needle)
   assert.ok(!items.some(i=>i.text.startsWith('python -m')||i.text.includes('|')||i.text.startsWith('- [ ]')))
   const edit=correction(lines,top.line,top,top.text,top.input.claim,result,date)
   assert.equal(edit.end,top.line)
   lines[top.line]=edit.text
   const restored=lines.join('\n').replace(/\n\n> \[Open source\].*? · Still True\? · [0-9-]+/,'').replace(edit.proposed,needle)
   assert.equal(restored,raw)
 })
}
test('multi-check changes just the two values on one line',()=>{
 const text='Later. '+a+' '+b+' Keep this.'
 const picks=passageChoices(text)
 const edits=[{item:picks.find(i=>i.text===a),result:prices},{item:picks.find(i=>i.text===b),result:versions}]
 const output=batchEdits(text,edits,date)
 assert.equal(output,'Later. A UK ETA costs £20. Django 6.0 supports Python 3.12. Keep this.')
 assert.equal(batchEdits(text,edits.slice(0,1),date).includes(b),true)
})
test('partial paragraph selection uses the right offset on the first and later lines',()=>{
 const items=passageChoices(a+'\nThen. '+b,11,17)
 const first=items.find(i=>i.text===a),second=items.find(i=>i.text===b)
 assert.equal(first.line,11);assert.equal(first.start,17);assert.equal(second.line,12);assert.equal(second.start,6)
})
test('opposite or unverified results cannot be applied by batch',()=>{
 const item=passageChoices(a)[0]
 assert.throws(()=>batchEdits(a,[{item,result:{...prices,conflict:true}}],date))
 assert.throws(()=>batchEdits(a,[{item,result:{...prices,verdict:'unclear'}}],date))
})
