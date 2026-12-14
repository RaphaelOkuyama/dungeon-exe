import { describe, expect, it } from 'vitest';
import { CONFIG } from '@dungeon/engine';
import { Session } from './session';

const LOOP = 'while True:\n    attack()\n    collect()';

/** Joga como um iniciante: attack → compra collect → ... → compra while → automação. */
function playthrough(seed = 1) {
  const s = new Session(undefined, seed);
  s.runCode('attack()');
  s.advance(1000);
  expect(s.runState).toBe('COMPLETED');
  expect(s.world.state.coins).toBe(1);
  expect(s.buy('collect').ok).toBe(true);
  for (let i = 0; i < 5; i++) {
    s.runCode('attack()\ncollect()');
    s.advance(1000);
  }
  expect(s.world.state.coins).toBeGreaterThanOrEqual(5);
  expect(s.buy('while').ok).toBe(true);
  s.runCode(LOOP);
  s.advance(3000);
  return s;
}

describe('Session', () => {
  it('progressão de zero até a automação funciona e é determinística', () => {
    const a = playthrough();
    const b = playthrough();
    expect(a.runState).toBe('RUNNING');
    expect(a.world.state.jelly).toBeGreaterThan(5);
    expect(JSON.stringify(a.world.state)).toBe(JSON.stringify(b.world.state));
  });
  it('1ª rodada de attack() leva 100 ticks simulados', () => {
    const s = new Session();
    s.runCode('attack()');
    s.advance(99);
    expect(s.runState).toBe('RUNNING');
    s.advance(10);
    expect(s.runState).toBe('COMPLETED');
    expect(s.world.state.tick).toBe(CONFIG.costs.attack);
  });
  it('código bloqueado vira ERROR e não executa nada', () => {
    const s = new Session();
    s.runCode('collect()');
    expect(s.runState).toBe('ERROR');
    expect(s.snapshot().diagnostics[0]?.kind).toBe('locked');
    s.advance(500);
    expect(s.world.state.tick).toBe(0);
  });
  it('pausa congela, continuar retoma, stop encerra', () => {
    const s = playthrough();
    s.pause();
    const t = s.world.state.tick;
    const coins = s.world.state.coins;
    s.advance(5000);
    expect(s.world.state.tick).toBe(t);
    expect(s.world.state.coins).toBe(coins);
    s.runCode('');
    expect(s.runState).toBe('RUNNING');
    s.advance(1000);
    expect(s.world.state.tick).toBeGreaterThan(t);
    s.stop();
    const t2 = s.world.state.tick;
    s.advance(1000);
    expect(s.runState).toBe('IDLE');
    expect(s.world.state.tick).toBe(t2);
  });
  it('loop infinito sem ações não congela: cada advance retorna e consome ticks', () => {
    const s = playthrough();
    s.stop();
    s.runCode('while True:\n    True');
    const t = s.world.state.tick;
    s.advance(100_000);
    expect(s.world.state.tick - t).toBe(100_000);
    expect(s.runState).toBe('RUNNING');
  });
  it('passo a passo: uma instrução por vez, respeitando o tempo da ação', () => {
    const s = new Session();
    s.step('attack()\nattack()');
    expect(s.runState).toBe('PAUSED');
    s.advance(1000);
    expect(s.line).toBe(1);
    expect(s.world.state.tick).toBe(100);
    expect(s.runState).toBe('PAUSED');
    s.advance(1000); // sem novo step: nada acontece
    expect(s.world.state.tick).toBe(100);
    s.step('');
    s.advance(1000);
    expect(s.line).toBe(2);
    expect(s.world.state.tick).toBe(200);
    s.step('');
    s.advance(1000);
    expect(s.runState).toBe('COMPLETED');
  });
  it('ataque sem slime falha de forma previsível sem parar o script', () => {
    const s = new Session();
    s.runCode('attack()\nattack()\nattack()');
    s.advance(2000);
    expect(s.runState).toBe('COMPLETED');
  });
  it('nunca fica preso: sem moedas de sobra ainda dá para progredir', () => {
    const s = new Session();
    s.runCode('attack()');
    s.advance(500);
    expect(s.world.state.coins).toBeGreaterThanOrEqual(1);
    expect(s.world.buy('collect').ok).toBe(true);
  });
});
