import { NAMESPACES } from '@dungeon/engine';
import { describe, expect, it } from 'vitest';
import { GAMEPLAY_OPERATIONS } from './hostApi';
import { JAVA_HOST_SIGNATURES } from './javaSignatures';
import { LAB_FUNCTIONS } from './session';

describe('assinaturas Java da fronteira de gameplay', () => {
  it('cobre as 339 operações e cada aridade autorizada pela tabela compartilhada', () => {
    expect(GAMEPLAY_OPERATIONS).toHaveLength(348);
    expect(Object.keys(JAVA_HOST_SIGNATURES).sort()).toEqual(
      [...GAMEPLAY_OPERATIONS.map(({ python }) => python), ...LAB_FUNCTIONS].sort(),
    );
    for (const {
      python,
      arity: [minimum, maximum],
    } of GAMEPLAY_OPERATIONS) {
      const overloads = JAVA_HOST_SIGNATURES[python]!;
      const lengths = new Set(overloads.map(({ params }) => params.length));
      expect([...lengths].sort(), python).toEqual(
        Array.from({ length: maximum - minimum + 1 }, (_, i) => minimum + i),
      );
      expect(new Set(overloads.map(({ params }) => params.join(';'))).size, python).toBe(overloads.length);
    }
  });

  it('distingue referências anuláveis, sobrecargas e retornos heterogêneos', () => {
    expect(JAVA_HOST_SIGNATURES['attack']).toEqual([
      { result: 'void', params: [] },
      { result: 'void', params: ['int'] },
    ]);
    expect(JAVA_HOST_SIGNATURES['get_position']).toEqual([{ result: 'int[]', params: [] }]);
    expect(JAVA_HOST_SIGNATURES['get_enemy_health']).toEqual([
      { result: 'Integer', params: [] },
      { result: 'Integer', params: ['int'] },
    ]);
    expect(JAVA_HOST_SIGNATURES['wait_message']).toEqual([{ result: 'Object[]', params: ['int'] }]);
    expect(JAVA_HOST_SIGNATURES['travel_from_base']).toEqual([
      { result: 'boolean', params: ['int', 'Dungeon'] },
      { result: 'boolean', params: ['int', 'Encounter'] },
    ]);
    expect(JAVA_HOST_SIGNATURES['play_chess_move']).toEqual([
      { result: 'boolean', params: ['int[]', 'int[]'] },
      { result: 'boolean', params: ['int[]', 'int[]', 'String'] },
    ]);
  });

  it('usa tipos de domínio conhecidos em cada parâmetro e retorno', () => {
    const domain = new Set([
      'void',
      'boolean',
      'Boolean',
      'int',
      'Integer',
      'long',
      'Long',
      'double',
      'Double',
      'Object',
      'String',
      'Map',
      'Direction',
      'DungeonObject',
      ...Object.keys(NAMESPACES),
    ]);
    for (const [name, overloads] of Object.entries(JAVA_HOST_SIGNATURES)) {
      for (const { result, params } of overloads) {
        const tokens = [result, ...params].flatMap((type) => type.match(/\w+/g) ?? []);
        expect(
          tokens.filter((type) => !domain.has(type)),
          name,
        ).toEqual([]);
      }
    }
  });
});
