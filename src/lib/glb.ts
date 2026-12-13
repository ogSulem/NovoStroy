import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { Member, Project } from './types';

const S = 0.001;

/** Build a real three.js scene from the generated members and export GLB. */
export async function exportGlb(p: Project, members: Member[], filename: string) {
  const root = new THREE.Group();
  root.name = p.name || 'NovoStroy';

  // Материалы те же, что в сцене: иначе в GLB стены, окна и полотно двери
  // сливались в один «деревянный» цвет и файл нельзя было показать заказчику.
  const lumberMat = new THREE.MeshStandardMaterial({ color: '#c8a97e', roughness: 0.85 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#efe3cf', roughness: 0.6 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#8a6a48', roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#5b4a95', roughness: 0.6, metalness: 0.15 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#b9b7b1', roughness: 0.95 });
  const deckMat = new THREE.MeshStandardMaterial({
    color: '#d8c3a0',
    roughness: 0.9,
    transparent: true,
    opacity: 0.55,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#8f52ff',
    transmission: 0.7,
    roughness: 0.1,
    transparent: true,
    opacity: 0.5,
  });

  const materialFor = (m: Member): THREE.Material => {
    switch (m.kind) {
      case 'glass':
        return glassMat;
      case 'leaf':
        return leafMat;
      case 'window':
        return frameMat;
      case 'roof':
      case 'ridgecap':
        return roofMat;
      case 'foundation':
      case 'pile':
      case 'skirt':
        return concreteMat;
      case 'frame':
        return m.opacity != null ? deckMat : lumberMat;
      default:
        return lumberMat;
    }
  };

  for (const m of members) {
    const geo = new THREE.BoxGeometry(m.s[0] * S, m.s[1] * S, m.s[2] * S);
    const mesh = new THREE.Mesh(geo, materialFor(m));
    mesh.position.set(m.c[0] * S, m.c[1] * S, m.c[2] * S);
    if (m.rot) {
      mesh.quaternion.setFromAxisAngle(new THREE.Vector3(...m.rot.axis), m.rot.angle);
    }
    // имя детали = роль из ведомости: в Revit/Blender файл сразу читается
    mesh.name = `${m.kind}${m.wall ? `-${m.wall}` : ''}`;
    mesh.userData = { kind: m.kind, wall: m.wall ?? null, layer: m.layer ?? null };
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
