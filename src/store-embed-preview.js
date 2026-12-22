// Both dashboards mount the same controls. Resize the existing browsing
// context so changing a slider keeps the current wall and product open.
export function storeEmbedPreview(root,{origin,load,change,save}){
 const controls={menu:'Menu',help:'Help',fitting:'Fitting room',fullscreen:'Fullscreen',brand:'Store logo',catalog:'Catalog',bag:'Bag icon',title:'Wall title',arrows:'Wall arrows',labels:'Wall labels'}
 const defaults={height:680,radius:0,border:0,color:'#dce3f0',shadow:false,hidden:[]}
 const names={desktop:'Desktop',tablet:'Tablet',mobile:'Mobile'}
 const ranges={desktop:'Above 1024 px',tablet:'761–1024 px',mobile:'Up to 760 px and short landscape screens'}
 // Keep both tablet orientations inside the host's 761–1024px tablet range.
 const screens={tablet:[820,1024],mobile:[390,844]}
 const orientations={tablet:'portrait',mobile:'portrait'}
 const slider=(name,title,min,max,step,value)=>`
  <label for="embed-${name}">${title}<output for="embed-${name}"></output>
   <input type="range" id="embed-${name}" min="${min}" max="${max}" step="${step}" value="${value}">
  </label>`
 root.innerHTML=`<div class="ep-bar">
   <strong>Live preview</strong>
   <div role="group" aria-label="Preview device">
    <button type="button" aria-pressed="true" data-device="desktop"><svg viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4M8 21h8"/></svg>Desktop</button>
    <button type="button" aria-pressed="false" data-device="tablet"><svg viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M11 18h2"/></svg>Tablet</button>
    <button type="button" aria-pressed="false" data-device="mobile"><svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>Mobile</button>
   </div>
   <button type="button" class="ep-refresh" aria-label="Refresh store preview" title="Refresh store preview"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/></svg></button>
  </div>
  <div class="ep-bar ep-sources">
   <span class="ep-note"></span>
   ${Object.keys(names).map(source=>`<button type="button" class="ep-copy" data-source="${source}" disabled>
    <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/></svg>
    <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 4 4 9l5 5M4 9h10a6 6 0 0 1 0 12h-4"/></svg>
    <span>Copy from ${source}</span>
   </button>`).join('')}
  </div>
  <div class="ep-fields">${slider('height','<span class="ep-height-label">Desktop height</span>',480,1200,20,680)}${slider('radius','Corner radius',0,64,2,0)}</div>
  <details class="ep-options"><summary>Desktop controls &amp; styling</summary>
   <div class="ep-choices">${Object.entries(controls).map(([key,label])=>`<label><input type="checkbox" role="switch" data-control="${key}" checked>${label}</label>`).join('')}</div>
   <div class="ep-fields">${slider('border','Border width',0,8,1,0)}
    <div class="ep-style"><label><input type="color" id="embed-color" value="#dce3f0">Border color</label>
    <label><input type="checkbox" role="switch" id="embed-shadow">Shadow</label></div>
   </div>
  </details>
  <div class="ep-save">
   <button type="button" class="ep-apply" disabled>Apply to all embeds</button>
   <button type="button" class="ep-reset-device" disabled>Reset desktop</button>
   <button type="button" class="ep-reset" disabled>Reset all devices</button>
   <span role="status"></span>
  </div>
  <div class="ep-bar ep-view" hidden>
   <div role="group" aria-label="Preview orientation">
    <button type="button" data-orientation="portrait" aria-pressed="true"><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M10 18h4"/></svg>Portrait</button>
    <button type="button" data-orientation="landscape" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M18 10v4"/></svg>Landscape</button>
   </div>
   <span class="ep-screen" aria-live="polite"></span>
  </div>
  <div class="ep-surface"><div class="ep-canvas"></div><div class="ep-state" role="status"></div></div>
  <div class="ep-caption"><span>Private preview · No live cart changes or AI charges</span><span class="ep-dimensions"></span></div>`
 const find=s=>root.querySelector(s)
 const height=find('#embed-height'),radius=find('#embed-radius'),devices=root.querySelectorAll('[data-device]')
 const border=find('#embed-border'),color=find('#embed-color'),shadow=find('#embed-shadow')
 const toggles=[...root.querySelectorAll('[data-control]')],apply=find('.ep-apply'),feedback=find('.ep-save span')
 const copies=root.querySelectorAll('.ep-copy'),reset=find('.ep-reset-device'),resetAll=find('.ep-reset')
 const view=find('.ep-view'),rotationButtons=view.querySelectorAll('[data-orientation]')
 let undoByDevice={}
 let saved,shop,saving=false,dirty=false
 let profiles,device='desktop'
 const canvas=find('.ep-canvas'),status=find('.ep-state'),refresh=find('.ep-refresh')
 let frame,key,controller,timeout,available=false
 function resize(){
  const orientation=orientations[device]
  view.hidden=!orientation
  const [short,long]=screens[device]??[Math.max(1100,canvas.clientWidth),Infinity]
  const [width,screenHeight]=orientation==='landscape'?[long,short]:[short,long]
  for(const button of rotationButtons)button.setAttribute('aria-pressed',String(button.dataset.orientation===orientation))
  const screen=orientation?'Screen '+width+' × '+screenHeight+' px':''
  if(find('.ep-screen').textContent!==screen)find('.ep-screen').textContent=screen
  if(!frame||!canvas.clientWidth)return
  // The public iframe caps its height at max(480px, 92svh).
  const h=Math.min(+height.value,Math.max(480,Math.round(screenHeight*.92)))
  const scale=Math.min(1,canvas.clientWidth/width)
  canvas.style.height=Math.ceil(h*scale)+'px'
  frame.style.width=width+'px'
  frame.style.height=h+'px'
  frame.style.borderRadius=radius.value+'px'
  frame.style.border=border.value+'px solid '+color.value
  frame.style.boxShadow=shadow.checked?'0 10px 32px #15274424':'none'
  frame.style.transform='translateX(-50%) scale('+scale+')'
  find('.ep-dimensions').textContent='Store '+width+' × '+h+' px'+(scale<1?' · '+Math.round(scale*100)+'%':'')
 }
 function layout(profile){
  return {height:Number(profile.height),radius:Number(profile.radius),border:Number(profile.border),
   color:profile.color.toLowerCase(),shadow:!!Number(profile.shadow),
   hidden:toggles.map(t=>t.dataset.control).filter(key=>profile.hidden.includes(key))}
 }
 function normalize(design){
  const next={...defaults,...design}
  // Older mobile layouts only specify height and visibility.
  return {...layout(next),mobile:layout({...next,...next.mobile}),tablet:layout({...next,...next.tablet})}
 }
 function displayLayout(profile=profiles[device]){
  find('.ep-note').textContent=ranges[device]
  find('.ep-height-label').textContent=names[device]+' height'
  find('.ep-options summary').textContent=names[device]+' controls & styling'
  height.value=profile.height
  radius.value=profile.radius
  border.value=profile.border
  color.value=profile.color
  shadow.checked=profile.shadow
  for(const t of toggles)t.checked=!profile.hidden.includes(t.dataset.control)
 }
 function values(){
  const current={height:+height.value,radius:+radius.value,border:+border.value,color:color.value,
   shadow:shadow.checked,hidden:toggles.filter(t=>!t.checked).map(t=>t.dataset.control)}
  profiles[device]=current
  return {...profiles.desktop,mobile:profiles.mobile,tablet:profiles.tablet}
 }
 function notify(){
  frame?.contentWindow?.postMessage({type:'etalva:preview-controls',hidden:profiles[device].hidden},origin)
 }
 function settings(){
  for(const input of [height,radius,border])input.previousElementSibling.textContent=input.value+' px'
  const next=values()
  dirty=JSON.stringify(next)!==saved
  apply.disabled=saving||!dirty
  const action=undoByDevice[device]?.action
  const current=JSON.stringify(profiles[device]),base=JSON.stringify(defaults)
  for(const copy of copies){
   const source=copy.dataset.source
   copy.hidden=source===device
   copy.classList.toggle('ep-undo',action===source)
   copy.querySelector('span').textContent=action===source?'Undo copy':'Copy from '+source
   copy.disabled=saving||(action!==source&&current===JSON.stringify(profiles[source]))
  }
  reset.textContent=action==='reset'?'Undo reset':'Reset '+device
  reset.disabled=saving||(action!=='reset'&&current===base)
  resetAll.disabled=saving||Object.values(profiles).every(profile=>JSON.stringify(profile)===base)
  if(saving)feedback.textContent='Saving…'
  else if(action==='reset')feedback.textContent=names[device]+' defaults restored in preview.'
  else if(action)feedback.textContent='Copied from '+action+'. You can edit this layout independently.'
  else feedback.textContent=dirty?'Preview only · Apply saves all three layouts.':''
  change(next)
  notify()
  resize()
 }
 function populate({mobile,tablet,...desktop}){
  undoByDevice={}
  profiles={desktop,tablet,mobile}
  displayLayout()
 }
 function replaceLayout(action,profile){
  const previous=undoByDevice[device]
  if(previous?.action===action){
   delete undoByDevice[device]
   displayLayout(previous.profile)
  }else{
   undoByDevice[device]={action,profile:profiles[device]}
   displayLayout(profile)
  }
  settings()
 }
 for(const copy of copies)copy.onclick=()=>replaceLayout(copy.dataset.source,profiles[copy.dataset.source])
 reset.onclick=()=>replaceLayout('reset',defaults)
 root.oninput=()=>{
  delete undoByDevice[device]
  settings()
 }
 resetAll.onclick=()=>{populate(normalize(defaults));settings()}
 apply.onclick=async()=>{
  if(saving)return
  const snapshot=values()
  saving=true
  settings()
  let ok=false
  try{ok=await save(snapshot)}catch{}
  saving=false
  if(ok){
   saved=JSON.stringify(snapshot)
   undoByDevice={}
  }
  settings()
  if(!ok)feedback.textContent='Could not save. Try again.'
  else if(!dirty)feedback.textContent='Saved for this shop. Refresh your website to see changes.'
 }
 for(const button of devices)button.onclick=()=>{
  device=button.dataset.device
  for(const item of devices)item.setAttribute('aria-pressed',String(item===button))
  displayLayout()
  settings()
 }
 // Rotation only changes the preview. Keep drafts, undo history and the live iframe intact.
 for(const button of rotationButtons)button.onclick=()=>{
  orientations[device]=button.dataset.orientation
  resize()
 }
 const observer=new ResizeObserver(resize)
 observer.observe(canvas.parentElement)
 function clear(){
  controller?.abort()
  clearTimeout(timeout)
  frame?.remove()
  frame=null
  find('.ep-dimensions').textContent=''
  canvas.style.height='0'
 }
 function state(message){
  status.textContent=message
  status.hidden=!message
  canvas.style.visibility=message?'hidden':'visible'
 }
 function receive(event){
  if(!frame||event.source!==frame.contentWindow||event.origin!==origin||event.data?.type!=='etalva:room-ready')return
  clearTimeout(timeout)
  state('')
  notify()
  resize()
 }
 window.addEventListener('message',receive)
 function fail(){
  clear()
  state('Preview unavailable. Refresh the preview to try again.')
 }
 async function render(){
  clear()
  refresh.disabled=!available
  if(!available)return state('Show a synced product in a visible category to preview your store.')
  state('Loading your 3D store…')
  const current=controller=new AbortController()
  timeout=setTimeout(fail,25000)
  try{
   const content=await load(current)
   if(current.signal.aborted)return
   if(!content){
    clearTimeout(timeout)
    return state('Show a synced product in a visible category to preview your store.')
   }
   frame=document.createElement('iframe')
   frame.title='Embedded 3D store preview'
   frame.setAttribute('sandbox','allow-scripts allow-same-origin')
   frame.referrerPolicy='no-referrer'
   frame.allow='fullscreen'
   if(content.srcdoc)frame.srcdoc=content.srcdoc
   else frame.src=content.src
   resize()
   canvas.append(frame)
  }catch{if(!current.signal.aborted)fail()}
 }
 refresh.onclick=render
 populate(normalize(defaults))
 saved=JSON.stringify(values())
 settings()
 return {
  update(data){
   const design=normalize(data.widget?.storeDesign)
   if(shop!==data.shop||(!dirty&&!saving&&saved!==JSON.stringify(design))){
    shop=data.shop
    populate(design)
    saved=JSON.stringify(values())
    settings()
   }
   const visible=data.products.some(p=>p.visible)
   const next=[data.shop,data.previewVersion,data.orderVersion,visible,data.products.filter(p=>p.hasModel).length].join('|')
   if(next===key)return
   key=next
   available=visible
   render()
  },
  close(){key=null;clear()},
  destroy(){clear();root.oninput=null;observer.disconnect();window.removeEventListener('message',receive);root.replaceChildren()}
 }
}
