/* node stars/bangbang/build-overture.mjs [--check]
 * 仅内联首屏所需规则和脚本。小纹理和照片与 HTML 一起到达，高清图独立缓存。
 */
import {readFileSync,writeFileSync} from 'node:fs';
const path=name=>new URL(name,import.meta.url);
const read=name=>readFileSync(path(name),'utf8').replaceAll('\r\n','\n');
const css=read('flight.css');
function section(start,end){
  const a=css.indexOf(start),b=css.indexOf(end,a);
  if(a<0||b<0)throw Error('Missing CSS boundary '+start);
  return css.slice(a,b).trim();
}
const critical=[
  section('/* 暗房与胶片','.rim-light{display:none}'),
  section('/* 暗房的光','/* 同一卷底片'),
  section('#overture .slides{gap:clamp(10px','.coast-glint{display:none}'),
  section('@media(max-width:767px){\n #overture{--tile:min(16.6vw','#overture.developing>.morpho'),
  css.slice(css.indexOf('/* 避免绘制'))
].join('\n').replaceAll('url(assets/','url(/stars/bangbang/assets/');
const scripts=['swarm.js','prism.js','first-flight.js'].map(read).join('\n');
const html=read('index.html');
const styles=[...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)]
  .map(([,url])=>'  <link rel="preload" as="style" href="'+url+'">').join('\n');
const output=html.replace(/<!-- preload:styles -->[\s\S]*?<!-- \/preload:styles -->/,
  ()=>'<!-- preload:styles -->\n'+styles+'\n  <!-- /preload:styles -->')
  .replace(/<style id="first-style">[\s\S]*?<\/style>/,()=>'<style id="first-style">\n'+critical+'\n</style>')
  .replace(/<script id="first-flight">[\s\S]*?<\/script>/,()=>'<script id="first-flight">\n'+scripts+'\n</script>');
if(process.argv.includes('--check')){
  if(output!==html)throw Error('Run node stars/bangbang/build-overture.mjs');
}else writeFileSync(path('index.html'),output);
