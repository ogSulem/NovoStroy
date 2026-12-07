import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { Member, Project } from './types';

const S = 0.001;

/** Build a real three.js scene from the generated members and export GLB. */
export async function exportGlb(p: Project, members: Member[], filename: string) {
  const root = new THREE.Group();
  root.name = p.name || 'NovoStroy';

  const lumberMat = new THREE.MeshStandardMaterial({ color: '#c8a97e', roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#5b4a95', roughness: 0.6, metalness: 0.15 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#8f52ff',
    transmission: 0.7,
    roughness: 0.1,
    transparent: true,
    opacity: 0.5,
  });

  for (const m of members) {
    const geo = new THREE.BoxGeometry(m.s[0] * S, m.s[1] * S, m.s[2] * S);
    const mesh = new THREE.Mesh(
      geo,
      m.kind === 'glass' ? glassMat : m.kind === 'roof' ? roofMat : lumberMat,
    );
    mesh.position.set(m.c[0] * S, m.c[1] * S, m.c[2] * S);
    if (m.rot) {
      mesh.quaternion.setFromAxisAngle(new THREE.Vector3(...m.rot.axis), m.rot.angle);
    }
    mesh.name = `${m.kind}${m.wall ? `-${m.wall}` : ''}`;
    root.add(mesh);
  }

  const exporter = new GLTFExporter();
  const result = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      root,
      (out) => resolve(out as ArrayBuffer),
      (err) => reject(err),
      { binary: true },
    );
  });

  const blob = new Blob([result], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.glb') ? filename : `${filename}.glb`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
