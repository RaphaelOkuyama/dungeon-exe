import { lazy, Suspense, useEffect } from 'react';
import { useGame } from './store';
import { Menu } from './screens/Menu';
import { NewCampaign } from './screens/NewCampaign';
import { Load } from './screens/Load';
import { SettingsScreen } from './screens/SettingsScreen';
const loadGame = () => import('./screens/Game');
const Game = lazy(() => loadGame().then((m) => ({ default: m.Game })));

export function App() {
  const screen = useGame((s) => s.screen);
  // Antecipa o carregamento de Phaser e Monaco enquanto o jogador escolhe a campanha.
  useEffect(() => {
    if (screen === 'new' || screen === 'load') void loadGame();
  }, [screen]);
  return (
    <div className="app" data-screen={screen}>
      {screen === 'menu' && <Menu />}
      {screen === 'new' && <NewCampaign />}
      {screen === 'load' && <Load />}
      {screen === 'settings' && <SettingsScreen />}
      {screen === 'game' && (
        <Suspense
          fallback={
            <div className="panel-screen" role="status">
              Preparando a masmorra…
            </div>
          }
        >
          <Game />
        </Suspense>
      )}
    </div>
  );
}
