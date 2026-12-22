// Keep the theme's gallery intact if the viewer has no eligible model or cannot load.
for (const frame of document.querySelectorAll('iframe.etalva-product-viewer[data-src]')) {
    const origin = new URL(frame.dataset.src).origin
    window.addEventListener('message', event => {
        if (event.source !== frame.contentWindow || event.origin !== origin || event.data?.type !== 'etalva:product') return
        if (frame.hidden) {
            const gallery = frame.previousElementSibling
            if (frame.dataset.placement === 'gallery' && gallery?.matches('.woocommerce-product-gallery,.wp-block-woocommerce-product-gallery,.wp-block-woocommerce-product-image-gallery,.wc-block-product-gallery')) {
                const style = getComputedStyle(gallery)
                Object.assign(frame.style,{width:style.width, maxWidth:'100%',float:style.float,margin:style.margin})
                gallery.style.display='none'
            }
            frame.hidden=false
        }
        frame.style.height=Math.max(280,Math.min(800,Number(event.data.height)||420))+'px'
    })
    frame.src=frame.dataset.src
}
