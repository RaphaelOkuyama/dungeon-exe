import { strategy07 } from './strategies07';

/**
 * Estratégias de referência do Abismo (13, incremento B). Todas são programas Python reais; as decisões (desviar,
 * beber, descer, extrair) acontecem no código do jogador. A–E crescem por camadas sobre o explorador adaptativo da 07.
 *
 * A — explorador legado (H da 07), baseline.
 * B — preventivo: antídoto, poções por limiar, recua (extrai) sem suprimentos.
 * C — adaptativo: B + reação aos modificadores públicos (janela de armadilha maior, limiar de cura maior).
 * D — integrado: C + combate híbrido contra o Minotauro (N da 07) e cura por habilidade.
 * E — especialista em profundidade: D + decisão de parada por vida, suprimentos e pendente.
 */
export const ABYSS_STRATEGIES = ['A', 'B', 'C', 'D', 'E'] as const;
export type AbyssStrategy = (typeof ABYSS_STRATEGIES)[number];

const indent = (code: string) =>
  code
    .split('\n')
    .map((l) => (l ? '    ' + l : l))
    .join('\n');
/** Recuo de 1 espaço por nível: Python válido, cabe no limite de 20 000 caracteres do editor. */
const compact = (code: string) => code.replace(/^((?: {4})+)/gm, (m) => ' '.repeat(m.length / 4));

const replaceOnce = (code: string, from: string, to: string) => {
  if (!code.includes(from)) throw new Error('trecho ausente: ' + from.slice(0, 40));
  return code.replace(from, to);
};

/** Cuidados antes de cada passo (B+). `CURA` e `JANELA` são ajustados pelo adaptativo conforme os modificadores. */
const CARE = `
CFG = {'cura': 50, 'janela': 60}

def cuidar():
    if has_effect(Effect.Poisoned) and can_use_item(Item.Antidote):
        use_item(Item.Antidote)
    elif get_health() * 100 < get_max_health() * CFG['cura']:
        if can_use_item(Item.GreaterHealthPotion):
            use_item(Item.GreaterHealthPotion)
        elif can_use_item(Item.MinorHealthPotion):
            use_item(Item.MinorHealthPotion)
`;

const ADAPT = `
MODS = get_abyss_modifiers()
if MODS == None:
    MODS = []
if "Armadilhas afiadas" in MODS or "Pressão crescente" in MODS:
    CFG['janela'] = 120
if "Veneno persistente" in MODS or "Chão incandescente" in MODS or "Pressão crescente" in MODS:
    CFG['cura'] = 65
`;

/** D+: espelhos. Enumera orientações (2^n, n ≤ 4) até um receptor acender; mesmo padrão das placas da 07. */
const MIRRORS = `
def solve_mirrors():
    ms = []
    for o in objs:
        if objs[o][0] == Object.Mirror:
            ms.append(o)
    n = len(ms)
    if n == 0 or n > 4 or S.get('mir', 0) >= 2 ** n:
        return False
    for o in objs:
        if objs[o][0] == Object.Receiver:
            info = get_object_info(o)
            if info != None and info['lit']:
                return False
    S['mir'] = S.get('mir', 0) + 1
    for i in range(n):
        want = (S['mir'] // (2 ** i)) % 2
        info = get_object_info(ms[i])
        if info != None and info['angle'] != want and goto(near_cells(objs[ms[i]][1])):
            interact(ms[i])
    held.clear()
    return True
`;

const HEAL_SKILL = `
    if get_health() * 100 < get_max_health() * CFG['cura'] and can_cast(Skill.Heal):
        cast(Skill.Heal)
`;

