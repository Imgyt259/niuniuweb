
   const large=lbBody.querySelector('img'),save=lbBody.querySelector('a')
   save.target='_blank';save.rel='noopener'
   large.onerror=()=>{
      large.onerror=null;large.src=item.preview_url
      save.insertAdjacentHTML('beforebegin','<p>原图暂时无法载入，当前显示缓存缩略图。</p>')
   }
   save.insertAdjacentHTML('afterend',` <a class="ly-btn ly-btn-ghost" target="_blank" rel="noopener" href="${esc(item.image_url)}">新窗口看原图 ↗</a>`)
