'use strict'

// Extract the subject and the property without using the disputed value as
// a search term. Keep original wording and offsets separate for editing.
const months='January February March April May June July August September October November December'.split(' ')
const names=months.map(m=>m.slice(0,3)+'(?:'+m.slice(3)+')?').join('|')
const datePattern=new RegExp('\\b(?:(\\d{1,2})(?:st|nd|rd|th)? (?:of )?('+names+')|('+names+') (\\d{1,2})(?:st|nd|rd|th)?)(?:,? (\\d{4}))?\\b','i')
const roles={developed:'developer',published:'publisher',directed:'director',written:'author',created:'creator',founded:'founder',designed:'designer',produced:'producer'}
const clean=s=>s.replace(/\s+/g,' ').trim()
const same=(a,b)=>a.toLowerCase()===b.toLowerCase()
const escape=s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')
const validName=s=>/^[\p{L}\d][\p{L}\d’'&: +\-]{0,85}$/u.test(s)&&!/\b(?:maybe|probably|rumou?r|think|not|isn't|allegedly|if|possibly|actually|they|it|this|that)\b/i.test(s)
function dateOf(text) {
  const m=text.match(datePattern)
  if(!m)return null
  const month=months.findIndex(n=>same(n.slice(0,3),(m[2]||m[3]).slice(0,3)))
  const day=Number(m[1]||m[4]),year=Number(m[5])||null
  if(day<1||day>new Date(Date.UTC(year||2000,month+1,0)).getUTCDate())return null
  return {day,month,year,raw:m[0],index:m.index}
}
function fact(text) {
  const s=clean(text).replace(/^(?:and also|also|and|plus|but)[, ]+\s*/i,'').replace(/[.?!;]$/,'')
  let m=s.match(/^(.+?) (?:(?:is|was) )?(?:(?:an? |the )?((?:video )?game|movie|film|book|app|software) )?(made|developed|published|written|directed|created|founded|designed|produced) by (.+)$/i)
  if(m&&validName(m[1])&&validName(m[4])&&!/\b(?:and|or|with)\b/i.test(m[4])){
    const kind=(m[2]||'').toLowerCase()
    const verb=m[3].toLowerCase()==='made'&&/game|app|software/.test(kind)?'developed':m[3].toLowerCase()
    if(roles[verb])return {type:'credit',subject:m[1],verb,expected:m[4],kind}
  }
  m=s.match(/^who (developed|directed|published|created|designed|founded|produced|wrote) (.+)$/i)
  if(m&&validName(m[2]))return {type:'credit',subject:m[2],verb:m[1].toLowerCase().replace('wrote','written'),kind:'',question:true}
  m=s.match(/^(.+?) (?:(?:is|was|will be|will|is being|is set to|is scheduled to be) )?(?:releasing|released?|releases|launching|launches|launched|coming out|comes out) (.+)$/i)
  if(m&&validName(m[1])){
    const expected=dateOf(m[2])
    if(!expected)return null
    const rest=clean(m[2].replace(expected.raw,'')).replace(/\s+(?:on|in|for)$/i,'').replace(/^(?:on |in |for )+/i,'').replace(/^(?:in|on)$/i,'')
    if(rest&&(!validName(rest)||rest.length>36||/\d|\b(?:and|or|except|before|after|until|by|around|from)\b/i.test(rest)))return null
    return {type:'date',subject:m[1],expected,region:rest}
  }
  m=s.match(/^when (?:does|will|did|is|was) (.+?) (?:release|releasing|released|launch|launching|launched|come out|coming out)(?: in (.+))?$/i)
  if(m&&validName(m[1])&&(!m[2]||validName(m[2])))return {type:'date',subject:m[1],region:m[2]||'',question:true}
  return null
}
function query(f) {
  if(f.type==='credit')return clean([f.subject,f.kind,roles[f.verb]].join(' '))
  return clean([f.subject,'release date',f.region,f.expected?months[f.expected.month]:'',f.expected?.year||new Date().getFullYear()].join(' '))
}
function plain(s){return s.replace(/\*{1,3}([^*\n]+?)\*{1,3}/g,'$1')}
function credit(f,text) {
  const pattern=new RegExp('^('+escape(f.subject)+')(?:,| (?:is|was) (?:an? |the )?(?:[a-z0-9-]+ ){0,8}(?:game|film|novel|book|application|series|software|company|movie))? (?:was |is )?'+f.verb+' by (.+)$','i')
  const m=text.match(pattern)
  if(!m)return null
  const value=m[2].split(/ and (?:published|developed|written|produced|directed|distributed|created|designed) by |, (?:was |is |released |launched |which |it )/i)[0].replace(/\.$/,'')
  if(!validName(value)||!/\p{Lu}/u.test(value)||value.split(' ').length>7||
    /\b(?:and|or|in|on|for|from|with|before|after|at|during|under|as|based|who|since|by|the)\b/i.test(value))return null
  const exact=f.expected&&same(f.expected,value)
  if(!exact&&f.expected&&value.toLowerCase().split(' ').some(w=>f.expected.toLowerCase().split(' ').includes(w)))return null
  return {value,key:value.toLowerCase(),answer:m[1]+' was '+f.verb+' by '+value+'.',exact}
}
function release(f,text) {
  const title=new RegExp('\\b((?:[a-z0-9-]+: )?'+escape(f.subject)+')\\b','i').exec(text)
  const date=dateOf(text)
  if(!title||!date||!date.year||date.index<title.index)return null
  const before=text.slice(0,date.index),after=text.slice(date.index+date.raw.length)
  const following=before.slice(title.index+title[0].length)
  if(/^\s*(?:[:\-–—]|(?:part|chapter|season|episode|volume)\s+|\d+\b|(?:ii|iii|iv|v|vi|vii|viii|ix|x)\b)/i.test(following))return null
  if(/\b(?:postponed|delayed|cancelled|canceled|withdrawn|rescheduled|pushed back|no longer|changed|moved to|instead|unconfirmed)\b/i.test(after))return null
  if(/\b(?:rumou?r|may|might|could|expected|possibly|not|originally|previously|instead|delayed|postponed|from|streaming|digital|trailer|pre-orders?)\b/i.test(before))return null
  if(!/\b(?:releas(?:e|es|ed|ing)|launch(?:es|ed|ing)?|hits? (?:\w+ )?(?:cinemas|theat(?:er|re)s)|opens?)\b/i.test(text))return null
  const region=f.region&&new RegExp('\\b('+escape(f.region)+')(?:n|an|ian)?\\b','i')
  const place=region&&(before.match(region)||after.match(new RegExp('^\\s+(?:in|for) '+region.source,'i')))
  if(region&&!place)return null
  if(region&&/\b(?:worldwide|globally|internationally|elsewhere|whereas|while|but)\b/i.test(before))return null
  if(!region&&/\b(?:in|for) [A-Z][a-z]+ (?:on|before|after)\b/.test(before))return null
  const expected=f.expected
  if(date.year!==(expected?.year||new Date().getFullYear()))return null
  const exact=expected&&expected.month===date.month&&expected.day===date.day
  const where=place?' in '+place[1]:''
  const label=months[date.month]+' '+date.day+', '+date.year
  return {value:date,key:date.year+'-'+date.month+'-'+date.day,answer:title[1]+' release date'+where+' is '+label+'.',exact}
}
function evidence(f,doc) {
  const found=[]
  for(const raw of doc.text.slice(0,200000).split(/(?<=[.!?])\s+|\n+/)){
    const quote=clean(raw.replace(/^\s*(?:#{1,6}|[-*+])\s+/,''))
    if(quote.length<12||quote.length>420||!quote.endsWith('.')||/https?:|[\[\]<>|]/i.test(quote))continue
    const value=f.type==='credit'?credit(f,plain(quote)):release(f,plain(quote))
    if(value)found.push({...value,quote,verdict:f.question?'answered':value.exact?'supported':'changed'})
  }
  if(new Set(found.map(x=>x.key)).size>1)return {verdict:'unclear',quote:'',conflict:true}
  return found.sort((a,b)=>a.quote.length-b.quote.length)[0]||{verdict:'unclear',quote:''}
}
// Format only the corrected value. Keep date order, ordinals and capitalization.
function matchCase(template,value){
  if(template===template.toLowerCase())return value.toLowerCase()
  return template===template.toUpperCase()?value.toUpperCase():value
}
function patch(text,result){
  const f=fact(text)
  if(!f||f.question||!result.structured)return null
  const v=result.value
  if(f.type==='credit'){
    const before=text.match(/\bby\s+([^.!?;]+)[.!?;]?$/i)
    if(!before||clean(before[1])!==f.expected||!validName(v)||!result.quote.includes(v))return null
    return text.slice(0,before.index)+before[0].replace(before[1],()=>matchCase(before[1],v))
  }
  const current=dateOf(text)
  if(!current||current.raw!==f.expected.raw||!v||v.year!==(current.year||new Date().getFullYear()))return null
  const suffix=v.day>=11&&v.day<=13?'th':({1:'st',2:'nd',3:'rd'}[v.day%10]||'th')
  const fixed=current.raw.replace(/\b(\d{1,2})(st|nd|rd|th)?\b/i,(_,n,end)=>
    String(v.day).padStart(n.startsWith('0')?2:1,'0')+(end?matchCase(end,suffix):''))
    .replace(/[a-z]{3,}/i,old=>current.month===v.month?old:matchCase(old,months[v.month].slice(0,old.length===3?3:undefined)))
  return text.slice(0,current.index)+fixed+text.slice(current.index+current.raw.length)
}
module.exports={fact,query,evidence,plain,patch,matchCase}