function floorCode(kind: AbyssStrategy): string {
  let code = strategy07(kind === 'D' || kind === 'E' ? 'N' : 'H', 'Crypt', { limit: 4000 }).replace(
    'enter_dungeon(Dungeon.Crypt)\n',
    '',
  );
  // O limite de 20 000 caracteres vale para o programa inteiro; comentários de linha inteira não mudam o comportamento.
  code = code
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');
  if (kind === 'A') return code;
  // B+: cada passo começa cuidando da vida (antídoto, poção). Veneno não vira obstáculo: às vezes é a única rota.
  code = replaceOnce(code, 'def go(d):\n', CARE + '\ndef go(d):\n    cuidar()\n');
  if (kind === 'B') return code;
  // C+: janela de armadilha e limiar de cura dependem dos modificadores públicos do andar.
  code = replaceOnce(code, 'n - get_tick() < 60', "n - get_tick() < CFG['janela']");
  // C+: não espera portão parado numa célula de armadilha ativa; cuida da vida durante a espera.
  code = replaceOnce(
    code,
    '        while k < 12 and not can_move(d):\n            wait(15)\n',
    '        while k < 12 and not can_move(d) and not risky(get_position()):\n            cuidar()\n            wait(15)\n',
  );
  code = replaceOnce(code, 'def go(d):\n    cuidar()\n', ADAPT + '\ndef go(d):\n    cuidar()\n');
  if (kind === 'C') return code;
  code = replaceOnce(code, 'def go(d):\n    cuidar()\n', 'def go(d):\n    cuidar()\n' + HEAL_SKILL);
  code = replaceOnce(code, '\nrefresh()\nrounds = 0\n', MIRRORS + '\nrefresh()\nrounds = 0\n');
  return replaceOnce(
    code,
    '    if solve_runes():\n',
    '    if solve_mirrors():\n        continue\n    if solve_runes():\n',
  );
}

/** Preparo comum a todas (mesmos recursos): fabrica poções e antídotos com os recursos da campanha. */
const PREP = `def preparar():
    n = 0
    while n < 4 and get_item_count(Item.Antidote) < 4 and can_craft(Recipe.Antidote):
        craft(Recipe.Antidote)
        n = n + 1
    n = 0
    while n < 8 and get_item_count(Item.GreaterHealthPotion) < 6 and can_craft(Recipe.GreaterHealthPotion):
        craft(Recipe.GreaterHealthPotion)
        n = n + 1
    n = 0
    while n < 10 and get_item_count(Item.MinorHealthPotion) < 10 and can_craft(Recipe.MinorHealthPotion):
        craft(Recipe.MinorHealthPotion)
        n = n + 1

def recuperar():
    descansos = 0
    while get_health() < get_max_health() and descansos < 40:
        rest()
        descansos = descansos + 1
`;

/** Decisão no checkpoint. A–D: vida acima da metade; E: vida cheia, suprimentos e risco do pendente. */
const DECIDE: Record<AbyssStrategy, string> = {
  A: 'get_health() * 2 > get_max_health()',
  B: 'get_health() * 2 > get_max_health() and get_item_count(Item.MinorHealthPotion) + get_item_count(Item.GreaterHealthPotion) > 0',
  C: 'get_health() * 2 > get_max_health() and get_item_count(Item.MinorHealthPotion) + get_item_count(Item.GreaterHealthPotion) > 0',
  D: 'get_health() * 2 > get_max_health() and get_item_count(Item.MinorHealthPotion) + get_item_count(Item.GreaterHealthPotion) > 0',
  E: 'get_health() * 10 >= get_max_health() * 9 and get_item_count(Item.GreaterHealthPotion) >= 2 and get_item_count(Item.Antidote) >= 1',
};

/**
 * Programa completo: prepara, entra, resolve até `floors` andares e extrai. Um andar que o explorador não resolve termina
 * em abandono explícito (`leave_dungeon`), que perde o pendente. No checkpoint o script descansa e, nas
 * estratégias que fabricam, repõe suprimentos (fabricar fora da masmorra é permitido).
 */
export function abyssProgram(kind: AbyssStrategy, difficulty: string, floors: number): string {
  return compact(`${PREP}
preparar()
recuperar()
enter_abyss("${difficulty}")
andar = 0
while andar < ${floors}:
    andar = andar + 1
    if andar > 1:
        recuperar()
        preparar()
        if not can_descend() or not (${DECIDE[kind]}):
            break
        descend()
${indent(floorCode(kind))}
    if get_world_type() == WorldType.Dungeon or get_health() <= 0:
        break
if get_world_type() == WorldType.Dungeon:
    leave_dungeon()
else:
    extract()
`);
}
