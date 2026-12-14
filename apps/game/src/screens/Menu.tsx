import { useGame } from '../store';
import { Icon } from '../components/Icons';
import { Wordmark } from '../components/Wordmark';

export function Menu() {
  const go = useGame((s) => s.go);
  return (
    <main className="menu">
      <h1 aria-label="Dungeon.exe">
        <Wordmark />
      </h1>
      <p>
        Programe seu aventureiro.
        <br />
        Domine a masmorra.
      </p>
      <nav className="stack" aria-label="Menu principal">
        <button className="btn big primary" data-testid="menu-new" onClick={() => go('new')}>
          <Icon name="play" />
          Nova campanha
        </button>
        <button className="btn big" data-testid="menu-load" onClick={() => go('load')}>
          <Icon name="folder" />
          Carregar campanha
        </button>
        <button className="btn big" data-testid="menu-settings" onClick={() => go('settings')}>
          <Icon name="settings" />
          Configurações
        </button>
      </nav>
    </main>
  );
}
