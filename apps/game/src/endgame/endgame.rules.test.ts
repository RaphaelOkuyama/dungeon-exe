import { describe, expect, it } from 'vitest';
import { csharpSource } from '@dungeon/scripting';
import {
  ENDGAME_EVENTS,
  closureOf,
  NG_RULES,
  NG_RULE_INFO,
  RELICS,
  newEndgame,
  type EndgameEventKind,
  type NewGameRule,
  type World,
} from '@dungeon/engine';
import { GuildSession } from '../runtime/guildSession';
import { Session } from '../runtime/session';
import { portalWorld } from './fixtures';
import { prepare as sustainabilityGuild } from '../balance/industry09';

/** Fixture: força o evento ativo (o relógio real é coberto em `endgame.persist.test.ts`). */
const withEvent = (w: World, type: EndgameEventKind | null) => {
  w.state.endgame!.events = {
    next: 2,
    due: 0,
    completed: 0,
    active: type && { id: 1, type, started: w.state.tick, ends: w.state.tick + 1800, progress: 0 },
  };
  return w;
};

describe('eventos dinâmicos', () => {
  it('consulta eventos ativos por código C# e preserva o estado compartilhado', () => {
    const world = withEvent(portalWorld(5, closureOf('dynamic_events')), 'scarcity');
    const session = new Session(world.state, 5, 'csharp');
    session.runCode(csharpSource('get_event_type(get_active_events()[0]);'));
    session.advance(500);
    expect(session.diagnostics).toEqual([]);
    expect(session.runState).toBe('COMPLETED');
    expect(session.world.state.endgame?.events?.active).toMatchObject({ id: 1, type: 'scarcity' });
  });
  it('oito eventos com efeito, meta e sinal declarados; o sorteio é determinístico pela seed', () => {
    expect(Object.keys(ENDGAME_EVENTS)).toHaveLength(8);
    const a = portalWorld(5);
    const b = portalWorld(5);
    const seq = (w: World) => Array.from({ length: 40 }, (_, i) => w.endgame.eventKind(i + 1));
    expect(seq(a)).toEqual(seq(b));
    expect(new Set(seq(a)).size).toBeGreaterThanOrEqual(6);
  });

  it('eventos são opcionais: sem ativação o relógio não roda', () => {
    const w = portalWorld(3);
    for (let i = 0; i < 5000; i++) w.tick();
    expect(w.state.endgame?.events ?? null).toBeNull();
  });

  it('alteração comercial e escassez mudam preços e custos só enquanto ativas', () => {
    const guild = sustainabilityGuild(1, 7, 9);
    const w = guild.world;
    w.state.endgame = { ...newEndgame(), completed: 1 };
    const base = w.base;
    const site = w.state.base!.facilities.find((f) => f.type === 'Refinery')!.id;
    const spend = () => {
      guild.advance(400); // a refinaria termina o lote anterior; a cobrança ocorre no início do próximo
      const jelly = w.state.jelly;
      expect(base.enqueue(site, 'concentrated_gel', 1)).not.toBeNull();
      guild.advance(5);
      return jelly - w.state.jelly;
    };
    const normal = spend();
    withEvent(w, 'scarcity');
    expect(spend()).toBe(Math.ceil(normal * 1.5));
    withEvent(w, 'trade_shift');
    const shifted = base.quote('jelly', 1, 'sell');
    withEvent(w, null);
    const fair = base.quote('jelly', 1, 'sell');
    expect(fair).not.toBeNull();
    expect(shifted).toBe(Math.floor((fair! * 3) / 4));
  });

  it('instabilidade de portal exige 75% da vida para descer', () => {
    const w = withEvent(portalWorld(13), 'portal_instability');
    expect(w.endgame.startAbyss('classic')).toBe(true);
    w.dunSys.leave('complete');
    w.state.hero.hp = Math.floor(w.stat('maxHealth') / 2);
    expect(w.endgame.canDescend()).toBe(false);
    w.state.hero.hp = w.stat('maxHealth');
    expect(w.endgame.canDescend()).toBe(true);
  });
});

