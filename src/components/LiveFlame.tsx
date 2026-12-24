import { useEffect, useRef } from 'react'
import { Flame } from './icons'
import { reducedMotion } from '../lib/motion'

/** Fire for the small streak icons: `color={FIRE}`. Drawn from the gradient in <FireDefs/>, mounted once in App. */
export const FIRE = 'url(#fire)'
export function FireDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <linearGradient id="fire" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stopColor="#ff9a3c" />
        <stop offset="1" stopColor="#ff4a1c" />
      </linearGradient>
    </svg>
  )
}

const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}'
// Heat is a teardrop pushed about by noise that rises through it, more towards the tip; colour is read from heat,
// cream core to amber, orange and a red rim, with a soft halo behind.
const FRAG = `precision highp float;
varying vec2 v;uniform float t;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n(p)*.6+n(p*2.03+7.)*.27+n(p*4.1+3.)*.09;}
void main(){
  float y=v.y*1.06+.92;
  vec2 q=vec2(v.x*1.5,y*1.15-t*1.25);
  float d=fbm(q+vec2(0.,.55)*fbm(q*1.4+vec2(3.,-t*.4)))-.5;
  float x=v.x*1.2+d*1.05*smoothstep(.05,1.5,y)+sin(t*1.3-y*2.6)*.06*y;
  float up=y<.5?(.5-y)/.5:(y-.5)/1.22;
  float wide=.6*(1.-.66*smoothstep(.3,1.55,y));
  float body=1.-length(vec2(x/wide,up));
  float lick=fbm(vec2(v.x*2.7+9.,y*1.35-t*1.8))-.5;
  float heat=body*1.25+lick*1.1*smoothstep(.25,1.35,y);
  heat-=smoothstep(1.55,1.95,y)*.9;
  float A=smoothstep(0.,.045,heat);
  vec3 c=mix(vec3(.86,.05,.16),vec3(1.,.25,.1),smoothstep(0.,.2,heat));
  c=mix(c,vec3(1.,.5,.08),smoothstep(.16,.46,heat));
  c=mix(c,vec3(1.,.77,.24),smoothstep(.42,.78,heat));
  c=mix(c,vec3(1.,.97,.84),smoothstep(.74,1.12,heat));
  float r=length((v+vec2(0.,.3))*vec2(1.15,.9));
  float halo=pow(max(0.,1.-r),2.)*.5*smoothstep(1.,.6,max(abs(v.x),abs(v.y)));
  gl_FragColor=vec4(c*A+vec3(1.,.33,.1)*halo*(1.-A),A+halo*.35*(1.-A));
}`

function start(canvas: HTMLCanvasElement): (() => void) | undefined {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) return
  const prog = gl.createProgram()!
  for (const [type, src] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, FRAG],
  ] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    gl.attachShader(prog, s)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
  gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  const time = gl.getUniformLocation(prog, 't')
  const from = performance.now()
  let raf = 0
  const frame = (now: number) => {
    gl.uniform1f(time, 4 + (now - from) / 1000)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!reducedMotion()) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(raf)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

/** The streak flame, really burning (drawn on the GPU); a flat grey one at zero. */
export function LiveFlame({ size = 150, lit }: { size?: number; lit: boolean }) {
  const host = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!lit || !host.current) return
    // a fresh canvas per run: a context that was released can't be reused
    const canvas = document.createElement('canvas')
    const px = Math.round(size * Math.min(2.5, devicePixelRatio || 1))
    canvas.width = canvas.height = px
    const stop = start(canvas)
    if (!stop) return
    const el = host.current
    el.append(canvas)
    el.classList.add('burning')
    // the phone may take the GPU back while the app is in the background: show the drawn flame instead of nothing
    canvas.addEventListener('webglcontextlost', () => el.classList.remove('burning'), { once: true })
    return () => {
      stop()
      canvas.remove()
      el.classList.remove('burning')
    }
  }, [lit, size])
  return (
    <span ref={host} className={`flame ${lit ? 'lit' : ''}`} style={{ width: size, height: size }} aria-hidden>
      <Flame size={size * 0.62} color={lit ? FIRE : 'var(--surface-3)'} />
    </span>
  )
}
