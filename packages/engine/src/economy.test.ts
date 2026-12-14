import { describe, expect, it } from 'vitest';
import { World } from './world';
import { windowStat, WINDOW_TICKS } from './economy';

const mk = () => {
  const w = World.create(1);
  w.state.coins = 100;
  w.state.jelly = 10;
  return w;
};

describe('contabilidade econômica', () => {
  it('spend é atômico: se um item falta, nada é cobrado', () => {
    const w = mk();
    expect(w.spend({ coins: 50, jelly: 11 })).toBe(false);
    expect(w.state.coins).toBe(100);
    expect(w.state.jelly).toBe(10);
    expect(w.state.eco.ledger.consumed.coins).toBe(0);
    expect(w.spend({ coins: 50, jelly: 10 })).toBe(true);
    expect(w.state).toMatchObject({ coins: 50, jelly: 0 });
    expect(w.state.eco.ledger.consumed).toMatchObject({ coins: 50, jelly: 10 });
  });
  it('rejeita quantidades inválidas (negativa, NaN, infinita, fracionária, gigante)', () => {
    const w = mk();
    for (const bad of [-1, NaN, Infinity, 1.5, 1e12]) {
      expect(w.spend({ coins: bad })).toBe(false);
      expect(w.deposit('coins', bad)).toBe(0);
    }
    expect(w.state.coins).toBe(100);
    expect(w.state.eco.ledger.produced.coins).toBe(0);
  });
  it('capacidade: o excesso é desperdiçado e contabilizado', () => {
    const w = mk();
    w.state.eco.caps.energy = 50;
    expect(w.deposit('energy', 30)).toBe(30);
    expect(w.deposit('energy', 30)).toBe(20);
    expect(w.state.energy).toBe(50);
    expect(w.state.eco.ledger.produced.energy).toBe(60);
    expect(w.state.eco.ledger.wasted.energy).toBe(10);
  });
  it('estoque nunca fica negativo', () => {
    const w = mk();
    for (let i = 0; i < 20; i++) w.spend({ coins: 30 });
    expect(w.state.coins).toBe(10);
  });
  it('janelas: minuto e cinco minutos, com intervalo observado real e balde que expira', () => {
    const w = mk();
    w.state.tick = 1000;
    w.deposit('coins', 5);
    w.state.tick = 2000;
    w.spend({ coins: 3 });
    const m = windowStat(w.state.eco.ledger, 2000, 'coins', WINDOW_TICKS.minute);
    expect(m).toMatchObject({ produced: 5, consumed: 3, wasted: 0, observed: 2000 });
    // muito depois: o balde antigo saiu da janela de 1 min, mas continua nos totais
    const late = windowStat(w.state.eco.ledger, 20_000, 'coins', WINDOW_TICKS.minute);
    expect(late.produced).toBe(0);
    expect(late.observed).toBe(WINDOW_TICKS.minute);
    expect(w.state.eco.ledger.produced.coins).toBe(5);
  });
  it('anel circular: histórico antigo é descartado sem crescer a memória', () => {
    const w = mk();
    for (let t = 0; t < 200_000; t += 500) {
      w.state.tick = t;
      w.deposit('jelly', 1);
    }
    expect(w.state.eco.ledger.ring.ids.length).toBe(60);
    expect(w.state.eco.ledger.produced.jelly).toBe(400);
    const five = windowStat(w.state.eco.ledger, 199_500, 'jelly', WINDOW_TICKS.five);
    expect(five.produced).toBe(60); // 5 min = 30000 ticks = 60 depósitos
  });
  it('tecnologia com material: cobrança passa pela contabilidade', () => {
    const w = mk();
    w.state.coins = 500;
    w.state.jelly = 50;
    w.state.techs = ['attack', 'collect', 'while', 'if'];
    expect(w.buy('tile_clear')).toMatchObject({ ok: true });
    expect(w.state.eco.ledger.consumed).toMatchObject({ coins: 30, jelly: 5 });
  });
});
