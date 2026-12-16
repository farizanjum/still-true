'use strict'

// An explicit "only on A" is counterevidence for "only on B", even when
// the source never names B. Keep the original text for quote verification.
const systems = new Map([
  ['mac','macos'],['macs','macos'],['macos','macos'],['mac os','macos'],
  ['windows','windows'],['linux','linux'],['android','android'],
  ['ios','ios'],['ipados','ipados'],['chromeos','chromeos']
])
const lower = s => s.toLowerCase().replace(/’/g,"'").replace(/\s+/g,' ').trim()

function statement(raw) {
  const text=lower(raw).replace(/\.$/,'').replace(/ (?:as of now|right now)$/,'')
    .replace(/^you can (?:access|use|run) (.+?) (?:through|in|on) /,'$1 is available on ')
  const match=text.match(/^([a-z0-9][a-z0-9 +.-]{0,65}?) ((?:is |isn't )(?:currently |now )?(?:not |only )?available (?:only )?|(?:only )?(?:works|runs) (?:only )?)(?:on|for|in) (.+)$/)
  if (!match) return null
  const [,product,verb,tail]=match
  if (/\b(?:formerly|previously|rumor|rumour|if|when|until|beta testers|some|whether|claims|says)\b/.test(product)) return null
  const negative=verb.startsWith("isn't ") || /\bnot\b/.test(verb)
  const only=/\bonly\b/.test(verb) || tail.endsWith(' only')
  if (negative && only) return null
  const list=tail.replace(/^the (?:[a-z0-9+-]+ ){0,3}desktop app for /,'')
    .replace(/ only$/,'').replace(/ users?$/,'')
    .split(/, (?:and |or )?| and | or | & /).map(s=>systems.get(s))
  if (list.some(s=>!s) || (negative && list.length>1 && /\bor\b/.test(tail))) return null
  return {product,negative,only,platforms:new Set(list)}
}

function platformClaim(raw) {
  if (raw.length>500 || /[\r\n]/.test(raw)) return null
  const parts=lower(raw).split(/\.\s+/)
  if (parts.length>2) return null
  const first=statement(parts[0])
  if (!first || /^(?:it|this|that|the app|the product)$/.test(first.product)) return null
  const denied=first.negative?first.platforms:new Set()
  const allowed=first.negative?new Set():first.platforms
  if (parts.length===2) {
    const other=statement(parts[1].replace(/^it's /,'it is '))
    if (!other || !['it',first.product].includes(other.product) || !other.negative || first.negative) return null
    for (const system of other.platforms) {
      if (allowed.has(system)) return null
      denied.add(system)
    }
  }
  return {product:first.product,only:first.only,allowed,denied}
}

function productMatches(a,b,url) {
  if (a===b) return true
  // Only drop a publisher prefix when it is corroborated by the source domain.
  let host
  try {host=new URL(url).hostname.split('.')} catch {return false}
  const [long,short]=a.length>b.length?[a,b]:[b,a]
  const [brand,...rest]=long.split(' ')
  return host.at(-2)===brand && rest.join(' ')===short && short.length>=3
}

function relation(claim,source) {
  const {allowed,denied,only}=claim
  const platforms=source.platforms
  if (source.negative) {
    if ([...platforms].some(p=>allowed.has(p))) return 'changed'
    if (!allowed.size && [...denied].every(p=>platforms.has(p))) return 'supported'
    return null
  }
  if ([...platforms].some(p=>denied.has(p) || (only&&!allowed.has(p)))) return 'changed'
  if (source.only && [...allowed].some(p=>!platforms.has(p))) return 'changed'
  if ((only || denied.size) && !source.only) return null
  return [...allowed].every(p=>platforms.has(p))?'supported':null
}

function platformEvidence(claim,doc) {
  const answers=[]
  for (const raw of doc.text.slice(0,200000).split(/(?<=[.!?])\s+|\n+/)) {
    const quote=raw.replace(/^\s*[-*+]\s+/,'').trim()
    if (quote.length>420 || !quote.endsWith('.')) continue
    const source=statement(quote)
    if (!source || !productMatches(claim.product,source.product,doc.url)) continue
    const verdict=relation(claim,source)
    if (verdict) answers.push({verdict,quote,exclusive:source.only})
  }
  if (new Set(answers.map(a=>a.verdict)).size>1) return {verdict:'unclear',quote:'',conflict:true}
  return answers.find(a=>a.exclusive) || answers[0] || {verdict:'unclear',quote:''}
}

// A partial list is useful evidence, but cannot establish exclusivity.
// With explicit exclusivity swap only the two platform names.
function platformEdit(text,result){
  const c=platformClaim(text),s=statement(result.quote)
  if(!c?.only||!s?.only||c.allowed.size!==1||s.platforms.size!==1||
    !productMatches(c.product,s.product,result.url)||relation(c,s)!=='changed')return null
  const old=[...c.allowed][0],fresh=[...s.platforms][0]
  if(old===fresh||c.denied.has(fresh)===false&&c.denied.size)return null
  const pattern=/\b(?:mac os|macos|macs?|windows|linux|android|ios|ipados|chromeos)\b/gi
  const names=[...text.matchAll(pattern)]
  const a=names.filter(m=>systems.get(lower(m[0]))===old)
  const b=names.filter(m=>systems.get(lower(m[0]))===fresh)
  if(a.length!==1||b.length!==(c.denied.has(fresh)?1:0))return null
  const next=b[0]?.[0]||result.quote.match(pattern)?.find(t=>systems.get(lower(t))===fresh)
  if(!next)return null
  const updated=text.replace(pattern,(t,index)=>index===a[0].index?next:index===b[0]?.index?a[0][0]:t)
  const after=platformClaim(updated)
  return after&&relation(after,s)==='supported'?updated:null
}
module.exports={platformClaim,platformEvidence,platformEdit}
