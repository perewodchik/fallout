// Живой огонь: языки на шейдере (шум, красно-оранжевая раскраска), искры, чёрный дым — и взрыв с обломками.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { V3 } from './Vault';

const noRay = () => {};
const NOISE = `float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.03+11.7;a*=.5;}return v;}`;
// полотно повёрнуто к камере вокруг вертикали: позиция и размер — из матрицы меша
const VERT = `varying vec2 vUv; void main(){ vUv=uv; vec3 c=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; float sx=length(modelMatrix[0].xyz), sy=length(modelMatrix[1].xyz); vec3 to=cameraPosition-c; vec3 r=normalize(vec3(to.z,0.,-to.x)); vec3 w=c+r*position.x*sx+vec3(0.,(position.y+.5)*sy,0.); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const FLAME = `varying vec2 vUv; uniform float t,seed,k; ${NOISE}
void main(){ vec2 u=vUv; float y=u.y; float a=fb(vec2(u.x*2.6+seed,y*1.9-t*1.35)), b=fb(vec2(u.x*5.5-seed,y*4.2-t*2.7));
  float x=(u.x-.5)*2.+(a-.5)*1.1*y+(b-.5)*.35; float w=mix(.82,.05,pow(y,.8)); float body=1.-abs(x)/max(w,.02);
  float f=body*1.1+(b-.45)*1.2*(.35+y)-(1.-k)*1.4; f*=smoothstep(0.,.16,y-(b-.4)*.14)*(1.-smoothstep(.72,1.,y+(a-.5)*.4)); f=clamp(f,0.,1.);
  vec3 c=mix(vec3(.32,.015,0.),vec3(.95,.1,.01),smoothstep(.04,.3,f)); c=mix(c,vec3(1.,.17,.012),smoothstep(.26,.6,f)); c=mix(c,vec3(1.,.46,.06),smoothstep(.62,1.,f)*(1.-y*.8));
  float al=smoothstep(.03,.3,f); if(al<.01) discard; gl_FragColor=vec4(c*(1.1+f*.9),al);
#include <colorspace_fragment>
}`;
const SMOKE = `varying vec2 vUv; uniform float t,seed,k; ${NOISE}
void main(){ vec2 u=vUv; float y=u.y, a=fb(vec2(u.x*2.+seed,y*2.2-t*.55)), b=fb(vec2(u.x*4.3+seed*2.,y*3.8-t*.9)); float x=(u.x-.5)*2.+(a-.5)*.9; float f=(1.-abs(x)/mix(.35,.95,y))*smoothstep(.0,.25,y)*(1.-smoothstep(.45,1.,y)); f*=.35+b*1.2; gl_FragColor=vec4(vec3(.035,.03,.028)+vec3(.35,.07,.01)*(1.-smoothstep(0.,.4,y)),clamp(f,0.,1.)*.62*k); }`;
const plane = new THREE.PlaneGeometry(1, 1);
const mat = (frag: string, seed: number) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: { t: { value: 0 }, seed: { value: seed }, k: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

/** Очаг: x, y, z — где горит, ширина и высота пламени */
export type Hearth = [number, number, number, number, number];
/** Огонь в нескольких очагах. level() — сила 0–1 (0 — потушен), очаги гаснут по очереди с конца */
export function Fire({ at, level, smoke = true }: { at: Hearth[]; level: () => number; smoke?: boolean }) {
  const root = useRef<THREE.Group>(null!), off = useRef(1);
  const kit = useMemo(() => {
    const g = new THREE.Group(), flames: { m: THREE.ShaderMaterial; i: number }[] = [];
    at.forEach(([x, y, z, w, h], i) => {
      for (let j = 0; j < 3; j++) { const m = mat(FLAME, i * 3.7 + j * 1.9), q = new THREE.Mesh(plane, m); q.position.set(x + (j - 1) * w * 0.28, y, z + (j % 2 ? 0.07 : -0.03)); q.scale.set(w * (j === 1 ? 1 : 0.7), h * (j === 1 ? 1 : 0.68), 1); q.raycast = noRay; q.frustumCulled = false; q.renderOrder = 4 + j; g.add(q); flames.push({ m, i }); }
      if (smoke) { const m = mat(SMOKE, i * 5.1), q = new THREE.Mesh(plane, m); q.position.set(x, y + h * 0.45, z); q.scale.set(w * 1.9, Math.min(3.9 - y - h * 0.45, h * 2.2), 1); q.raycast = noRay; q.frustumCulled = false; q.renderOrder = 3; g.add(q); flames.push({ m, i }); }
    });
    const N = at.length * 14, pos = new Float32Array(N * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ff7a20', size: 0.028, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending })); pts.frustumCulled = false; pts.raycast = noRay; g.add(pts);
    return { g, flames, pos, geo, N };
  }, [at, smoke]);
  useEffect(() => () => { for (const f of kit.flames) f.m.dispose(); kit.geo.dispose(); }, [kit]);
  useFrame(({ clock }, dt) => {
    const k = level(); off.current += (k - off.current) * (1 - Math.exp(-dt * 5)); root.current.visible = off.current > 0.02; if (!root.current.visible) return;
    const t = clock.elapsedTime, n = at.length; for (const f of kit.flames) { f.m.uniforms.t.value = t; f.m.uniforms.k.value = THREE.MathUtils.clamp(off.current * n - (n - 1 - f.i) * 0.8, 0, 1); }
    for (let i = 0; i < kit.N; i++) { const h = at[i % n], q = (t * (0.35 + (i % 5) * 0.09) + i * 0.37) % 1, live = i / kit.N < off.current; kit.pos[i * 3] = h[0] + Math.sin(i * 7.1 + t * 1.7) * h[3] * 0.4 * (0.4 + q); kit.pos[i * 3 + 1] = live ? h[1] + q * h[4] * 1.7 : -5; kit.pos[i * 3 + 2] = h[2] + Math.cos(i * 3.3 + t * 1.3) * 0.22; }
    kit.geo.attributes.position.needsUpdate = true;
  });
  // языки пламени и дым — плоскости-спрайты, не стены: проверка мира их не режет (коробку даёт само кострище или очаг)
  return <group ref={root} userData={{ passable: true }}><primitive object={kit.g} /></group>;
}

// Огонь живёт первую треть, дальше клубы остывают в бурый дым и рвутся. Край мягкий: у силуэта шара прозрачность падает, иначе он читается твёрдым куполом
const BALL = `varying vec3 vP,vN,vV; uniform float t,seed,k; ${NOISE}
void main(){ float a=fb(vP.xy*2.6+seed+t*.5), b=fb(vP.zy*3.6-seed-t*.7), f=a*.6+b*.6, heat=pow(1.-k,2.2), h=f*heat*1.55;
 vec3 c=mix(vec3(.2,.16,.13)*(.55+f*.8),vec3(.62,.2,.06),smoothstep(.12,.42,h)); c=mix(c,vec3(1.,.52,.16),smoothstep(.38,.75,h)); c=mix(c,vec3(1.,.9,.66),smoothstep(.75,1.15,h));
 float rim=abs(dot(normalize(vN),normalize(vV))), edge=smoothstep(.12,.75,rim+(f-.55)*.9), torn=smoothstep(k*.6-.1,k*.6+.3,f+.1);
 gl_FragColor=vec4(c*(1.+heat*.45),edge*torn*mix(.8,.97,heat)*(1.-smoothstep(.6,1.,k))); }`;
const BVERT = `varying vec3 vP,vN,vV; uniform float t,seed,k; ${NOISE} void main(){ vP=position; float d=(fb(position.xy*3.4+seed+t*.25)+fb(position.yz*3.4-seed)+fb(position.zx*3.4+seed*1.7))*.667; vec4 v=modelViewMatrix*vec4(position*(.72+d*.42)+vec3(0.,k*.25,0.),1.); vN=normalMatrix*position; vV=-v.xyz; gl_Position=projectionMatrix*v; }`;
/** Взрывы по команде: клубящийся огненный шар, искры, обломки. go(x, y, z, r) */
export function makeBlasts(count = 2) {
  const root = new THREE.Group(), geo = new THREE.IcosahedronGeometry(1, 5), chunk = new THREE.BoxGeometry(0.07, 0.05, 0.1), dark = new THREE.MeshStandardMaterial({ color: '#1c1a18', roughness: 0.9 });
  const pool = Array.from({ length: count }, (_, i) => {
    const m = new THREE.ShaderMaterial({ vertexShader: BVERT, fragmentShader: BALL, uniforms: { t: { value: 0 }, seed: { value: i * 4.3 }, k: { value: 1 } }, transparent: true, depthWrite: false, toneMapped: false }), ball = new THREE.Mesh(geo, m); ball.raycast = noRay;
    const N = 46, pos = new Float32Array(N * 3), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const sparks = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#ffb040', size: 0.05, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sparks.frustumCulled = false; sparks.raycast = noRay;
    const bits = new THREE.InstancedMesh(chunk, dark, 16); bits.frustumCulled = false; bits.raycast = noRay; const g = new THREE.Group(); g.add(ball, sparks, bits); g.visible = false; root.add(g);
    return { g, ball, m, sparks, pos, pg, bits, N, t: 9, r: 1, floor: 0, v: Array.from({ length: N }, () => new THREE.Vector3()) };
  });
  let next = 0; const M4 = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  return {
    root,
    go(x: number, y: number, z: number, r = 1, floor = 0) { const b = pool[next++ % pool.length]; b.t = 0; b.r = r; b.floor = floor - y; b.g.position.set(x, y, z); b.g.visible = true; b.m.uniforms.seed.value = Math.random() * 50; for (const v of b.v) { const a = Math.random() * 6.3, u = Math.random() * 1.5 - 0.4; v.set(Math.cos(a), u, Math.sin(a)).normalize().multiplyScalar((2 + Math.random() * 5) * Math.sqrt(r)); } },
    update(dt: number) {
      for (const b of pool) {
        if (!b.g.visible) continue; b.t += dt; const k = Math.min(1, b.t / (0.9 + b.r * 0.25)); b.ball.visible = k < 1; b.m.uniforms.k.value = k; b.m.uniforms.t.value = b.t; b.ball.scale.setScalar(b.r * (0.25 + 0.85 * (1 - Math.exp(-b.t * 9)) + b.t * 0.15)); b.ball.position.y = b.t * 0.5;
        const at = (v: THREE.Vector3, g: number) => { const d = (1 - Math.exp(-b.t * 2)) / 2; p.set(v.x * d, v.y * d - g * b.t * b.t, v.z * d); if (p.y < b.floor + 0.03) p.y = b.floor + 0.03; };
        b.v.forEach((v, i) => { at(v, 2.4); p.toArray(b.pos, i * 3); }); b.pg.attributes.position.needsUpdate = true; (b.sparks.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - b.t / 1.3);
        for (let i = 0; i < 16; i++) { at(b.v[i], 4); const spin = p.y > b.floor + 0.04 ? b.t * 12 : i; b.bits.setMatrixAt(i, M4.compose(p, q.setFromEuler(e.set(spin, i, spin * 0.7)), one)); } b.bits.instanceMatrix.needsUpdate = true;
        if (b.t > 6) b.g.visible = false;
      }
    },
  };
}
export type { V3 };
