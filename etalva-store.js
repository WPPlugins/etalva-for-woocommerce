// Shared by the theme block, Custom Liquid and the WordPress shortcode.
// Only this first-party script handles the shopper's existing cart session.
;(()=>{
 if(customElements.get('etalva-store'))return
 function local(url){
  const target=new URL(url,location.origin)
  if(target.origin!==location.origin)throw Error()
  return target.href
 }
 async function request(url,options={}){
  const response=await fetch(local(url),{credentials:'same-origin',cache:'no-store',...options,signal:AbortSignal.timeout(15000)})
  const result=await response.json()
  if(!response.ok||result.error||Number(result.status)>=400)throw Error()
  if(response.headers.has('X-Etalva-Cart-Count'))result.etalvaCount=Number(response.headers.get('X-Etalva-Cart-Count'))
  return result
 }
 function refreshWoo(result){
  // Some themes omit Woo's fragment handler or only install the Blocks
  // listener. Use the HTML returned by this same-origin add, never re-add.
  const body=window.jQuery?.(document.body)
  let rendered=false,bridged=false
  const classic=()=>{rendered=true},blocks=()=>{bridged=true}
  body?.one('wc_fragments_loaded',classic)
  document.body.addEventListener('wc-blocks_added_to_cart',blocks)
  try{body?.trigger('added_to_cart',[result.fragments,result.cart_hash])}catch{}
  finally{
   body?.off('wc_fragments_loaded',classic)
   document.body.removeEventListener('wc-blocks_added_to_cart',blocks)
  }
  if(!rendered){
   for(const [selector,html] of Object.entries(result.fragments)){
    try{
     const replacement=new DOMParser().parseFromString(html,'text/html').body.firstElementChild
     if(!replacement?.matches(selector))continue
     for(const node of document.querySelectorAll(selector))node.replaceWith(replacement.cloneNode(true))
    }catch{}
   }
   body?.trigger('wc_fragments_loaded')
  }
  if(!bridged)document.body.dispatchEvent(new CustomEvent('wc-blocks_added_to_cart',{bubbles:true}))
 }
 function updateTheme(woo,result){
  if(woo){
   refreshWoo(result)
  }else{
   for(const [key,selector] of [['cart-icon-bubble','#cart-icon-bubble'],['cart-drawer','#CartDrawer']]){
    const html=result.sections?.[key],current=document.querySelector(selector)
    if(!html||!current)continue
    const doc=new DOMParser().parseFromString(html,'text/html')
    const part=doc.querySelector(selector)||(key==='cart-icon-bubble'&&doc.querySelector('.shopify-section'))
    if(part){
     current.replaceChildren(...part.childNodes)
     current.closest('cart-drawer')?.classList.remove('is-empty')
    }
   }
   document.dispatchEvent(new CustomEvent('cart:refresh',{bubbles:true}))
  }
 }
 customElements.define('etalva-store',class extends HTMLElement{
  disconnectedCallback(){this.cleanup?.()}
  connectedCallback(){
   this.cleanup?.()
   const {platform,origin,shop,height,cartUrl,addUrl,countUrl}=this.dataset
   const woo=platform==='woo'
   if(!origin||!(woo?/^woo-\d+-\d+-[a-f0-9]{24}$/:/^[a-z0-9-]+\.myshopify\.com$/).test(shop))return
   const url=new URL((woo?'/woocommerce':'/shopify')+'/store/'+shop,origin)
   if(url.protocol!=='https:'&&url.hostname!=='127.0.0.1'&&url.hostname!=='localhost')return
   url.searchParams.set('parent',location.origin)
   const cart=woo?cartUrl:(window.Shopify?.routes?.root||'/')+'cart'
   const frame=document.createElement('iframe'),status=document.createElement('div')
   this.style.display='block'
   this.style.position='relative'
   frame.title='3D store'
   frame.allow='fullscreen; camera'
   frame.referrerPolicy='no-referrer'
   frame.src=url.href
   frame.style.cssText='display:block;border:0;width:100%;visibility:hidden;max-height:max(480px,92svh)'
   frame.style.boxSizing='border-box'
   status.setAttribute('role','status')
   status.textContent='Loading 3D store…'
   status.style.cssText='position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:16px'
   const timer=setTimeout(()=>{
    status.textContent='The 3D store is unavailable. Please try again later.'
    frame.style.height='96px'
   },15000)
   const reply=data=>frame.contentWindow?.postMessage({channel:'etalva-cart',shop,...data},url.origin)
   let sequence=0,busy=false,ready=false,refresh,openAfterAdd=false,design
   // Use the host viewport. A change to frame height can change the frame's own orientation.
   const mobile=window.matchMedia('(max-width:760px), (max-height:520px) and (max-width:1024px)')
   const tablet=window.matchMedia('(max-width:1024px)')
   const resize=()=>{
    const device=mobile.matches?'mobile':tablet.matches?'tablet':'desktop'
    const desktop=design??{height,radius:this.dataset.radius,mobile:{
     height:this.dataset.mobileHeight||height,radius:this.dataset.mobileRadius||this.dataset.radius
    },tablet:{
     height:this.dataset.tabletHeight||height,radius:this.dataset.tabletRadius||this.dataset.radius
    }}
    const profile={...desktop,...desktop[device]}
    const color=/^#[0-9a-f]{6}$/i.test(profile.color)?profile.color:'#dce3f0'
    frame.style.height=Math.min(1200,Math.max(480,Number(profile.height)||680))+'px'
    frame.style.borderRadius=this.style.borderRadius=Math.min(64,Math.max(0,Number(profile.radius)||0))+'px'
    frame.style.border=Math.min(8,Math.max(0,Number(profile.border)||0))+'px solid '+color
    frame.style.boxShadow=Number(profile.shadow)?'0 10px 32px #15274424':'none'
    if(ready)reply({action:'device',device,mobile:mobile.matches})
   }
   resize()
   const count=async()=>{
    if(!ready||busy)return
    const id=++sequence
    try{
     const data=await request(woo?countUrl:cart+'.js')
     if(sequence===id)reply({action:'count',count:woo?data.items_count:data.item_count})
    }catch{} // A missing count must never cause a second add.
   }
   const receive=async event=>{
    if(event.source!==frame.contentWindow||event.origin!==url.origin)return
    const data=event.data
    if(data?.channel!=='etalva-cart'||data.shop!==shop)return
    if(data.action==='ready'){
     clearTimeout(timer)
     status.remove()
     frame.style.visibility='visible'
     design=data.design
     ready=true
     reply({action:'ready',url:local(cart)})
     resize()
     mobile.addEventListener('change',resize)
     tablet.addEventListener('change',resize)
     count()
    }
    if(!ready)return
    if(data.action==='open'){
     reply({action:'opening',request:data.request,url:local(cart)})
     if(busy)openAfterAdd=true
     else location.assign(local(cart))
     return
    }
    if(data.action!=='add'||busy||!Number.isSafeInteger(data.request)||!/^[1-9]\d{0,19}$/.test(data.id))return
    busy=true
    ++sequence
    let confirmedCount
    try{
     const result=woo
      ?await request(addUrl,{method:'POST',headers:{'X-Etalva-Embed':'1'},body:new URLSearchParams({product_id:data.id,quantity:'1'})})
      :await request(cart+'/add.js',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({items:[{id:data.id,quantity:1}],sections:['cart-icon-bubble','cart-drawer'],sections_url:location.pathname})})
     if(woo?!result.fragments:!result.items?.length)throw Error()
     if(woo&&Number.isSafeInteger(result.etalvaCount))confirmedCount=result.etalvaCount
     try{updateTheme(woo,result)}catch{}
     reply({action:'result',request:data.request,ok:true})
     if(openAfterAdd)location.assign(local(cart))
    }catch(error){
     const uncertain=error instanceof TypeError||['TimeoutError','AbortError'].includes(error.name)
     reply({action:'result',request:data.request,ok:false,uncertain})
     if(openAfterAdd)location.assign(local(cart))
    }finally{
     busy=false
     openAfterAdd=false
     document.dispatchEvent(new CustomEvent('etalva:cart-updated',{detail:{count:confirmedCount}}))
    }
   }
   const schedule=event=>{
    clearTimeout(refresh)
    if(event.type==='etalva:cart-updated'&&Number.isSafeInteger(event.detail?.count)){
     ++sequence
     reply({action:'count',count:event.detail.count})
     return
    }
    refresh=setTimeout(count,80)
   }
   const events=['etalva:cart-updated','cart:updated','cart:change','wc-blocks_added_to_cart','wc-blocks_removed_from_cart']
   for(const name of events)document.addEventListener(name,schedule)
   const legacy=woo&&window.jQuery?window.jQuery(document.body):null
   legacy?.on('added_to_cart removed_from_cart updated_cart_totals',schedule)
   window.addEventListener('message',receive)
   window.addEventListener('pageshow',count)
   this.cleanup=()=>{
    mobile.removeEventListener('change',resize)
    tablet.removeEventListener('change',resize)
    clearTimeout(timer)
    clearTimeout(refresh)
    for(const name of events)document.removeEventListener(name,schedule)
    legacy?.off('added_to_cart removed_from_cart updated_cart_totals',schedule)
    window.removeEventListener('message',receive)
    window.removeEventListener('pageshow',count)
   }
   this.replaceChildren(frame,status)
  }
 })
})()
