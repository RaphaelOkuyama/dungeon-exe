import { describe, expect, it } from 'vitest';
import { createWorldState } from '@dungeon/engine';
import { GuildSession } from './guildSession';
import { resolveModules } from './modules';

describe('Multi-Arquivo e Multi-Agente (estilo spawn_drone)', () => {
  it('resolve módulos locais em Python, JavaScript, Rust, C/C++ e Go/Java/C# sem loop circular', () => {
    expect(
      resolveModules('import helper\nbater()', { 'helper.py': 'def bater():\n    attack()' }, 'python'),
    ).toContain('def bater():');

    expect(
      resolveModules(
        "import './helper';\nbater();",
        { 'helper.js': 'function bater() { attack(); }' },
        'javascript',
      ),
    ).toContain('function bater()');

    expect(
      resolveModules(
        'mod helper;\nfn main() { helper::bater(); }',
        { 'helper.rs': 'pub fn bater() { attack(); }' },
        'rust',
      ),
    ).toContain('mod helper {\npub fn bater() { attack(); }\n}');

    expect(
      resolveModules(
        '#include "helper.h"\nint main() { bater(); }',
        { 'helper.h': 'void bater(void) { attack(); }' },
        'c',
      ),
    ).toContain('void bater(void)');

    expect(
      resolveModules(
        '// @include helper\nfunc main() { bater() }',
        { 'helper.go': 'func bater() { attack() }' },
        'go',
      ),
    ).toContain('func bater()');

    // ciclo seguro: não entra em recursão infinita
    const cyclic = resolveModules(
      'import a',
      { 'a.py': 'import b\nx = 1', 'b.py': 'import a\ny = 2' },
      'python',
    );
    expect(cyclic).toContain('x = 1');
    expect(cyclic).toContain('y = 2');
  });

  it('spawn_agent e wait_for despacham agentes paralelos na mesma grade em Python', () => {
    const state = createWorldState(7, 2);
    state.coins = 5000;
    state.jelly = 500;
    state.techs = [
      'attack',
      'collect',
      'while',
      'if',
      'movement',
      'arena2',
      'variables',
      'bool_ops',
      'print_tech',
      'functions',
      'time_sense',
      'guild_company',
    ];
    const guild = new GuildSession(state, 'Líder', 'python');
    guild.world.expand(2);
    expect(guild.recruit('Drone-1')).toBe(true);

    guild.setProjectFiles({
      'helper.py': 'def golpe():\n    attack()\n',
      'worker.py': 'import helper\nmove(East)\ngolpe()\n',
      'main.py':
        'total = max_agents()\n' +
        'aid = spawn_agent("worker")\n' +
        'ativos = agent_count()\n' +
        'attack()\n' +
        'while not wait_for(aid):\n' +
        '    pass\n' +
        'print(total, aid, ativos, has_finished(aid))\n',
    });

    const mainCode = resolveModules(guild.projectFiles['main.py']!, guild.projectFiles, 'python');
    guild.run(1, mainCode);
    for (let i = 0; i < 60 && guild.active; i++) guild.advance(50);

    expect(guild.primary.runState, JSON.stringify(guild.primary.diagnostics)).toBe('COMPLETED');
    const out = guild
      .snapshot()
      .logs.filter((l) => l.kind === 'print')
      .map((l) => l.text);
    expect(out.at(-1)).toBe('2 2 2 True');
    // Drone-1 moveu para Leste (x=1) e atacou o slime lá!
    expect(guild.world.state.guild!.members[0]!.x).toBe(1);
    expect(guild.world.state.cells[1]!.alive).toBe(false);
  });

  it('spawn_agent funciona identicamente em Rust com mod local', () => {
    const state = createWorldState(11, 2);
    state.coins = 5000;
    state.jelly = 500;
    state.techs = [
      'attack',
      'collect',
      'while',
      'if',
      'movement',
      'arena2',
      'variables',
      'bool_ops',
      'print_tech',
      'functions',
      'time_sense',
      'guild_company',
    ];
    const guild = new GuildSession(state, 'Cavaleiro', 'rust');
    guild.world.expand(2);
    expect(guild.recruit('Rúnico-2')).toBe(true);

    guild.setProjectFiles({
      'acao.rs': 'pub fn golpe() {\n    attack();\n}\n',
      'drone.rs': 'mod acao;\nfn main() {\n    move(East);\n    acao::golpe();\n}\n',
      'main.rs':
        'fn main() {\n' +
        '    let id = spawn_agent("drone");\n' +
        '    attack();\n' +
        '    while !wait_for(id) {}\n' +
        '    println!("{} {}", id, has_finished(id));\n' +
        '}\n',
    });

    guild.run(1, guild.projectFiles['main.rs']!);
    for (let i = 0; i < 60 && guild.active; i++) guild.advance(50);

    expect(guild.primary.runState, JSON.stringify(guild.primary.diagnostics)).toBe('COMPLETED');
    const out = guild
      .snapshot()
      .logs.filter((l) => l.kind === 'print')
      .map((l) => l.text);
    expect(out.at(-1)).toBe('2 true');
    expect(guild.world.state.guild!.members[0]!.x).toBe(1);
    expect(guild.world.state.cells[1]!.alive).toBe(false);
  });
});
