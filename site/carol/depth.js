import {createSea} from './water.js'

// Refract a fan of light through the surface. Screen blending leaves the
// layer below intact when the illumination is zero.
const light=`
precision highp float;
uniform vec2 size,gaze;
uniform float time;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.13,73.7)))*1349.76);}
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 float d=1.-uv.y;
 float t=time*.34;
 float x=(uv.x-.42-.055*gaze.x)/(d+.86);
 float u=31.*x+sin(16.*x+t)*.58+sin(49.*x-1.3*t)*.18;
 float rays=.45+.32*sin(u*1.9+t)+.19*sin(3.*u-t)+.08*sin(10.*u+.45*t);
 vec2 p=(uv-.5)*vec2(size.x/size.y,1.);
 vec2 focus=p-vec2(gaze.x*size.x/size.y,gaze.y)*.5;
 float light=exp(-d*2.8)*max(0.,rays)*.65+.14*exp(-dot(focus,focus)*23.);
 vec3 rgb=vec3(.025,.55,.68)*light;
 // Particles move with two different currents.
 for(int i=0;i<2;i++){
  float n=float(i);
  vec2 q=p*(14.+12.*n)-vec2(.09*sin(t+p.y*6.+n),t*(.62-.23*n));
  float h=hash(floor(q));
  float r=length(fract(q)-.2-.57*vec2(h,fract(42.*h)));
  rgb+=vec3(.38,.96,1.)*(1.-smoothstep(.01,.052,r))*step(.76,h)*(.3+.24*sin(t*4.+h*105.));
 }
 gl_FragColor=vec4(rgb,1.);
}`
const canvas=document.querySelector('#rays')
const calm=matchMedia('(prefers-reduced-motion:reduce)')
const gaze={x:0,y:0},target={x:0,y:0}
let render,visible=false,last=0,frame=0
function update(){
 if(!visible||document.hidden||calm.matches||!render){
  cancelAnimationFrame(frame);frame=0
 }else if(!frame)frame=requestAnimationFrame(paint)
}
function paint(ms){
 frame=0
 if(ms-last>=48){
  last=ms
  for(const k of ['x','y'])gaze[k]+=(target[k]-gaze[k])*.14
  render(ms/1000,gaze)
 }
 update()
}
function setup(){
 if(!calm.matches&&!render)render=createSea(canvas,light,.65)
 canvas.hidden=calm.matches||!render
 update()
}
setup()
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update()}).observe(canvas)
addEventListener('pointermove',e=>{
 if(!visible||calm.matches)return
 const b=canvas.getBoundingClientRect()
 target.x=2*e.clientX/b.width-1
 target.y=1-2*(e.clientY-b.top)/b.height
},{passive:true})
calm.addEventListener('change',setup)
document.addEventListener('visibilitychange',update)
