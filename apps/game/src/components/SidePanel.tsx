import { Coin, Icon } from './Icons';
import { memo, useMemo, useState } from 'react';
import { CHAL_OBJECTIVES, DEV_OBJECTIVES } from '@dungeon/engine';
import { DevPanel } from './DevPanel';
import {
  ENCOUNTERS,
  ENC_STATUS_NAMES,
  monsterDef,
  ENCHANTS,
  ITEMS,
  OBJECTIVES,
  GUILD_OBJECTIVES,
  BASE_OBJECTIVES,
  ENDGAME_OBJECTIVES,
  RARITIES,
  RECIPES,
  SKILLS,
  effectDef,
  SLOTS,
  STAT_DEFS,
  computeStats,
  enemyDef,
  equipmentTotals,
  gearDef,
  heroAt,
  BIOMES,
  siteProgress,
  dunSight,
  visibleCells,
  itemStats,
  trainingDef,
} from '@dungeon/engine';
import { useGame } from '../store';

const guildGoals = Object.entries(GUILD_OBJECTIVES).map(([id, goal]) => ({ id, ...goal }));
const devGoals = Object.entries(DEV_OBJECTIVES).map(([id, goal]) => ({ id, ...goal }));
const industryGoals = Object.entries(BASE_OBJECTIVES).map(([id, goal]) => ({ id, ...goal }));
const endgameGoals = Object.entries(ENDGAME_OBJECTIVES).map(([id, goal]) => ({ id, ...goal }));
const challengeGoals = Object.entries(CHAL_OBJECTIVES).map(([id, goal]) => ({ id, ...goal }));

