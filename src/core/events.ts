// Tiny typed event bus. Gameplay emits, spectrum/audio/camera listen. No cross-imports between systems.
import type { SpectrumEvent } from '../spectrum';

export interface GameEvents {
  spectrum: SpectrumEvent;
  graze: { speed: number };
  dislodge: { mass: number };
}

type Handler<T> = (payload: T) => void;

export class Bus {
  private handlers: { [K in keyof GameEvents]?: Handler<GameEvents[K]>[] } = {};

  on<K extends keyof GameEvents>(type: K, h: Handler<GameEvents[K]>): () => void {
    const list = (this.handlers[type] ??= []) as Handler<GameEvents[K]>[];
    list.push(h);
    return () => {
      const i = list.indexOf(h);
      if (i >= 0) list.splice(i, 1);
    };
  }

  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    (this.handlers[type] as Handler<GameEvents[K]>[] | undefined)?.forEach((h) => h(payload));
  }
}
