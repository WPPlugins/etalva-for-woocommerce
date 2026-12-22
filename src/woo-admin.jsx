import {Box,Boxes,Layers,Package,Eye,RefreshCw,Search,ArrowUpRight,GripVertical,ChevronDown,ChevronUp,ChevronLeft,ChevronRight,CircleCheck,CircleAlert,Monitor,Plug,LayoutGrid,ArrowLeftRight,X,Plus,SlidersHorizontal,Check,Copy,Clock3} from 'lucide'
import {tableState} from './table-state'
import {previewProductPicker} from './preview-product-picker'
import {storeEmbedPreview} from './store-embed-preview'
const React=window.wp.element
const {useState:state,useEffect:effect,useRef:ref}=React
const root=document.getElementById('etalva-dashboard')
const config=root&&JSON.parse(root.dataset.config)
const studio=path=>config.studio+path
function I({icon,size=17}){
 return <svg aria-hidden="true" width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{icon.map(([type,attr],i)=>React.createElement(type,{...attr,key:i}))}</svg>
}
function Switch({value,label,change,disabled}){
 return <button type="button" className="ev-switch" role="switch" disabled={disabled} aria-label={label} title={label} aria-checked={!!value} onClick={()=>change(!value)}><span/></button>
}
function Setting({title,help,...props}){
 return <div className="ev-setting"><div><b>{title}</b><small>{help}</small></div><Switch {...props} label={title}/></div>
}
function Link({href,children,primary=false}){
 return <a className={'ev-btn '+(primary?'ev-primary':'')} target="_blank" rel="noopener noreferrer" href={href}>{children}<I icon={ArrowUpRight} size={15}/></a>
}
function Modal({title,text,accept,close,confirm,terms,primary}){
 const dialog=ref(),[term,choose]=state('')
 effect(()=>{dialog.current.showModal()},[])
 return <dialog ref={dialog} onCancel={close} aria-labelledby="ev-question"><h2 id="ev-question">{title}</h2><p>{text}</p>
 {terms&&<div className="ev-fields"><label>WooCommerce category<select value={term} onChange={e=>choose(e.target.value)}><option value="">Choose a category</option>{terms.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label></div>}
 <div className="ev-line"><button onClick={close}>Cancel</button><button disabled={!!terms&&!term} className={primary?'ev-primary':'ev-danger'} onClick={()=>{close();confirm(Number(term))}}>{accept}</button></div></dialog>
}
async function api(task,payload={}){
 const body=new URLSearchParams({action:'etalva_dashboard',nonce:config.nonce,task,payload:JSON.stringify(payload)})
 const res=await fetch(config.ajax,{method:'POST',credentials:'same-origin',body})
 const json=await res.json().catch(()=>null)
 if(!json?.success) throw Object.assign(new Error(json?.data?.message||'Unable to reach the dashboard. Reload WordPress and try again.'),{code:json?.data?.error})
 return json.data
}
const tabs=[['Catalog',LayoutGrid],['Arrange store',GripVertical],['3D preview',Box],['Product pages',Monitor],['Embed 3D store',Layers],['Connection',Plug]]
function App(){
 const [data,setData]=state(null),[tab,show]=state(location.hash==='#connection'?'Connection':'Catalog'),[busy,setBusy]=state(false),[notice,notify]=state(null),[modal,ask]=state(null)
 const lock=ref(false),timer=ref()
 function flash(text,error=false){
  clearTimeout(timer.current)
  notify({text,error})
  if(!error)timer.current=setTimeout(()=>notify(null),3500)
 }
 async function updateProducts(task,{ids,term}){
  const publish=task==='publish',done=[]
  let warning=''
  for(let i=0;i<ids.length;i+=20){
   notify({text:(publish?'Publishing':'Updating')+' products… '+i+' of '+ids.length})
   try{
    const batch=await api(task,{ids:ids.slice(i,i+20),term})
    done.push(...batch.done)
   }catch(e){warning='Check the catalog before retrying. '+e.message;break}
  }
  if(!warning&&done.length!==ids.length)warning='Some products were skipped. Check their status and your edit permissions.'
  const sync=done.length>0&&(publish||data.automatic)
  let result
  if(sync){
   try{result=await api('sync')}
   catch{warning+=' Sync failed. Try Sync to Etalva again.'}
   if(result?.started===false&&!result.pending)warning+=' A sync is already running. Sync again when it finishes.'
  }
  if(!result){
   try{result=await api('data')}
   catch{warning+=' Refresh the dashboard to see the latest catalog.'}
  }
  if(result)setData(result)
  const count=(done.length===ids.length?done.length:done.length+' of '+ids.length)+(ids.length===1?' product':' products')
  flash((publish?'Published ':'Category applied to ')+count+' in WooCommerce. '+(warning||(sync&&result?.started?'Catalog sync started.':'')),!!warning)
  return done
 }
 async function run(task='data',payload={},quiet=false){
  if(lock.current){
   if(quiet||lock.current!=='poll')return
  }
  const id=quiet?'poll':Symbol()
  lock.current=id
  if(!quiet){setBusy(true);notify(null)}
  try{
   if(task==='publish'||task==='add_category')return await updateProducts(task,payload)
   const result=await api(task,payload)
   if(lock.current!==id)return
   if(task==='revoke'){location.href=config.ajax.replace('admin-ajax.php','admin.php?page=etalva-connect');return}
   setData(result)
   if(!quiet&&task!=='data')flash(task==='sync'?'Catalog sync requested.':'Changes saved.')
   return true
  }catch(e){
   if(lock.current!==id)return
   if(e.code==='last_product')ask({title:'Take the showroom offline?',text:'This hides the last visible product. You’ll need to publish the showroom again in Studio.',accept:'Hide and unpublish',confirm:()=>run(task,{...payload,confirmOffline:true})})
   else flash(e.message,true)
  }finally{if(lock.current===id){lock.current=false;setBusy(false)}}
 }
 const reviewing=data?.report.phase==='review'
 const syncing=data&&!reviewing&&!['complete','failed'].includes(data.report.phase)
 effect(()=>{run();return ()=>clearTimeout(timer.current)},[])
 effect(()=>{
  if(!data)return
  const tick=setInterval(()=>{if(!document.hidden&&!modal)run('data',{},true)},syncing?2500:30000)
  return ()=>clearInterval(tick)
 },[syncing,!!data,!!modal])
 const revoke=()=>ask({title:'Revoke Etalva access?',text:'Catalog transfers and product viewers will stop. Existing products will stay in both stores.',accept:'Revoke access',confirm:()=>run('revoke')})
 const shared={data,run,busy,syncing,show,flash,revoke,ask}
 const products=data?.products||[],visible=products.filter(p=>p.visible)
 const local=data?.local||[],drafts=local.filter(p=>p.status==='Draft')
 return <>
  <div className="ev-top"><div className="ev-brand"><svg viewBox="0 0 36 36" width="31" height="31" fill="currentColor"><path d="M2 9 23 .6 34 5 13 13.4 13 18 30 11.2 30 17.5 13 24.3 13 29 34 20.6 34 27 13 35.4 2 31Z"/></svg>Etalva</div><span className="ev-divider"/>WooCommerce
  <Link primary href={studio(data?.studio||'/studio/integrations/woocommerce')}>Open Etalva</Link></div>
  {modal&&<Modal {...modal} close={()=>ask(null)}/>}
  {notice&&<div className={'ev-notice '+(notice.error?'ev-error':'')} role="status"><I icon={notice.error?CircleAlert:CircleCheck}/>{notice.text}<button aria-label="Dismiss" onClick={()=>notify(null)}><I icon={X}/></button></div>}
  {!data?<div className="ev-card ev-wait"><h1>{busy?'Loading showroom…':'Connect to your showroom'}</h1><p>{config.notice||'Manage your catalog from WooCommerce after syncing in Etalva Studio.'}</p>{!busy&&<div className="ev-line"><button onClick={()=>run()}>Try again</button><button onClick={revoke}>Revoke access</button></div>}</div>:<>
   <div className="ev-heading"><div><div className="ev-line"><h1>{data.room}</h1><span className={'ev-badge '+(data.published?'':'ev-muted')}>{data.published?'Published':'Offline'}</span></div>
   <div className="ev-sub"><span>{data.shop}</span><span className={data.connection==='connected'?'ev-ok':''}><I icon={data.connection==='connected'?CircleCheck:CircleAlert} size={14}/>{data.connection==='connected'?'Connected':'Check connection'}</span></div></div>
   <div className="ev-line"><button onClick={()=>show('3D preview')}><I icon={Box}/>Preview 3D store</button>{reviewing?<Link primary href={studio(data.studio||'/studio/integrations/woocommerce')}>Review in Studio</Link>:<button className="ev-primary" disabled={busy||syncing} onClick={()=>run('sync')}><I icon={RefreshCw}/>{syncing?'Syncing…':'Sync to Etalva'}</button>}</div></div>
   <div className="ev-tabs" aria-label="Etalva sections">{tabs.map(([t,icon])=><button key={t} aria-pressed={tab===t} onClick={()=>show(t)}><I icon={icon}/>{t}</button>)}</div>
   {(reviewing||syncing||data.report.phase==='failed'||data.pending)&&<div className="ev-card ev-report" role="status"><I icon={Clock3}/>{!reviewing&&data.pending?'WooCommerce changes are waiting to sync.':data.report.title+'. '+data.report.message}</div>}
   {tab==='Catalog'&&<>
    <div className="ev-stats ev-card">{[[Package,'Synced products',products.length],[Layers,'Categories',new Set(products.map(p=>p.category)).size],[Eye,'Visible in Etalva',visible.length],[Boxes,'3D models ready',visible.filter(p=>p.hasModel).length],[Clock3,'Pending changes',data.queued+Number(data.pending)]].map(([icon,label,count])=><div key={label}><span><I icon={icon} size={21}/></span><div><small>{label}</small><strong>{count}</strong></div></div>)}</div>
    <Catalog {...shared} drafts={drafts} other={local.filter(p=>p.status!=='Draft')}/>
   </>}
   {tab==='Arrange store'&&<Arrange {...shared}/>}
   {tab==='3D preview'&&<Preview {...shared}/>}
   {tab==='Product pages'&&<Viewer {...shared}/>}
   {tab==='Embed 3D store'&&<EmbedStore {...shared}/>}
   {tab==='Connection'&&<Connection {...shared}/>}
  </>}
 </>
}
function Catalog({data,run,busy,show,drafts,other,ask}){
 const saved=tableState('woo-products',config.shop+'-'+config.user)
 const initial=ref(saved.read()).current
 const [filter,pick]=state(initial.filter||''),[query,type]=state(initial.query||''),[page,go]=state(initial.page||0),[selected,select]=state([])
 const [group,setGroup]=state(initial.group||(data.products.length?'Synced':drafts.length?'Drafts':other.length?'Not synced':'Synced'))
 const synced=group==='Synced',draftTab=group==='Drafts',rows=synced?data.products:draftTab?drafts:other
 const publishable=draftTab&&config.canPublish,assignable=!!data.terms?.length
 const selectable=synced||publishable||assignable
 const labels=p=>p.categories||[p.category]
 const categories=[...new Set(rows.flatMap(labels))]
 const category=categories.includes(filter)?filter:''
 const matches=rows.filter(p=>(!category||labels(p).includes(category))&&p.title.toLowerCase().includes(query.trim().toLowerCase()))
 const eligible=matches.filter(p=>!p.categoryHidden&&!p.incomplete).map(p=>p.id)
 const chosen=selected.filter(id=>eligible.includes(id))
 const current=Math.min(page,Math.max(0,Math.ceil(matches.length/8)-1)),start=current*8
 effect(()=>saved.save({filter:category,query,page:current,group}),[category,query,current,group])
 const reset=()=>{go(0);select([])}
 const tri=ref()
 effect(()=>{if(tri.current)tri.current.indeterminate=chosen.length>0&&chosen.length<eligible.length})
 const bulk=async visible=>{if(await run('visibility',{ids:chosen,visible}))select([])}
 const edit=async(task,ids,term)=>{
  const done=await run(task,{ids,term})
  if(done)select(previous=>previous.filter(id=>!done.includes(id)))
 }
 function publish(ids){
  const what=ids.length===1?'“'+rows.find(p=>p.id===ids[0]).title+'”':ids.length+' drafts'
  ask({title:'Publish '+what+'?',text:'This will publish '+(ids.length===1?'this draft':'these drafts')+' in WooCommerce and sync the catalog to Etalva. Only eligible products will appear in the showroom.',accept:ids.length===1?'Publish product':'Publish '+ids.length+' products',primary:true,confirm:()=>edit('publish',ids)})
 }
 const addCategory=()=>ask({title:'Add category',text:'Add a WooCommerce category to '+chosen.length+' selected '+(chosen.length===1?'product':'products')+'. Existing categories and publication status stay unchanged.',terms:data.terms,accept:'Add category',primary:true,confirm:term=>edit('add_category',chosen,term)})
 return <div className="ev-grid">
 <section className="ev-card ev-products"><div className="ev-line ev-tools"><h2>Products</h2>
 <label className="ev-search"><I icon={Search}/><input type="search" aria-label="Search products" placeholder="Search products" value={query} onChange={e=>{type(e.target.value);reset()}}/></label>
 {config.add&&<a className="ev-btn" href={config.add}><I icon={Plus}/>Add product</a>}</div>
 <div className="ev-segments">{[['Synced',data.products.length],['Drafts',drafts.length],['Not synced',other.length]].map(([name,n])=><button key={name} aria-pressed={name===group} onClick={()=>{setGroup(name);type('');pick('');reset()}}>{name} <b>{n}</b></button>)}</div>
 <p>{synced?'Visibility changes only affect the 3D showroom.':draftTab?(publishable?'Publish a draft or select several. The top checkbox selects all matches across pages.':'Open a draft to edit it in WooCommerce.'):'Check the product’s status, photo and catalog visibility before syncing.'}</p>
 <div className="ev-table">
 <div className="ev-row ev-label">{selectable&&<input ref={tri} aria-label="Select all matching products" title={'Select all '+eligible.length+' eligible products across pages'} type="checkbox" checked={!!eligible.length&&chosen.length===eligible.length} disabled={!eligible.length||busy} onChange={e=>select(e.target.checked?eligible:[])}/>}
 {chosen.length>0?<div className="ev-bulk"><strong>{chosen.length} selected</strong>
 {publishable&&<button className="ev-primary" disabled={busy} onClick={()=>publish(chosen)}>Publish selected</button>}
 {synced&&<><button disabled={busy} onClick={()=>bulk(true)}>Show</button><button disabled={busy} onClick={()=>bulk(false)}>Hide</button></>}
 {assignable&&<button disabled={busy} onClick={addCategory}>Add category</button>}
 <button disabled={busy} onClick={()=>select([])}>Clear</button></div>:<><span>Product</span><span className="ev-col">Category</span><span>Price</span><span>{synced?'In Etalva':publishable?'Action':'Status'}</span></>}</div>
 {matches.slice(start,start+8).map(p=><div className={'ev-row'+(chosen.includes(p.id)?' ev-picked':'')} key={p.id}>
 {selectable&&<input type="checkbox" aria-label={'Select '+p.title} checked={chosen.includes(p.id)} disabled={busy||!eligible.includes(p.id)} onChange={e=>select(e.target.checked?[...chosen,p.id]:chosen.filter(id=>id!==p.id))}/>}
 <a className="ev-item" href={p.edit||undefined}><span>{p.image?<img src={p.image} alt=""/>:<I icon={Package}/>}</span><b>{p.title}{p.edit&&<I icon={ArrowUpRight} size={13}/>}</b></a>
 <span className="ev-col">{labels(p).join(', ')}</span><span>{p.price==null?'–':Intl.NumberFormat(undefined,{style:'currency',currency:p.currency,minimumFractionDigits:0}).format(p.price)}</span>
 {synced?<span>{p.categoryHidden?<small>Category hidden</small>:<Switch label={p.title+' visibility'} disabled={busy} value={p.visible} change={visible=>run('visibility',{id:p.id,visible})}/>}</span>:
 <span>{p.incomplete?<small title="Finish the product export in Studio first">Incomplete</small>:publishable?<button className="ev-publish" disabled={busy} aria-label={'Publish '+p.title} onClick={()=>publish([p.id])}>Publish</button>:<em>{p.status}</em>}</span>}</div>)}
 {!matches.length&&<div className="ev-empty">{rows.length?'No matching products.':synced?'Publish a WooCommerce product with a photo, then sync your catalog.':'No products here yet.'}</div>}
 </div>
 <div className="ev-line ev-foot"><span>{matches.length?(start+1)+'–'+Math.min(start+8,matches.length)+' of '+matches.length:'0 products'}</span><button disabled={!current} aria-label="Previous page" onClick={()=>go(current-1)}><I icon={ChevronLeft}/></button><button disabled={start+8>=matches.length} aria-label="Next page" onClick={()=>go(current+1)}><I icon={ChevronRight}/></button></div>
 </section>
 <aside><div className="ev-card"><h2>Categories</h2>{['',...categories.filter(Boolean)].map(name=>{
  const items=rows.filter(p=>!name||labels(p).includes(name)),item=items[0]
  return <div className="ev-cat" key={name}><button aria-pressed={name===category} onClick={()=>{pick(name);reset()}}>{name||'All products'} <b>{items.length}</b></button>
  {synced&&name&&(item.categoryShared?<small title="Manage shared categories in Studio">Shared</small>:<Switch value={!item.categoryHidden} disabled={busy} label={name+' category visibility'} change={visible=>run('visibility',{category:name,visible})}/>)}</div>
 })}{synced&&<p>Manage categories shared with other catalogs in Studio.</p>}</div>
 <div className="ev-card ev-sync"><h2><I icon={ArrowLeftRight}/>Catalog sync</h2>{data.failed>0&&<p role="alert">{data.failed} draft exports failed. Check Export in Studio to retry.</p>}<p>{data.synced?'Last sync '+new Date(data.synced).toLocaleString():'No imports yet'}</p><b>{data.automatic?'Automatic updates on':'Manual sync'}</b><small>{data.drafts?'Studio can send product drafts.':'Catalog access is read-only.'}</small><button onClick={()=>show('Connection')}><I icon={SlidersHorizontal}/>Manage connection</button></div></aside>
 </div>
}


function Arrange({data,run,busy}){
 const [selected,choose]=state(''),drag=ref()
 const walls=[...new Set(data.products.map(p=>p.category))].map(name=>({id:name,title:name,locked:data.products.some(p=>p.category===name&&p.categoryShared)}))
 const wall=walls.find(w=>w.id===selected)||walls.find(w=>!w.locked)||walls[0]
 const products=data.products.filter(p=>p.category===wall?.id).map(p=>({...p,locked:wall.locked}))
 function list(rows,order){
  const unlocked=rows.filter(r=>!r.locked)
  function move(from,to){
   if(!from||!to||from===to||busy)return
   run('order',{order,from,to,version:data.orderVersion,...(order==='products'?{wall:wall.id}:{})})
  }
  return <ol>{rows.map((r,i)=>{
   const index=unlocked.indexOf(r)
   return <li key={r.id} className={r===wall?'ev-chosen':''} draggable={!r.locked&&!busy}
    onDragStart={e=>{drag.current={order,id:r.id};e.dataTransfer.setData('text/plain',r.id)}}
    onDragOver={e=>{if(!r.locked&&drag.current?.order===order)e.preventDefault()}}
    onDrop={e=>{e.preventDefault();if(!r.locked&&drag.current?.order===order)move(drag.current.id,r.id)}}
    onDragEnd={()=>drag.current=null}>
    <I icon={GripVertical}/>{i+1}
    {order==='categories'?<button onClick={()=>choose(r.id)}>{r.title}</button>:<b>{r.title}</b>}
    {r.locked?<small>Shared</small>:<>{[-1,1].map(by=><button key={by} disabled={busy||!unlocked[index+by]} aria-label={'Move '+r.title+(by<0?' up':' down')} onClick={()=>move(r.id,unlocked[index+by]?.id)}><I icon={by<0?ChevronUp:ChevronDown}/></button>)}</>}
   </li>
  })}</ol>
 }
 return <section className="ev-card"><h2>Arrange store</h2><p>Drag to reorder or use the arrow buttons. Each move saves automatically. Shared walls stay in place.</p>
 {!walls.length?<div className="ev-empty">Sync published products to arrange their walls and shelves.</div>:<div className="ev-columns"><div><h3>Category walls</h3>{list(walls,'categories')}</div><div><h3>{wall?.title}</h3>{list(products,'products')}</div></div>}</section>
}
function Preview({data,flash,busy}){
 const [src,set]=state(studio(data.preview))
 async function refresh(){
  try{const fresh=await api('data');set(studio(fresh.preview))}
  catch(error){flash(error.message,true)}
 }
 return <section className="ev-card ev-preview"><div className="ev-line"><h2>3D store preview</h2><button disabled={busy} onClick={refresh}><I icon={RefreshCw}/>Refresh</button></div>
 {!data.published&&!data.products.some(p=>p.visible)?<p>No visible products to preview yet.</p>:<iframe title="Etalva 3D store" src={src} sandbox="allow-scripts allow-same-origin" allow="fullscreen" referrerPolicy="no-referrer"/>}</section>
}
function ProductSample({v,product,fit,preview}){
 const [media,setMedia]=state(null),[mode,choose]=state('model'),[status,report]=state('loading')
 const [photoError,missing]=state(false),frame=ref()
 const a=v.appearance
 const origin=new URL(config.studio).origin
 effect(()=>{
  let current=true
  if(product)api('media',{id:String(product.id)}).then(result=>{
   if(current)setMedia(result)
  }).catch(()=>{if(current)setMedia({})})
  else setMedia({photo:'/products/goods6.webp'})
  return ()=>{current=false}
 },[product?.id])
 effect(()=>{
  if(!media?.frame)return
  const timer=setTimeout(()=>report('error'),20000)
  function receive(event){
   if(event.origin!==origin||event.source!==frame.current?.contentWindow||event.data?.type!=='etalva:preview-model')return
   clearTimeout(timer)
   report(event.data.ready?'ready':'error')
  }
  window.addEventListener('message',receive)
  return ()=>{clearTimeout(timer);window.removeEventListener('message',receive)}
 },[media,origin])
 const hasModel=media?.frame&&status!=='error'
 const showModel=mode==='model'&&hasModel
 const ready=showModel&&status==='ready'
 const photo=media?.photo||product?.image||''
 const src=photo?.startsWith('/')?studio(photo):photo
 const title=product?.title||'Sample cap'
 const button={background:fit?a.fitButton:a.button,color:fit?a.fitButtonText:a.buttonText,borderRadius:a.buttonRadius+'px'}
 const switchMode=next=>{choose(next);preview(false)}
 return <>
 <div className="ev-segments">
 <button type="button" disabled={!hasModel} aria-pressed={!!showModel&&!fit} onClick={()=>switchMode('model')}>3D viewer</button>
 <button type="button" aria-pressed={!fit&&!showModel} onClick={()=>switchMode('photo')}>Photo</button>
 <button type="button" aria-pressed={fit} onClick={()=>preview(true)}>Fitting room</button></div>
 <div className="ev-example" style={{border:a.borderWidth+'px solid '+a.border,borderRadius:a.radius+'px',background:fit?a.fitPanel:a.panel,color:fit?a.fitText:a.text}}>
 {fit&&<strong>Fitting room <button type="button" onClick={()=>preview(false)} aria-label="Close fitting room preview"><I icon={X} size={15}/></button></strong>}
 <div style={{background:fit?a.fitBackdrop:a.backdrop}}>
 {media?.frame&&<iframe ref={frame} hidden={!ready||fit} title={'3D preview of '+title} src={studio(media.frame)} referrerPolicy="no-referrer"/>}
 {fit?<><b>Try it on</b><span style={button}>Upload photo</span></>:!ready&&(
  !photoError&&src?<img alt={title} src={src} referrerPolicy="no-referrer" onError={()=>missing(true)}/>:<small role="status">{media?'Preview unavailable':'Loading preview…'}</small>)}
 </div>
 {fit?<footer className="ev-fit-product">{src&&!photoError&&<img alt="" src={src} referrerPolicy="no-referrer" onError={()=>missing(true)}/>}{title}</footer>:
 (showModel||v.photoLabel||v.fitting)&&<footer>{showModel?(ready?'Drag to rotate':'Loading 3D…'):v.photoLabel&&'Product photo'}{v.fitting&&<button type="button" style={button} onClick={()=>preview(true)}>Try it on</button>}</footer>}
 </div>
 <small>{status==='error'?'3D unavailable. Showing the product photo.':!product?'Sync products to preview your own items.':'Preview only. Your selection won’t change the storefront.'}</small>
 </>
}
function PreviewPicker({products,product,select}){
 const root=ref(),picker=ref()
 effect(()=>{
  picker.current=previewProductPicker(root.current,item=>select(item.id),config.studio)
  return ()=>picker.current.destroy()
 },[])
 effect(()=>{
  picker.current.update(products.length?products:[{id:'',title:'Sample cap',image:'/products/goods6.webp'}],product?.id??'')
 },[products,product?.id])
 return <div ref={root}/>
}
function ViewerDesign({v,set,products}){
 const [fit,preview]=state(false)
 const [selected,select]=state('')
 const product=products.find(p=>String(p.id)===selected)||products.find(p=>p.previewModel)||products[0]
 const a=v.appearance
 const update=(field,value)=>set(prev=>({...prev,appearance:{...prev.appearance,[field]:value}}))
 function color(key,title){
  const value=a[key]
  return <div className="ev-color" key={key} onFocus={()=>preview(key.startsWith('fit'))}>
   <label htmlFor={'ev-'+key}>{title}</label><div>
   <input type="color" aria-label={title+' picker'} value={/^#[a-f0-9]{6}$/i.test(value)?value:'#000000'} onChange={e=>update(key,e.target.value)}/>
   <input type="text" id={'ev-'+key} value={value} required pattern="#[a-fA-F0-9]{6}" maxLength={7} title="Use a six-digit hex color, e.g. #2846ed" onChange={e=>update(key,e.target.value)}/>
   </div></div>
 }
 const slider=(key,title,max)=><label className="ev-range">{title}<output>{a[key]} px</output><input type="range" min="0" max={max} value={a[key]} onChange={e=>update(key,Number(e.target.value))}/></label>
 return <div className="ev-designer">
 <div><h3>Product viewer</h3><div className="ev-swatches">
 {color('backdrop','Background')}{color('panel','Action bar')}{color('text','Label')}{color('border','Border')}{color('button','Button')}{color('buttonText','Button text')}
 </div>
 {slider('radius','Block corners',64)}{slider('borderWidth','Border width',8)}{slider('buttonRadius','Button corners',64)}
 <h3>Fitting room</h3><div className="ev-swatches">
 {color('fitBackdrop','Photo area')}{color('fitPanel','Room panels')}{color('fitText','Room text')}{color('fitButton','Room button')}{color('fitButtonText','Room button text')}
 </div></div>
 <div className="ev-sample">
 <PreviewPicker products={products} product={product} select={select}/>
 <ProductSample key={product?.id+':'+product?.previewModel} v={v} product={product} fit={fit} preview={preview}/>
 </div></div>
}
function EmbedStore({data,run,busy,flash}){
 const root=ref(),preview=ref()
 const [code,setCode]=state('')
 effect(()=>{
  preview.current=storeEmbedPreview(root.current,{
   origin:new URL(config.studio).origin,
   save:storeDesign=>run('widget',{storeDesign}),
   async load(){
    const fresh=await api('data')
    if(!fresh.embedPreview)throw Error()
    return {src:studio(fresh.embedPreview)}
   },
   change({height,radius,mobile,tablet}){
    setCode('[etalva_store height="'+height+'"'+(mobile.height!==height?' mobile_height="'+mobile.height+'"':'')
     +(radius?' radius="'+radius+'"':'')+(mobile.radius!==radius?' mobile_radius="'+mobile.radius+'"':'')
     +(tablet.height!==height?' tablet_height="'+tablet.height+'"':'')+(tablet.radius!==radius?' tablet_radius="'+tablet.radius+'"':'')+']')
   }
  })
  return ()=>preview.current.destroy()
 },[])
 effect(()=>preview.current.update(data),[data])
 async function copy(){
  try{await navigator.clipboard.writeText(code);flash('Shortcode copied.')}
  catch{flash('Select and copy the shortcode above.',true)}
 }
 return <div className="ev-grid ev-embed">
  <section className="ev-card"><h2>3D store on your website</h2>
   <Setting title="Enable 3D store" help="Use your published showroom with visible products synced to this WooCommerce shop." value={data.widget.storeEnabled} disabled={busy} change={value=>run('widget',{storeEnabled:value})}/>
   <p>{!data.published&&<strong>Publish your store in Studio before embedding. </strong>}Items go straight into the shopper’s existing WooCommerce cart. WooCommerce checks availability and prices.</p>
   <p>Apply all three layouts to every embed on this shop. Saved settings override shortcode heights and styling. Clear your page cache if needed.</p>
   <div className="ev-line"><code>{code}</code><button onClick={copy}><I icon={Copy}/>Copy shortcode</button></div>
  </section>
  <div className="ev-card" id="etalva-embed-preview" ref={root}/>
  <aside className="ev-card"><h2>Place your store</h2>
   <ol>
    <li>Enable the store here. Go to <strong>Pages</strong> and edit your homepage or any page. Check <strong>Settings → Reading</strong> to find your homepage.</li>
    <li>Add a <strong>Shortcode</strong> block, paste the code and move it into position. In Elementor use a Shortcode widget.</li>
    <li>For a shared template, open <strong>Appearance → Editor → Templates</strong> in a block theme and add the same block there.</li>
    <li>Save, clear any page cache and check that a selected option appears in your WooCommerce cart.</li>
   </ol>
   <div className="ev-line"><Link href={config.pages} primary>Open pages</Link><Link href={config.theme}>Theme editor</Link></div>
  </aside>
 </div>
}
function Viewer({data,run,busy,flash}){
 const [v,set]=state(data.widget)
 function setting(key,title,help){
  return <Setting title={title} help={help} value={v[key]} change={value=>set({...v,[key]:value})}/>
 }
 return <div className="ev-grid"><form className="ev-card" onSubmit={e=>{e.preventDefault();run('widget',v)}}><h2>WooCommerce product pages</h2>
 {setting('enabled','Show the Etalva viewer','Display a rotatable 3D model for eligible products.')}
 {setting('fallback','Use a fallback photo','Display the product photo when its model is unavailable.')}
 {setting('photoLabel','Show “Product photo”','Show a caption under fallback photos. The 3D rotation hint stays visible.')}
 {setting('fitting','Offer “Try it on”',data.fitEnabled?'Uses your showroom fitting settings and existing AI budget.':'Enable the fitting room in Studio first.')}
 <div className="ev-fields">
 <label>Placement<select value={v.placement} onChange={e=>set({...v,placement:e.target.value})}><option value="gallery">Replace product gallery</option><option value="inline">Below product gallery</option><option value="shortcode">Shortcode only</option></select></label>
 <label>Viewer height (px)<input type="number" required min="280" max="720" value={v.height} onChange={e=>set({...v,height:e.target.value})}/></label>
 <label>Additional storefront domain (optional)<input placeholder="shop.example.com" value={v.domain} onChange={e=>set({...v,domain:e.target.value})}/></label></div>
 {v.appearance&&setting('customStyle','Customize appearance','Choose colors and corners for this shop. Turn off to follow your Etalva showroom theme.')}
 {v.customStyle&&<ViewerDesign v={v} set={set} products={data.products}/>}
 <button disabled={busy} className="ev-primary" style={{marginTop:18}}><I icon={Check}/>Save settings</button></form>
 <aside className="ev-card"><h2>Theme placement</h2><p>Only visible products in a published showroom can appear. The original gallery stays available until the viewer loads.</p>
 {v.placement==='shortcode'?<><p>Add this shortcode to your WooCommerce product template.</p><code>[etalva_viewer]</code><button onClick={async()=>{try{await navigator.clipboard.writeText('[etalva_viewer]');flash('Shortcode copied.')}catch{flash('Select and copy the shortcode above.',true)}}}><I icon={Copy}/>Copy shortcode</button></>:<p>Etalva inserts the viewer automatically in supported classic and block themes. Use the shortcode for a custom template.</p>}<Link href={config.theme}>Open theme editor</Link></aside></div>
}
function Connection({data,run,revoke,busy}){
 return <div className="ev-grid"><div className="ev-card"><h2>Connection settings</h2><p>{config.shop} is linked to {data.room}. Orders and customers stay private.</p>
 <Setting title="Automatic catalog sync" help="Send an update when WooCommerce products change. Only published products with photos can sync." value={data.automatic} disabled={busy} change={enabled=>run('automatic',{enabled})}/>
 <Setting title="Allow drafts from Studio" help="Allow Etalva to create draft products with images, categories and size variations. Review and publish them in WooCommerce." value={data.drafts} disabled={busy||!config.canExport} change={drafts=>run('permissions',{drafts})}/>
 <p>{data.autoDrafts?'New Studio products automatically arrive here as WooCommerce drafts.':data.drafts?'Use Export in Studio for individual items, or choose this store as your draft destination in the integration settings.':'Enable drafts here before selecting this shop as your draft destination in Studio.'}</p><Link href={studio(data.studio)}>Open integration</Link></div>
 <aside className="ev-card"><h2>Revoke access</h2><p>Stops transfers and removes embedded viewers. Your existing products are preserved.</p><button className="ev-danger" onClick={revoke} disabled={busy}>Revoke access</button></aside></div>
}
if(root)React.createRoot(root).render(<App/>)

