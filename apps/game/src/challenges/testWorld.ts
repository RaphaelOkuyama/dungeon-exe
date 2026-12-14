import { TECHS, arenaSize, createWorldState, newChalState, type WorldState } from '@dungeon/engine';
import { Session } from '../runtime/session';
import { copyCampaign } from '../lab/scenarios';
export { ARTIFACTS } from '@dungeon/engine';
export function copyCampaignState(s: WorldState): WorldState {
  const r = copyCampaign(s, 1);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}

export function chalSession(
  code: string,
  ticks = 400_000,
  setup?: (s: ReturnType<typeof createWorldState>) => void,
  seed = 7,
) {
  const state = createWorldState(seed);
  state.techs = TECHS.map((t) => t.id);
  state.introDone = true;
  state.coins = 5_000;
  state.chal = { ...newChalState(), fragments: 10 };
  setup?.(state);
  const s = new Session(state);
  s.world.expand(arenaSize(state.techs));
  s.runCode(code);
  s.advance(ticks);
  return s;
}
