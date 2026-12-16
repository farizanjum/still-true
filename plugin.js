'use strict'
const {Plugin,PluginSettingTab,Setting,Modal,Notice,MarkdownView,requestUrl,setIcon}=require('obsidian')
const {sharedReads,protectedReport,editorSelection,batchEdits,scanClaims,passagePlan,checkable,passageChoices,ranked,autoCheck,correction,searchQuery,discover,parse,check,block,replacement,states}=require('./core')
const {comparePages,modelDir,localDecision,analyze}=require('./local')
const {connect,stored,account,sessionName}=require('./account')
const groq=require('./groq')
const secret='still-true-tinyfish'
const day=()=>new Date().toLocaleDateString('sv-SE')
function button(parent,label,callback,primary=false){
  let el=parent.createEl('button',{text:label,cls:primary?'mod-cta':''})
  el.type='button'
  el.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();callback(e)})
  return el
}
function saveKey(plugin,key){
  if(!plugin.app.secretStorage)throw Error('Update Obsidian to use secret storage.')
  plugin.app.secretStorage.setSecret(secret,key.trim())
}
function keyInput(container,plugin,done){
  const input=container.createEl('input',{type:'password',placeholder:'TinyFish API key',cls:'st-input'})
  input.autocomplete='off'
  input.setAttribute('aria-label','TinyFish API key')
  const actions=container.createDiv('st-actions')
  actions.createEl('a',{text:'Get an API key ↗',href:'https://agent.tinyfish.ai/api-keys'})
  button(actions,'Save key',()=>{
    if(!input.value.trim())return new Notice('Enter your TinyFish key.')
    try{saveKey(plugin,input.value);input.value='';done()}catch{new Notice('Could not save the key. Update Obsidian or check secret storage.')}
  },true)
}
function connection(container,plugin,done) {
  if (!plugin.app.secretStorage) {
    container.createEl('p',{text:'Update Obsidian to use secret storage.'})
    return
  }
  if (plugin.connected()) {
    const account = !plugin.key()
    new Setting(container).setName(account?'TinyFish account connected':'API key saved in Obsidian')
      .setDesc(account?'Disconnect here to switch accounts or use an API key.':'Your first check will confirm access. Forget the key to switch accounts.')
      .addButton(b=>b.setButtonText(account?'Disconnect':'Forget key').onClick(()=>{
        plugin.app.secretStorage.setSecret(account?sessionName:secret,'')
        plugin.quick=false
        done()
      }))
    return
  }
  container.createEl('p',{text:'Sign in to TinyFish in your browser and approve access. Return here to check your notes.'})
  const actions=container.createDiv('st-actions')
  const status=container.createDiv({cls:'st-caption',attr:{role:'status'}})
  const fallback=container.createDiv('st-signin-link')
  fallback.hidden=true
  function watch(login) {
    go.disabled=true
    cancel.hidden=false
    status.setText('Preparing sign-in…')
    const showLink=()=>{
      if (!login.url || login.signal.aborted) return
      status.setText('Waiting for approval in your browser…')
      fallback.hidden=false
      fallback.createSpan({text:'Browser didn’t open?'})
      fallback.createEl('a',{text:'Open sign-in link ↗',href:login.url,
        attr:{target:'_blank',rel:'noopener noreferrer'}})
      const copy=button(fallback,'Copy link',async()=>{
        if (!login.url || login.signal.aborted) return
        try {
          await container.ownerDocument.defaultView.navigator.clipboard.writeText(login.url)
          copy.setText('Copied ✓')
        } catch {
          if (!login.url || login.signal.aborted) return
          const input=fallback.querySelector('input') || fallback.createEl('input',{
            cls:'st-input',attr:{readonly:'', 'aria-label':'TinyFish sign-in link'}
          })
          input.value=login.url
          input.focus()
          input.select()
          status.setText('Copy the selected link and paste it into your browser on this computer.')
        }
      })
    }
    if (login.url) showLink()
    else login.signal.addEventListener('linkready',showLink,{once:true})
    const clear=()=>{
      fallback.hidden=true
      fallback.empty()
      go.disabled=false
      cancel.hidden=true
    }
    login.signal.addEventListener('abort',()=>{
      fallback.hidden=true
      fallback.empty()
      cancel.hidden=true
      status.setText('Cancelling sign-in…')
    },{once:true})
    login.finished.then(error=>{
      clear()
      if (error) status.setText(login.signal.aborted?'Sign-in cancelled or timed out. Try again or use your API key.':error.message)
      else if (container.isConnected) done()
    })
  }
  const go=button(actions,'Connect TinyFish',()=>{
    if (plugin.login) return watch(plugin.login)
    const login=plugin.login=new AbortController()
    const timer=setTimeout(()=>login.abort(),180000)
    login.finished=connect(plugin.app.secretStorage,url=>{
      // Keep the callback alive even when the OS cannot start a browser.
      login.url=url
      login.signal.dispatchEvent(new Event('linkready'))
      Promise.resolve().then(()=>{
        if (!login.signal.aborted) return require('electron').shell.openExternal(url)
      }).catch(()=>{
        // The manual link remains usable if desktop browser launch fails.
      })
    },login.signal).then(()=>{new Notice('TinyFish connected.')},error=>error).finally(()=>{
      clearTimeout(timer)
      login.url=null
      plugin.login=null
    })
    watch(login)
  },true)
  const cancel=button(actions,'Cancel sign-in',()=>plugin.login?.abort())
  cancel.hidden=true
  if (plugin.login) watch(plugin.login)
  const more=container.createEl('details')
  more.createEl('summary',{text:'Use an API key instead'})
  more.createEl('p',{text:'Open TinyFish, create an API key, then paste it below. The key is saved in Obsidian secret storage.'})
  keyInput(more,plugin,()=>{plugin.login?.abort();done()})
}
class Preferences extends PluginSettingTab {
  constructor(plugin){super(plugin.app,plugin);this.owner=plugin}
  display(){
    const root=this.containerEl;root.empty()
    new Setting(root).setName('TinyFish').setHeading()
    if (!modelDir(this.owner)) root.createEl('p',{text:'Local files are missing. Extract the complete still-true folder from the install ZIP to restore automatic checks.'})
    connection(root,this.owner,()=>this.display())
    new Setting(root).setName('Check your first fact').setHeading()
    root.createEl('p',{text:'In a note, select one sentence. Click the fish or run Fact check from the command palette. Review the search terms, then choose Check automatically.'})
    root.createEl('code',{text:'Django 6.0 supports Python 3.11.'})
    root.createEl('p',{text:'TinySearch receives your search terms. TinyFetch reads up to three public pages. The comparison runs on this device. Account limits apply.'})
    if(this.owner.key()) root.createEl('p',{text:'Optional TinyAgent checks also send the claim and can use paid credits.'})
    new Setting(root).setName('Quick check for this session').setDesc('Skip the search preview for eligible single claims. Keep this off for private notes.').addToggle(t=>t.setValue(!!this.owner.quick).onChange(v=>{this.owner.quick=v}))
    new Setting(root).setName('Optional Groq assistance').setHeading()
    root.createEl('p',{text:'Auto can review uncertain TinyFish evidence. Refine with Groq optionally screens selected sentences before search. Choose Local in the preview to skip Groq. Usage limits apply. Model · '+groq.model})
    const storage=this.app.secretStorage
    if(storage?.getSecret(groq.secret)){
      button(root,'Forget Groq key',()=>{storage.setSecret(groq.secret,'');this.display()})
    }else if(this.owner.groqKey()){
      root.createDiv({cls:'st-caption',text:'GROQ_API_KEY is available from your computer. No setup needed.'})
    }else if(storage){
      const input=root.createEl('input',{cls:'st-input',type:'password',placeholder:'Groq API key',attr:{autocomplete:'off','aria-label':'Groq API key'}})
      const actions=root.createDiv('st-actions')
      actions.createEl('a',{text:'Get a Groq key ↗',href:'https://console.groq.com/keys'})
      button(actions,'Save Groq key',()=>{
        if(!input.value.trim())return new Notice('Enter a Groq key.')
        storage.setSecret(groq.secret,input.value.trim())
        input.value=''
        this.display()
      })
    }
  }
}
async function post(key,url,body){
  let result,timer
  try{
    result=await Promise.race([requestUrl({url,method:body===undefined?'GET':'POST',headers:{'X-API-Key':key,'Content-Type':'application/json'},body:JSON.stringify(body),throw:false}),new Promise((_,reject)=>{timer=setTimeout(reject,body===undefined?12000:45000)})])
  }catch{throw Error('TinyFish did not respond. Check your connection. A started run may still use credits.')}
  finally{clearTimeout(timer)}
  if([401,403].includes(result.status))throw Error('Key rejected. Replace your API key in Settings → Still True?.')
  if([402,429].includes(result.status))throw Error('TinyFish usage limit reached. Check your credits or try later.')
  if(result.status<200||result.status>=300)throw Error('TinyFish returned HTTP '+result.status+'. Check the link and try again.')
  try{return result.json}catch{throw Error('TinyFish returned an unreadable response.')}
}
function swimmer(parent){
  const fish=parent.createSpan({cls:'st-swimmer',attr:{'aria-hidden':'true'}})
  fish.createSpan({cls:'st-mark'})
}
// Render only changed words with emphasis. Text nodes preserve the literal
// Markdown and prevent source text from turning into markup.
function showChange(el,text,other,cls){
  el.empty()
  const parts=t=>t.match(/[$£€₹¥]?\d+(?:[.,]\d+)*(?:st|nd|rd|th)?|[\p{L}\d]+|\s+|./gu)||[]
  const a=parts(text),b=parts(other)
  let start=0,end=a.length,tail=b.length
  while(start<end&&a[start]===b[start])start++
  while(end>start&&tail>start&&a[end-1]===b[tail-1]){end--;tail--}
  a.forEach((token,i)=>{
    const changed=i>=start&&i<end&&(a.length!==b.length||token!==b[i])
    if(changed)el.createSpan({text:token,cls})
    else el.append(token)
  })
}
function reveal(card,claim,quote){
  const track=card.createDiv('st-track')
  const old=track.createDiv({cls:'st-before',text:claim,attr:{'aria-hidden':'true'}})
  track.createDiv({cls:'st-after',text:'“'+quote+'”'})
  const wake=track.createDiv({cls:'st-wake',attr:{'aria-hidden':'true'}})
  swimmer(wake)
  for(let i=0;i<8;i++){
    const dot=wake.createSpan('st-bubble')
    dot.style.setProperty('--i',String(i))
    dot.style.setProperty('--dy',((i%2?1:-1)*(10+3*i))+'px')
  }
  old.addEventListener('animationend',()=>{old.remove();wake.remove()},{once:true})
}
// Paint the actual edit once. Keep unchanged punctuation outside both highlights.
function inlineChange(parent,before,after){
  const parts=t=>t.match(/[$£€₹¥]?\d+(?:[.,]\d+)*(?:st|nd|rd|th)?|[\p{L}\d]+|\s+|./gu)||[]
  const a=parts(before),b=parts(after)
  const pair=(old,next)=>{
    parent.createSpan({cls:'st-strike',text:old})
    parent.append(' ')
    parent.createSpan({cls:'st-fixed',text:next})
  }
  if(a.length===b.length&&!a.some((v,i)=>v!==b[i]&&i>1&&a[i-2]!==b[i-2])){
    a.forEach((v,i)=>v===b[i]?parent.append(v):pair(v,b[i]))
    return
  }
  let left=0,end=a.length,tail=b.length
  while(left<end&&a[left]===b[left])left++
  while(end>left&&tail>left&&a[end-1]===b[tail-1]){end--;tail--}
  parent.append(a.slice(0,left).join(''))
  pair(a.slice(left,end).join(''),b.slice(left,tail).join(''))
  parent.append(a.slice(end).join(''))
}

