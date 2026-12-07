import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Project } from '../lib/types';
import { openingRect, wallFrames } from '../lib/geometry';

const S = 0.001;
const THICK = 48; // мм: толщина оболочки (ОСП + фасад)

/**
 * Оболочка дома для режима «Дом»: стены с настоящими проёмами и фронтонами.
 * Проёмы вырезаются из плоскости стены, поэтому окна и двери читаются как окна
 * и двери, а внутрь не «просвечивает» каркас.
 */
export default function HouseShell({
  project,
  theme,
  ghost = false,
}: {
  project: Project;
  theme: 'dark' | 'light';
  /** полупрозрачная оболочка: видно каркас, но дом читается целиком */
  ghost?: boolean;
}) {
  const meshes = useMemo(() => {
    const { house, openings, roof } = project;
    const H = house.wallHeight;
    const span = roof.ridge === 'X' ? house.widthY : house.lengthX;
    const rise = roof.enabled ? (span / 2) * Math.tan((roof.slope * Math.PI) / 180) : 0;
    const gables = roof.enabled ? (roof.ridge === 'X' ? ['B', 'D'] : ['A', 'C']) : [];
    const out: THREE.Mesh[] = [];

    for (const f of wallFrames(house)) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(f.length, 0);
      shape.lineTo(f.length, H);
      if (gables.includes(f.id)) {
        shape.lineTo(f.length / 2, H + rise);
        shape.lineTo(0, H);
      }
      shape.closePath();

      for (const o of openings.filter((op) => op.wall === f.id)) {
        const r = openingRect(o, f);
        const hole = new THREE.Path();
        hole.moveTo(r.x, r.z);
        hole.lineTo(r.x + r.w, r.z);
        hole.lineTo(r.x + r.w, r.z + r.h);
        hole.lineTo(r.x, r.z + r.h);
        hole.closePath();
        shape.holes.push(hole);
      }

      const geo = new THREE.ExtrudeGeometry(shape, { depth: THICK, bevelEnabled: false });
      geo.scale(S, S, S);

      // оси стены: X — вдоль стены, Y — вверх, Z — нормаль к стене (outward)
      const X = new THREE.Vector3(...f.dir);
      const Y = new THREE.Vector3(0, 1, 0);
      const Z = new THREE.Vector3().crossVectors(X, Y);
      const outward = new THREE.Vector3(...f.normal).dot(Z) > 0;

      const m = new THREE.Mesh(geo);
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
      m.position.set(f.origin[0] * S, 0, f.origin[2] * S);
      // оболочка всегда снаружи каркаса: наружу — от плоскости, внутрь — сдвигом на толщину
      if (!outward) m.position.add(Z.clone().multiplyScalar(-THICK * S));
      out.push(m);
    }
    return out;
  }, [project]);

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        // светлый фасад в обеих темах: дом должен читаться как дом,
        // а не растворяться в тёмном фоне сцены
        color: theme === 'dark' ? '#ded7ee' : '#f2edfb',
        roughness: 0.9,
        metalness: 0.02,
        side: THREE.DoubleSide,
        transparent: ghost,
        opacity: ghost ? 0.34 : 1,
        depthWrite: !ghost,
      }),
    [theme, ghost],
  );

  useEffect(() => () => meshes.forEach((m) => m.geometry.dispose()), [meshes]);

  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} material={material} />
      ))}
    </group>
  );
}
