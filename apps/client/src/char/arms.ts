// Руки держат ствол: кисти ставятся на рукоять и цевьё, локоть и плечо считаются сами (двухзвенная обратная кинематика).
// Кость кисти: +y — к пальцам, +z — вверх при хвате рукояти; ладонь правой смотрит в −x, левой — в +x.
import * as THREE from 'three';

/** Где под стволом ложится левая рука у длинных (вдоль ствола, вверх — от рукояти) */
export const FOREND: Record<string, [number, number]> = { smg: [0.2, 0.0], rifle: [0.3, 0.02], tesla: [0.3, 0.02], hunting: [0.3, 0.03], sawnoff: [0.2, 0.04], shotgun: [0.34, 0.05] };

export const CUP: [number, number] = [0.045, -0.055];

export function armRig(root: THREE.Object3D) {
  const B = (n: string) => root.getObjectByName(n)!, arm = (s: 'l' | 'r') => ({ up: B('upperarm_' + s), lo: B('lowerarm_' + s), hand: B('hand_' + s) }), L = arm('l'), R = arm('r');
  const fingers = ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap(f => ['01', '02', '03'].map(i => [B(`${f}_${i}_r`), B(`${f}_${i}_l`)])).filter(p => p[0] && p[1]);
  const v = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), S = v(), E = v(), W = v(), D = v(), P = v(), A = v(), N = v(), q = Q(), qp = Q(), sc = v(), m4 = new THREE.Matrix4(), g4 = new THREE.Matrix4();
  const aim = (b: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => { q.setFromUnitVectors(from.normalize(), to.normalize()); b.parent!.getWorldQuaternion(qp); b.quaternion.premultiply(qp.clone().invert().multiply(q).multiply(qp)); b.updateMatrixWorld(true); };
  /** Кисть — в точку T с поворотом rot; локоть смотрит по pole (всё — в мире) */
  const ik = (a: typeof L, T: THREE.Vector3, rot: THREE.Quaternion, pole: THREE.Vector3) => {
    a.up.getWorldPosition(S); a.lo.getWorldPosition(E); a.hand.getWorldPosition(W); const l1 = S.distanceTo(E), l2 = E.distanceTo(W);
    D.subVectors(T, S); const d = THREE.MathUtils.clamp(D.length(), 0.12, (l1 + l2) * 0.995); D.normalize(); N.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
    const c = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), s = Math.sqrt(1 - c * c); P.copy(S).addScaledVector(D, l1 * c).addScaledVector(N, l1 * s);
    aim(a.up, A.subVectors(E, S), N.subVectors(P, S)); a.lo.getWorldPosition(E); a.hand.getWorldPosition(W); aim(a.lo, A.subVectors(W, E), N.copy(D).multiplyScalar(d).add(S).sub(E));
    a.hand.parent!.getWorldQuaternion(qp); a.hand.quaternion.copy(qp.invert().multiply(rot)); a.hand.updateMatrixWorld(true);
  };
  const lp = v(), lq = Q(), rp = v(), rot = Q(), pole = v(), x = v(), y = v(), z = v(), fwd = v(), up = v(), side = v(), bq = Q();
  const fistL = () => { for (const [r, l] of fingers) l.quaternion.set(r.quaternion.x, -r.quaternion.y, -r.quaternion.z, r.quaternion.w); };
  return {
    L, R,
    /** Одна рука: кисть в точку p, пальцы по dir, upv — куда смотрит тыльная сторона */
    reach(side: 'L' | 'R', p: THREE.Vector3, dir: THREE.Vector3, upv: THREE.Vector3) { const s = side === 'R' ? 1 : -1; root.getWorldQuaternion(bq); y.copy(dir).normalize(); z.copy(upv).addScaledVector(y, -upv.dot(y)).normalize(); x.crossVectors(y, z).normalize(); rot.setFromRotationMatrix(m4.makeBasis(x, y, z)); ik(side === 'R' ? R : L, p, rot, pole.set(-s * 0.9, -0.6, -0.1).applyQuaternion(bq)); },
    /** Бег: согнутые руки ходят вперёд-назад навстречу ногам. sw −1…1 (1 — правая впереди), k — доля поверх клипа, amp — размах, gun — в правой пистолет */
    run(sw: number, k: number, amp: number, gun: boolean) {
      root.getWorldQuaternion(bq); const K = root.scale.x; if (!gun) for (const i of ['01', '02', '03']) B(`index_${i}_r`).quaternion.slerp(B(`middle_${i}_r`).quaternion, k);
      for (const [a, s] of [[R, 1], [L, -1]] as const) {
        const f = THREE.MathUtils.clamp(sw * s, -1, 1), u = (f + 1) / 2, ga = gun && s === 1 ? 0.55 : 1;   // u: 0 — кулак у бедра сзади, 1 — перед грудью
        a.up.getWorldPosition(P); lp.set(-s * (0.07 - 0.1 * u), THREE.MathUtils.lerp(-0.4, -0.2, 0.5 + (u - 0.5) * amp), THREE.MathUtils.lerp(-0.1, 0.3, 0.5 + (u - 0.5) * amp * ga)).multiplyScalar(K).applyQuaternion(bq).add(P);
        y.set(s * 0.22 * u, gun && s === 1 ? -0.1 : 0.15 + 0.5 * u - 0.3 * (1 - u), 1).normalize().applyQuaternion(bq); z.set(0, 1, gun && s === 1 ? 0 : -0.3).applyQuaternion(bq); z.addScaledVector(y, -z.dot(y)).normalize(); x.crossVectors(y, z).normalize(); rot.setFromRotationMatrix(m4.makeBasis(x, y, z));
        if (k < 1) { lp.lerp(a.hand.getWorldPosition(rp), 1 - k); rot.slerp(a.hand.getWorldQuaternion(lq), 1 - k); }
        ik(a, lp, rot, pole.set(-s * 0.4, -0.5, -1).applyQuaternion(bq));
      }
      if (!gun) { if (k > 0.5) fistL(); }
    },
    /** Кулаки: куда смотрит и где каждый (мир); tilt — поворот запястья */
    fists(pr: THREE.Vector3, dr: THREE.Vector3, pl: THREE.Vector3, dl: THREE.Vector3, upv: THREE.Vector3, tilt = 0.5) {
      root.getWorldQuaternion(bq); for (const i of ['01', '02', '03']) B(`index_${i}_r`).quaternion.copy(B(`middle_${i}_r`).quaternion); fistL();   // в стойке набора указательный лежит на спуске — в кулаке он согнут
      for (const [a, p, d, s] of [[R, pr, dr, 1], [L, pl, dl, -1]] as const) {
        y.copy(d).normalize(); z.copy(upv).addScaledVector(y, -upv.dot(y)).normalize(); x.crossVectors(y, z).normalize(); rot.setFromRotationMatrix(m4.makeBasis(x, y, z)); rot.premultiply(q.setFromAxisAngle(y, -s * tilt));
        ik(a, p, rot, pole.set(-s * 0.7, -1, -0.1).applyQuaternion(bq));
      }
    },
    /** Поставить ствол gun (объект в правой кисти) в want (мир). left — точка цевья в осях ствола; CUP — обхватить правую кисть на рукояти пистолета; k — доля поверх текущей позы; away — левая ушла за магазином */
    hold(gun: THREE.Object3D, want: THREE.Matrix4, left: [number, number], k = 1, away = 0) {
      root.getWorldQuaternion(bq); gun.updateMatrix(); gun.children[0].updateMatrix(); R.hand.getWorldScale(sc); g4.multiplyMatrices(gun.matrix, gun.children[0].matrix); for (let i = 0; i < 3; i++) g4.elements[12 + i] *= sc.getComponent(i);
      m4.copy(want).multiply(g4.invert()).decompose(rp, rot, sc);
      const cup = left === CUP;   // ладонь под цевьём (или сбоку от рукояти), пальцы вперёд и вокруг
        want.extractBasis(fwd, up, side); fwd.normalize(); up.normalize(); side.normalize();
        x.copy(up).multiplyScalar(cup ? 0.42 : 0.72).addScaledVector(side, cup ? 0.9 : 0.69); y.copy(fwd).multiplyScalar(0.8).addScaledVector(side, cup ? 0.45 : 0.42).addScaledVector(up, cup ? 0.1 : -0.42); z.crossVectors(x, y).normalize(); y.crossVectors(z, x).normalize(); x.normalize();
        lq.setFromRotationMatrix(m4.makeBasis(x, y, z)); lp.set(left[0], left[1], 0).applyMatrix4(want).addScaledVector(y, -0.085).addScaledVector(x, -0.035);
        fistL();
      if (away > 0) lp.add(pole.set(0.06, -0.3, -0.14).multiplyScalar(away).applyQuaternion(bq));
      if (k < 1) { rp.lerp(R.hand.getWorldPosition(P), 1 - k); lp.lerp(L.hand.getWorldPosition(P), 1 - k); rot.slerp(R.hand.getWorldQuaternion(qp), 1 - k); lq.slerp(L.hand.getWorldQuaternion(qp), 1 - k); }
      ik(R, rp, rot, pole.set(-0.6, -1, -0.15).applyQuaternion(bq)); ik(L, lp, lq, pole.set(0.6, -1, -0.15).applyQuaternion(bq));
    },
  };
}
