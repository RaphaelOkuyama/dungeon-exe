import { enemyDef, RESOURCE_NAMES, STATE_NAME, type Cost } from '@dungeon/engine';
import { useGame } from '../store';

const fmt = (c: Cost) =>
  Object.entries(c)
    .filter(([, v]) => v)
    .map(([k, v]) => `${v} ${RESOURCE_NAMES[k as keyof typeof RESOURCE_NAMES] ?? k}`)
    .join(' + ') || '—';

/**
 * Inspeção somente leitura. Só mostra o que um sensor já desbloqueado revelaria:
 * a inspeção não é um atalho para informação que o código do jogador ainda não pode obter.
 */
export function Inspector() {
  const { snapshot, inspect } = useGame();
  const w = snapshot?.world;
  if (!w || !inspect || w.dun.active || w.enc?.active || w.training.active) return null;
  const c = w.cells[inspect.y * w.w + inspect.x];
  if (!c) return null;
  const has = (t: string) => w.techs.includes(t);
  const m = c.mon;
  const rows: [string, string][] = [['Coordenadas', `(${inspect.x}, ${inspect.y})`]];
  if (has('tile_sense')) rows.push(['Superfície', c.surface === 'circle' ? 'círculo mágico' : 'pedra']);
  rows.push(['Modo', c.mode === 'summon' ? 'invocação' : 'slimes']);
  if (has('blessing_sense')) rows.push(['Bênção', `${Math.round(c.bless / 10)}%`]);
  let title = 'Célula vazia';
  if (m) {
    const def = enemyDef(m.type);
    title = def?.name ?? m.type;
    if (has('creature_state')) {
      rows.push(['Estado', STATE_NAME[m.state]]);
      if (m.state === 'MATERIALIZING')
        rows.push(['Materialização', `faltam ${Math.max(0, m.readyAt - w.tick)} ticks`]);
    }
    if (has('enemy_sense')) {
      const f = m.fusion !== null ? w.fusions.find((x) => x.id === m.fusion) : undefined;
      rows.push(['Vida', f ? `${f.hp}/${f.maxHp} (fusão)` : `${m.hp}/${def?.maxHealth ?? '?'}`]);
    }
    if (def) rows.push(['Recompensa', fmt(def.rewards)]);
    if (has('corruption_sense'))
      rows.push(['Corrupção', m.corrupt ? 'corrompida (metade do material + essência)' : 'não']);
    if (has('fusion_sense') && m.fusion !== null) {
      const f = w.fusions.find((x) => x.id === m.fusion);
      rows.push(['Fusão', f ? `${f.size}×${f.size}` : 'sim']);
    }
    if (has('measure') && m.state === 'READY' && (m.type === 'EnergyElemental' || m.type === 'RuneGuardian'))
      rows.push([m.type === 'EnergyElemental' ? 'Intensidade' : 'Valor rúnico', String(m.power)]);
    if (has('resonance') && m.syn && !m.syn.used)
      rows.push(['Ressonância', `${m.syn.type} em (${m.syn.x}, ${m.syn.y})`]);
  } else if (c.mode === 'slime') {
    title = c.alive ? 'Slime' : 'Slime (reaparecendo)';
    if (c.alive && has('enemy_sense')) rows.push(['Vida', String(c.hp)]);
    else if (!c.alive) rows.push(['Reaparece em', `${Math.max(0, c.respawnAt - w.tick)} ticks`]);
  }
  const loot = Object.entries(c.loot).filter(([, v]) => v > 0);
  if (loot.length)
    rows.push([
      'No chão',
      loot.map(([k, v]) => `${v} ${RESOURCE_NAMES[k as keyof typeof RESOURCE_NAMES]}`).join(', '),
    ]);
  return (
    <aside className="inspector" data-testid="inspector" aria-label="Inspeção de célula">
      <h4 data-testid="inspector-title">{title}</h4>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <small>Somente leitura: ações só pelo código.</small>
    </aside>
  );
}
