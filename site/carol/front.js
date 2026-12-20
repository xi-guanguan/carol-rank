const $=s=>document.querySelector(s)
const choices={hot:'热门榜',new:'新游榜',rating:'高分榜',potential:'潜力榜',realized:'实力榜',all:'全部游戏',saved:'我的收藏'}
const encode=value=>String(value??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const heat=n=>n==null?'—':n<10000?n.toLocaleString('zh-CN'):(n/10000).toFixed(1)+'万'
const fmt=g=>g.score>0?g.score.toFixed(1):'暂无'
const tags=g=>(g.tags||[]).filter(t=>t!=='TapTap制造').slice(0,3).join(' · ')||g.developer
const pic=g=>`<span class="pic"><b>${encode(g.title[0])}</b>${/^https:\/\/[^/]+\.tapimg\.com\//.test(g.icon_source_url)?`<img src="${encode(g.icon_source_url)}" loading="lazy" alt="" referrerpolicy="no-referrer">`:''}</span>`
document.addEventListener('error',e=>{if(e.target.matches?.('.pic img'))e.target.remove()},true)
let saved=new Set()
try{saved=new Set(JSON.parse(localStorage.getItem('carol:saved')||'[]'))}catch{}
let data,byId,board='hot',count=15
let episode,readingEpisode=false
const videoURL=()=> 'https://www.bilibili.com/video/'+episode.bvid
const issueDate=()=>episode.day.slice(5).replace('-',' 月 ')+' 日'
const dlg=$('#detail')
$('.dismiss').innerHTML=glyph('x')
$('.dismiss').onclick=()=>dlg.close()
dlg.onclick=e=>{if(e.target===dlg){const b=dlg.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dlg.close()}}
$('.lucky').innerHTML=glyph('dice',20)+'随机看一款'
$('.find span').innerHTML=glyph('search')
$('.cover i').innerHTML=glyph('play',18)
$('.show h2 i').innerHTML=glyph('bili',24)
$('.numbers h2 i').innerHTML=glyph('book',22)
const favorite=g=>`<button class="fav" data-fav="${g.id}" aria-label="收藏 ${encode(g.title)}" aria-pressed="${saved.has(g.id)}">${glyph('heart',20)}</button>`
function show(g){
 const ranks=Object.keys(choices).filter(k=>data.boards[k]?.includes(g.id)).map(k=>choices[k]+' 第 '+(data.boards[k].indexOf(g.id)+1)+' 名')
 $('#info').innerHTML=`${pic(g)}<h2 id="gameName">${encode(g.title)}</h2><p>${encode(g.developer)}</p><p>${encode(tags(g))}</p><div class="platform">TapTap 制造 · ${(g.supported_platforms||[]).map(k=>({android:'Android',ios:'iOS',pc:'PC'})[k]).filter(Boolean).join(' / ')}</div>
 <div class="counts">热度 <strong>${heat(g.heat)}</strong>评分 <strong>${fmt(g)}</strong></div>
 <div class="positions">${ranks.map(r=>'<span>'+r+'</span>').join('')}</div>
 ${episode?.games.some(item=>item.id===g.id)?`<a class="episode" href="${videoURL()}" target="_blank" rel="noopener">看这款游戏的 ${issueDate()}游报 ↗</a>`:''}
 <div class="actions"><a href="https://www.taptap.cn/app/${g.id}" target="_blank" rel="noopener">在 TapTap 查看 ↗</a>${favorite(g)}</div>`
 if(!dlg.open)dlg.showModal();window.alignInk?.()
}
function list(){
 const query=$('input').value.trim().toLowerCase()
 const source=query||board==='all'||board==='saved'?data.games.filter(g=>query || board!=='saved' || saved.has(g.id)).sort((a,b)=>b.heat-a.heat):data.boards[board].map(id=>byId.get(id)).filter(Boolean)
 const games=query?source.filter(g=>[g.title,g.developer,...g.tags].some(v=>v?.toLowerCase().includes(query))):source
 for(const b of document.querySelectorAll('[data-board]'))b.setAttribute('aria-pressed',!query&&b.dataset.board===board)
 const peak=games.reduce((max,g)=>Math.max(max, g.heat||0),1)
 const ranked=!query && board!=='saved' && board!=='all'
 $('#list').innerHTML=games.length?`<div class="row head"><span>${ranked?'排名':'序号'}</span><span>游戏</span><span title="横条表示相对当前列表最高热度的比例">热度</span><span>评分</span><span>收藏</span></div>`+
 games.slice(0,count).map((g,i)=>`<div class="row entry" style="--pct:${100*(g.heat||0)/peak}%;--order:${Math.min(i,6)}" ${ranked&&i<3?'data-place="'+(i+1)+'"':''}>
 <span class="pos">${String(i+1).padStart(2,'0')}</span>
 <button class="game" data-game="${g.id}">${pic(g)}<span><strong>${encode(g.title)}</strong><small>${encode(tags(g))}</small></span></button>
 <span class="stat heat"><span class="sr-only">热度</span>${glyph('fire',15)}${heat(g.heat)}<i aria-hidden="true"></i></span><span class="stat score"><span class="sr-only">评分</span>${glyph('star',15)}${fmt(g)}</span>${favorite(g)}</div>`).join('')+
 (games.length>count?`<button class="more">加载更多 · 还有 ${games.length-count} 款</button>`:''):`<p class="empty">${query?'没有找到匹配的游戏，换个关键词试试。':board==='saved'?'点游戏旁的爱心，把喜欢的游戏留在这里。':'本期暂无上榜游戏。'}</p>`
}
function activate(){
 $('.filters').innerHTML=Object.entries(choices).map(([k,label])=>`<button class="chip-btn" aria-pressed="false" data-board="${k}">${label}</button>`).join('')
 const filters=$('.filters')
 new IntersectionObserver(([entry])=>{
  filters.classList.toggle('pinned',entry.boundingClientRect.bottom<0)
 }).observe($('.board .titlebar'))
 filters.onclick=e=>{
  const k=e.target.dataset.board
  if(!k)return
  board=k;count=15;$('input').value='';list()
  if($('.board').getBoundingClientRect().top<0)$('.board').scrollIntoView({behavior:'instant'})
  const sprite=$('.pose img');if(sprite)sprite.src='carol/'+({new:'point',hot:'wave',rating:'thumbup',potential:'think',realized:'smug_grin',saved:'blink'}[k]||'wave')+'.webp'
 }
 $('input').oninput=()=>{count=15;list()}
 document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.game)show(byId.get(+b.dataset.game))
  if(b.dataset.fav){
   const id=+b.dataset.fav
   if(saved.has(id))saved.delete(id);else saved.add(id)
   try{localStorage.setItem('carol:saved',JSON.stringify([...saved]))}catch{}
   for(const f of document.querySelectorAll('[data-fav="'+id+'"]'))f.setAttribute('aria-pressed',saved.has(id))
   if(board==='saved')list()
  }
  if(b.matches('.more')){count+=20;list()}
 })
 for(const b of document.querySelectorAll('.pose,.lucky')){
  b.disabled=false;b.onclick=()=>show(data.games[Math.floor(Math.random()*data.games.length)])
 }
 list()
}
async function load(){
 const get=async name=>{const r=await fetch('data/v2/'+name,{cache:'no-cache'});if(!r.ok)throw Error();return r.json()}
 const m=await get('manifest.json')
 data=await get(m.analysis_made_file)
 if(!data.games.length||!data.games.every(g=>Number.isSafeInteger(g.id)&&g.is_taptap_made))throw Error()
 byId=new Map(data.games.map(g=>[g.id,g]))
 $('#stamp').innerHTML=glyph('clock',16)+encode(data.updated_at.slice(0,16).replaceAll('-','.'))+' 更新'
 $('#totals').style.setProperty('--share', (data.games.length/m.game_count*100)+'%')
 $('#totals').innerHTML=[[data.games.length,'制造游戏'],[m.game_count,'全站游戏'],[m.appearance_count,'榜单记录']].map(([n,t])=>`<div><strong>${Number(n).toLocaleString()}</strong>${t}</div>`).join('')
 renderGames()
 activate()
}
load().catch(()=>{$('#list').innerHTML='暂时没取到最新榜单。<button class="more">重新读取</button>';$('.more').onclick=()=>location.reload()})