// The fish marks actual work completed. Waves and bubbles animate independently.
function water(parent,total){
  const doc=parent.ownerDocument,view=doc.defaultView
  const reduced=view.matchMedia('(prefers-reduced-motion: reduce)')
  const pool=parent.createDiv({cls:'st-river',attr:{role:'progressbar','aria-label':'Check progress','aria-valuemin':'0','aria-valuemax':String(total),'aria-valuenow':'0'}})
  const svg=(name,attrs)=>{
    const el=doc.createElementNS('http://www.w3.org/2000/svg',name)
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value)
    return el
  }
  const fill=pool.createDiv('st-water')
  const waves=svg('svg',{viewBox:'0 0 960 16',preserveAspectRatio:'none'})
  for(const [height,depth,color] of [[3,0,'#95eeff'],[12,16,'#005fa955']]){
    waves.append(svg('path',{fill:color,d:'M0 '+height+' '+'q12 -3 24 0 t24 0 '.repeat(20)+'V'+depth+'H0Z'}))
  }
  fill.append(waves)
  const bone=svg('svg',{viewBox:'0 0 24 14',width:20,height:13,fill:'none',stroke:'#e3ffff','stroke-width':1.65,'stroke-linecap':'round','stroke-linejoin':'round'})
  bone.append(svg('path',{d:'M5 7H17 M5 7 1 3V11Z M8 4l2 3-2 3 M12 4l2 3-2 3'}),
    svg('path',{d:'M17 3Q24 3 23 7Q24 11 17 11Z',stroke:'none',fill:'#e3ffff'}),
    svg('circle',{cx:20.5,cy:6.6,r:1,fill:'#086798',stroke:'none'}))
  const markers=pool.createDiv('st-meals')
  const fish=pool.createDiv('st-floatfish')
  swimmer(fish)
  const row=parent.createDiv({cls:'st-live',attr:{role:'status'}})
  const status=row.createSpan(),counter=row.createSpan()
  const states=Array(total).fill('done')
  let shown=0,goal=0,width=0,pins=[],frame=0
  function layout(){
    const size=pool.clientWidth||320
    if(size===width)return
    width=size
    markers.empty();pins=[]
    // On long passages combine adjacent milestones instead of overlapping icons.
    const groups=Math.min(total,12,Math.max(1,Math.floor(size/48)))
    for(let i=0;i<groups;i++){
      const start=Math.floor(i*total/groups),end=Math.floor((i+1)*total/groups)
      const el=markers.createSpan('st-pin')
      el.style.left=100*(start+end)/(2*total)+'%'
      el.append(bone.cloneNode(true))
      pins.push({start,end,el})
    }
  }
  function paint(value){
    layout()
    shown=value
    pool.style.setProperty('--distance',100*value/total+'%')
    for(const {start,end,el} of pins){
      if(value<end-.5||el.className!=='st-pin')continue
      const group=states.slice(start,end)
      el.classList.add(group.includes('failed')?'failed':group.includes('unclear')?'unclear':'done')
    }
  }
  function move(value){
    if(frame)view.cancelAnimationFrame(frame)
    const start=shown,at=view.performance.now()
    function tick(now){
      if(!pool.isConnected)return
      const t=Math.max(0,Math.min(1,(now-at)/330))
      paint(start+(value-start)*t*(2-t))
      frame=t<1?view.requestAnimationFrame(tick):0
    }
    if(reduced.matches)paint(value)
    else frame=view.requestAnimationFrame(tick)
  }
  function draw(value,text,count){
    pool.setAttribute('aria-valuenow',String(value))
    pool.setAttribute('aria-valuetext',count+' · '+text)
    status.setText(text);counter.setText(count)
    if(!pins.length)paint(0)
    if(goal!==value){goal=value;move(value)}
  }
  draw.record=(start,end,state)=>states.fill(state,start,end)
  return draw
}
class CheckWindow extends Modal {
  constructor(plugin,view,raw,line,range){
    super(plugin.app);this.owner=plugin;this.view=view;this.line=line
    this.file=view.file;this.snapshot=line===null?null:view.editor.getValue()
    this.original=this.raw=raw;this.range=range;this.results=[]
  }
  onOpen(){
    this.modalEl.addClass('st-modal')
    const root=this.contentEl,bar=root.createDiv('st-brand')
    bar.createSpan({cls:'st-mark',attr:{'aria-label':'TinyFish'}})
    bar.createSpan({text:'FACT CHECK'})
    this.top=root.createDiv('st-top')
    this.body=root.createDiv('st-body')
    this.prepare()
  }
  reviewer(onSend){
    const key=this.hybrid&&this.owner.groqKey()
    if(!key)return undefined
    return (claim,docs,signal,verify)=>groq.review(claim,docs,key,signal,verify,undefined,onSend)
  }
  mode(parent,onChange){
    const available=!!this.owner.groqKey()
    if(!available){this.hybrid=false;return}
    if(this.hybrid===undefined)this.hybrid=this.owner.autoReview!==false
    const bar=parent.createDiv('st-mode')
    const group=bar.createDiv({cls:'st-segment',attr:{role:'group','aria-label':'Evidence comparison'}})
    const info=bar.createDiv({cls:'st-caption',attr:{'aria-live':'polite'}})
    const set=auto=>{
      this.hybrid=this.owner.autoReview=auto
      smart.setAttribute('aria-pressed',String(auto));local.setAttribute('aria-pressed',String(!auto))
      info.setText(auto?'Groq can review unclear results.':'TinyFish finds sources. Your device compares them. Groq is off.')
    }
    const smart=button(group,'Auto',()=>{set(true);onChange?.()}),local=button(group,'Local',()=>{set(false);onChange?.()})
    set(this.hybrid)
  }
  pickFacts(items){
    this.top.empty();this.body.empty()
    const local=!!(modelDir(this.owner)&&this.owner.connected())
    const {claims,skipped,overflow}=passagePlan(items)
    const picked=new Set(local?claims:claims.slice(0,1))
    const heading=claims.length?claims.length+(claims.length===1?' likely fact':' likely facts'):'No clear facts found'
    const title=this.top.createEl('h2',{text:heading})
    const caption=items.length+' scanned locally. '+(items.length-claims.length)+' skipped.'
    this.top.createDiv({cls:'st-caption',text:caption+(overflow?' '+overflow+' outside this preview. Choose a smaller section to see them.':'')+
      (local?'':' Choose one sentence at a time. Connect TinyFish and install the full plugin to check several.')})
    const tools=this.body.createDiv('st-pick-tools')
    const list=this.body.createDiv('st-candidates')
    const controls=new Map()
    const manual=new Set()
    let showSkipped,refine,status
    const render=item=>{
      const row=list.createEl('label')
      const cb=row.createEl('input',{type:'checkbox'})
      cb.checked=picked.has(item)
      controls.set(item,cb)
      const info=row.createDiv()
      info.createSpan({text:item.text})
      if(item.reason)info.createDiv({cls:'st-caption',text:item.reason})
      cb.disabled=item.sensitive
      cb.onchange=()=>{
        manual.add(item)
        if(!cb.checked)picked.delete(item)
        else {
          if(!local){for(const old of picked)controls.get(old).checked=false;picked.clear()}
          picked.add(item)
        }
        refresh()
      }
    }
    claims.forEach(render)
    if(skipped.length){
      let expanded=false
      const toggle=()=>{
        expanded=!expanded
        list.empty();controls.clear()
        claims.forEach(render)
        if(expanded){
          list.createDiv({cls:'st-caption',text:'Skipped locally. Tick a sentence to include it.'})
          skipped.forEach(render)
        }else skipped.filter(i=>picked.has(i)).forEach(render)
        showSkipped.setText(expanded?'Hide skipped':'Show skipped ('+skipped.length+')')
        if(expanded&&claims.length)list.scrollTop=list.children[claims.length].offsetTop-list.children[0].offsetTop
        else list.scrollTop=0
        refresh()
      }
      showSkipped=button(tools,'Show skipped ('+skipped.length+')',toggle)
      if(!claims.length)list.createDiv({cls:'st-caption',text:'No searches planned. Open the skipped sentences to add a fact manually.'})
    }
    if(local&&items.length)this.mode(this.body,()=>refresh())
    const eligible=()=>groq.borderline([...picked].filter(item=>!manual.has(item)))
    if(local&&this.owner.groqKey()&&eligible().length){
      refine=button(tools,'Refine with Groq',async()=>{
        const candidates=eligible()
        if(!candidates.length||!this.hybrid||refine.disabled)return
        const ctrl=this.abort=new AbortController()
        refine.disabled=true
        const timeout=setTimeout(()=>ctrl.abort(),12000)
        status.setText('Sorting '+candidates.length+' sentences. You can continue with your selection.')
        try{
          const keep=await groq.refine(candidates,this.owner.groqKey(),ctrl.signal)
          if(!this.hybrid||this.closed||this.abort!==ctrl||ctrl.signal.aborted)return
          let removed=0
          for(const item of candidates){
            if(!keep.has(item)&&!manual.has(item)&&picked.delete(item)){
              controls.get(item).checked=false
              removed++
            }
          }
          title.setText(picked.size+' selected')
          status.setText(removed?'Groq unchecked '+removed+'. Tick any you want to keep.':'Groq kept your selection.')
          refine.remove()
          refine=null
          refresh()
        }catch(e){
          if(!this.closed&&this.abort===ctrl)status.setText('Selection unchanged. '+(ctrl.signal.aborted?'Groq timed out.':e.message))
        }finally{
          clearTimeout(timeout)
          if(refine)refine.disabled=false
        }
      })
      status=this.body.createDiv('st-caption')
    }
    if(!items.length)list.createDiv({cls:'st-caption',text:'Try selecting plain sentences under 500 characters, outside code or tables.'})
    const summary=this.body.createDiv({cls:'st-caption',attr:{role:'status'}})
    const actions=this.body.createDiv('st-actions')
    button(actions,'Cancel',()=>this.close())
    const go=button(actions,'Continue',()=>{
      if(!picked.size)return
      this.abort?.abort()
      if(picked.size>1)return this.batch([...picked])
      const [item]=picked
      this.raw=this.original=item.text
      this.selectedQuery=item.input.query
      this.range=item
      if(this.snapshot!==null)this.line=item.line
      this.prepare(true)
    },true)
    const refresh=()=>{
      if(refine){
        const size=eligible().length
        refine.hidden=!this.hybrid||!size
        if(!this.hybrid&&refine.disabled){this.abort?.abort();this.abort=null}
        if(!refine.disabled||!this.hybrid)status.setText(refine.hidden?'':'Refine sends '+size+' borderline selections to Groq before search.')
      }
      const count=picked.size
      if(manual.size)title.setText(count+' selected')
      go.setText(count>1?'Check '+count+' facts':'Continue')
      go.disabled=!count
      const requests=[...picked].filter(i=>!i.input.url).length
      const pages=[...picked].reduce((n,i)=>n+(i.input.repo?0:i.input.url?1:3),0)+new Set([...picked].filter(i=>i.input.repo).map(i=>i.input.url)).size
      summary.setText(count>1?'TinyFish · Up to '+requests+' searches and '+pages+' page reads. Usage limits apply.':
          count?'Review the search or source on the next screen.':'No facts selected.')
    }
    refresh()
  }
  async batch(items){
    if(this.owner.busy)return
    this.owner.busy=true
    this.abort=new AbortController()
    const {signal}=this.abort,folder=modelDir(this.owner)
    const compare=(c,bodies)=>comparePages(c,bodies,(claim,quotes)=>analyze(folder,claim,quotes,signal))
    this.top.empty();this.body.empty()
    this.top.createEl('h2',{text:'Checking '+items.length+' facts'})
    const draw=water(this.body,items.length)
    const reuse=sharedReads()
    let done=0
    const activity=text=>{if(!this.closed&&!signal.aborted)draw(done,text,done+' / '+items.length)}
    activity('Finding sources with TinyFish')
    const stop=button(this.body.createDiv('st-actions'),'Stop and review',()=>{
      stop.disabled=true
      this.abort.abort()
      draw(done,'Finishing current checks…',done+' / '+items.length)
    })
    try{
      const answers=await scanClaims(items,async({claim,url,query,context,repo})=>{
        const request=reuse(this.owner.request(this.abort.signal))
        activity(url?'Reading the linked page':'Finding sources with TinyFish')
        const hits=url?[{url}]:ranked(await discover(query||searchQuery(claim,context),request),claim)
        if(signal.aborted)throw Error('Check stopped.')
        activity('Reading live pages')
        return autoCheck(hits,claim,request,compare,stage=>activity(stage==='agent'?'Comparing evidence locally':'Verifying the quote'),signal,
          this.reviewer(()=>activity('Checking TinyFish evidence with Groq')),repo?{repo}:context)
      },signal,(count,total,state)=>{
        draw.record(done,count,state)
        done=count
        activity(done===total?'Preparing your review':'Checking remaining facts')
      })
      if(!this.closed&&!signal.aborted){
        stop.disabled=true
        await this.finishWater(draw,items.length)
      }
      if(!this.closed)this.reviewBatch(answers,items.length)
    }finally{this.owner.busy=false}
  }
  reviewBatch(rows,total){
    this.top.empty();this.body.empty();this.contentEl.scrollTop=0
    const chosen=new Set(),date=day(),lines=this.snapshot?.split('\n')
    const priority=row=>({changed:0,answered:1,unclear:2,supported:3}[row.result?.verdict]??2)
    rows.sort((a,b)=>priority(a)-priority(b))
    const suggestions=new Map()
    for(const row of rows){
      const {item,result}=row
      if(!lines||!result||item.partial||!result.url||result.conflict||result.verdict!=='changed')continue
      const edit=correction(lines,item.line,item,item.text,item.input.claim,result,date)
      if(edit){suggestions.set(row,edit);chosen.add(row)}
    }
    const edits=chosen.size
    const failed=rows.filter(r=>r.error).length
    const unresolved=rows.filter(r=>r.result?.verdict==='unclear'||(r.result?.verdict==='changed'&&!suggestions.has(r))).length
    this.top.createEl('h2',{text:edits?edits+(edits===1?' correction ready':' corrections ready'):'Check results'})
    const status=[(rows.length-failed)+' of '+total+' checked']
    if(failed)status.push(failed+' failed')
    if(unresolved)status.push(unresolved+' to review')
    if(/^\s*>/m.test(this.original))status.push('Blockquotes skipped')
    if(/\b(?:before|after) (?:the )?launch.{0,32}posted:/i.test(this.original))status.push('Post timing unverified')
    if(!lines)status.push('Open editing view and select plain text to apply changes.')
    if(total>rows.length)status.push((total-rows.length)+' stopped')
    this.top.createDiv({cls:'st-caption',text:status.join(' · ')})
    if(!rows.length)this.top.createDiv({cls:'st-caption',text:'Stopped before any checks finished. Your note is unchanged.'})
    const checks=[]
    const list=this.body.createDiv('st-candidates st-results')
    const actions=this.body.createDiv('st-actions')
    const selection=actions.createSpan({cls:'st-selection',attr:{'aria-live':'polite'}})
    button(actions,edits?'Keep original':'Done',()=>this.close())
    const apply=button(actions,'Apply changes',()=>{
      const ed=this.view.editor
      if(!chosen.size||this.view.file!==this.file||this.app.workspace.getActiveViewOfType(MarkdownView)!==this.view||this.view.getMode()!=='source'||ed.getValue()!==this.snapshot){
        this.close();new Notice('The note changed. Check again.');return
      }
      try{
        const after=batchEdits(this.snapshot,[...chosen],date).split('\n')
        const changes=after.flatMap((text,n)=>text===lines[n]?[]:[{from:{line:n,ch:0},to:{line:n,ch:lines[n].length},text}])
        ed.transaction({changes})
        this.close();ed.focus()
      }catch(e){new Notice(e.message)}
    },true)
    const refresh=()=>{
      apply.disabled=!chosen.size
      selection.setText(edits?chosen.size+' of '+edits+' selected':'')
    }
    for(const answer of rows){
      const {item,result,error}=answer
      const edit=suggestions.get(answer)
      const card=list.createDiv('st-result')
      if(edit){
        const row=card.createEl('label')
        const cb=row.createEl('input',{type:'checkbox',attr:{'aria-label':'Use correction: '+edit.proposed}})
        cb.checked=true;checks.push(cb)
        inlineChange(row.createSpan(),item.input.claim,edit.proposed)
        cb.onchange=()=>{
          if(cb.checked)chosen.add(answer);else chosen.delete(answer)
          refresh()
        }
      }else{
        card.createDiv({cls:'st-readonly',text:item.text})
        if(error){card.createDiv({cls:'st-caption',text:error});continue}
        card.createDiv({cls:'st-caption',text:result.answer||states[result.verdict]})
      }
      if(edit&&result.historical)card.createDiv({cls:'st-caption',text:result.answer})
      const meta=card.createDiv('st-meta')
      const link=meta.createEl('a',{text:new URL(result.url).hostname.replace(/^www\./,''),href:result.url,attr:{target:'_blank',rel:'noopener noreferrer'}})
      setIcon(link.createSpan(),'arrow-up-right')
      meta.createSpan({text:result.groq?'TinyFish + Groq':result.warning?'Groq unavailable':'TinyFish + local'})
      if(result.warning)card.createDiv({cls:'st-caption',text:result.warning})
      if(result.quote){
        const details=card.createEl('details')
        details.createEl('summary',{text:'Evidence'})
        if(edit&&result.answer&&!result.historical)details.createDiv({text:result.answer})
        details.createDiv({text:'“'+result.quote+'”'})
        if(result.current){
          details.createEl('a',{text:'Current leadership',href:result.current.url,attr:{target:'_blank',rel:'noopener noreferrer'}})
          details.createDiv({text:result.current.quote})
        }
        details.open=!edit&&result.verdict==='changed'
      }else if(!result.answer)card.createDiv({cls:'st-caption',text:result.conflict?'Sources disagree. No edit proposed.':'No decisive passage. Try another source.'})
    }
    if(edits>1){
      const all=button(actions,'Clear all',()=>{
        const state=chosen.size!==edits
        checks.forEach(cb=>{cb.checked=state;cb.onchange()})
      })
      all.addClass('st-bulk')
      actions.insertBefore(all,selection.nextSibling)
      const sync=()=>all.setText(chosen.size===edits?'Clear all':'Select all')
      list.addEventListener('change',sync)
      all.addEventListener('click',sync)
    }
    refresh()
    if(!edits)apply.remove()
  }