export type PanelTab = 'goals' | 'vars' | 'hero' | 'dev';
export function SidePanel({
  goal,
  tab,
  setTab,
}: {
  goal: string;
  tab: PanelTab | null;
  setTab: (tab: PanelTab | null) => void;
}) {
  const collapsed = tab === null;
  const [mini, minimize] = useState(false);
  const snapshot = useGame((s) => s.snapshot);
  const runState = useGame((s) => s.runState);
  const scopes = snapshot?.scopes ?? [];
  const done = snapshot?.world.objectives ?? [];
  const guild = !!snapshot?.guild;
  const industry = !!snapshot?.world.base;
  const dev = !!snapshot?.world.techs.includes('debugger');
  const challenges = !!snapshot?.world.techs.includes('challenge_hall');
  const endgame = snapshot?.world.endgame?.completed != null;
  const goals = useMemo(
    () => [
      ...OBJECTIVES,
      ...(guild ? guildGoals : []),
      ...(industry ? industryGoals : []),
      ...(dev ? devGoals : []),
      ...(challenges ? challengeGoals : []),
      ...(endgame ? endgameGoals : []),
    ],
    [guild, industry, dev, challenges, endgame],
  );
  const stack = scopes
    .slice(1)
    .map((s) => s.name.replace('LOCAL: ', ''))
    .reverse();
  return (
    <section
      className={`glass side${tab === 'hero' && (snapshot?.world.dun.active || snapshot?.world.enc?.active) ? ' side-active' : ''}`}
      aria-label="Painel de inspeção"
      data-collapsed={collapsed}
    >
      <div className="mission" data-mini={mini && collapsed}>
        <button
          className="mission-text"
          aria-label="Missões"
          title={goal}
          data-testid="missions"
          aria-expanded={!collapsed}
          onClick={() => setTab(collapsed ? 'goals' : null)}
        >
          <Icon name="flag" />
          <span data-testid="goal">{goal}</span>
        </button>
        {collapsed && !mini && (
          <button
            className="btn ghost"
            title="Minimizar missões"
            aria-label="Minimizar missões"
            onClick={() => minimize(true)}
          >
            <Icon name="minimize" />
          </button>
        )}
        {!collapsed && (
          <button
            className="btn ghost"
            title="Recolher painel de inspeção"
            aria-label="Recolher painel de inspeção"
            onClick={() => setTab(null)}
          >
            <Icon name="close" />
          </button>
        )}
      </div>
      <div className="inspection-bar">
        <div className="tabs" role="tablist">
          <button
            role="tab"
            aria-selected={tab === 'vars'}
            className={tab === 'vars' ? 'on' : ''}
            data-testid="tab-vars"
            onClick={() => setTab('vars')}
          >
            <Icon name="code" /> Variáveis
          </button>
          <button
            role="tab"
            aria-selected={tab === 'goals'}
            className={tab === 'goals' ? 'on' : ''}
            data-testid="tab-goals"
            onClick={() => setTab('goals')}
          >
            <Icon name="flag" /> Missões {done.length}/{goals.length}
          </button>
          {snapshot?.world.techs.includes('vitals') && (
            <button
              role="tab"
              aria-selected={tab === 'hero'}
              className={tab === 'hero' ? 'on' : ''}
              data-testid="tab-hero"
              onClick={() => setTab('hero')}
            >
              Personagem
            </button>
          )}
          {snapshot?.world.techs.includes('debugger') && (
            <button
              role="tab"
              aria-selected={tab === 'dev'}
              className={tab === 'dev' ? 'on' : ''}
              data-testid="tab-dev"
              onClick={() => setTab('dev')}
            >
              Depurar
            </button>
          )}
        </div>
        {mini && (
          <button
            className="btn ghost"
            aria-label="Restaurar resumo"
            title="Restaurar resumo"
            onClick={() => {
              minimize(false);
              setTab(null);
            }}
          >
            <Icon name="down" />
          </button>
        )}
      </div>
      {!collapsed &&
        (tab === 'dev' ? (
          <DevPanel />
        ) : tab === 'hero' && snapshot ? (
          <HeroPane world={snapshot.world} />
        ) : tab === 'vars' ? (
          <div className="pane" data-testid="vars-panel">
            {scopes.length === 0 && (
              <span className="hint">
                {runState === 'IDLE'
                  ? 'Execute ou use Passo para ver as variáveis do seu código.'
                  : 'Sem variáveis.'}
              </span>
            )}
            {stack.length > 0 && (
              <div className="scope" data-testid="call-stack">
                <h5>PILHA DE CHAMADAS</h5>
                <div>{['principal', ...stack.slice().reverse()].reverse().join(' ← ')}</div>
              </div>
            )}
            {scopes.map((s, i) => (
              <div className="scope" key={i} data-testid={`scope-${i === 0 ? 'global' : 'local'}`}>
                <h5>{s.name}</h5>
                {s.vars.length === 0 ? (
                  <span className="hint">vazio</span>
                ) : (
                  <table>
                    <tbody>
                      {s.vars.map(([k, v]) => (
                        <tr key={k}>
                          <td>{k}</td>
                          <td>{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Objectives goals={goals} done={done} />
        ))}
    </section>
  );
}

// Os snapshots recriam o vetor de conquistas a cada atualização do worker.
const Objectives = memo(
  function Objectives({
    goals,
    done,
  }: {
    goals: readonly { id: string; title: string; description: string; hint: string; reward: number }[];
    done: readonly string[];
  }) {
    return (
      <div className="pane" data-testid="goals-panel">
        {[...goals]
          .sort((a, b) => Number(done.includes(a.id)) - Number(done.includes(b.id)))
          .map((o) => (
            <div
              key={o.id}
              className={`objective ${done.includes(o.id) ? 'done' : ''}`}
              data-testid={`objective-${o.id}`}
            >
              <span className="mark">{done.includes(o.id) ? '✓' : '○'}</span>
              <details>
                <summary>{o.title}</summary>
                <small>{o.description}</small>
                <small className="tip">Dica · {o.hint}</small>
              </details>
              <div className="reward" title="Recompensa em moedas">
                <Coin />+{o.reward}
              </div>
            </div>
          ))}
      </div>
    );
  },
  (a, b) =>
    a.goals === b.goals && a.done.length === b.done.length && a.done.every((id, i) => id === b.done[i]),
);

const pct = (n: number) => `${Math.round(n) / 10}%`;

function HeroPane({
  world: w,
}: {
  world: NonNullable<ReturnType<typeof useGame.getState>['snapshot']>['world'];
}) {
  const eq = equipmentTotals(w.inv);
  const st = computeStats(w.level, eq.stats);
  const hero = heroAt(w.hero, w.tick, w.level, eq.stats);
  const t = w.training;
  const def = t.active ? trainingDef(t.kind) : undefined;
  const showDungeon = w.techs.includes('dungeon_entry');
  const showCombat = w.techs.includes('encounters');
  return (
    <div className="pane" data-testid="hero-panel">
      {showDungeon && w.dun.active && <DungeonPane w={w} />}
      {showCombat && w.enc?.active && <CombatPane w={w} />}
      <div className="scope">
        <h5>
          NÍVEL {w.level} · {w.hero.downUntil ? 'CAÍDO' : t.active ? 'EM TREINO' : 'ARENA'}
        </h5>
        <div data-testid="hero-hp">
          Vida {hero.hp}/{st.maxHealth}
        </div>
        <div data-testid="hero-mana">
          Mana {hero.mana}/{st.maxMana}
        </div>
        {w.hero.downUntil > 0 && (
          <small data-testid="hero-down">Recupera em {Math.max(0, w.hero.downUntil - w.tick)} ticks.</small>
        )}
      </div>
      {w.techs.includes('training_field') && (
        <div className="scope" data-testid="training-panel">
          <h5>CAMPO DE TREINAMENTO</h5>
          {t.active && def ? (
            <>
              <div>
                {enemyDef(t.kind)?.name}: {t.present ? `${t.enemyHp}/${def.hp}` : 'ausente'}
              </div>
              <small>
                Ataca {def.damage} ({def.type}) a cada {def.interval} ticks.
              </small>
            </>
          ) : (
            <small>Fora do treino. Use enter_training(Enemy.Slime).</small>
          )}
          <div data-testid="training-kills">Derrotas de treino: {t.kills}</div>
        </div>
      )}
      {showDungeon && !w.dun.active && <DungeonPane w={w} />}
      {showCombat && !w.enc?.active && <CombatPane w={w} />}
      {w.techs.includes('skill_basics') && <SkillsPane w={w} />}
      {w.techs.includes('crafting') && <WorkshopPane w={w} />}
      {w.techs.includes('equipment') && <GearPane inv={w.inv} level={w.level} />}
      <div className="scope">
        <h5>ATRIBUTOS</h5>
        <table>
          <tbody>
            {STAT_DEFS.map((d) => (
              <tr key={d.id}>
                <td>{d.label}</td>
                <td>{d.ratio ? pct(st[d.id]) : st[d.id]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type Inv = NonNullable<ReturnType<typeof useGame.getState>['snapshot']>['world']['inv'];
const sign = (n: number) => (n > 0 ? `+${n}` : String(n));

/** Só leitura: equipar é feito por código (equip/unequip). Os números vêm do motor (`gearDef`), nunca recalculados aqui. */
function GearPane({ inv, level }: { inv: Inv; level: number }) {
  const [sort, setSort] = useState<'slot' | 'rarity'>('slot');
  const used = new Set(Object.values(inv.equipped));
  const rarityIx = (id: string) => RARITIES.findIndex((r) => r.id === gearDef(id)?.rarity);
  const slotIx = (id: string) => SLOTS.findIndex((s) => s.id === gearDef(id)?.slot);
  const bag = inv.items
    .filter((i) => !used.has(i.uid))
    .sort((a, b) => (sort === 'slot' ? slotIx(a.def) - slotIx(b.def) : rarityIx(b.def) - rarityIx(a.def)));
  const line = (inst: { uid: number; def: string; level: number; ench: string[] }) => {
    const { uid, def } = inst;
    const d = gearDef(def);
    if (!d) return null;
    const r = RARITIES.find((x) => x.id === d.rarity);
    const stats = STAT_DEFS.filter((s) => itemStats(inst)[s.id]).map(
      (s) => `${s.label} ${sign(itemStats(inst)[s.id]! / (s.ratio ? 10 : 1))}${s.ratio ? '%' : ''}`,
    );
    return (
      <div key={uid} className="gear" data-testid={`gear-${uid}`} title={d.description}>
        <b style={{ color: r?.color }}>
          {d.name}
          {inst.level > 0 ? ` +${inst.level}` : ''}
        </b>{' '}
        <small>
          #{uid} · nv {d.minLevel}
          {d.minLevel > level ? ' (bloqueado)' : ''}
        </small>
        <small>
          {[
            ...stats,
            ...inst.ench.map((e) => ENCHANTS.find((x) => x.id === e)?.name ?? e),
            d.description,
          ].join(' · ')}
        </small>
      </div>
    );
  };
  return (
    <div className="scope" data-testid="gear-panel">
      <h5>EQUIPAMENTOS</h5>
      {SLOTS.map((s) => {
        const uid = inv.equipped[s.id];
        const inst = inv.items.find((i) => i.uid === uid);
        return (
          <div key={s.id} data-testid={`slot-${s.id}`}>
            <small>{s.label}</small>
            {inst ? line(inst) : <small> — vazio</small>}
          </div>
        );
      })}
      <h5>
        INVENTÁRIO ({bag.length}){' '}
        <button className="btn ghost" onClick={() => setSort(sort === 'slot' ? 'rarity' : 'slot')}>
          ordem: {sort === 'slot' ? 'slot' : 'raridade'}
        </button>
      </h5>
      {bag.map((i) => line(i))}
    </div>
  );
}

type World = NonNullable<ReturnType<typeof useGame.getState>['snapshot']>['world'];
const COST_LABEL: Record<string, string> = {
  jelly: 'gel',
  bones: 'oss',
  crystals: 'cri',
  cores: 'núc',
  runes: 'run',
  essence: 'ess',
};
const costText = (c: Record<string, number | undefined>) =>
  Object.entries(c)
    .filter(([, v]) => v)
    .map(([k, v]) => `${v} ${COST_LABEL[k] ?? k}`)
    .join(' · ');

/** Habilidades, recargas e efeitos ativos (só leitura: lançar é por código). */
function SkillsPane({ w }: { w: World }) {
  const left = (id: string) => Math.max(0, (w.skills.cd[id] ?? 0) - w.tick);
  return (
    <div className="scope" data-testid="skills-panel">
      <h5>HABILIDADES</h5>
      {SKILLS.filter((s) => w.techs.includes(s.tech)).map((s) => (
        <div key={s.id} className="gear" data-testid={`skill-${s.id}`} title={s.description}>
          <b>{s.name}</b>{' '}
          <small>
            mana {s.mana} · recarga {s.cooldown} · {left(s.id) > 0 ? `pronta em ${left(s.id)}` : 'pronta'}
          </small>
          <small>{s.description}</small>
        </div>
      ))}
      <h5>EFEITOS ATIVOS</h5>
      {w.skills.fx.length === 0 && <small>Nenhum.</small>}
      {w.skills.fx.map((e) => {
        const d = effectDef(e.id);
        return (
          <div key={e.id} data-testid={`effect-${e.id}`}>
            <b style={{ color: d?.target === 'enemy' ? '#e8574a' : '#5fbf6a' }}>{d?.name}</b>{' '}
            <small>{Math.max(0, e.until - w.tick)} ticks</small>
          </div>
        );
      })}
    </div>
  );
}

/** Consumíveis, receitas (com custo e disponibilidade) e encantamentos. Fabricar é por código. */
function WorkshopPane({ w }: { w: World }) {
  const afford = (c: Record<string, number | undefined>) =>
    Object.entries(c).every(([k, v]) => ((w as unknown as Record<string, number>)[k] ?? 0) >= (v ?? 0));
  return (
    <div className="scope" data-testid="workshop-panel">
      {w.techs.includes('alchemy') && (
        <>
          <h5>CONSUMÍVEIS</h5>
          {ITEMS.map((i) => (
            <div key={i.id} data-testid={`bag-${i.id}`}>
              {i.name}: <b>{w.bag[i.id] ?? 0}</b> <small>{i.description}</small>
            </div>
          ))}
        </>
      )}
      <h5>RECEITAS</h5>
      {RECIPES.filter((r) => w.techs.includes(r.tech)).map((r) => (
        <div key={r.id} data-testid={`recipe-${r.id}`} style={{ opacity: afford(r.cost) ? 1 : 0.55 }}>
          {r.name} <small>{costText(r.cost)}</small>
        </div>
      ))}
      {w.techs.includes('enchanting') && (
        <>
          <h5>ENCANTAMENTOS</h5>
          {ENCHANTS.map((e) => (
            <div key={e.id}>
              {e.name}{' '}
              <small>
                {costText(e.cost)} — {e.description}
              </small>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

/** Só leitura: o combate é conduzido pelo código. Tudo aqui vem do estado do motor. */
function CombatPane({ w }: { w: NonNullable<ReturnType<typeof useGame.getState>['snapshot']>['world'] }) {
  const en = w.enc;
  const sum = (id: string) => w.encMeta.done[id]?.last;
  return (
    <div className="scope" data-testid="combat-panel">
      <h5>COMBATE ESPACIAL</h5>
      {en?.active ? (
        <>
          <div data-testid="combat-state">
            {ENCOUNTERS.find((e) => e.id === en.id)?.name} · {ENC_STATUS_NAMES[en.status]} · fase {en.phase}
          </div>
          {en.tele.length > 0 && (
            <div data-testid="combat-telegraphs">
              {en.tele.map((t) => (
                <small key={t.id}>
                  ⚠ #{t.foe} {t.name} · impacto em {Math.max(0, t.impact - w.tick)} ticks
                </small>
              ))}
            </div>
          )}
          <small>
            Você em ({en.hx}, {en.hy}) · dano sofrido {en.run.taken} · dano causado {en.run.dealt}
          </small>
          <table data-testid="combat-foes">
            <tbody>
              {en.foes.map((f) => (
                <tr key={f.id}>
                  <td>#{f.id}</td>
                  <td>{monsterDef(f.type)?.name}</td>
                  <td>
                    {f.hp}/{f.maxHp}
                  </td>
                  <td>
                    ({f.x}, {f.y}) {f.state === 'RECOVERING' ? 'Em recuperação' : f.state}
                    {w.techs.includes('weakness_sense') &&
                      f.type === 'skeleton_emperor' &&
                      (f.mem.exposedUntil ?? 0) > w.tick &&
                      ' · vulnerável a dano físico'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <small>Fora de encontro. Use enter_encounter(Encounter.Skirmish).</small>
      )}
      <table data-testid="combat-history">
        <tbody>
          {ENCOUNTERS.map((e) => {
            const m = w.encMeta.done[e.id];
            const last = sum(e.id);
            return (
              <tr key={e.id}>
                <td>{e.name}</td>
                <td>
                  {m ? `${m.wins}V ${m.defeats}D` : '—'}
                  {m?.claimed ? ' ★' : ''}
                </td>
                <td>{m?.best ? `${m.best.ticks}t` : ''}</td>
                <td>
                  {last
                    ? `${last.result === 'VICTORY' ? 'vit.' : last.result === 'DEFEAT' ? 'der.' : 'saiu'}`
                    : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {w.encMeta.recipes.length > 0 && (
        <small data-testid="combat-recipes">
          Receitas lendárias liberadas: {w.encMeta.recipes.join(', ')}
        </small>
      )}
    </div>
  );
}

/** Só leitura: a exploração é conduzida pelo código. Mostra apenas o que o aventureiro já descobriu. */
function DungeonPane({ w }: { w: World }) {
  const a = w.dun.active ? w.dun.sites[w.dun.active] : undefined;
  const mino = a?.mino;
  const sight = dunSight(
    w.techs,
    w.inv,
    w.dun.active === 'abyss' && w.endgame?.active?.modifiers.includes('Névoa profunda'),
    w.dun.active === 'abyss' && w.endgame?.active?.relic === 'lantern',
  );
  const visible =
    a && mino && visibleCells(a, a.hx, a.hy, sight).some(([x, y]) => x === mino.x && y === mino.y);
  const behavior = {
    PATROLLING: 'patrulhando',
    ALERT: 'em alerta',
    CHASING: 'perseguindo',
    TELEGRAPHING: 'preparando golpe',
    RECOVERING: 'em recuperação',
    INVESTIGATING: 'investigando',
  };
  return (
    <div className="scope dungeon-status" data-testid="dungeon-panel">
      <h5>MASMORRAS</h5>
      {a ? (
        <>
          <div data-testid="dungeon-state">
            {BIOMES[a.kind].name} · explorado {siteProgress(a)}%
          </div>
          <small data-testid="dungeon-run">
            Você em ({a.hx}, {a.hy}) · passos {a.run.moves} · inválidos {a.run.invalid} · dano {a.run.damage}{' '}
            · visão {sight} · chaves {a.keys.length}
          </small>
          {mino && mino.state !== 'DEFEATED' && (
            <small data-testid="dungeon-risk">
              {visible ? (
                <>
                  Minotauro {behavior[mino.state]} · vida {mino.hp}/{mino.maxHp}
                  {mino.state === 'TELEGRAPHING' &&
                    ` · impacto em ${Math.max(0, mino.impact - w.tick)} ticks`}
                </>
              ) : (
                'Minotauro fora de vista'
              )}
            </small>
          )}
        </>
      ) : (
        <small>Fora de masmorras. Use enter_dungeon(Dungeon.Crypt).</small>
      )}
      <table data-testid="dungeon-history">
        <tbody>
          {Object.values(w.dun.sites).map((s) => (
            <tr key={s.id}>
              <td>{BIOMES[s.kind].name}</td>
              <td>{s.completed}× concluída</td>
              <td>{s.best ? `${s.best.ticks}t` : ''}</td>
              <td>{siteProgress(s)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      {w.techs.includes('maze_craft') && (
        <small data-testid="dungeon-maze">
          Labirinto:{' '}
          {w.dun.sites['maze']
            ? `${w.dun.sites['maze'].size}×${w.dun.sites['maze'].size}, reusos ${w.dun.sites['maze'].reuse}/3`
            : 'nenhum criado'}{' '}
          · ouro ancestral {w.ancient}
        </small>
      )}
    </div>
  );
}
