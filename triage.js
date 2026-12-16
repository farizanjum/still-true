'use strict'

// Keep narrative fragments without a referent out of standalone web queries.
// This is local. In particular, an author never has to upload their draft to
// get a list of statements worth checking.
const protectedReport=s=>/\b(?:api[ _-]?keys?|service[ _-]?role[ _-]?keys?|access[ _-]?tokens?|auth(?:entication)?[ _-]?tokens?|credentials?|passwords?|private[ _-]?keys?)\b/i.test(s)||
 /\b(?:front[ -]?end|back[ -]?end|client[ -]?side|server[ -]?side|browser|bundle)\b/i.test(s)&&/\b(?:secrets?|keys?|tokens?|exposed|leaked)\b/i.test(s)
const advice=s=>/\b(?:you (?:should|must|need to)|should(?:n['’]t)?|recommend(?:ed|s)?|best practices?|make sure|avoid|never (?:put|expose|store|share)|always (?:put|keep|store|use))\b/i.test(s)
const incident=s=>/\b(?:breach(?:ed|es)?|authentication|insecure|vulnerability|access control|exposed|leak(?:ed)?|disclosed|remote code execution|security incident|bypass|no rate limit(?:ing)?)\b/i.test(s)
const report=s=>/\b(?:posted|published|coined|founded|announced|acquired|launched|released|introduced|demonstrated|disclosed|reported|ranked|won|raised|assigned|started|crawled|wrote|patched|shut down|cited)\b/i.test(s)
const ignored=/^(?:the|and|there|this|that|then|last|only|when|while|here|her|his|most|what|who|where|how|some|our|their|they|before|after|within|around|about|if|not|its|random|for|but|from|one|every|security|coding|app|two|three|first|second|several|both|otp|all|many|now|someone|january|february|march|april|may|june|july|august|september|october|november|december|ai|api|us|id)$/i
function entities(s){
 return (s.match(/\b[A-Z][A-Za-z0-9-]{1,}\b/g)||[]).filter(w=>!ignored.test(w))
}
function relevant(claim,quote){
 if(protectedReport(claim)||advice(quote)&&!advice(claim))return false
 const past=/\b(?:was|were|did|had|used to|launched|shipped|stored|exposed|leaked|reported|published|found|built)\b/i
 if((past.test(claim)||report(claim))&&/^(?:use|store|keep|move|ensure|place|set|configure|do not)\b/i.test(quote))return false
 if(incident(claim)){
   const subjects=entities(claim)
   const source=new Set(entities(String(quote)).map(s=>s.toLowerCase()))
   if(!subjects.some(s=>source.has(s.toLowerCase()))||!incident(String(quote))||advice(quote))return false
 }
 return true
}
const manual=url=>({verdict:'unclear',quote:'',local:true,url,answer:'General advice cannot verify a specific incident. Review the incident report.'})
function classify(row,typed,long){
 const s=row.input.claim
 if(row.sensitive)return protectedReport(s)?'Incident or credential detail. Kept local.':'May contain private information.'
 if(typed)return ''
 if(/^(?:what|where|who|how|why|which)\b[^?]*$/i.test(s)&&long)return 'Prompt or incomplete question.'
 if(/^(?:so (?:is|are)|here (?:are|is)|this (?:essay|post|guide)|the (?:thing|question|interesting)|that question)\b/i.test(s)||
    /\b(?:had been forced|would have|if only|(?:great|bad|poor|good) odds|more \w+ than|is what (?:separates|makes|distinguishes)|in my experience|in my opinion|i (?:ran|spent|think|believe|feel)|i['’]d argue)\b/i.test(s))return 'Opinion, hypothetical or personal observation.'
 if(/^(?:what|where|who|how|why|which)\b/i.test(s)&&!s.endsWith('?')&&/^(?:[-*+]|\d+[.)])\s/.test(row.text))return 'List prompt.'
 if(!row.likely&&!((report(s)||incident(s))&&entities(s).length&&(/\d|[A-Z][a-z]+ [A-Z][a-z]+/.test(s)||entities(s).length>=2)&&
    !/^(?:i|we|you|if|my|ask|check|see|try|keep|remember|write|make|bring|please|don't)\b|\b(?:might|should|could|our|my|your|probably)\b/i.test(s)))return 'No clear public claim.'
 if(row.input.url)return ''
 if(/^(?:they|she|he|their|it|those|these|some of|here|this|that|her|his)\b/i.test(s)&&!s.endsWith('?'))return 'Unclear subject.'
 const names=entities(s)
 if(incident(s)&&!names.length)return 'No named incident or project.'
 if(/^(?:either\b|have \w+ (?:read|review)|as you\b|when (?:he|she|they)\b|when .{1,80}, (?:he|she|the agent|they|it)\b|in [^.,]+['’]s case,|the (?:cost|price) of (?:the|\w+ing)\b(?!.*[$£€₹¥])|there['’]s a\b)/i.test(s))return 'Narrative or instruction.'
 if(/^the (?:model|app|agent|company|project)\b/i.test(s)&&!/\d/.test(s)&&!row.input.url)return 'No named project.'
 if(!long)return ''
 if(/^(?:the (?:model|app|agent|company|project)|\w+ is a[n]?)\b/i.test(s)&&!names.length)return 'No named subject.'
 if(/\b(?:patched|fixed|changed|built|sold|bought) it\b/i.test(s))return 'Unclear reference.'
 const measured=/[$£€₹¥]\s*\d|\b(?:population|capital|largest|highest|currency)\b/i.test(s)
 const numeric=/\d/.test(s)
 const concrete=report(s)||incident(s)||measured||numeric
 if(!concrete&&names.length<2&&!/\b(?:is|was|are|has|can|requires|supports|created|developed|runs|born|coined|located|built|discovered|orbits)\b/i.test(s))return 'Unclear relationship.'
 const named=names.some(w=>/[a-z][A-Z]|\d|^[A-Z]{2,}$/.test(w))||names.length>1||/^[A-Z][\w-]+ (?:is|was|has|can|uses|offers|had|requires|supports|costs)\b/.test(s)
 if(!measured&&!((concrete&&names.length)||(named&&row.likely)))return 'No clear standalone subject or measurable fact.'
 if(/\b(?:whatever|genuinely|somebody|more technical|myself|i ran|i read)\b/i.test(s))return 'Personal commentary.'
 return ''
}
module.exports={protectedReport,relevant,manual,classify}
