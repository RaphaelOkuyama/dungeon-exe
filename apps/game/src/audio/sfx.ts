import type { GameEvent } from '@dungeon/engine';

/** Síntese procedural offline (Web Audio API). Sem arquivos externos e segura em ambientes headless. */
let ctx: AudioContext | null = null;
const lastPlayed = new Map<string, number>();

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => undefined);
  }
  return ctx.state === 'running' ? ctx : null;
}

function tone(
  ac: AudioContext,
  freq: number,
  dur: number,
  type: OscillatorType = 'sine',
  vol = 0.06,
  delay = 0,
  endFreq?: number,
) {
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export function playEventSfx(e: GameEvent, enabled: boolean, speed: number): void {
  if (!enabled || speed > 8) return;
  const now = performance.now();
  const minGap = e.type === 'ENTITY_ATTACKED' || e.type === 'RESOURCE_COLLECTED' ? 65 : 45;
  if (now - (lastPlayed.get(e.type) ?? 0) < minGap) return;
  const ac = getContext();
  if (!ac) return;
  lastPlayed.set(e.type, now);

  switch (e.type) {
    case 'ENTITY_ATTACKED':
      tone(ac, 240, 0.07, 'triangle', 0.05, 0, 110);
      break;
    case 'ATTACK_FAILED':
      tone(ac, 120, 0.09, 'sawtooth', 0.035, 0, 75);
      break;
    case 'RESOURCE_COLLECTED':
      tone(ac, 587, 0.08, 'sine', 0.045, 0, 880);
      break;
    case 'MATERIALIZED':
      tone(ac, e.ok ? 440 : 150, 0.12, e.ok ? 'triangle' : 'sawtooth', 0.045, 0, e.ok ? 660 : 90);
      break;
    case 'FUSION_DEFEATED':
      tone(ac, 110, 0.28, 'sawtooth', 0.08, 0, 48);
      tone(ac, 220, 0.24, 'triangle', 0.06, 0.04, 330);
      break;
    case 'CHAIN_REACTION': {
      const steps = Math.min(PENTATONIC.length, Math.max(4, e.size + 2));
      for (let i = 0; i < steps; i++) {
        tone(ac, PENTATONIC[i]!, 0.14, 'triangle', 0.055, i * 0.055);
      }
      break;
    }
    case 'LEVEL_UP':
    case 'TECHNOLOGY_UNLOCKED':
      tone(ac, 392, 0.12, 'triangle', 0.055, 0);
      tone(ac, 523.25, 0.16, 'triangle', 0.06, 0.08);
      tone(ac, 659.25, 0.22, 'sine', 0.06, 0.16);
      break;
    case 'HERO_DEFEATED':
      tone(ac, 220, 0.25, 'sawtooth', 0.05, 0, 95);
      break;
    default:
      break;
  }
}
