// Пресеты героев и небольшие 3D-окна (портреты, голограммы) со своим рендерером.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCharacter, SKIN_TONES, HAIR_COLORS, TRIM_COLORS } from './character.js';

export const P1 = { name: 'Вася «Руль»', sex: 'm', beard: true, hair: 'Hair_SimpleParted', hairColor: HAIR_COLORS[1], skin: SKIN_TONES[2], trim: TRIM_COLORS[0], build: 0.7, height: 1.0 };
export const P2 = { name: 'Маша «Док»', sex: 'f', hair: 'Hair_Long', hairColor: HAIR_COLORS[3], skin: SKIN_TONES[3], trim: TRIM_COLORS[2], build: 0.35, height: 0.98 };
export const KLOD = { name: 'К.Л.О.Д.', sex: 'm', android: true, hair: '', skin: '#c9ced6', suit: '#2a2e35', trim: '#58e1ff', num: 'К', build: 0.45, height: 1.02 };
export const GUARD = { sex: 'm', hair: 'Hair_Buzzed', hairColor: HAIR_COLORS[0], skin: SKIN_TONES[1], suit: '#2f3540', trim: '#9aa4b2', build: 0.9, num: 'О', weapon: true };

export const hero = (base, extra = {}) => createCharacter({ ...base, ...extra });

/** Маленькое 3D-окно внутри HTML-элемента: отдельный WebGL-контекст с прозрачным фоном. */
export class MiniView {
  constructor(el, { fov = 30, env = true } = {}) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';
    el.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    if (env) this.scene.environment = new THREE.PMREMGenerator(this.renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.01, 50);
    this.resize();
  }
  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    if (this._w === w && this._h === h) return;
    this._w = w; this._h = h;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  render() { this.resize(); this.renderer.render(this.scene, this.camera); }
}

/** Материал голограммы браслета: янтарное свечение, френель, бегущие строки. */
export function holoMaterial() {
  const u = { uTime: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffb000', roughness: 1, metalness: 0, transparent: true, depthWrite: true });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = u.uTime;
    sh.fragmentShader = 'uniform float uTime;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2);
      float scan = 0.55 + 0.45 * sin(gl_FragCoord.y * 1.6 - uTime * 8.0);
      float band = smoothstep(0.0, 0.05, fract(gl_FragCoord.y * 0.004 - uTime * 0.25)) * 0.3 + 0.7;
      totalEmissiveRadiance *= (0.18 + fres * 1.6) * scan * band;
      diffuseColor.a = 0.35 + fres * 0.65;`);
  };
  m.userData.u = u;
  return m;
}
