// Shared by the Shopify dashboard and WordPress. Only a committed choice changes the preview.
export function previewProductPicker(root,choose,origin=location.origin){
    root.id='etalva-product-picker'
    root.innerHTML='<label for="preview-product">Preview product</label>'+
        '<div class="pp-field"><span class="pp-thumb"></span>'+
        '<input id="preview-product" role="combobox" type="search" autocomplete="off" spellcheck="false" aria-autocomplete="list" aria-expanded="false" aria-controls="pp-items" placeholder="Search products">'+
        '<span class="pp-arrow" aria-hidden="true"></span></div>'+
        '<div class="pp-popup" hidden><div class="pp-bar"><button type="button" role="switch" aria-checked="false">3D models only</button><span role="status"></span></div>'+
        '<div id="pp-items" role="listbox" aria-label="Products"></div><div class="pp-empty" hidden>No matching products</div></div>'
    const input=root.querySelector('input'),popup=root.querySelector('.pp-popup'),list=root.querySelector('[role=listbox]')
    const filter=root.querySelector('button'),count=root.querySelector('[role=status]'),empty=root.querySelector('.pp-empty')
    const icon=root.querySelector('.pp-thumb')
    let items=[],selected,results=[],active=-1,modelsOnly=false
    const normalized=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    function thumbnail(node,item){
        node.replaceChildren()
        const src=item?.image||item?.previewImage
        if(!src)return
        let url
        try{url=new URL(src,origin)}catch{return}
        if(!['http:','https:'].includes(url.protocol))return
        if(url.hostname==='cdn.shopify.com')url.searchParams.set('width','96')
        const img=new Image()
        img.loading='lazy'
        img.decoding='async'
        img.alt=''
        img.referrerPolicy='no-referrer'
        img.onerror=()=>img.remove()
        img.src=url.href
        node.append(img)
    }
    function highlight(index){
        list.children[active]?.classList.remove('pp-active')
        const row=list.children[index]
        active=row?index:-1
        if(!row){input.removeAttribute('aria-activedescendant');return}
        row.classList.add('pp-active')
        input.setAttribute('aria-activedescendant',row.id)
        if(row.offsetTop<list.scrollTop)list.scrollTop=row.offsetTop
        else if(row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight)
            list.scrollTop=row.offsetTop+row.offsetHeight-list.clientHeight
    }
    function draw(){
        const words=normalized(input.value.trim()).split(/\s+/)
        results=items.filter(p=>(!modelsOnly||(p.id&&p.previewModel))&&words.every(word=>p.search.includes(word)))
        const rows=document.createDocumentFragment()
        for(const [index,p] of results.entries()){
            const row=document.createElement('div')
            row.id='pp-option-'+index
            row.dataset.index=index
            row.setAttribute('role','option')
            row.setAttribute('aria-selected',String(p.id===selected?.id))
            row.innerHTML='<span class="pp-thumb"></span><span class="pp-name"><b></b><small></small></span><span class="pp-kind"></span>'
            thumbnail(row.firstElementChild,p)
            row.querySelector('b').textContent=p.title
            row.querySelector('small').textContent=p.category||''
            row.lastElementChild.textContent=p.previewModel?'3D':'Photo'
            if(p.previewModel)row.lastElementChild.classList.add('pp-model')
            rows.append(row)
        }
        list.replaceChildren(rows)
        list.scrollTop=0
        empty.hidden=!!results.length
        count.textContent=results.length+' '+(results.length===1?'result':'results')
        highlight(input.value.trim()&&results.length?0:results.findIndex(p=>p.id===selected?.id))
    }
    function position(){
        const rect=input.getBoundingClientRect()
        const viewport=window.visualViewport
        const above=rect.top-(viewport?.offsetTop||0)
        const below=(viewport?.height||innerHeight)+(viewport?.offsetTop||0)-rect.bottom
        const flip=below<220&&above>below
        popup.classList.toggle('pp-above',flip)
        list.style.maxHeight=Math.max(100,Math.min(278,(flip?above:below)-80))+'px'
    }
    function open(){
        if(!popup.hidden||input.disabled)return
        input.value=''
        input.setAttribute('aria-expanded','true')
        popup.hidden=false
        position()
        draw()
        document.addEventListener('pointerdown',outside,true)
        window.addEventListener('scroll',position,true)
        window.visualViewport?.addEventListener('resize',position)
    }
    function close(){
        if(popup.hidden)return
        popup.hidden=true
        input.value=selected?.title||''
        input.setAttribute('aria-expanded','false')
        input.removeAttribute('aria-activedescendant')
        if(document.activeElement===input)input.select()
        list.replaceChildren()
        document.removeEventListener('pointerdown',outside,true)
        window.removeEventListener('scroll',position,true)
        window.visualViewport?.removeEventListener('resize',position)
    }
    function outside(event){if(!root.contains(event.target))close()}
    function commit(p){
        if(!p)return
        input.focus({preventScroll:true})
        close()
        if(p.id!==selected?.id)choose(p)
    }
    input.onfocus=input.onclick=open
    input.parentElement.onmousedown=e=>{if(e.target!==input)e.preventDefault()}
    input.parentElement.onclick=e=>{
        if(e.target===input)return
        if(popup.hidden){input.focus();open()}
        else close()
    }
    input.oninput=e=>{
        e.stopPropagation()
        const query=input.value
        open()
        input.value=query
        draw()
    }
    function blur(e){if(!root.contains(e.relatedTarget))close()}
    root.addEventListener('focusout',blur)
    root.onkeydown=e=>{
        if(e.isComposing)return
        if(e.target===input&&popup.hidden&&e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey)open()
        if(e.key==='Escape'&&!popup.hidden){
            e.preventDefault()
            e.stopPropagation()
            input.focus({preventScroll:true})
            close()
        }else if(e.target===input&&e.key==='Enter'){
            e.preventDefault()
            if(popup.hidden)open()
            else commit(results[active])
        }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            input.focus({preventScroll:true})
            open()
            highlight(e.key==='ArrowDown'?Math.min(results.length-1,active+1):active<0?results.length-1:Math.max(0,active-1))
        }
    }
    popup.onmousedown=e=>e.preventDefault()
    list.onclick=e=>{
        const row=e.target.closest('[role=option]')
        if(row)commit(results[Number(row.dataset.index)])
    }
    filter.onclick=()=>{
        modelsOnly=!modelsOnly
        filter.setAttribute('aria-checked',String(modelsOnly))
        draw()
    }
    return {
        close,
        update(products,id){
            items=products.map(p=>({...p,id:String(p.id),previewModel:p.previewModel??p.hasModel,
                search:normalized([p.title,p.category,p.id].join(' '))}))
            selected=items.find(p=>p.id===String(id))
            thumbnail(icon,selected)
            input.disabled=!items.length
            if(popup.hidden)input.value=selected?.title||''
            else draw()
        },
        destroy(){
            close()
            root.removeEventListener('focusout',blur)
            root.onkeydown=null
            root.replaceChildren()
        }
    }
}
