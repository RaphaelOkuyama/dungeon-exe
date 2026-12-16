import type { PanelTab } from './SidePanel';
import { requirement } from './techAvailability';
import { useEffect, useRef, useState } from 'react';
import { Portrait } from './Portrait';
import { CONFIG, TECHS, computeStats, heroAt, equipmentTotals, techStatus } from '@dungeon/engine';
import { useGame } from '../store';
import { languageDefinition } from '@dungeon/scripting';
import { Coin, Jelly, Icon } from './Icons';

// Silhuetas de 16 px com os mesmos tons dos materiais no tabuleiro.
const EXTRA = [
  ['bones', 'Ossos', '#ffdfbb', 'M10 1h3v2h2v3h-3l-6 6v3H3v-2H1v-3h3l6-6z'],
  ['crystals', 'Cristais', '#93e1ff', 'M8 0l6 6-6 10L2 6zm0 3L5 6h3z'],
  ['cores', 'Núcleos de pedra', '#c3bed3', 'M5 1h6l4 4v6l-4 4H5l-4-4V5zm0 4v6h6V5z'],
  ['energy', 'Energia arcana', '#ffbf52', 'M8 0h6l-4 6h4L4 16l2-7H2z'],
  ['runes', 'Runas', '#d59bfe', 'M4 1h3l6 4v3l-4 2 5 5h-4l-3-4v4H4zm3 3v4l4-2z'],
  ['water', 'Água sagrada', '#4abfff', 'M8 0l6 9v3l-3 3H5l-3-3V9zm-3 9v3h2V9z'],
  ['catalyst', 'Catalisadores', '#79f5dc', 'M6 0h4v5l5 5v3l-2 2H3l-2-2v-3l5-5zm-2 10h8L8 6z'],
  ['essence', 'Essência corrompida', '#ec7ba7', 'M2 5l4 3 2-8 6 7v5l-3 3H5l-3-3zm4 6 2 3 2-3-2-3z'],
  ['ancient', 'Ouro ancestral', '#ffe098', 'M8 0l3 5 5 3-5 3-3 5-3-5-5-3 5-3zm0 5L5 8l3 3 3-3z'],
] as const;

