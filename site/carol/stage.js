import {applyCarolSpinePose} from './carol_spine_driver.js'
import {createSea} from './water.js'

const host=document.querySelector('.pose,.guide'), frame=host.parentElement.closest('section')
const calm=matchMedia('(prefers-reduced-motion:reduce)')
const canvas=document.querySelector('#ocean')
let sea,svg,eyes,visible=true,requested=0,last=0,arm=host.dataset.arm||'hug',waveUntil=host.dataset.arm?0:2,blinkNext=4
const gaze={x:0,y:0},aim={x:0,y:0}
function setupSea(){
 if(!canvas)return
 if(!calm.matches && !sea)sea=createSea(canvas)
 canvas.hidden=calm.matches||!sea
}
setupSea()
const movement=e=>{
 if(calm.matches||!visible||!host.offsetWidth)return
 const box=host.getBoundingClientRect()
 aim.x=Math.tanh((e.clientX-box.left-box.width*.48)/box.width*1.6)
 aim.y=Math.tanh((e.clientY-box.top-box.height*.42)/box.height*1.75)
}
window.addEventListener('pointermove',movement,{passive:true})
window.addEventListener('pointerdown',movement,{passive:true})
document.documentElement.addEventListener('pointerleave',()=>{aim.x=aim.y=0})
host.onpointerenter=()=>{waveUntil=performance.now()/1000+1}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-board],.fav')
 if(!b)return
 arm=b.matches('.fav')?'thumb':({new:'point',saved:'thumb',potential:'chin',rating:'thumb',realized:'point'}[b.dataset.board]||'hug')
})
function draw(ms){
 requested=0
 if(!visible||document.hidden)return
 if(ms-last<32&&!calm.matches){schedule();return}
 const t=calm.matches?0:ms/1000
 const step=1-Math.exp(-Math.min(ms-last,100)*.012)
 last=ms
 for(const k of ['x','y'])gaze[k]=calm.matches?0:gaze[k]+(aim[k]-gaze[k])*step
 if(svg){
  if(t>blinkNext+.135)blinkNext=t+3.9
  applyCarolSpinePose(svg,{t,armPose:!calm.matches&&t<waveUntil?'wave':arm,eye:'normal',mouth:'smile',blink:t>blinkNext,
   gazeX:gaze.x,gazeY:gaze.y})
  for(const [el,base] of eyes)el.setAttribute('transform','translate('+(gaze.x*5).toFixed(2)+' '+(gaze.y*4).toFixed(2)+') '+base)
 }
 if(canvas)frame.style.setProperty('--px',(gaze.x*11).toFixed(2)+'px')
 if(canvas)frame.style.setProperty('--py',(gaze.y*6).toFixed(2)+'px')
 if(sea&&!calm.matches)sea(t,gaze)
 if(!calm.matches)schedule()
}
function schedule(){if(!requested&&visible&&!document.hidden)requested=requestAnimationFrame(draw)}
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule()}).observe(frame)
document.addEventListener('visibilitychange',schedule)
calm.onchange=()=>{setupSea();schedule()}
fetch('carol/carol_spine.svg').then(r=>r.text()).then(text=>{
 const root=new DOMParser().parseFromString(text,'image/svg+xml').documentElement
 if(!root.querySelector('#head-group'))return
 root.setAttribute('aria-hidden','true')
 svg=document.importNode(root,true)
 eyes=Array.from(svg.querySelectorAll('#eyes-normal g use'),el=>[el,el.getAttribute('transform')])
 host.replaceChildren(svg)
 schedule()
}).catch(()=>{ /* 静态立绘仍可点按 */ })
