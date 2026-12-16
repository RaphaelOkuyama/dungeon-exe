import { describe, expect, it } from 'vitest';
import {
  ABYSS_ELITES,
  ABYSS_MODIFIERS,
  abyssFloor,
  abyssModifierInfo,
  encounterDef,
  generateValid,
  monsterDef,
  World,
} from '@dungeon/engine';
import { portalWorld } from './fixtures';

const DIFFS = ['classic', 'endurance', 'master'] as const;

describe('Abismo: modificadores e elites', () => {
  it('todo andar sorteia só combinações compatíveis, e os 12 modificadores aparecem', () => {
    const seen = new Map<string, number>();
    let elites = 0;
    for (let seed = 1; seed <= 400; seed++)
      for (const difficulty of DIFFS)
        for (const stage of [1, 4, 9, 13, 20, 35, 60, 120]) {
          const f = abyssFloor({ seed, stage, difficulty });
          if (f.elite) {
            elites++;
            expect(f.modifiers).toEqual([]);
            expect(encounterDef(f.elite)?.endgameOnly).toBe(true);
            continue;
          }
          expect(new Set(f.modifiers).size).toBe(f.modifiers.length);
          expect(f.modifiers.length).toBeLessThanOrEqual(6);
          for (const name of f.modifiers) {
            const m = abyssModifierInfo(name) as { needs?: string; excludes?: string[]; kinds?: string[] };
            expect(m, name).toBeDefined();
            if (m.needs) expect(f.modifiers).toContain(m.needs);
            for (const x of m.excludes ?? []) expect(f.modifiers).not.toContain(x);
            if (m.kinds) expect(m.kinds).toContain(f.kind);
            seen.set(name, (seen.get(name) ?? 0) + 1);
          }
        }
    expect([...seen.keys()].sort()).toEqual(ABYSS_MODIFIERS.map((m) => m.name).sort());
    expect(elites).toBeGreaterThan(100);
  });

  it('1000 seeds estruturais: cada andar gera um mapa validado', () => {
    let floors = 0;
    let elites = 0;
    for (let seed = 1; seed <= 1000; seed++)
      for (const stage of [1, 3 + (seed % 7), 12 + (seed % 9)]) {
        const f = abyssFloor({ seed, stage, difficulty: 'endurance' });
        if (f.elite) {
          elites++;
          continue;
        }
        const g = generateValid('abyss-' + stage, f.kind, f.seed, f.size);
        expect(g.site, `seed ${seed} andar ${stage}`).not.toBeNull();
        floors++;
      }
    expect(floors + elites).toBe(3000);
    expect(floors).toBeGreaterThan(2500);
  }, 30_000);

  it('as seis elites reutilizam a IA base com parâmetros próprios', () => {
    const ids = ABYSS_ELITES.flatMap((e) => encounterDef(e)!.spawn.map((s) => s.type)).filter((t) =>
      t.startsWith('elite_'),
    );
    expect(new Set(ids).size).toBe(6);
    for (const id of ids) {
      const m = monsterDef(id)!;
      expect(m.elite).toBeTruthy();
      expect(monsterDef(id.replace('elite_', ''))?.ai ?? m.ai).toBeDefined();
    }
  });
});

describe('Abismo: efeitos observáveis', () => {
  const inFloor = (mods: string[]) => {
    const world: World = portalWorld(7);
    expect(world.endgame.startAbyss('classic')).toBe(true);
    world.endgame.attempt!.modifiers = mods;
    return world;
  };
  const cheapest = (w: World) => Math.min(...[0, 1, 2, 3].map((d) => w.dunSys.moveCostAt(d) ?? Infinity));

  it('Passos pesados encarece o movimento; Névoa profunda reduz a visão', () => {
    const plain = inFloor([]);
    const heavy = inFloor(['Passos pesados', 'Névoa profunda']);
    expect(cheapest(heavy)).toBeGreaterThan(cheapest(plain));
    expect(heavy.dunSys.sight()).toBeLessThan(plain.dunSys.sight());
  });

  it('Energia instável encarece ações só dentro do Abismo', () => {
    const plain = inFloor([]);
    const unstable = inFloor(['Energia instável']);
    expect(unstable.act(100)).toBeGreaterThan(plain.act(100));
  });

  it('Carga limitada limita consumíveis a 3 na tentativa', () => {
    const w = inFloor(['Carga limitada']);
    expect(w.endgame.suppliesLeft()).toBe(3);
    for (let i = 0; i < 3; i++) w.endgame.noteSupply();
    expect(w.endgame.suppliesLeft()).toBe(0);
    expect(inFloor([]).endgame.suppliesLeft()).toBeNull();
  });

  it('andar de elite abre o combate; vencer paga pendente e volta ao checkpoint', () => {
    const w = portalWorld(11);
    expect(w.endgame.startAbyss('master')).toBe(true);
    const a = w.endgame.attempt!;
    w.dunSys.leave('complete');
    expect(a.status).toBe('checkpoint');
    a.stage = 4;
    expect(w.endgame.descend()).toBe(true);
    expect(ABYSS_ELITES).toContain(w.state.enc?.id);
    expect(w.endgame.combatFor(w.state.enc!.id)).toBe(a);
    const before = a.pending;
    w.endgame.fightEnded('VICTORY', { moves: 3, taken: 5, dealt: 50 });
    expect(a.status).toBe('checkpoint');
    expect(a.pending).toBeGreaterThan(before);
  });
});