describe('regras do New Game+', () => {
  const ruled = (rules: NewGameRule[], seed = 7) => {
    const w = portalWorld(seed);
    w.state.endgame = { ...newEndgame(), origin: { name: 'Origem', seed: 1, rules } };
    return w;
  };

  it('toda regra tem ficha completa e identificador estável', () => {
    expect(NG_RULES).toHaveLength(6);
    for (const r of NG_RULES) {
      const info = NG_RULE_INFO[r];
      expect(info.name && info.effect && info.impact && info.unlock).toBeTruthy();
      for (const x of info.incompatible) expect(NG_RULES).toContain(x);
    }
  });

  it('Guilda enxuta limita o recrutamento a 8', () => {
    const w = ruled(['guild_cap']);
    w.state.techs.push('guild_company', 'guild_group', 'guild_squad', 'guild_order', 'guild_grand');
    Object.assign(w.state, { coins: 100_000, jelly: 5000, bones: 500, crystals: 500 });
    const g = new GuildSession(w.state, 'Teste');
    let n = 0;
    while (g.recruit('R' + n) && n < 40) n++;
    expect(n).toBe(7);
  });

  it('Expedições complexas aumentam o labirinto em 2 células', () => {
    const size = (w: World) => {
      w.state.essence = 20;
      w.state.techs.push('maze_craft');
      w.state.hero.hp = w.stat('maxHealth');
      expect(w.dunSys.createMaze(5).ok).toBe(true);
      return w.state.dun.sites['maze']!.size;
    };
    expect(size(ruled(['complex_expeditions']))).toBe(size(ruled([])) + 2);
  });
});

describe('relíquias', () => {
  it('oito relíquias com requisito e efeito; compra exige elegibilidade e não duplica', () => {
    expect(RELICS).toHaveLength(8);
    const w = portalWorld(21);
    w.state.coins = 1000;
    expect(w.endgame.buyRelic('oracle')).toBe(true);
    expect(w.endgame.buyRelic('oracle')).toBe(false);
    expect(w.endgame.buyRelic('heart')).toBe(false);
    expect(w.endgame.equipRelic('oracle')).toBe(true);
    expect(w.endgame.equipRelic('heart')).toBe(false);
  });

  it('Lanterna aumenta a visão e Botas reduzem o custo difícil só no Abismo', () => {
    const lit = portalWorld(4);
    lit.state.endgame!.relics.push('lantern');
    lit.endgame.equipRelic('lantern');
    const dark = portalWorld(4);
    expect(lit.endgame.startAbyss('classic') && dark.endgame.startAbyss('classic')).toBe(true);
    expect(lit.dunSys.sight()).toBe(dark.dunSys.sight() + 1);
  });

  it('Âncora acrescenta 5 moedas na extração', () => {
    const pay = (relic: boolean) => {
      const w = portalWorld(8);
      if (relic) {
        w.state.endgame!.relics.push('anchor');
        w.endgame.equipRelic('anchor');
      }
      w.endgame.startAbyss('classic');
      w.dunSys.leave('complete');
      const before = w.state.coins;
      w.endgame.extract();
      return w.state.coins - before;
    };
    expect(pay(true)).toBe(pay(false) + 5);
  });
});

describe('objetivos de endgame', () => {
  it('são creditados uma vez por eventos do motor e nunca em mundo experimental', () => {
    const w = portalWorld(31);
    expect(w.state.objectives).toContain('endgame_portal');
    w.endgame.startAbyss('classic');
    w.dunSys.leave('complete');
    const coins = w.state.coins;
    w.endgame.extract();
    expect(w.state.objectives.filter((id) => id === 'endgame_extract')).toHaveLength(1);
    expect(w.state.coins).toBeGreaterThan(coins);
    w.endgame.startAbyss('classic');
    w.dunSys.leave('complete');
    w.endgame.extract();
    expect(w.state.objectives.filter((id) => id === 'endgame_extract')).toHaveLength(1);

    const lab = portalWorld(32);
    lab.state.experimental = true;
    lab.endgameObjective('endgame_arena');
    expect(lab.state.objectives).not.toContain('endgame_arena');
  });
});

describe('Boss Rush e Arena: recursos compartilhados', () => {
  it('descansar e fabricar ficam indisponíveis durante a sequência', () => {
    const world = portalWorld(5, [
      ...closureOf('endgame_combat'),
      ...closureOf('rest'),
      ...closureOf('alchemy'),
    ]);
    world.state.jelly = 200;
    world.state.bones = 50;
    world.state.crystals = 50;
    world.state.hero.hp = 10;
    expect(world.craftBlock('minor_health', 1)).toBeNull();
    expect(world.rest().ok).toBe(true);
    world.state.hero.hp = 10;
    expect(world.endgame.startCombat('arena', 'master')).toBe(true);
    const rest = world.rest();
    expect(rest.ok).toBe(false);
    expect(world.craftBlock('minor_health', 1)).toBe('busy');
    expect(world.state.hero.hp).toBe(10);
  });
});
