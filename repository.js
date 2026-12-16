'use strict'

// A repo name resolves to a single public GitHub resource. Only data fields
// from that resource can supply an edit, never snippets or README instructions.
const slug='[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?/[a-z0-9_.-]{1,100}'
const reference=new RegExp('(?:^|\\s)('+slug+')(?=\\s|$)','ig')
const project=new RegExp('^https://github\\.com/('+slug+')/?$','i')
const fields=[
 ['language',/^(?:@ is (?:primarily |mostly |mainly )?written (?:primarily |mostly |mainly )?in |(?:the )?(?:primary|main) language (?:of|for) @ is )([a-z][a-z0-9+#.-]{0,30})$/i],
 ['default_branch',/^(?:(?:the )?default branch (?:of|for) @ is |@(?:['’]s default branch is | uses ))([a-z0-9._/-]+)(?: as (?:its |the )?default branch)?$/i],
 ['visibility',/^@ is (?:a )?(private|public)(?: (?:github )?repo(?:sitory)?)?$/i],
 ['stargazers_count',/^@ has ([0-9][0-9,]*) (?:github )?stars?$/i],
 ['minAppVersion',/^(?:@ requires (?:at least )?Obsidian |(?:the )?minimum Obsidian version (?:for|of) @ is )v?(\d+\.\d+(?:\.\d+)?)(?: or (?:newer|later|higher))?$/i],
 ['version',/^(?:(?:the )?manifest version (?:of|for) @ is |@['’]s manifest version is )v?(\d+\.\d+\.\d+)$/i]
]
function resolve(claim,url){
 const linked=url?.match(project)?.[1]
 if(url&&!linked)return
 const text=claim.replace(/[.!]$/,'')
 const refs=[...text.matchAll(reference)]
 const repo=refs[0]?.[1]||linked
 if(!repo||repo.split('/')[1].startsWith('.')||repo.includes('..')||repo.endsWith('.')||refs.length>1||linked&&linked.toLowerCase()!==repo.toLowerCase())return
 const frame=refs.length?text.replace(repo,'@'):text.match(/^(?:requires|is|has) /i)?'@ '+text:text.replace(/^(?:this|the) (?:github )?(?:repo(?:sitory)?|project|plugin)\b/i,'@')
 if(/^@ uses /i.test(frame)&&!/ as (?:its |the )?default branch$/i.test(frame))return
 for(const [field,pattern] of fields){
  const m=frame.match(pattern)
  if(!m)continue
  const file=field==='minAppVersion'||field==='version'
  const target=file?'https://raw.githubusercontent.com/'+repo+'/HEAD/manifest.json':'https://api.github.com/repos/'+repo
  return {repo,field,file,target,old:m[1],at:text.lastIndexOf(m[1])}
 }
}
function evaluate(prop,doc){
 const {target,field,repo,file,old}=prop
 if(doc.url!==target||doc.final_url&&doc.final_url!==target)throw Error('The repository moved. Check the owner and repository name.')
 const base={kind:'repository',url:target,local:true,read:1,verdict:'unclear',quote:'',answer:'GitHub did not return a matching public field.'}
 let data
 try{data=JSON.parse(doc.text)}catch{return base}
 if(!data||!file&&(typeof data.full_name!=='string'||data.full_name.toLowerCase()!==repo.toLowerCase()||data.private!==false))return base
 const raw=data[field]
 if(file?typeof raw!=='string'||!/^\d+\.\d+\.\d+$/.test(raw):
   field==='stargazers_count'?!Number.isSafeInteger(raw)||raw<0:
   field==='visibility'?raw!=='public':
   field==='language'?typeof raw!=='string'||!/^[a-z][a-z0-9.+# -]{0,30}$/i.test(raw):
   typeof raw!=='string'||!/^[a-z0-9][a-z0-9._/-]{0,99}$/i.test(raw)||raw.includes('..'))return base
 const value=String(raw)
 const same=field==='default_branch'?value===old:value.toLowerCase()===old.replaceAll(',','').toLowerCase()
 return {...base,value,verdict:same?'supported':'changed',quote:JSON.stringify(field)+': '+JSON.stringify(raw),
  answer:repo+' · '+field+' = '+value}
}
function patch(claim,r){
 const repo=r.url?.match(/^https:\/\/(?:api\.github\.com\/repos|raw\.githubusercontent\.com)\/([^/]+\/[^/]+)/)?.[1]
 if(!repo)return null
 const prop=resolve(claim,'https://github.com/'+repo)
 if(!prop||prop.target!==r.url||!r.value||prop.at<0)return null
 const {at,old}=prop
 return claim.slice(0,at)+r.value+claim.slice(at+old.length)
}
module.exports={resolve,evaluate,patch}
