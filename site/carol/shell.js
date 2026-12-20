const icons={
 home:'M3 10 12 3l9 7v10h-6v-7H9v7H3Z',
 chart:'M4 20v-8h4v8zm6 0V4h4v16zm6 0V9h4v11Z',
 compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-2 6-6 2 2-6Z',
 star:'M12 2 15 8.5 22 9.5 17 14.5 18.5 22 12 18.4 5.5 22 7 14.5 2 9.5 9 8.5Z',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 bili:'M8 3l3 4m5-4-3 4M5 7h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3v-8q0-3 3-3M8 12v4m8-4v4',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 fire:'M12 22C0 21 2 10 8 6q0 5 3 5Q15 7 12 2c12 6 11 19 0 20Z',
 play:'M7 4v16l13-8Z',
 arrow:'M5 12h14m-6-6 6 6-6 6',
 dice:'M6 3H18Q21 3 21 6V18Q21 21 18 21H6Q3 21 3 18V6Q3 3 6 3ZM8 8h.1M16 8h.1M12 12h.1M8 16h.1M16 16h.1',
 book:'M5 4q4-2 7 1 3-3 9-1v15q-6-1-9 2-3-3-9-2V4ZM12 5v16',
 heart:'M12 21 4 13C-2 6 7-1 12 6 17-1 26 6 20 13Z',
 x:'M5 5l14 14M19 5 5 19'
}
window.glyph=(k,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${k==='dice'?2.6:2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`
const here=location.pathname.split('/').pop()||'index.html'
const pages={'index.html':'今日榜单','analysis.html':'游戏分析','universe.html':'游戏地图','rankings.html':'原始排行','changes.html':'榜单变化'}
const head=document.querySelector('.intel-header')
head.innerHTML=`<div class="deck"><a class="sign" href="./"><img alt="" src="carol/whale.svg">卡洛游报</a>
<nav aria-label="网站导航">${Object.entries(pages).map(([href,label])=>`<a href="${href}" ${(here==='brief.html'?'changes.html':here)===href?'aria-current="page"':''}>${label}</a>`).join('')}</nav>
<a class="channel" href="https://space.bilibili.com/3546770573363401" rel="noopener" target="_blank">${glyph('bili',20)} 卡洛儿的鱼</a></div>`
const active=head.querySelector('[aria-current]')
if(active)active.parentNode.scrollLeft=Math.max(0,active.offsetLeft-innerWidth/2+34)
const S=window.SakugaFX
if(S){
 Object.assign(S.P,{fill:'#fffbee',shade:'#62d8ff',line:'#1b4384',accent:'#ffcb34',ink:'#0b3467'})
 window.alignInk=()=>{
  const canvas=document.querySelector('canvas.sakuga-fx')
  const modal=document.querySelector('dialog[open]:modal')
  if(!canvas)return
  const host=modal||document.body
  if(canvas.parentElement!==host)host.append(canvas)
 }
 document.addEventListener('close',window.alignInk,true)
 new MutationObserver(window.alignInk).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
 const springs=new WeakMap()
 document.addEventListener('pointerdown',e=>{
  const el=e.target.closest('.deck a,.chip-btn,.lucky,.fav,.btn,.pill')
  if(!el||S.calm)return
  if(!springs.has(el))springs.set(el,S.squashy(el,{low:.86}))
  const a=springs.get(el)
  a.s.to=.86
  if(a.live)return
  a.live=true
  let last=performance.now()
  function draw(now){
   a.step(Math.min(.05,(now-last)/1000));last=now
   if(Math.abs(a.s.v)>.01||Math.abs(a.s.x-a.s.to)>.001||a.s.to!==1)requestAnimationFrame(draw)
   else {el.style.transform='';a.live=false}
  }
  requestAnimationFrame(draw)
 })
 document.addEventListener('click',e=>{
  const el=e.target.closest('.chip-btn,.lucky,.pose,.fav,.btn,.pill')
  if(!el||S.calm)return
  const b=el.getBoundingClientRect(),x=b.right+scrollX-5,y=b.top+scrollY+4
  if(el.matches('.pose,.lucky,.fav')){
   const cx=el.matches('.pose')?b.left+b.width*.29+scrollX:x,cy=el.matches('.pose')?y+b.height*.46:y
   S.shards(cx,cy,{n:9,speed:175,arc:4});S.kira(cx,cy,{r:18,col:'#ffcf46'});S.ring(cx,cy,{rx:26,ry:22,w:3})
  }else{S.ticks(x,y);S.kira(x-6,y,{r:8,col:'#ffc424'})}
  window.alignInk()
 },true)
}
