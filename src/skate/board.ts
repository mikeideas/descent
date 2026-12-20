// A street skateboard at real size, built in code. Units are metres. Origin = the middle of the deck's top surface;
// the nose points toward -z, x is across (toward +x = the right edge looking at the nose), y up.
// Dimensions: 8.0" x 31.8" deck (0.203 x 0.808 m), 14.25" wheelbase (0.362 m), 53 mm wheels, deck top 0.105 m above the ground.
import * as THREE from 'three/webgpu';

export const DECK = { L: 0.808, W: 0.203, T: 0.012, TOP: 0.105, WHEELBASE: 0.362, WHEEL_R: 0.0265, KICK: 0.16 };

export interface SkateBoard { group: THREE.Group; roll(dist: number): void }

export function makeSkateBoard(): SkateBoard {
  const group = new THREE.Group();
  const grip = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.98 });
  const ply = new THREE.MeshStandardMaterial({ color: 0xd9b27c, roughness: 0.7 });
  const graphic = new THREE.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.3, metalness: 0.9 });
  const urethane = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.55 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = group) => {
    const o = new THREE.Mesh(g, m); o.castShadow = true; parent.add(o); return o;
  };

  // Deck: a thin slab, popsicle shape (round nose and tail), concave across, both ends kicked up from KICK metres before the tip.
  const { L, W, T } = DECK, flatHalf = L / 2 - DECK.KICK;
  const shape = new THREE.Shape();
  const r = W / 2, hz = L / 2 - r;
  shape.moveTo(-r, -hz); shape.lineTo(-r, hz); shape.absarc(0, hz, r, Math.PI, 0, true); shape.lineTo(r, -hz); shape.absarc(0, -hz, r, 0, Math.PI, true);
  const bend = (geo: THREE.BufferGeometry) => {
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), over = Math.max(0, Math.abs(z) - flatHalf);
      const kick = over > 0 ? Math.sin(Math.min(1, over / DECK.KICK) * Math.PI / 2) * over * 0.42 + over * over * 0.6 : 0;
      const concave = (x / r) * (x / r) * 0.006;
      p.setY(i, y + kick + concave);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const slab = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 14 });
  slab.rotateX(Math.PI / 2);                 // shape plane (x, y) -> (x, z); extrude goes down from y=0 to y=-T
  // more segments along z so the kicks bend smoothly
  const deck = bend(subdivideZ(slab, 40));
  add(deck, ply);
  const top = new THREE.ShapeGeometry(shape, 14); top.rotateX(-Math.PI / 2); top.translate(0, 0.0006, 0);
  add(bend(subdivideZ(top, 40)), grip);
  const bottom = new THREE.ShapeGeometry(shape, 14); bottom.rotateX(Math.PI / 2); bottom.translate(0, -T - 0.0006, 0);
  const bot = add(bend(subdivideZ(bottom, 40)), graphic); bot.scale.set(0.96, 1, 0.97);

  // Trucks: baseplate, hanger, axle; wheels.
  const wheels: THREE.Object3D[] = [];
  const wheelGeo = new THREE.CylinderGeometry(DECK.WHEEL_R, DECK.WHEEL_R, 0.032, 18); wheelGeo.rotateZ(Math.PI / 2);
  const axleY = -(DECK.TOP - DECK.WHEEL_R);  // axle height relative to the deck top
  for (const z of [-DECK.WHEELBASE / 2, DECK.WHEELBASE / 2]) {
    const base = add(new THREE.BoxGeometry(0.06, 0.008, 0.09), metal); base.position.set(0, -T - 0.004, z);
    const hanger = add(new THREE.BoxGeometry(0.15, 0.022, 0.03), metal); hanger.position.set(0, axleY + 0.012, z);
    const king = add(new THREE.CylinderGeometry(0.012, 0.014, 0.05, 8), metal); king.position.set(0, (axleY - T) / 2, z);
    const axle = add(new THREE.CylinderGeometry(0.004, 0.004, 0.215, 6), metal); axle.rotation.z = Math.PI / 2; axle.position.set(0, axleY, z);
    for (const x of [-0.092, 0.092]) {
      const w = new THREE.Group(); w.position.set(x, axleY, z); group.add(w); wheels.push(w); add(wheelGeo, urethane, w);
    }
  }
  let spin = 0;
  return { group, roll(dist: number) { spin -= dist / DECK.WHEEL_R; for (const w of wheels) w.rotation.x = spin; } };
}

/** Rebuild a geometry with extra cuts along z, so bending it along z is smooth (a non-indexed copy split into strips). */
function subdivideZ(src: THREE.BufferGeometry, cuts: number): THREE.BufferGeometry {
  let g = src.index ? src.toNonIndexed() : src.clone();
  for (let pass = 0; pass < 10; pass++) {
    const p = g.attributes.position as THREE.BufferAttribute, out: number[] = [];
    const maxLen = DECK.L / cuts;
    let split = false;
    for (let i = 0; i < p.count; i += 3) {
      const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k));
      // split the longest edge in z if it is too long
      let worst = -1, wl = maxLen;
      for (let e = 0; e < 3; e++) { const dz = Math.abs(v[e].z - v[(e + 1) % 3].z); if (dz > wl) { wl = dz; worst = e; } }
      if (worst < 0) { for (const q of v) out.push(q.x, q.y, q.z); continue; }
      split = true;
      const a = v[worst], b = v[(worst + 1) % 3], c = v[(worst + 2) % 3], m = a.clone().lerp(b, 0.5);
      out.push(a.x, a.y, a.z, m.x, m.y, m.z, c.x, c.y, c.z, m.x, m.y, m.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g = ng;
    if (!split) break;
  }
  return g;
}