  prepare(focused=false){
    if(!focused&&this.raw===this.original&&(!/https?:\/\//.test(this.raw)||this.raw.includes('\n')||this.raw.length>500)){
      const choices=passageChoices(this.raw,this.range?.base??this.line??0,this.range?.start??0)
      const simple=choices.length===1&&choices[0].likely&&choices[0].text===this.raw.trim()
      if(!simple&&(choices.length||this.raw.includes('\n')||this.raw.length>500))return this.pickFacts(choices)
    }
    try{this.input=parse(this.raw)}
    catch(e){return this.edit(e.message)}
    if(protectedReport(this.input.claim))return this.edit('Kept local. General security guidance cannot verify a particular incident. Check the incident report and leave out credentials.')
    this.direct=this.input.url
    this.query=this.selectedQuery||searchQuery(this.input.claim)
    this.selectedQuery=null
    this.results=[]
    if(!focused&&this.owner.quick&&!this.direct&&checkable(this.input.claim)&&!groq.sensitive(this.input.claim)&&this.owner.connected()&&modelDir(this.owner)&&this.raw===this.original&&!/[@:\/\\]|\d{7,}|\[|\]/.test(this.raw))return this.search()
    this.preview()
  }
  edit(message){
    this.top.empty();this.body.empty()
    this.top.createEl('h2',{text:'Pick one fact'})
    this.top.createDiv({cls:'st-caption',text:message||'Edit the claim here. Your note stays as it is.'})
    const field=this.body.createEl('textarea',{cls:'st-edit',attr:{'aria-label':'Claim to check'}})
    field.value=this.raw
    const row=this.body.createDiv('st-actions')
    button(row,'Cancel',()=>this.close())
    button(row,'Continue',()=>{this.raw=field.value;this.prepare()},true)
    field.focus()
  }
  heading(title){
    this.top.empty();this.body.empty()
    this.top.createEl('h2',{text:title})
    this.top.createDiv({text:this.input.claim,cls:'st-claim'})
    if(this.input.url){
      const source=this.top.createEl('a',{cls:'st-link',href:this.input.url,text:this.input.url})
      source.setAttr('target','_blank');source.setAttr('rel','noopener noreferrer')
    }
    this.contentEl.scrollTop=0
  }
  preview(){
    this.input.url=this.direct
    this.heading('Still True?')
    const box=this.body
    if(!this.owner.connected()){
      connection(box,this.owner,()=>{if(!this.closed)this.preview()});return
    }
    if(!modelDir(this.owner)&&!this.owner.key()){
      box.createEl('p',{text:'Reinstall the full plugin folder to enable local comparison.'});return
    }
    if(this.input.url)return this.confirm()
    box.createDiv({cls:'st-caption',text:'TinySearch receives these words. Remove private details. TinyFetch can read up to three pages. Usage limits apply.'})
    const field=box.createEl('input',{cls:'st-input st-query',attr:{type:'text','aria-label':'Search terms',maxlength:'550'}})
    field.value=this.query
    const folder=modelDir(this.owner)
    let skip
    if(folder){
      this.mode(box)
      const opt=box.createEl('label',{cls:'st-quick'})
      skip=opt.createEl('input',{type:'checkbox'})
      opt.createSpan({text:'Skip search previews this session'})
    }
    const row=box.createDiv('st-actions')
    button(row,'Cancel',()=>this.close())
    button(row,'Edit claim',()=>this.edit())
    const go=button(row,folder?'Check automatically':'Find source',()=>{this.query=field.value.trim();if(skip?.checked)this.owner.quick=true;this.search()},true)
    field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();go.click()}}
    go.focus()
  }
  async search(){
    if(this.owner.busy)return
    this.owner.busy=true
    this.abort=new AbortController()
    const box=this.body
    this.heading('Checking your note')
    this.steps=['Finding sources with TinyFish','Reading live pages','Comparing evidence locally','Verifying the quote']
    this.draw=water(box,this.steps.length)
    this.stage(0)
    const sources=box.createDiv('st-caption')
    button(box.createDiv('st-actions'),'Stop',()=>this.close())
    try{
      const request=this.owner.request(this.abort.signal)
      this.results=ranked(await discover(this.query,request),this.input.claim)
      if(this.closed)return
      const folder=modelDir(this.owner)
      if(!folder){
        this.input.url=this.results[0].url
        this.heading('Check this source?')
        this.confirm();return
      }
      this.stage(1)
      sources.setText([...new Set(this.results.slice(0,3).map(item=>new URL(item.url).hostname))].join('  ·  '))
      const compare=(claim,bodies)=>comparePages(claim,bodies,(c,passages)=>analyze(folder,c,passages,this.abort.signal))
      const result=await autoCheck(this.results,this.input.claim,request,compare,s=>this.stage(s==='agent'?2:3),this.abort.signal,this.reviewer(()=>this.stage(3,'Reviewing TinyFish evidence with Groq')))
      if(this.closed)return
      this.input.url=result.url
      await this.finishWater(this.draw,this.steps.length)
      if(!this.closed)this.present(result)
    }catch(e){
      if(this.closed)return
      box.empty();box.createEl('p',{text:e.message})
      button(box,'Back',()=>this.results.length?this.choose():this.preview())
    }finally{this.owner.busy=false}
  }
  choose(){
    this.input.url=null
    this.heading('Choose a source')
    const box=this.body
    box.createDiv({cls:'st-caption',text:modelDir(this.owner)?'Pick a page to read with TinyFetch and compare locally.':'Pick a page to preview the TinyAgent check.'})
    const list=box.createDiv('st-options')
    for(const item of this.results){
      const link=button(list,'',()=>{
        this.input.url=item.url
        const folder=modelDir(this.owner)
        this.heading('Still True?')
        if(folder)this.run(folder)
        else this.confirm()
      })
      link.setAttribute('aria-label',item.title+' · '+item.url);link.title=item.url
      link.createSpan({cls:'st-host',text:item.url.replace(/^https:\/\//,'')})
      link.createSpan({cls:'st-title',text:item.title})
      setIcon(link.createSpan('st-arrow'),'arrow-up-right')
    }
    const row=box.createDiv('st-actions')
    button(row,'Cancel',()=>this.close())
    button(row,'Edit search',()=>this.preview())
  }
  confirm(){
    const box=this.body,folder=modelDir(this.owner)
    if(folder)this.mode(box)
    box.createDiv({cls:'st-caption',text:this.input.repo?'TinyFetch reads this public GitHub field. No GitHub account required.':folder?'TinyFetch reads the link.'+(this.owner.key()?' TinyAgent sends the claim and URL and uses agent credits.':''):'TinyFetch reads the link. TinyAgent receives the claim and URL. Charges may apply.'})
    const row=box.createDiv('st-actions')
    button(row,this.direct?'Cancel':'Back',()=>this.direct?this.close():this.choose())
    if(folder&&this.owner.key()&&!this.input.repo)button(row,'Use TinyAgent',()=>this.run())
    const go=button(row,folder?'Check source':'Use TinyAgent',()=>this.run(folder),true)
    go.focus()
  }
  async finishWater(draw,total){
    draw(total,'Review ready',total+' / '+total)
    const view=this.contentEl.ownerDocument.defaultView
    if(!view.matchMedia('(prefers-reduced-motion: reduce)').matches)
      await new Promise(resolve=>view.setTimeout(resolve,380))
  }
  stage(index,caption){
    if(!this.closed)this.draw(index,caption||this.steps[index],'Step '+(index+1)+' of '+this.steps.length)
  }
  async run(folder){
    if(this.owner.busy)return new Notice('A check is already running.')
    this.owner.busy=true
    const box=this.body;box.empty()
    this.steps=['Reading the linked page',folder?'Comparing evidence locally':'Checking with TinyAgent','Verifying the quote']
    this.draw=water(box,this.steps.length)
    this.stage(0)
    const elapsed=box.createDiv('st-caption'),start=Date.now()
    const tick=()=>elapsed.setText('Checking '+new URL(this.input.url).hostname+'   ·   '+Math.floor((Date.now()-start)/1000)+'s')
    tick();this.timer=setInterval(tick,1000)
    button(box.createDiv('st-actions'),'Stop',()=>this.close())
    try{
      this.abort=new AbortController()
      const request=this.owner.request(this.abort.signal)
      const local=folder?(claim,body)=>localDecision(claim,body,(c,quotes)=>analyze(folder,c,quotes,this.abort.signal)):null
      const result=await check(this.input,request,
        s=>this.stage(s==='agent'?1:2),this.abort.signal,undefined,local,this.reviewer(()=>this.stage(2,'Reviewing TinyFish evidence with Groq')))
      if(!this.closed)await this.finishWater(this.draw,this.steps.length)
      if(!this.closed)this.present(result)
    }catch(e){
      if(this.closed)return
      box.empty();box.createEl('p',{text:e.message})
      button(box,'Back',()=>this.results.length?this.choose():this.preview())
    }finally{clearInterval(this.timer);this.owner.busy=false}
  }
  present(result){
    const date=day(),claim=this.input.claim
    result.url=result.url||this.input.url
    const lines=this.snapshot?.split('\n')
    const update=this.raw===this.original&&lines&&!this.range?.partial?correction(lines,this.line,this.range,this.original,claim,result,date):null
    this.heading(update?'Update this line?':'Still True?')
    if(update)showChange(this.top.querySelector('.st-claim'),claim,update.proposed,'st-strike')
    const box=this.body,card=box.createDiv('st-evidence st-'+result.verdict)
    const tag=card.createDiv('st-state')
    setIcon(tag.createSpan(),{changed:'alert-triangle',supported:'check-circle',answered:'check-circle',unclear:'help-circle'}[result.verdict])
    tag.createSpan({text:states[result.verdict]})
    if(result.answer)card.createDiv({cls:'st-proposed',text:result.answer})
    if(!update&&result.verdict==='changed')card.createDiv({cls:'st-caption',text:'Review the quote. A precise edit would need more evidence.'})
    if(result.quote)reveal(card,claim,result.quote)
    else if(!result.answer)card.createDiv({cls:'st-quote',text:result.conflict?'The evidence conflicts. Check the sources before changing your note.':result.platforms?'I couldn’t verify which platforms this product supports. Try another source or check one platform at a time.':'No decisive passage found. Try another page or review the source yourself.'})
    card.createDiv({cls:'st-caption',text:(result.read?result.read+(result.read===1?' page read':' pages read')+'   ·   ':'')+(result.groq?'TinyFish + Groq':result.local?'TinyFish + local':'TinyAgent')+'   ·   '+date})
    if(result.warning)card.createDiv({cls:'st-caption',text:result.warning})
    if(result.id)card.title='TinyFish run '+result.id
    if(update){
      const details=box.createDiv('st-proposed')
      details.createDiv({cls:'st-caption',text:'Replace with'})
      showChange(details.createDiv(),update.proposed,claim,'st-fixed')
    }
    if(this.results.length){
      const other=button(box,'Review sources',()=>this.choose())
      other.addClass('st-more')
    }
    const buttons=box.createDiv('st-actions')
    button(buttons,update?'Keep original':'Dismiss',()=>this.close())
    if(this.line===null){
      button(buttons,'Copy evidence',async()=>{
        try{await navigator.clipboard.writeText(block(result,result.url,date));this.close();new Notice('Evidence copied.')}
        catch{new Notice('Clipboard unavailable. Select the quote to copy it.')}
      },true);return
    }
    const save=edit=>{
      const ed=this.view.editor
      if(this.view.file!==this.file||this.app.workspace.getActiveViewOfType(MarkdownView)!==this.view||this.view.getMode()!=='source'||ed.getValue()!==this.snapshot){
        this.close();new Notice('The note changed. Run the check again to save it safely.');return
      }
      const n=this.line
      ed.replaceRange(edit.text,{line:n,ch:0},{line:edit.end,ch:lines[edit.end].length})
      ed.setCursor({line:n,ch:0});this.close();ed.focus()
    }
    button(buttons,'Save evidence',()=>save(replacement(lines,this.line,block(result,result.url,date))),!update)
    if(update)button(buttons,'Apply change',()=>save(update),true)
  }
  onClose(){this.closed=true;this.abort?.abort();clearInterval(this.timer);this.contentEl.empty();this.owner.dialog=null}
}
module.exports=class StillTrue extends Plugin{
  groqKey(){return this.app.secretStorage?.getSecret(groq.secret)||process.env.GROQ_API_KEY||''}
  key(){return this.app.secretStorage?.getSecret(secret)||''}
  connected(){return !!(this.key()||stored(this.app.secretStorage)?.access)}
  request(signal){
    const key=this.key()
    return key?(url,payload)=>post(key,url,payload):account(this.app.secretStorage,signal)
  }
  onload(){
    this.addSettingTab(new Preferences(this))
    const active=()=>this.app.workspace.getActiveViewOfType(MarkdownView)
    const hide=()=>{this.bubble?.remove();this.bubble=null}
    const selection=view=>{
      if(!view?.file)return
      if(view.getMode()==='preview'){
        const sel=view.containerEl.ownerDocument.getSelection()
        if(sel?.rangeCount&&view.contentEl.contains(sel.anchorNode)&&view.contentEl.contains(sel.focusNode)&&sel.toString().trim())return {raw:sel.toString(),line:null,selected:true}
        return
      }
      const ed=view.editor
      if(!ed)return
      const raw=ed.getSelection()
      const from=ed.getCursor('from'),end=ed.getCursor('to')
      const line=raw&&end.ch===0&&end.line>from.line?end.line-1:end.line
      const lines=ed.getValue().split('\n')
      return editorSelection(lines,from,line,raw)
    }
    const launch=(view=active(),pick=selection(view))=>{
      hide()
      try{
        if(this.busy||this.dialog)return new Notice('Finish or close the current check first.')
        if(!pick?.raw?.trim())return new Notice('Select text or place the cursor on a claim.')
        this.dialog=new CheckWindow(this,view,pick.raw,pick.line,pick.range);this.dialog.open()
      }catch(e){this.dialog=null;new Notice(e.message)}
    }
    const show=()=>{
      hide()
      const view=active()
      if(this.dialog||this.busy||!view||document.querySelector('.modal-container,.menu'))return
      const sel=document.getSelection()
      if(!sel?.rangeCount||sel.isCollapsed||!view.contentEl.contains(sel.focusNode)||!view.contentEl.contains(sel.anchorNode))return
      const pick=selection(view)
      if(!pick?.selected)return
      const rects=Array.from(sel.getRangeAt(0).getClientRects()).filter(r=>r.width&&r.height)
      if(!rects.length)return
      const r=rects.at(-1)
      const b=this.bubble=button(document.body,'',()=>{if(active()===view&&selection(view)?.raw===pick.raw)launch(view);else hide()})
      b.className='st-float';b.setAttribute('aria-label','Fact check with TinyFish');b.title='Fact check with TinyFish'
      swimmer(b)
      b.onmousedown=e=>e.preventDefault()
      const host=sel.focusNode.parentElement?.closest('.cm-line,p,li')
      const para=host?.getBoundingClientRect()
      const rightText=pick.line!==null&&view.editor.getLine(pick.line).slice(pick.range?.end).trim()
      const useMargin=para&&para.left>108&&rightText&&Math.abs(r.left-para.left)<20
      const left=useMargin?para.left-55:r.right+9
      b.style.left=Math.max(6,Math.min(innerWidth-54,left))+'px'
      b.style.top=Math.max(6,Math.min(innerHeight-47,left+52>innerWidth?r.bottom+5:r.top+r.height/2-21))+'px'
    }
    const later=()=>{clearTimeout(this.delay);this.delay=setTimeout(show,90)}
    this.registerDomEvent(document,'mouseup',e=>{if(e.button===0&&!this.bubble?.contains(e.target))later()})
    this.registerDomEvent(document,'keyup',e=>{if(e.key==='Escape')hide();else if(e.shiftKey||e.key==='Shift'||e.ctrlKey||e.metaKey)later()})
    this.registerDomEvent(document,'mousedown',e=>{if(!this.bubble?.contains(e.target))hide()})
    this.registerDomEvent(document,'keydown',e=>{if(e.key!=='Tab'&&!this.bubble?.contains(e.target))hide()})
    this.registerDomEvent(document,'scroll',hide,true)
    this.registerEvent(this.app.workspace.on('active-leaf-change',hide))
    this.register(()=>{clearTimeout(this.delay);hide()})
    this.addCommand({id:'check',name:'Fact check',hotkeys:[{modifiers:['Mod','Alt'],key:'f'}],callback:()=>launch()})
    this.addRibbonIcon('file-search','Still True? Fact check',()=>launch())
    this.registerEvent(this.app.workspace.on('editor-menu',(menu,editor,view)=>{
      const v=active()||view,pick=selection(v)
      menu.addItem(item=>item.setTitle('Fact check').setIcon('file-search').onClick(()=>launch(v,pick)))
    }))
  }
  onunload(){this.login?.abort();this.dialog?.close()}
}
