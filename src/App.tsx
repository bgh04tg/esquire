import { useState } from 'react';
import { GameState, createGame } from './engine/engine';
import { Game } from './ui/Game';
import { ChatPanel } from './ui/ChatPanel';
import { Home } from './ui/Home';
import { RulesModal } from './ui/Rules';
import { Setup, defaultSeats } from './ui/Setup';
import { createTutorialState } from './ui/tutorial';
import { useDevice, DEFAULT_OPTIONS, GameOptions, KEYS, SavedGame, SavedSetup, SeatSetup, load, save } from './ui/settings';

type Screen = 'home' | 'setup' | 'game';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [nick, setNickState] = useState(() => load(KEYS.nick, ''));
  const [rulesOpen, setRulesOpen] = useState(false);
  const [homeChat, setHomeChat] = useState(false);
  const device = useDevice();
  const [setup, setSetup] = useState<SavedSetup>(() => load(KEYS.setup, { seats: defaultSeats(4), options: DEFAULT_OPTIONS }));
  const [game, setGame] = useState<{ state: GameState; options: GameOptions; key: number; tutorial?: boolean } | null>(null);
  const [saved, setSaved] = useState<SavedGame | null>(() => load<SavedGame | null>(KEYS.game, null));

  const setNick = (s: string) => {
    setNickState(s);
    save(KEYS.nick, s);
  };

  const start = (seats: SeatSetup[], options: GameOptions) => {
    const next = { seats, options };
    setSetup(next);
    save(KEYS.setup, next);
    const state = createGame(
      seats.map((s) => ({ name: s.name, isAI: s.kind === 'ai', difficulty: s.difficulty })),
      options.rules,
      (Math.random() * 2 ** 31) | 0,
    );
    setGame({ state, options, key: Date.now() });
    setScreen('game');
  };

  return (
    <>
      {screen === 'home' && (
        <Home
          nick={nick}
          setNick={setNick}
          onNew={() => setScreen('setup')}
          canResume={!!saved}
          onResume={() => {
            if (!saved) return;
            setGame({ state: saved.state, options: { ...DEFAULT_OPTIONS, ...saved.options }, key: Date.now() });
            setScreen('game');
          }}
          onRules={() => setRulesOpen(true)}
          onChat={() => setHomeChat(true)}
          onTutorial={() => {
            setGame({ state: createTutorialState(nick.trim()), options: { ...DEFAULT_OPTIONS, aiSpeed: 'normal' }, key: Date.now(), tutorial: true });
            setScreen('game');
          }}
        />
      )}
      {screen === 'setup' && (
        <Setup
          nick={nick.trim()}
          initialSeats={setup.seats}
          initialOptions={{ ...DEFAULT_OPTIONS, ...setup.options }}
          onBack={() => setScreen('home')}
          onStart={start}
        />
      )}
      {screen === 'game' && game && (
        <Game
          key={game.key}
          initial={game.state}
          options={game.options}
          onRules={() => setRulesOpen(true)}
          onExit={() => {
            setSaved(load<SavedGame | null>(KEYS.game, null));
            setGame(null);
            setScreen('home');
          }}
          onRestart={() => start(setup.seats, game.options)}
          tutorial={game.tutorial}
          onTutorialDone={(to) => setScreen(to === 'setup' && nick.trim() ? 'setup' : 'home')}
        />
      )}
      {screen === 'home' && <ChatPanel open={homeChat} onClose={() => setHomeChat(false)} device={device} game={null} />}
      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
}
