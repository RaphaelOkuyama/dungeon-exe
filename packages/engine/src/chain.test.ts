import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { ENEMIES } from './creatures';
import { buildChain, resourceRoles } from './chain';
import { techById } from './tech';

describe('cadeia de produção derivada do catálogo', () => {
  const chain = buildChain();
  it('cada criatura do catálogo aparece com custo e recompensa idênticos', () => {
    for (const e of ENEMIES.filter((x) => x.id !== 'Slime')) {
      const p = chain.find((x) => x.id === e.id)!;
      expect(p.inputs).toEqual(e.summonCost);
      expect(p.outputs).toMatchObject(e.rewards);
    }
  });
  it('receita de catalisador e fonte vêm da configuração, não de cópias', () => {
    expect(chain.find((p) => p.id === 'craft_catalyst')!.inputs).toEqual(CONFIG.catalyst.recipe);
    expect(chain.find((p) => p.id === 'craft_catalyst')!.outputs.catalyst).toBe(CONFIG.catalyst.yield);
    expect(chain.find((p) => p.id === 'holy_spring')!.note).toContain(String(CONFIG.holy.interval));
  });
  it('toda tecnologia citada existe e todo recurso tem origem', () => {
    for (const p of chain) if (p.tech) expect(techById(p.tech), p.id).toBeDefined();
    for (const r of resourceRoles(chain))
      if (r.id !== 'essence' && r.id !== 'ancient') expect(r.producers.length, r.id).toBeGreaterThan(0);
  });
  it('gargalos aparecem como consumidores sem produtor próprio (essência é só saída de corrupção)', () => {
    const roles = resourceRoles(chain);
    expect(roles.find((r) => r.id === 'catalyst')!.producers).toEqual(['craft_catalyst']);
    expect(roles.find((r) => r.id === 'jelly')!.consumers.length).toBeGreaterThan(0);
  });
});
