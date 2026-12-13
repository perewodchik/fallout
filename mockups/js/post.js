// Пост-обработка: bloom + цветокоррекция/зерно/виньетка/хроматика в одном проходе.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { renderer, QUALITY } from './core.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.05 }, uVignette: { value: 0.35 },
    uTint: { value: new THREE.Vector3(1.04, 1.0, 0.94) }, uSat: { value: 1.0 }, uContrast: { value: 1.06 }, uAberr: { value: 0.0012 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVignette, uSat, uContrast, uAberr; uniform vec3 uTint; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      vec3 c;
      c.r = texture2D(tDiffuse, vUv + d * uAberr).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv - d * uAberr).b;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat) * uTint;
      c = (c - 0.5) * uContrast + 0.5;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.85, length(d * vec2(1.25, 1.0)));
      c += (hash(vUv * 1000.0 + uTime) - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

export function createPost() {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.28, 0.55, 0.9);
  const output = new OutputPass();
  const grade = new ShaderPass(GradeShader);
  composer.addPass(renderPass); if (QUALITY.bloom) composer.addPass(bloom); composer.addPass(output); composer.addPass(grade);
  return {
    composer, bloom, grade,
    set(scene, camera, look = {}) {
      renderPass.scene = scene; renderPass.camera = camera;
      bloom.strength = look.bloom ?? 0.28;
      const u = grade.uniforms;
      u.uTint.value.set(...(look.tint ?? [1.04, 1.0, 0.94]));
      u.uSat.value = look.sat ?? 1.0; u.uContrast.value = look.contrast ?? 1.06;
      u.uVignette.value = look.vignette ?? 0.35; u.uGrain.value = look.grain ?? 0.045;
      renderer.toneMappingExposure = look.exposure ?? 1.0;
    },
    render(t) { grade.uniforms.uTime.value = t % 100; composer.render(); },
    resize() { composer.setSize(innerWidth, innerHeight); },
  };
}
