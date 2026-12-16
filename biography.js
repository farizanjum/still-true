'use strict'

// These checks identify a specific field. The captured note offsets are the
// only places where an edit is allowed. Page text never becomes a new sentence.
const {plain,matchCase}=require('./facts')
const months='January February March April May June July August September October November December'.split(' ')
const month='(?:'+months.map(m=>m.slice(0,3)+'(?:'+m.slice(3)+')?').join('|')+')'
const year='(?:19|20)\\d{2}'
const person="[\\p{Lu}][\\p{L}’'-]+(?: [\\p{Lu}][\\p{L}’'-]+){1,3}"
const name="[\\p{L}\\d][\\p{L}\\d&’' -]{0,65}"
const executive=new RegExp('^('+person+') (is) (?:the )?(CEO|CTO|CFO|COO|CMO|CPO) (?:of|at) ('+name+')[.!]?$','u')
const tenure=new RegExp('^('+person+'|[Hh]e|[Ss]he|[Tt]hey)(?:[’\\x27]s| has| have|[’\\x27]ve) (?:been|worked|been working) in ('+name+') since ('+year+')[.!]?$','u')
const active=new RegExp('^In (?:('+month+') )?('+year+'),? (he|she|they|'+person+') launched ('+name+')(?=, (?:which|a |an )|[.!]?$)','iu')
const passive=new RegExp('^('+name+') (?:was )?launched in (?:('+month+') )?('+year+')[.!]?$','iu')
const same=(a,b)=>a.toLowerCase()===b.toLowerCase()
const pronoun=s=>/^(?:he|she|they)$/i.test(s)
const escape=s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')
const clean=s=>s.replace(/\s+/g,' ').trim()
const certain=s=>!/\b(?:not|never|nor|rumou?rs?|possibly|may have|could|allegedly|might|planned|expected|would|originally|scheduled|delayed|reportedly|beta|relaunch(?:ed)?|soft launch|instead|if|until|before|after|since then)\b/i.test(s)
const invalid=s=>/\b(?:the|and|or|at|in|near|on|by|for|with|from|as|our|my|your|but|not|during|until|after|before)\b/i.test(s)
const monthId=m=>m?months.findIndex(n=>same(m.slice(0,3),n.slice(0,3))):-1
function parse(s){
 let m=s.match(executive)
 if(m&&!invalid(m[4]))return {kind:'role',who:m[1],role:m[3],org:m[4]}
 m=s.match(tenure)
 if(m&&!invalid(m[2]))return {kind:'since',who:m[1],field:m[2],year:m[3]}
 m=s.match(active)
 if(m&&!invalid(m[4]))return {kind:'launch',who:m[3],product:m[4],month:m[1],year:m[2],at:3}
 m=s.match(passive)
 if(m&&!invalid(m[1]))return {kind:'launch',product:m[1],month:m[2],year:m[3],at:m[1].length+s.slice(m[1].length).indexOf(' in ')+4}
}
function query(f,context){
 if(f.kind==='role')return f.org+' '+f.role+' leadership team'
 if(f.kind==='launch')return f.product+' launch date '+(context?'founder '+context.role+' launched':'launched by')
 if(context)return context.org+' founders founded '+f.field+' history'
 return (pronoun(f.who)?'':f.who+' ')+f.field+' career started since'
}
function official(f,url){
 const u=new URL(url),slug=f.org.toLowerCase().replace(/[^a-z0-9]/g,'')
 return slug.length>=3&&u.hostname.replace(/^www\./,'').replace(/\.(?:com|ai|org|net|io|co|dev|app|tech|co\.uk)$/,'')===slug&&
  /^\/(?:[a-z]{2}\/)?(?:about(?:-us)?|team|leadership|our-team|executives|management)(?:\/(?:team|leadership))?\/?$/i.test(u.pathname)
}
function rank(f,item){
 if(f.kind==='role'&&official(f,item.url))return 60
 const u=new URL(item.url)
 if(f.kind==='launch'&&u.hostname==='en.wikipedia.org'&&same(u.pathname,'/wiki/'+f.product.replaceAll(' ','_')))return 18
 if(f.kind==='launch'&&/\/(?:articles|news|stories)\//.test(u.pathname))return 8
 if(f.kind==='since'&&u.pathname.includes('compan'))return 8
 return 0
}
// Link only consecutive, checked statements in one paragraph. Never transmit
// unselected text to resolve a pronoun.
function contexts(items){
 const map=new Map()
 let role,prev
 for(const item of [...items].sort((a,b)=>a.line-b.line||a.start-b.start)){
  const f=parse(item.input.claim)
  if(!prev||prev.line!==item.line||item.start-prev.end>2)role=null
  if(f?.kind==='role')role={...f,id:item.start}
  else if(role&&f?.who&&pronoun(f.who)){
   map.set(item,role)
   if(f.kind==='launch')role=null
  }else role=null
  prev=item
 }
 return map
}
const calendar='('+month+') (?:\\d{1,2}(?:st|nd|rd|th)?,? )?('+year+')'
const by='(?:,? by (?:(?:the )?(?:US |American )?(?:entrepreneur |developer )?)('+person+'))?'
function event(f,s){
 if(!certain(s)||s.match(/\b(?:19|20)\d{2}\b/g)?.length!==1)return
 const product=escape(f.product)
 const direct=new RegExp('^'+product+'(?: is (?:a|an) [^,;.!?]{1,105},)? (?:was )?launched (?:on |in )?'+calendar+by+'[.]$','iu')
 const inverse=new RegExp('^(?:On|In) '+calendar+',? (?:entrepreneur )?('+person+') launched '+product+'(?:, (?:a |an |which )[^;]+)?[.]$','iu')
 const m=s.match(direct)||s.match(inverse)
 if(!m||m[3]&&(!new RegExp('^'+person+'$','u').test(m[3])||invalid(m[3])))return
 if(f.who&&!pronoun(f.who)&&(!m[3]||!same(m[3],f.who)))return
 const value=(f.month?matchCase(f.month,months[monthId(m[1])].slice(0,f.month.length===3?3:undefined))+' ':'')+m[2]
 return {value,actor:m[3],key:value.toLowerCase(),answer:[m[3],m[3]?'launched':'',f.product,m[3]?'in':'launched in',months[monthId(m[1])],m[2]+'.'].filter(Boolean).join(' ')}
}
function evaluate(f,docs,verify,context){
 const found=[],related=[],roles=[]
 for(const doc of docs){
  const body=doc.text.slice(0,200000),url=doc.url
  if(f.kind==='role'&&official(f,url)){
   const card=new RegExp('(?:^|\\n)(?:#{1,6} )?('+person+')\\r?\\n\\s*'+f.role+'(?:\\s*[/&]\\s*(?:Co-?)?Founder)?[ \\t]*(?=\\r?\\n|$)','gu')
   for(const m of body.matchAll(card)){
    if(invalid(m[1])||/\b(?:former|previous|past|alumni|history)\b/i.test(body.slice(Math.max(0,m.index-250),m.index)))continue
    found.push({url,quote:m[0].trim(),value:m[1],key:m[1].toLowerCase(),answer:f.org+' lists '+m[1]+' as '+f.role+'.'})
   }
  }
  for(const line of body.split(/(?<=[.!?])\s+|\n+/)){
   const quote=clean(line.replace(/^\s*(?:#{1,6}|[-*+])\s+/,'')),s=plain(quote)
   if(s.length>420||!s.endsWith('.')||/[<>|\[\]\x60]|https?:/.test(s)||!certain(s))continue
   let match
   if(f.kind==='launch'){
    match=event(f,s)
    if(context&&s.startsWith(f.product+' was created by '+context.org+' '+context.role+' ')){
     const who=s.slice((f.product+' was created by '+context.org+' '+context.role+' ').length).split(/[,.]/)[0]
     if(new RegExp('^'+person+'$','u').test(who)&&!invalid(who)&&verify(body,quote))roles.push({who,url,quote})
    }
   }else if(f.kind==='role'){
    const m=s.match(executive)
    if(m&&m[3]===f.role&&same(m[4],f.org)&&official(f,url))match={value:m[1],key:m[1].toLowerCase(),answer:s}
   }else{
    const m=s.match(tenure)
    if(m&&same(m[2],f.field)&&!pronoun(m[1])&&((!pronoun(f.who)&&same(m[1],f.who))||context)){
     match={value:m[3],key:m[3],answer:s,actor:m[1]}
    }
    if(context&&s.startsWith(context.org+' ')&&/\b(?:was |, )?founded in (?:19|20)\d\d by /.test(s)&&verify(body,quote))
     related.push({url,quote,year:s.match(/founded in (\d{4})/)[1]})
   }
   if(match&&verify(body,quote))found.push({...match,url,quote})
  }
 }
 const base={url:docs[0].url,local:true,read:docs.length,verdict:'unclear',quote:'',kind:f.kind}
 if(new Set(found.map(x=>x.key)).size>1||new Set(found.map(x=>x.actor).filter(Boolean)).size>1)
  return {...base,conflict:true,answer:'Sources give different answers. Check the dates and people before editing.'}
 if(!found.length){
  if(related.length&&new Set(related.map(x=>x.year)).size===1){
   const {url,quote,year}=related[0]
   return {...base,url,quote,answer:context.org+' was founded in '+year+'. That alone doesn’t establish when this person started in '+f.field+'.'}
  }
  return {...base,answer:f.kind==='since'?'No direct evidence for the career start year.':f.kind==='role'?'Couldn’t verify the current '+f.role+' on a company leadership page.':'No clear launch date for '+f.product+'.'}
 }
 const hit=found[0],expected=f.kind==='role'?f.who:(f.month?f.month+' ':'')+f.year
 const role=roles.find(r=>r.who===hit.actor)
 const result={...base,...hit,verdict:same(expected,hit.value)?'supported':'changed',role}
 if(f.kind==='since'&&pronoun(f.who))return {...result,verdict:'unclear',answer:'Check who this refers to. '+hit.answer}
 return result
}
function reconcile(rows){
 for(const row of rows){
  const f=parse(row.item.input.claim),r=row.result
  if(!r||f?.kind!=='role'||r.kind!=='role')continue
  const linked=rows.filter(other=>other.context?.id===row.item.start&&other.item.line===row.item.line)
  if(!linked.length)continue
  const eventRow=linked.find(other=>other.result?.kind==='launch')
  const launch=eventRow?.result
  if(launch?.role&&launch.actor!==r.value&&r.value&&!r.conflict){
   const {who,quote,url}=launch.role
   row.result={...r,url,quote,value:who,historical:true,verdict:'changed',current:{url:r.url,quote:r.quote},
    answer:who+' was identified as '+f.role+' in coverage of '+parse(eventRow.item.input.claim).product+'. '+r.answer}
  }else if(r.verdict==='changed'&&launch?.actor!==r.value){
   row.result={...r,verdict:'unclear',answer:r.answer+' Check who the following sentences refer to before changing the name.'}
  }
 }
 return rows
}
function patch(claim,r){
 const f=parse(claim)
 if(!f||r.kind!==f.kind||!r.value||(f.kind!=='launch'&&!clean(plain(r.quote)).includes(r.value)))return null
 if(f.kind==='role'){
  if(!new RegExp('^'+person+'$','u').test(r.value)||invalid(r.value))return null
  if(r.historical?!r.quote.includes(f.org+' '+f.role+' '+r.value):!official(f,r.url))return null
  return r.value+(r.historical?' was'+claim.slice(f.who.length+3):claim.slice(f.who.length))
 }
 if(f.kind==='launch'){
  const match=event(f,plain(r.quote))
  if(!match||match.value!==r.value)return null
  const end=f.at+(f.month?f.month.length+1:0)+4
  return claim.slice(0,f.at)+match.value+claim.slice(end)
 }
 if(pronoun(f.who)||!/^\d{4}$/.test(r.value))return null
 const i=claim.lastIndexOf(f.year)
 return claim.slice(0,i)+r.value+claim.slice(i+4)
}
module.exports={parse,query,rank,contexts,evaluate,reconcile,patch}