export function TopBar({
  terminal,
  toggle,
  reset,
  focus,
  toggleFocus,
  showPanel,
}: {
  terminal: boolean;
  toggle: () => void;
  reset: () => void;
  focus: boolean;
  toggleFocus: () => void;
  showPanel: (tab: PanelTab) => void;
}) {
  const [expanded, expand] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { view, setView, runState, setTourOpen } = useGame();
  useEffect(() => {
    if (!expanded) return;
    const outside = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) expand(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        expand(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [expanded]);
  const { snapshot, openModal, go, save, dirty, savedAt } = useGame();
  const w = snapshot?.world;
  const buyable = w && TECHS.some((t) => techStatus(w.techs, t.id) === 'available' && !requirement(w, t.id));
  return (
    <header className="hud-tools" ref={bar}>
      <nav className="shortcuts glass" aria-label="Atalhos">
        <button
          className="btn"
          data-testid="toggle-terminal"
          aria-expanded={terminal}
          aria-controls="terminal"
          data-state={runState}
          title="Terminal"
          aria-label="Terminal"
          onClick={() => {
            expand(false);
            toggle();
          }}
        >
          <Icon name="console" />
        </button>
        <button
          className="btn"
          data-ready={!!buyable}
          data-testid="open-tree"
          title="Árvore do Conhecimento"
          aria-label="Árvore do Conhecimento"
          onClick={() => {
            expand(false);
            openModal('tree');
          }}
        >
          <Icon name="tree" />
        </button>
        <button
          className="btn"
          data-testid="open-tools"
          ref={trigger}
          aria-expanded={expanded}
          aria-controls="tools"
          title="Guia e ferramentas"
          aria-label="Guia e ferramentas"
          onClick={() => expand(!expanded)}
        >
          <Icon name="info" />
        </button>
        <button
          className="btn"
          title="Configurações"
          aria-label="Configurações"
          onClick={() => {
            expand(false);
            openModal('settings');
          }}
        >
          <Icon name="settings" />
        </button>
        <button
          className="btn arena-focus"
          data-testid="arena-focus"
          title={focus ? 'Mostrar interface (Esc)' : 'Só arena'}
          aria-label={focus ? 'Mostrar interface' : 'Só arena'}
          aria-pressed={focus}
          onClick={() => {
            expand(false);
            toggleFocus();
          }}
        >
          <Icon name="focus" />
        </button>
      </nav>
      <div id="tools" className="toolbox glass" hidden={!expanded}>
        <h3>Exploração</h3>
        <nav
          aria-label="Exploração"
          onClick={() => {
            expand(false);
            trigger.current?.focus();
          }}
        >
          <button className="btn" data-testid="open-grimoire" onClick={() => openModal('grimoire')}>
            <Icon name="book" />
            Grimório
          </button>
          <button className="btn" data-testid="open-bestiary" onClick={() => openModal('bestiary')}>
            <Icon name="skull" />
            Bestiário
          </button>
          <button className="btn" data-testid="open-endgame" onClick={() => openModal('endgame')}>
            <Icon name="portal" />
            Endgame
          </button>
          {snapshot?.guild && (
            <button className="btn" data-testid="open-guild" onClick={() => openModal('guild')}>
              Guilda {snapshot.guild.members.length}/{snapshot.guild.capacity}
            </button>
          )}
          {w?.techs.includes('laboratory') && (
            <button className="btn" data-testid="open-lab" onClick={() => openModal('lab')}>
              Laboratório
            </button>
          )}
          {w?.techs.includes('debugger') && (
            <button className="btn" data-testid="open-library" onClick={() => openModal('library')}>
              Biblioteca
            </button>
          )}
          {w?.techs.includes('base_construction') && (
            <button className="btn" data-testid="open-base" onClick={() => openModal('base')}>
              Base
            </button>
          )}
          {w?.techs.includes('challenge_hall') && (
            <button className="btn" data-testid="open-challenges" onClick={() => openModal('challenges')}>
              Desafios
            </button>
          )}
          {w?.techs.includes('arcane_academy') && (
            <button className="btn" data-testid="open-academy" onClick={() => openModal('academy')}>
              Academia Arcana
            </button>
          )}

          {w?.techs.includes('econ_stats') && (
            <button className="btn" data-testid="open-economy" onClick={() => openModal('economy')}>
              Economia
            </button>
          )}
        </nav>
        <h3>Painéis</h3>
        <nav aria-label="Painéis" onClick={() => expand(false)}>
          <button className="btn" onClick={() => showPanel('goals')}>
            <Icon name="flag" />
            Missões
          </button>
          <button className="btn" onClick={() => showPanel('vars')}>
            <Icon name="code" />
            Variáveis
          </button>
          {w?.techs.includes('vitals') && (
            <button className="btn" onClick={() => showPanel('hero')}>
              <Icon name="hero" />
              Personagem
            </button>
          )}
          {w?.techs.includes('debugger') && (
            <button className="btn" onClick={() => showPanel('dev')}>
              <Icon name="console" />
              Depurar
            </button>
          )}
        </nav>
        <h3>Visualização</h3>
        {!snapshot?.challenge && (
          <>
            <label className="chk">
              <input
                type="checkbox"
                data-testid="toggle-coords"
                checked={view.coords}
                onChange={(e) => setView({ coords: e.target.checked })}
              />
              Coordenadas
            </label>
            <label className="chk">
              <input
                type="checkbox"
                checked={view.follow}
                onChange={(e) => setView({ follow: e.target.checked, pan: null })}
              />
              Câmera automática
            </label>
            <label className="chk">
              <input
                type="checkbox"
                data-testid="toggle-heatmap"
                checked={view.heatmap}
                onChange={(e) => setView({ heatmap: e.target.checked })}
              />
              Heatmap de gargalos
            </label>
          </>
        )}
        <button
          className="btn"
          data-testid="reopen-tour"
          onClick={() => {
            setTourOpen(true);
            expand(false);
          }}
        >
          <Icon name="info" />
          Rever tutorial
        </button>
        <button
          className="btn"
          data-testid="restore-terminal"
          onClick={() => {
            reset();
            expand(false);
          }}
        >
          <Icon name="focus" />
          Restaurar terminal
        </button>
        <h3>Campanha</h3>
        <nav aria-label="Campanha">
          <button className="btn" data-testid="save" onClick={() => void save()}>
            <Icon name="save" />
            {dirty ? 'Salvar' : 'Salvo'}
          </button>

          <button className="btn ghost" data-testid="menu" onClick={() => void save().then(() => go('menu'))}>
            <Icon name="menu" />
            Menu
          </button>
        </nav>
      </div>
      <span hidden data-testid="saved-at">
        {savedAt}
      </span>
    </header>
  );
}
export function Resources() {
  const { snapshot, campaign } = useGame();
  const w = snapshot?.world;
  const need = w
    ? (w.economyVersion ?? 1) >= 2
      ? CONFIG.v2.xpToNext(w.level)
      : CONFIG.xpToNext(w.level)
    : 10;
  const hero = w ? heroAt(w.hero, w.tick, w.level, equipmentTotals(w.inv).stats) : null;
  const max = w ? computeStats(w.level, equipmentTotals(w.inv).stats) : null;
  return (
    <div className="res" aria-label="Aventureiro e recursos">
      <div
        className="who"
        data-testid="campaign-identity"
        data-language={campaign?.language}
        title={campaign?.name}
      >
        <Portrait id={campaign?.language ?? 'python'} />
        <div>
          <b>{campaign?.name}</b>
          <small>{languageDefinition(campaign?.language)?.className}</small>
        </div>
      </div>

      <span className="pill lvl" data-testid="level" title={`XP ${w?.xp ?? 0}/${need}`}>
        Nível {w?.level ?? 1}
        <i className="xpbar">
          <b style={{ width: `${((w?.xp ?? 0) / need) * 100}%` }} />
        </i>
      </span>
      <span className="pill" data-testid="coins" title="Moedas">
        <Coin /> {w?.coins ?? 0}
      </span>
      <span className="pill" data-testid="jelly" title="Gelatina">
        <Jelly /> {w?.jelly ?? 0}
      </span>
      {EXTRA.map(([k, label, color, path]) =>
        (w?.[k] ?? 0) > 0 ||
        (w?.techs.includes('skeleton') && !['water', 'catalyst', 'essence', 'ancient'].includes(k)) ? (
          <span
            key={k}
            className="pill"
            data-testid={k}
            title={
              k === 'energy' && w?.techs.includes('energy_control')
                ? `${label} (capacidade ${w.eco.caps.energy}${w.eco.energyActive ? ', energizado agora' : ''})`
                : label
            }
            data-active={k === 'energy' && w?.eco.energyActive ? 'true' : undefined}
          >
            <svg aria-hidden width="15" height="15" viewBox="0 0 16 16" shapeRendering="crispEdges">
              <path fill={color} d={path} fillRule="evenodd" />
            </svg>{' '}
            {w?.[k] ?? 0}
          </span>
        ) : null,
      )}
      {hero && max && w?.techs.includes('vitals') && (
        <span
          className="pill vitals"
          data-testid="vitals"
          title="Vida e mana (regeneram com o tempo simulado)"
        >
          <span data-testid="hp" data-hp={hero.hp}>
            ♥ {hero.hp}/{max.maxHealth}
          </span>
          <i className="xpbar hp">
            <b style={{ width: `${(hero.hp / max.maxHealth) * 100}%` }} />
          </i>
          <span data-testid="mp" data-mp={hero.mana}>
            ✧ {hero.mana}/{max.maxMana}
          </span>
          <i className="xpbar mp">
            <b style={{ width: `${max.maxMana ? (hero.mana / max.maxMana) * 100 : 0}%` }} />
          </i>
        </span>
      )}
    </div>
  );
}
