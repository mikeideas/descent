// The being's light: a state made of spectral lobes, not a hue. No looping, no color cycling.
// Events set target lobes; critically damped springs ease toward them. Pure TS (no three import) so it is testable.
export interface Lobe {
  center: number; // wavelength in nm, 380 to 700
  width: number;  // nm
  amp: number;    // 0 to 1
}

export type SpectrumEvent =
  | 'rest' | 'dive' | 'updraft' | 'graze' | 'dislodge' | 'water' | 'canopy'
  | 'squeeze' | 'stumble' | 'nearTiny' | 'valleyApproach';

const REST: Lobe[] = [{ center: 555, width: 40, amp: 0.8 }];

// Target lobe sets per event. Lobe counts are padded to equal length with amp 0.
export const TARGETS: Record<SpectrumEvent, Lobe[]> = {
  rest: REST,
  dive: [{ center: 470, width: 35, amp: 0.9 }, { center: 420, width: 25, amp: 0.5 }],
  updraft: [{ center: 600, width: 40, amp: 0.9 }, { center: 560, width: 30, amp: 0.5 }],
  graze: [{ center: 555, width: 40, amp: 0.8 }, { center: 620, width: 12, amp: 0.9 }],
  dislodge: [{ center: 450, width: 80, amp: 1 }, { center: 560, width: 80, amp: 1 }, { center: 640, width: 60, amp: 1 }],
  water: [{ center: 490, width: 30, amp: 0.8 }, { center: 520, width: 25, amp: 0.4 }],
  canopy: [{ center: 540, width: 25, amp: 0.45 }],
  squeeze: [{ center: 580, width: 15, amp: 0.7 }],
  stumble: [{ center: 650, width: 20, amp: 0.6 }],
  nearTiny: [{ center: 530, width: 60, amp: 0.8 }, { center: 600, width: 40, amp: 0.4 }],
  valleyApproach: [{ center: 600, width: 70, amp: 0.9 }, { center: 540, width: 60, amp: 0.7 }, { center: 480, width: 50, amp: 0.5 }],
};

const MAX_LOBES = 4;

export function wavelengthToRGB(nm: number): [number, number, number] {
  let r = 0, g = 0, b = 0;
  if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else if (nm <= 700) { r = 1; }
  const f = nm < 420 ? 0.3 + 0.7 * (nm - 380) / 40 : nm > 645 ? 0.3 + 0.7 * (700 - nm) / 55 : 1;
  return [r * f, g * f, b * f];
}

export function lobesToRGB(lobes: Lobe[]): [number, number, number] {
  let r = 0, g = 0, b = 0;
  for (const lobe of lobes) {
    for (let nm = 380; nm <= 700; nm += 10) {
      const w = lobe.amp * Math.exp(-0.5 * ((nm - lobe.center) / lobe.width) ** 2);
      const [lr, lg, lb] = wavelengthToRGB(nm);
      r += lr * w; g += lg * w; b += lb * w;
    }
  }
  const m = Math.max(r, g, b, 1e-6);
  return [r / m, g / m, b / m];
}

function pad(l: Lobe[]): Lobe[] {
  const out = l.map((x) => ({ ...x }));
  while (out.length < MAX_LOBES) out.push({ center: out[0]?.center ?? 555, width: out[0]?.width ?? 40, amp: 0 });
  return out;
}

export class Spectrum {
  lobes: Lobe[] = pad(REST);
  private target: Lobe[] = pad(REST);
  private vel: Lobe[] = pad(REST).map(() => ({ center: 0, width: 0, amp: 0 }));
  /** spring stiffness; higher is snappier. Damping is critical. */
  stiffness = 18;

  trigger(e: SpectrumEvent): void {
    this.target = pad(TARGETS[e]);
  }

  update(dt: number): void {
    const k = this.stiffness, c = 2 * Math.sqrt(k);
    for (let i = 0; i < MAX_LOBES; i++) {
      for (const key of ['center', 'width', 'amp'] as const) {
        const x = this.lobes[i][key], v = this.vel[i][key];
        const a = k * (this.target[i][key] - x) - c * v;
        this.vel[i][key] = v + a * dt;
        this.lobes[i][key] = x + this.vel[i][key] * dt;
      }
    }
  }

  toRGB(): [number, number, number] {
    return lobesToRGB(this.lobes);
  }
}