function renderGames(){
 if(!episode)return
 $('#featured').innerHTML=episode.games.map(item=>{
  const current=byId?.get(item.id)
  if(!current&&!item.title)return '' 
  const content=pic(current||item)+'<span>'+encode(current?.title||item.title)+'</span>'+glyph('arrow',16)
  return current?`<button data-game="${item.id}">${content}</button>`:
   `<a href="https://www.taptap.cn/app/${item.id}" target="_blank" rel="noopener" aria-label="在 TapTap 查看${encode(item.title)}">${content}</a>`
 }).join('')
}
async function refreshEpisode(){
 if(readingEpisode||document.hidden)return
 readingEpisode=true
 try{
  const response=await fetch('carol/episode.json',{cache:'no-store'})
  if(!response.ok)return
  const next=await response.json()
  if(!/^BV[a-zA-Z0-9]{10}$/.test(next.bvid)||!/^\d{4}-\d\d-\d\d$/.test(next.day)
     ||!Array.isArray(next.games)||!next.games.every(g=>Number.isSafeInteger(g.id)))return
  if(episode?.bvid===next.bvid)return
  episode=next
  const cover=$('.cover'),image=$('.cover img')
  cover.href=videoURL()
  image.alt=episode.title
  image.src=episode.cover===episode.bvid+'.webp'?'carol/'+episode.cover:'carol/dusk.webp'
  $('.cover span').textContent=[issueDate(),episode.duration].filter(Boolean).join(' · ')
  cover.hidden=false
  renderGames()
 }catch{ /* Keep the last confirmed edition and the channel link. */ }
 finally{readingEpisode=false}
}
refreshEpisode()
setInterval(refreshEpisode,300000)
document.addEventListener('visibilitychange',refreshEpisode)
window.addEventListener('pageshow',e=>{if(e.persisted)refreshEpisode()})
