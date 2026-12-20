// Orthographic strip under the skyline. Ray depth compresses the waves at the horizon.
const fragment=`
precision highp float;
uniform vec2 size, gaze;
uniform float time;
float hash(vec2 p){
 vec3 v=fract(vec3(p.xyx)*vec3(.1231,.1432,.1657));
 v+=dot(v,v.zxy+19.19);
 return fract((v.x+v.z)*v.y);
}
float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 float depth=1.-uv.y;
 float t=time*.43;
 vec2 p=vec2((uv.x-.5)*size.x/size.y,5.)/(depth+.46);
 p.x+=.12*gaze.x;
 float sea=noise(p*vec2(1.6,6.)+vec2(t,-t));
 float line=noise(p*vec2(3.,16.)+vec2(-t,sea*1.7+t))*.54+sea*.46;
 float sparkle=noise(p*vec2(6.,33.)+vec2(.4*t,-t+line*4.));
 float dx=(uv.x-.435-.035*gaze.x)*size.x/size.y;
 float glitter=exp(-abs(dx)*1.75);
 vec3 col=mix(vec3(.026,.62,.68),vec3(.008,.165,.266),smoothstep(.0,.97,depth));
 col+=vec3(.039,.23,.22)*(line-.32);
 col+=vec3(.25,.55,.49)*smoothstep(.68,.77,line+.18*glitter);
 col+=vec3(.68,1.,.86)*smoothstep(.83,.96,sparkle*.55+line*.45+.19*glitter);
 float w=abs(sin(p.x*4.+t+sea*4.)+sin(p.y*6.-t+line*2.));
 col+=vec3(.0,.28,.22)*pow(1.-smoothstep(.0,.13,w),2.)*depth;
 col+=vec3(.1,.6,.42)*glitter*(1.-depth);
 col+=vec3(.6,.95,.8)*exp(-depth*55.);
 gl_FragColor=vec4(col,1.);
}`
export function createSea(c,source=fragment,maxScale=1.5){
 const gl=c.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'})
 if(!gl)return null
 const program=gl.createProgram()
 for(const [type,src] of [[gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'],[gl.FRAGMENT_SHADER,source]]){
  const shader=gl.createShader(type)
  gl.shaderSource(shader,src);gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){console.warn(gl.getShaderInfoLog(shader));return null}
  gl.attachShader(program,shader)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null
 gl.useProgram(program)
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
 const p=gl.getAttribLocation(program,'p')
 gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0)
 const loc=k=>gl.getUniformLocation(program,k)
 const size=loc('size'),time=loc('time'),look=loc('gaze')
 const fit=()=>{
  const ratio=Math.min(maxScale,devicePixelRatio,2200/innerWidth)
  c.width=Math.max(1,Math.round(c.clientWidth*ratio))
  c.height=Math.max(1,Math.round(c.clientHeight*ratio))
  gl.viewport(0,0,c.width,c.height);gl.uniform2f(size,c.width,c.height)
 }
 new ResizeObserver(fit).observe(c)
 fit()
 c.addEventListener('webglcontextlost',()=>{c.hidden=true})
 return (t,gaze)=>{gl.uniform1f(time,t);gl.uniform2f(look,gaze.x,gaze.y);gl.drawArrays(gl.TRIANGLES,0,3)}
}
