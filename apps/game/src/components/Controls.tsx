import { useState } from 'react';
import { languageDefinition } from '@dungeon/scripting';
import { useGame } from '../store';
import { simulateTurbo, type TurboReport } from '../runtime/simulator';
import { Icon, Pause, Play, Step, Stop } from './Icons';

const SPEEDS = [1, 2, 4, 8, 16];
const LABEL = {
  IDLE: 'Parado',
  RUNNING: 'Executando',
  PAUSED: 'Pausado',
  COMPLETED: 'Concluído',
  ERROR: 'Erro',
};

export function Controls({
  move,
  minimize,
}: {
  move: React.HTMLAttributes<HTMLButtonElement>;
  minimize: () => void;
}) {
  const { campaign, runState, speed, setSpeed, run, step, send, selected, snapshot, code, files } = useGame();
  const [quickSim, setQuickSim] = useState<TurboReport | null>(null);
  const [simBusy, setSimBusy] = useState(false);
  const runQuickSim = () => {
    if (!campaign || !snapshot || simBusy) return;
    setSimBusy(true);
    setTimeout(() => {
      try {
        setQuickSim(
          simulateTurbo({
            code,
            files,
            language: campaign.language,
            world: snapshot.world,
            maxTicks: 25_000,
          }),
        );
      } finally {
        setSimBusy(false);
      }
    }, 0);
  };
  return (
    <>
      <div className="filebar">
        <button
          className="move"
          aria-label="Mover terminal"
          title="Arraste ou use as setas para mover. Clique duas vezes para restaurar."
          {...move}
        >
          <Icon name="grip" />
          <span className="script">
            <Icon name="code" />
            main{languageDefinition(campaign?.language)?.extension}
          </span>
          {snapshot?.guild && (
            <span data-testid="editor-adventurer">
              {snapshot.guild.members.find((member) => member.id === selected)?.name}
            </span>
          )}
          <span className={`chip ${runState}`} data-testid="run-state" data-state={runState}>
            {LABEL[runState]}
          </span>
          <span className="tick" data-testid="tick" title="Tempo simulado">
            <Icon name="clock" />
            {snapshot?.world.tick ?? 0} ticks
          </span>
        </button>
        <button
          className="btn ghost"
          onClick={minimize}
          title="Minimizar terminal"
          aria-label="Minimizar terminal"
        >
          <Icon name="minimize" />
        </button>
      </div>
      <div className="controls">
        <button
          className="btn primary"
          title="Executar ou continuar (Ctrl + Enter)"
          data-testid="run"
          disabled={runState === 'RUNNING'}
          onClick={run}
        >
          <Play /> {runState === 'PAUSED' ? 'Continuar' : 'Executar'}
        </button>
        <button
          className="btn"
          data-testid="pause"
          title="Pausar"
          aria-label="Pausar"
          disabled={runState !== 'RUNNING'}
          onClick={() => send({ type: 'pause', id: selected })}
        >
          <Pause /> <span>Pausar</span>
        </button>
        <button
          className="btn"
          data-testid="stop"
          title="Interromper"
          aria-label="Interromper"
          disabled={runState === 'IDLE'}
          onClick={() => send({ type: 'stop', id: selected })}
        >
          <Stop /> <span>Interromper</span>
        </button>
        <button
          className="btn"
          data-testid="step"
          title="Passo"
          aria-label="Passo"
          disabled={runState === 'RUNNING'}
          onClick={step}
        >
          <Step /> <span>Passo</span>
        </button>
        <button
          className="btn"
          data-testid="quick-simulate"
          title="Simulação Turbo headless (25k ticks sem alterar a campanha)"
          aria-label="Simular 25k ticks"
          disabled={runState === 'RUNNING' || simBusy}
          onClick={runQuickSim}
        >
          ⚡ <span>{simBusy ? '…' : 'Sim'}</span>
        </button>
        <div className="speed" role="group" aria-label="Velocidade">
          {SPEEDS.map((n) => (
            <button
              key={n}
              aria-pressed={n === speed}
              className={n === speed ? 'on' : ''}
              data-testid={`speed-${n}`}
              onClick={() => setSpeed(n)}
            >
              {n}x
            </button>
          ))}
        </div>
      </div>
      {quickSim && (
        <div
          data-testid="quick-sim-banner"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            padding: '4px 10px',
            fontSize: 11,
            background: 'rgba(15,23,42,0.85)',
            borderBottom: '1px solid rgba(66,226,204,0.35)',
            color: '#cbd5e1',
          }}
        >
          <span>
            ⚡ <b>{quickSim.ticks}</b> ticks ({quickSim.realMs} ms) · Efic. <b>{quickSim.efficiencyPct}%</b> ·
            Desperdício: <b>{quickSim.wasteTicks}</b> · Abates: <b>{quickSim.kills}</b>
            {quickSim.diagnostics[0] ? ` · ⚠ ${quickSim.diagnostics[0].message}` : ''}
          </span>
          <button
            type="button"
            className="btn ghost"
            onClick={() => setQuickSim(null)}
            style={{ padding: '0 6px', fontSize: 11 }}
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}
