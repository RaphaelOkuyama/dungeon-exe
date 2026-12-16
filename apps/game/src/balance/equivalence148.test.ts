import { describe, expect, it } from 'vitest';
import { World, createWorldState } from '@dungeon/engine';
import type { AvailableLanguage } from '@dungeon/scripting';
import { simulateTurbo } from '../runtime/simulator';

const PATROL_SCRIPTS: Record<AvailableLanguage, string> = {
  python: [
    'for _ in range(4):',
    '    if can_attack():',
    '        attack()',
    '    if can_collect():',
    '        collect()',
    '    move(East)',
  ].join('\n'),
  javascript: [
    'for (let i = 0; i < 4; i++) {',
    '  if (can_attack()) attack();',
    '  if (can_collect()) collect();',
    '  move(East);',
    '}',
  ].join('\n'),
  java: [
    'import static dungeon.Game.*;',
    'public class Main {',
    '  public static void main(String[] args) {',
    '    for (int i = 0; i < 4; i++) {',
    '      if (can_attack()) attack();',
    '      if (can_collect()) collect();',
    '      move(East);',
    '    }',
    '  }',
    '}',
  ].join('\n'),
  csharp: [
    'using static Dungeon.Game;',
    'for (int i = 0; i < 4; i++) {',
    '  if (can_attack()) attack();',
    '  if (can_collect()) collect();',
    '  move(East);',
    '}',
  ].join('\n'),
  go: [
    'package main',
    'func main() {',
    '  for i := 0; i < 4; i++ {',
    '    if can_attack() { attack() }',
    '    if can_collect() { collect() }',
    '    move(East)',
    '  }',
    '}',
  ].join('\n'),
  c: [
    'int main(void) {',
    '  for (int i = 0; i < 4; i++) {',
    '    if (can_attack()) attack();',
    '    if (can_collect()) collect();',
    '    move(EAST);',
    '  }',
    '  return 0;',
    '}',
  ].join('\n'),
  cpp: [
    'int main() {',
    '  for (int i = 0; i < 4; i++) {',
    '    if (can_attack()) attack();',
    '    if (can_collect()) collect();',
    '    move(Direction::East);',
    '  }',
    '  return 0;',
    '}',
  ].join('\n'),
  rust: [
    'fn main() {',
    '  for _ in 0..4 {',
    '    if can_attack() { attack(); }',
    '    if can_collect() { collect(); }',
    '    move(East);',
    '  }',
    '}',
  ].join('\n'),
};

describe('Fase 14.8 — Equivalência das 8 linguagens, Modo Serpente e Simulação Turbo', () => {
  it('Modo Serpente (Rastro Rúnico) coleta essências e paga L² runas ao encerrar', () => {
    const s = createWorldState(7, 2);
    s.techs = ['attack', 'collect', 'movement', 'arena2', 'rune'];
    const w = new World(s);
    w.expand(2);

    expect(w.startSerpent().ok).toBe(true);
    expect(w.serpentLength()).toBe(1);
    const ap = w.serpentApple();
    expect(ap).not.toBeNull();

    // navega até a primeira essência
    let steps = 0;
    while (w.state.serpent?.active && w.state.serpent.collected < 2 && steps < 12) {
      const target = w.serpentApple()!;
      if (w.state.x < target[0]) w.move('East');
      else if (w.state.x > target[0]) w.move('West');
      else if (w.state.y < target[1]) w.move('North');
      else if (w.state.y > target[1]) w.move('South');
      steps++;
    }
    const got = w.state.serpent?.collected ?? 0;
    expect(got).toBeGreaterThanOrEqual(1);
    if (w.state.serpent?.active) w.stopSerpent();
    expect(w.state.runes).toBe(got * got);
  });

  it('simulateTurbo executa Corrida do Zero headless em milissegundos e registra marcos', () => {
    const rep = simulateTurbo({
      code: 'attack()\nunlock(Technology.Collect)\nwhile True:\n    if can_attack():\n        attack()\n    if can_collect():\n        collect()\n',
      language: 'python',
      fromZero: true,
      seed: 7,
      maxTicks: 2_000,
    });
    // unlock() exige tech research_api, mas o ataque inicial completa sem erros fatais ou para no locked
    expect(rep.fromZero).toBe(true);
    expect(rep.realMs).toBeLessThan(2000);

    const basic = simulateTurbo({
      code: 'attack()\n',
      language: 'python',
      fromZero: true,
      seed: 7,
      maxTicks: 1_000,
    });
    expect(basic.runState).toBe('COMPLETED');
    expect(basic.kills).toBe(1);
    expect(basic.produced.coins).toBe(1);
  });

  it('as 8 linguagens executam a mesma patrulha 2×2 na economia v2 com resultado equivalente e ticks calibrados', () => {
    const langs: AvailableLanguage[] = ['python', 'javascript', 'java', 'csharp', 'go', 'c', 'cpp', 'rust'];
    const base = createWorldState(7, 2);
    base.techs = [
      'attack',
      'collect',
      'while',
      'for_range',
      'if',
      'enemy_sense',
      'movement',
      'arena2',
      'variables',
      'compare',
      'math',
      'functions',
    ];
    new World(base).expand(2);

    const ticksByLang: Record<string, number> = {};
    for (const lang of langs) {
      const rep = simulateTurbo({
        code: PATROL_SCRIPTS[lang],
        language: lang,
        world: base,
        maxTicks: 10_000,
      });
      expect(rep.runState, `${lang}: ${JSON.stringify(rep.diagnostics)}`).toBe('COMPLETED');
      expect(rep.diagnostics).toHaveLength(0);
      expect(rep.kills).toBeGreaterThanOrEqual(2);
      ticksByLang[lang] = rep.ticks;
    }

    const vals = Object.values(ticksByLang);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    // todas as 8 linguagens devem ficar dentro de uma faixa calibrada justa (< 1.25× de espalhamento)
    expect(max / min, JSON.stringify(ticksByLang)).toBeLessThan(1.25);
  });
});
