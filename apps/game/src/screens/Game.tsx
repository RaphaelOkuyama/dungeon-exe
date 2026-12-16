import { requirement } from '../components/techAvailability';
import { Icon } from '../components/Icons';
import { Suspense, lazy, useState, useEffect, useRef, useLayoutEffect } from 'react';
import { TECHS, techStatus } from '@dungeon/engine';
import { useGame } from '../store';
import { TopBar, Resources } from '../components/TopBar';
import { Terminal, useTerminal } from '../components/Terminal';
import { Arena } from '../components/Arena';
import { SidePanel, type PanelTab } from '../components/SidePanel';
import { TechTree } from '../components/TechTree';
import { Grimoire } from '../components/Grimoire';
import { Bestiary } from '../components/Bestiary';
import { EconomyPanel } from '../components/EconomyPanel';
import { SettingsPanel } from '../components/SettingsPanel';
import { GuildPanel } from '../components/GuildPanel';
import { BasePanel } from '../components/BasePanel';
import { ChallengeArena } from '../components/ChallengeBoard';
import { OnboardingTour } from '../components/OnboardingTour';

// carregados sob demanda: fora do pacote inicial da campanha
const LabScreen = lazy(() => import('./LabScreen'));
const Library = lazy(() => import('../components/Library'));
const ChallengeHall = lazy(() => import('../components/ChallengeHall'));
const EndgamePanel = lazy(() => import('../components/EndgamePanel'));
const Academy = lazy(() => import('./Academy'));

function goal(w: NonNullable<ReturnType<typeof useGame.getState>['snapshot']>['world']): string {
  if (!w.introDone) return 'Use Executar para derrotar o primeiro slime.';
  if (techStatus(w.techs, 'collect') === 'available')
    return w.coins >= 1
      ? 'Adquira collect() na Árvore por 1 moeda.'
      : 'Derrote mais um slime para ganhar 1 moeda.';
  if (!w.techs.includes('while'))
    return w.coins >= 5
      ? 'Você já tem 5 moedas! Adquira while na Árvore do Conhecimento.'
      : `Rode attack() e collect() para juntar 5 moedas (${w.coins}/5).`;
  const available = TECHS.filter(
    (t) => techStatus(w.techs, t.id) === 'available' && w.level >= (t.minLevel ?? 1),
  ).sort((a, b) => a.cost.coins - b.cost.coins);
  const next = available.find((t) => !requirement(w, t.id)) ?? available[0];
  if (!next) return 'Abra as missões e veja o que falta concluir.';
  const reason = requirement(w, next.id);
  return reason
    ? `Próximo conhecimento · ${next.name}. ${reason}`
    : `Adquira ${next.name} na Árvore do Conhecimento.`;
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="scrim"
      aria-label={title}
      onMouseDown={onClose}
      onCancel={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="btn ghost" data-testid="close-modal" onClick={onClose}>
            <Icon name="close" /> Fechar
          </button>
        </header>
        <div className="body">{children}</div>
      </div>
    </dialog>
  );
}

export function Game() {
  const { modal, openModal, snapshot, settings, setSettings, dirty, save } = useGame();

  useEffect(() => {
    if (!settings.autosave) return;
    const id = setInterval(() => {
      if (useGame.getState().dirty) void useGame.getState().save();
    }, 4000);
    return () => clearInterval(id);
  }, [settings.autosave]);

  // melhor esforço ao fechar/recarregar: a gravação já iniciada no IndexedDB costuma concluir
  useEffect(() => {
    const h = () => {
      if (useGame.getState().dirty) void useGame.getState().save();
    };
    addEventListener('pagehide', h);
    return () => removeEventListener('pagehide', h);
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modal === 'lab') openModal(null);
    };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, [openModal, modal]);

  const terminal = useTerminal();
  const [tab, setTab] = useState<PanelTab | null>(null);
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) return;
    const exit = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocus(false);
    };
    window.addEventListener('keydown', exit);
    return () => window.removeEventListener('keydown', exit);
  }, [focus]);
  if (!snapshot)
    return (
      <div className="panel-screen" role="status">
        Carregando campanha…
      </div>
    );

  return (
    <>
      <main
        className="workspace"
        data-focus={focus}
        data-terminal={terminal.visible && !focus}
        data-dock={
          terminal.rect && terminal.rect.x + terminal.rect.width / 2 > innerWidth / 2 ? 'right' : 'left'
        }
      >
        {snapshot.challenge ? (
          <ChallengeArena view={snapshot.challenge} tick={snapshot.world.tick} />
        ) : (
          <Arena />
        )}
        <Resources />
        <TopBar
          showPanel={setTab}
          focus={focus}
          toggleFocus={() => setFocus(!focus)}
          terminal={terminal.visible}
          toggle={terminal.toggle}
          reset={terminal.reset}
        />
        <SidePanel tab={tab} setTab={setTab} goal={goal(snapshot.world)} />
        <Terminal {...terminal} />
        <OnboardingTour />
      </main>
      {modal === 'tree' && (
        <Modal title="Árvore do Conhecimento" onClose={() => openModal(null)}>
          <TechTree />
        </Modal>
      )}
      {modal === 'grimoire' && (
        <Modal title="Grimório" onClose={() => openModal(null)}>
          <Grimoire />
        </Modal>
      )}
      {modal === 'economy' && (
        <Modal title="Economia" onClose={() => openModal(null)}>
          <EconomyPanel />
        </Modal>
      )}
      {modal === 'bestiary' && (
        <Modal title="Bestiário" onClose={() => openModal(null)}>
          <Bestiary />
        </Modal>
      )}
      {modal === 'guild' && (
        <Modal title="Guilda" onClose={() => openModal(null)}>
          <GuildPanel />
        </Modal>
      )}
      {modal === 'lab' && (
        <Suspense fallback={<div className="lab-loading">Carregando o Laboratório…</div>}>
          <LabScreen />
        </Suspense>
      )}
      {modal === 'library' && (
        <Modal title="Biblioteca de scripts" onClose={() => openModal(null)}>
          <Suspense fallback={null}>
            <Library />
          </Suspense>
        </Modal>
      )}
      {modal === 'base' && (
        <Modal title="Base da Guilda" onClose={() => openModal(null)}>
          <BasePanel />
        </Modal>
      )}
      {modal === 'challenges' && (
        <Modal title="Salão dos Desafios" onClose={() => openModal(null)}>
          <Suspense fallback={null}>
            <ChallengeHall />
          </Suspense>
        </Modal>
      )}
      {modal === 'academy' && (
        <Modal title="Academia Arcana" onClose={() => openModal(null)}>
          <Suspense fallback={<p role="status">Carregando a Academia…</p>}>
            <Academy />
          </Suspense>
        </Modal>
      )}
      {modal === 'endgame' && (
        <Modal title="Portal das Três Marcas" onClose={() => openModal(null)}>
          <Suspense fallback={<p role="status">Carregando o Portal…</p>}>
            <EndgamePanel />
          </Suspense>
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal
          title="Configurações"
          onClose={() => {
            openModal(null);
            if (dirty) void save();
          }}
        >
          <SettingsPanel
            value={settings}
            onChange={(s) => {
              setSettings(s);
              useGame.setState({ dirty: true });
            }}
          />
        </Modal>
      )}
    </>
  );
}
