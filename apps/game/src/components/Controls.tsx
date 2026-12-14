import { languageDefinition } from '@dungeon/scripting';
import { useGame } from '../store';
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
  const { campaign, runState, speed, setSpeed, run, step, send, selected, snapshot } = useGame();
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
    </>
  );
}
