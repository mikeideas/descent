// All-terrain skateboard (mountainboard): a flexy deck with kicked tips, grip tape and foot straps, two wide skate trucks
// and four big pneumatic tyres with treads. Built in code (no external asset). Origin = the ground under the board's centre;
// the board runs along z (nose toward -z).
import * as THREE from 'three/webgpu';

export const DECK_TOP = 0.56; // height of the deck surface above the ground, world units (rider's soles stand here)

export interface Board { group: THREE.Group; roll(dist: number): void; setShadow(on: boolean): void }

export function makeBoard(): Board {
  const group = new THREE.Group();
  const mats = {
    grip: new THREE.MeshStandardMaterial({ color: 0x1b1b1a, roughness: 0.95 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.6 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.35, metalness: 0.85 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.9 }),
    hub: new THREE.MeshStandardMaterial({ color: 0xd06a2a, roughness: 0.45, metalness: 0.3 }),
    strap: new THREE.MeshStandardMaterial({ color: 0x2b3a26, roughness: 0.85 }),
  };
  const meshes: THREE.Mesh[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = group) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); meshes.push(o); return o;
  };

  // Deck: a rounded slab bent up at both ends (kick), laminated wood edge with black grip on top.
  const L = 2.9, W = 0.78, T = 0.07, segs = 24;
  const deckGeo = new THREE.BoxGeometry(W, T, L, 6, 1, segs);
  {
    const p = deckGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = Math.abs(z) / (L / 2);
      const kick = u > 0.72 ? Math.pow((u - 0.72) / 0.28, 2) * 0.22 : 0;           // tips curl up
      const taper = 1 - 0.28 * Math.pow(Math.max(0, u - 0.55) / 0.45, 2);            // rounded nose and tail
      p.setXYZ(i, x * taper, y + kick - 0.03 * Math.cos(u * Math.PI / 2), z);
    }
    deckGeo.computeVertexNormals();
  }
  const deckY = DECK_TOP - T / 2;
  add(deckGeo, mats.wood, 0, deckY - 0.012, 0).scale.set(1.02, 0.7, 1.005);   // wood showing at the edge
  add(deckGeo, mats.grip, 0, deckY, 0);

  // Foot straps (bindings) over the front and back stance.
  for (const z of [-0.62, 0.62]) {
    const s = add(new THREE.TorusGeometry(0.3, 0.045, 6, 16, Math.PI), mats.strap, 0, DECK_TOP, z);
    s.rotation.y = Math.PI / 2; s.scale.set(1, 0.55, 1.25);
  }

  // Trucks and wheels.
  const R = 0.27, WW = 0.2, axle = 0.5;
  const wheels: THREE.Object3D[] = [];
  const tyreGeo = new THREE.CylinderGeometry(R, R, WW, 20, 1); tyreGeo.rotateZ(Math.PI / 2);
  {
    // tread: knobs pushed out of the tyre surface every other segment
    const p = tyreGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, y), r = Math.hypot(y, z);
      if (r > R * 0.9) { const k = 1 + 0.06 * (Math.sin(a * 10) > 0 ? 1 : 0); p.setY(i, y * k); p.setZ(i, z * k); }
    }
    tyreGeo.computeVertexNormals();
  }
  const hubGeo = new THREE.CylinderGeometry(R * 0.55, R * 0.55, WW * 1.04, 12); hubGeo.rotateZ(Math.PI / 2);
  for (const z of [-0.98, 0.98]) {
    add(new THREE.BoxGeometry(0.22, 0.14, 0.26), mats.metal, 0, DECK_TOP - T - 0.08, z);                   // baseplate and hanger
    const ax = add(new THREE.CylinderGeometry(0.035, 0.035, axle * 2 + WW, 8), mats.metal, 0, R, z); ax.rotation.z = Math.PI / 2;
    for (const x of [-axle - WW / 2, axle + WW / 2]) {
      const w = new THREE.Group(); w.position.set(x, R, z); group.add(w); wheels.push(w);
      add(tyreGeo, mats.tyre, 0, 0, 0, w); add(hubGeo, mats.hub, 0, 0, 0, w);
    }
  }
  let spin = 0;
  return {
    group,
    roll(dist: number) { spin -= dist / R; for (const w of wheels) w.rotation.x = spin; },
    setShadow(on: boolean) { for (const m of meshes) m.castShadow = on; },
  };
}
