import { useEffect, useState } from 'react';
import { useGame } from '../store';

interface TourStep {
  title: string;
  body: string;
  selector: string;
}

const STEPS: TourStep[] = [
  {
    title: '1/6 · A Arena Viva',
    body: 'Aqui seu aventureiro executa cada instrução do seu código ao vivo: derrota slimes, invoca criaturas (Esqueletos, Cristais, Golens, Energia, Runas), ativa Água Sagrada e até múltiplos agentes juntos na mesma grade.',
    selector: '.arena',
  },
  {
    title: '2/6 · Terminal e Editor Multi-Arquivo',
    body: 'Escreva seu código aqui e pressione Executar (ou Passo para depurar linha a linha). Use o botão "+" acima do editor para criar novos arquivos/módulos e depois despachá-los em paralelo com spawn_agent().',
    selector: '#terminal',
  },
  {
    title: '3/6 · Recursos, Nível e Economia',
    body: 'Acompanhe nível, vida, moedas e materiais. Atenção: Slimes geram gelatina (e param de dar moedas após Esqueletos); acima do nível 5, evolua no Campo de Treinamento e Masmorras.',
    selector: '[aria-label="Aventureiro e recursos"]',
  },
  {
    title: '4/6 · Árvore do Conhecimento',
    body: 'Use suas moedas e materiais para desbloquear novas instruções (collect, while, if, move), criaturas, guilda e expansões da arena (4×4, 5×5 e 8×8 exigem materiais das criaturas!).',
    selector: '[data-testid="open-tree"]',
  },
  {
    title: '5/6 · Grimório, Bestiário e Gargalos',
    body: 'No menu superior direito você encontra o Grimório (141 páginas da sua linguagem), Bestiário (regras de cada criatura) e Economia, que mostra a Telemetria de Gargalos por tick e compara execuções.',
    selector: 'header.bar',
  },
  {
    title: '6/6 · Simulação Turbo e Corrida do Zero',
    body: 'Quando quiser testar otimizações em milissegundos, abra Endgame → Simulação para rodar 50.000 ticks headless ou disputar a Corrida do Zero comparando as 8 linguagens. Clique em Executar para começar!',
    selector: '[data-testid="run"]',
  },
];

const TOUR_KEY = 'dungeon:tour:done';

function readDone(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === '1';
  } catch {
    return false;
  }
}

export function OnboardingTour() {
  const snapshot = useGame((s) => s.snapshot);
  const modal = useGame((s) => s.modal);
  const runState = useGame((s) => s.runState);
  const tourOpen = useGame((s) => s.tourOpen);
  const setTourOpen = useGame((s) => s.setTourOpen);
  const [step, setStep] = useState(0);
  const [dismissed, setDismissed] = useState(() => readDone());
  const [rect, setRect] = useState<DOMRect | null>(null);

  const isFresh = !!snapshot && snapshot.world.tick === 0 && !snapshot.world.introDone;
  const visible = (tourOpen || (!dismissed && isFresh && runState === 'IDLE')) && modal === null;

  const close = () => {
    setDismissed(true);
    setTourOpen(false);
    setStep(0);
    try {
      localStorage.setItem(TOUR_KEY, '1');
    } catch {
      /* localStorage indisponível */
    }
  };

  useEffect(() => {
    if (!visible) return;
    const measure = () => {
      const sel = STEPS[step]?.selector;
      const el = sel ? document.querySelector(sel) : null;
      setRect(el ? el.getBoundingClientRect() : null);
    };
    measure();
    window.addEventListener('resize', measure);
    const id = setInterval(measure, 300);
    return () => {
      window.removeEventListener('resize', measure);
      clearInterval(id);
    };
  }, [visible, step]);

  if (!visible) return null;
  const cur = STEPS[step]!;
  const last = step === STEPS.length - 1;

  return (
    <div
      data-testid="onboarding-tour"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 60,
      }}
    >
      {rect && rect.width > 0 && rect.height > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: Math.max(4, rect.left - 6),
            top: Math.max(4, rect.top - 6),
            width: Math.min(window.innerWidth - 8, rect.width + 12),
            height: Math.min(window.innerHeight - 8, rect.height + 12),
            borderRadius: 10,
            border: '2px solid #42e2cc',
            boxShadow: '0 0 0 4px rgba(66,226,204,0.22), 0 0 24px rgba(66,226,204,0.45)',
            transition: 'all 220ms ease',
            pointerEvents: 'none',
          }}
        />
      )}
      <aside
        role="region"
        aria-label="Tutorial inicial"
        className="glass"
        style={{
          position: 'fixed',
          right: window.innerWidth < 700 ? 12 : 18,
          left: window.innerWidth < 700 ? 12 : undefined,
          bottom: 12,
          width: window.innerWidth < 700 ? 'auto' : 'min(360px, calc(100vw - 36px))',
          maxHeight: '42vh',
          overflowY: 'auto',
          padding: window.innerWidth < 700 ? '10px 12px' : '14px 16px',
          borderRadius: 12,
          border: '1px solid rgba(66,226,204,0.55)',
          background: 'rgba(11, 18, 32, 0.94)',
          color: '#e2e8f0',
          boxShadow: '0 14px 36px rgba(0,0,0,0.55)',
          pointerEvents: 'auto',
        }}
      >
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}
        >
          <strong style={{ color: '#42e2cc', fontSize: 14 }}>{cur.title}</strong>
          <button
            type="button"
            className="btn ghost"
            data-testid="tour-skip"
            onClick={close}
            style={{ padding: '2px 8px', fontSize: 12 }}
          >
            Pular
          </button>
        </div>
        <p style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.45, color: '#cbd5e1' }}>{cur.body}</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="btn"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            style={{ padding: '4px 10px', fontSize: 12 }}
          >
            Anterior
          </button>
          <span style={{ fontSize: 11, color: '#94a3b8' }}>
            {step + 1} / {STEPS.length}
          </span>
          <button
            type="button"
            className="btn primary"
            data-testid="tour-next"
            onClick={() => (last ? close() : setStep((s) => s + 1))}
            style={{ padding: '4px 12px', fontSize: 12 }}
          >
            {last ? 'Começar!' : 'Próximo'}
          </button>
        </div>
      </aside>
    </div>
  );
}
