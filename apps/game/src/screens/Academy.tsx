import { useEffect, useState } from 'react';
import { techById, type EducationReport, type EducationSubmission } from '@dungeon/engine';
import { lessonFor } from '../lessons';
import {
  cSource,
  cppSource,
  rustSource,
  csharpSource,
  goSource,
  javaSource,
  languageDefinition,
  type AvailableLanguage,
} from '@dungeon/scripting';
import { JAVASCRIPT_REFERENCES } from '../education/javascriptReferences';
import { JAVA_REFERENCES } from '../education/javaReferences';
import { CSHARP_REFERENCES } from '../education/csharpReferences';
import { GO_REFERENCES } from '../education/goReferences';
import { C_REFERENCES } from '../education/cReferences';
import { CPP_REFERENCES } from '../education/cppReferences';
import { RUST_REFERENCES } from '../education/rustReferences';
import { useGame } from '../store';
import {
  CONTRACTS,
  SECTORS,
  TRACKS,
  contractKey,
  floorReady,
  isExam,
  type Contract,
  type Input,
} from '../education/catalog';
import { practiceSource } from '../education/practice';
import { contextualTip } from '../education/mentor';
import { getKv, putKv } from '../persistence/db';
import '../styles/academy.css';

type Page = 'trilhas' | 'contratos' | 'torre' | 'competências';
type Study = 'Guiado' | 'Independente' | 'Avaliação';
const pages: Page[] = ['trilhas', 'contratos', 'torre', 'competências'];
const medals = { gold: 'Ouro', silver: 'Prata', bronze: 'Bronze' };
const verdicts = {
  APPROVED: 'Aprovado',
  PARTIALLY_APPROVED: 'Aprovado em parte',
  WRONG_ANSWER: 'Resposta incorreta',
  OBJECTIVE_NOT_REACHED: 'Objetivo pendente',
  TICK_LIMIT: 'Limite de ticks',
  INSTRUCTION_LIMIT: 'Limite de instruções',
  MEMORY_LIMIT: 'Limite de memória',
  RUNTIME_ERROR: 'Erro no código',
  INVALID_ACTION: 'Ação inválida',
  REQUIREMENT_VIOLATION: 'Regra do contrato violada',
  CANCELLED: 'Cancelado',
  INTERNAL_ERROR: 'Falha interna',
};

function Report({
  report,
  reward,
  baseline,
}: {
  report: EducationReport;
  reward?: number;
  baseline?: EducationSubmission;
}) {
  const checked = report.publicCases.length + report.hidden.total;
  const passed = report.publicCases.filter((c) => c.verdict === 'APPROVED').length + report.hidden.passed;
  return (
    <div className="academy-report" role="status" data-testid="academy-report">
      <strong data-verdict={report.verdict}>{verdicts[report.verdict]}</strong>
      {report.medal && <span className="academy-medal">{medals[report.medal]}</span>}
      {checked > 0 && (
        <span>
          {Math.round((100 * passed) / checked)}/100 · {passed}/{checked} casos
        </span>
      )}
      {reward !== undefined && <span>{reward} moedas creditadas</span>}
      <div className="academy-metrics">
        <span>{report.metrics.instructions} instruções</span>
        <span>{report.metrics.ticks} ticks</span>
        <span>{report.metrics.computeTicks} de cálculo</span>
        <span>{report.metrics.gameplayTicks} de ações</span>
        <span>{report.metrics.apiCalls} chamadas à API</span>
        <span>{report.metrics.validActions} ações válidas</span>
        <span>{report.metrics.invalidActions} ações inválidas</span>
        <span>{report.metrics.events} eventos</span>
      </div>
      {report.actors.length > 1 && (
        <ul aria-label="Instruções por agente">
          {report.actors.map((a) => (
            <li key={a.id}>
              Agente {a.id} · {a.instructions} instruções · {a.apiCalls} chamadas à API
            </li>
          ))}
        </ul>
      )}
      <p>
        Motor {report.engine} · {languageDefinition(report.language)?.name} · contrato v{report.version} ·
        scripts {report.hashes.join(', ')}
      </p>
      <p>
        Limites por caso · {report.limits.ticks} ticks · {report.limits.instructions} instruções ·{' '}
        {report.limits.events} eventos
      </p>
      {baseline && (
        <p>
          Versão #{baseline.id} · diferença de {report.metrics.instructions - baseline.metrics.instructions}{' '}
          instruções e {report.metrics.ticks - baseline.metrics.ticks} ticks.
        </p>
      )}
      <ul>
        {report.publicCases.map((item, i) => (
          <li key={i}>
            Caso público {i + 1} · {verdicts[item.verdict]}
            {item.line ? ' · linha ' + item.line : ''}
            {item.message ? ' · ' + item.message : ''}
            {item.expected !== undefined && (
              <div>
                Esperado <code>{item.expected}</code> · obtido <code>{item.actual}</code>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!!report.hidden.total && (
        <p data-testid="academy-hidden">
          Casos ocultos · {report.hidden.passed}/{report.hidden.total} aprovados
          {Object.entries(report.hidden.verdicts).map(
            ([verdict, n]) => ' · ' + n + ' ' + verdicts[verdict as keyof typeof verdicts].toLowerCase(),
          )}
        </p>
      )}
    </div>
  );
}

/** Declara os tipos que os casos públicos mostram; o corpo continua com o jogador. */
function typedDraft(contract: Contract, names: string[], language: 'java' | 'csharp') {
  const typeOf = (samples: readonly Input[]): string => {
    const known = samples.filter((value) => value !== null);
    const first = known[0];
    if (Array.isArray(first))
      return typeOf(known.flatMap((value) => (Array.isArray(value) ? value : []))) + '[]';
    if (typeof first === 'boolean') return language === 'java' ? 'boolean' : 'bool';
    if (typeof first === 'string') return language === 'java' ? 'String' : 'string';
    if (first && typeof first === 'object')
      return language === 'java' ? 'Map<String, Integer>' : 'Dictionary<string, int>';
    return known.every(Number.isInteger) ? 'int' : 'double';
  };
  const params = names.map((name, i) => `${typeOf(contract.cases.map((c) => c.args?.[i] ?? null))} ${name}`);
  const result = typeOf(contract.cases.map((c) => c.output ?? null));
  const empty =
    result === 'boolean' || result === 'bool'
      ? 'false'
      : result === 'int' || result === 'double'
        ? '0'
        : 'null';
  return (language === 'java' ? javaSource : csharpSource)(
    '',
    `static ${result} resolver(${params.join(', ')}) {\n    // Calcule e retorne o resultado.\n    return ${empty};\n}`,
  );
}

/** Rascunho Go com os tipos que os casos públicos mostram. */
function goDraft(contract: Contract, names: string[]) {
  const typeOf = (samples: readonly Input[]): string => {
    const known = samples.filter((value) => value !== null);
    const first = known[0];
    if (Array.isArray(first))
      return '[]' + typeOf(known.flatMap((value) => (Array.isArray(value) ? value : [])));
    if (typeof first === 'boolean') return 'bool';
    if (typeof first === 'string') return 'string';
    if (first && typeof first === 'object') return 'map[string]int';
    return known.every(Number.isInteger) ? 'int' : 'float64';
  };
  const params = names.map((name, i) => `${name} ${typeOf(contract.cases.map((c) => c.args?.[i] ?? null))}`);
  const result = typeOf(contract.cases.map((c) => c.output ?? null));
  const empty =
    result === 'bool'
      ? 'false'
      : result === 'int' || result === 'float64'
        ? '0'
        : result === 'string'
          ? '""'
          : 'nil';
  return goSource(
    '',
    `func resolver(${params.join(', ')}) ${result} {\n\t// Calcule e retorne o resultado.\n\treturn ${empty}\n}`,
  );
}

/** Rascunho C: listas entram como ponteiro + tamanho e voltam como IntArray. */
function cDraft(contract: Contract, names: string[]) {
  const kind = (samples: readonly Input[]) => {
    const first = samples.find((value) => value !== null);
    if (Array.isArray(first)) return 'list';
    if (typeof first === 'boolean') return 'bool';
    if (typeof first === 'string') return 'const char *';
    if (first && typeof first === 'object') return 'Value';
    return samples.every((value) => value === null || Number.isInteger(value)) ? 'int' : 'double';
  };
  const params = names.map((name, i) => {
    const type = kind(contract.cases.map((c) => c.args?.[i] ?? null));
    if (type === 'list') return `const int *${name}, int ${name}_len`;
    return type.endsWith('*') ? `${type}${name}` : `${type} ${name}`;
  });
  const result = kind(contract.cases.map((c) => c.output ?? null));
  const body =
    result === 'list'
      ? 'IntArray vazio = {0, NULL};\n    return vazio;'
      : `return ${result === 'bool' ? 'false' : result === 'const char *' ? '""' : result === 'Value' ? 'value_null()' : '0'};`;
  const type = result === 'list' ? 'IntArray ' : result.endsWith('*') ? result : result + ' ';
  return cSource(
    '',
    `${type}resolver(${params.join(', ') || 'void'}) {\n    // Calcule e retorne o resultado.\n    ${body}\n}`,
  );
}

function rustDraft(contract: Contract, names: string[]) {
  const kind = (samples: readonly Input[]) => {
    const first = samples.find((value) => value !== null);
    if (Array.isArray(first)) return 'Vec<i32>';
    if (typeof first === 'string') return 'String';
    if (typeof first === 'boolean') return 'bool';
    if (typeof first === 'number' && !Number.isInteger(first)) return 'f64';
    return 'i32';
  };
  const params = names.map((name, i) => `${name}: ${kind(contract.cases.map((c) => c.args?.[i] ?? null))}`);
  const result = kind(contract.cases.map((c) => c.output ?? null));
  const empty =
    result === 'bool'
      ? 'false'
      : result === 'i32'
        ? '0'
        : result === 'f64'
          ? '0.0'
          : result === 'String'
            ? 'String::new()'
            : 'Vec::new()';
  return rustSource(
    '',
    `fn resolver(${params.join(', ')}) -> ${result} {\n    // Calcule e retorne o resultado.\n    ${empty}\n}`,
  );
}

/** Rascunho C++: listas entram como const std::vector<int>& e voltam como std::vector<int>. */
function cppDraft(contract: Contract, names: string[]) {
  const kind = (samples: readonly Input[]) => {
    const first = samples.find((value) => value !== null);
    if (Array.isArray(first)) return 'std::vector<int>';
    if (typeof first === 'boolean') return 'bool';
    if (typeof first === 'string') return 'std::string';
    if (first && typeof first === 'object') return 'Value';
    return samples.every((value) => value === null || Number.isInteger(value)) ? 'int' : 'double';
  };
  const params = names.map((name, i) => {
    const type = kind(contract.cases.map((c) => c.args?.[i] ?? null));
    return /^(int|double|bool)$/.test(type) ? `${type} ${name}` : `const ${type}& ${name}`;
  });
  const result = kind(contract.cases.map((c) => c.output ?? null));
  const empty = result === 'bool' ? 'false' : /^(int|double)$/.test(result) ? '0' : '{}';
  return cppSource(
    '',
    `${result} resolver(${params.join(', ')}) {\n    // Calcule e retorne o resultado.\n    return ${empty};\n}`,
  );
}

function firstDraft(contract: Contract, code: string, language?: AvailableLanguage) {
  if (contract.modality === 'Função') {
    const params = contract.cases[0]?.args?.map(
      (_, i) => ['entrada', 'alvo', 'destino'][i] ?? 'parametro' + (i + 1),
    );
    if (language === 'javascript')
      return [
        'function resolver(' + (params ?? []).join(', ') + ') {\n  // Calcule e retorne o resultado.\n}\n',
      ];
    if (language === 'java' || language === 'csharp') return [typedDraft(contract, params ?? [], language)];
    if (language === 'go') return [goDraft(contract, params ?? [])];
    if (language === 'c') return [cDraft(contract, params ?? [])];
    if (language === 'cpp') return [cppDraft(contract, params ?? [])];
    if (language === 'rust') return [rustDraft(contract, params ?? [])];
    return ['def resolver(' + params?.join(', ') + '):\n    pass\n'];
  }
  if (contract.modality === 'Testes' && language === 'java')
    return [javaSource('', 'static void test_exemplo() {\n    // Verifique um resultado.\n}')];
  if (contract.modality === 'Testes' && language === 'go')
    return [goSource('', 'func test_exemplo() {\n\t// Verifique um resultado.\n}')];
  if (contract.modality === 'Testes' && language === 'c')
    return [cSource('', 'void test_exemplo(void) {\n    // Verifique um resultado.\n}')];
  if (contract.modality === 'Testes' && language === 'cpp')
    return [cppSource('', 'void test_exemplo() {\n    // Verifique um resultado.\n}')];
  if (contract.modality === 'Testes' && language === 'rust')
    return [rustSource('', 'fn test_exemplo() {\n    // Verifique um resultado.\n}')];
  if (contract.modality === 'Testes' && language === 'csharp')
    return [csharpSource('', 'static void test_exemplo() {\n    // Verifique um resultado.\n}')];
  if (contract.modality === 'Testes')
    return [
      language === 'javascript'
        ? 'function test_exemplo() {\n  // Verifique um resultado.\n}\n'
        : 'def test_exemplo():\n    pass\n',
    ];
  return Array.from({ length: contract.agents }, (_, i) => (i === 0 ? code : ''));
}

export default function Academy() {
  const world = useGame((s) => s.campaignWorld);
  const campaignId = useGame((s) => s.campaign?.id);
  const language = useGame((s) => s.campaign?.language);
  const evaluation = useGame((s) => s.education);
  const currentCode = useGame((s) => s.code);
  const send = useGame((s) => s.send);
  const open = useGame((s) => s.openModal);
  const openLab = useGame((s) => s.openAcademyLab);
  const drafts = useGame((s) => s.academyDrafts);
  const editDraft = useGame((s) => s.editAcademyDraft);
  const progress = world?.education;
  const [page, setPage] = useState<Page>('trilhas');
  const [study, setStudy] = useState<Study>('Guiado');
  const [track, setTrack] = useState(0);
  const [lessonIndex, setLessonIndex] = useState(0);
  const [selected, setSelected] = useState(CONTRACTS[Math.min(progress?.tower ?? 0, 29)]!);
  const [hint, setHint] = useState(0);
  const [caseIndex, setCaseIndex] = useState(0);
  const [submission, setSubmission] = useState(0);
  const [compare, setCompare] = useState(0);
  const [mentor, setMentor] = useState(true);
  const [exercise, setExercise] = useState(false);
  const preferenceKey = campaignId ? 'mentor12:' + campaignId : null;
  useEffect(() => {
    if (!preferenceKey) return;
    let active = true;
    void getKv(preferenceKey)
      .then((saved) => {
        if (active && typeof saved === 'boolean') setMentor(saved);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [preferenceKey]);
  const activeTrack = TRACKS[track]!;
  const lesson = lessonFor(activeTrack.lessons[lessonIndex] ?? '', language);
  const requirements = lesson && (techById(lesson.id)?.requires ?? []).map((id) => techById(id)?.name ?? id);
  const scripts = drafts[selected.id] ?? firstDraft(selected, currentCode, language);
  const history = progress?.history.filter((receipt) => receipt.contract === selected.id) ?? [];
  const old = history.find((receipt) => receipt.id === submission);
  const comparison = history.find((receipt) => receipt.id === compare);
  const currentReport = evaluation?.report?.contract === selected.id ? evaluation.report : undefined;
  const report = old ?? currentReport ?? history[0];
  const unlocked = floorReady(selected, progress);
  const c = selected.cases[caseIndex]!;
  const choose = (contract: Contract) => {
    setSelected(contract);
    setCaseIndex(0);
    setHint(0);
    setSubmission(0);
    setCompare(0);
  };
  const write = (i: number, code: string) =>
    editDraft(
      selected.id,
      scripts.map((value, index) => (i === index ? code : value)),
    );
  const assess = (publicIndex?: number) => {
    setSubmission(0);
    send({ type: 'education-run', contract: selected.id, scripts, publicIndex });
  };
  const linked = CONTRACTS.filter((contract) => lesson && contract.lessons.includes(lesson.id));
  const studyLesson = (id: string) => {
    const index = TRACKS.findIndex((item) => item.lessons.includes(id));
    if (index < 0) {
      open('grimoire', id);
      return;
    }
    setTrack(index);
    setLessonIndex(TRACKS[index]!.lessons.indexOf(id));
    setExercise(false);
    setPage('trilhas');
  };
  const mentorHint =
    hint === 1
      ? selected.hints[0]
      : hint === 2
        ? selected.hints[1]
        : hint === 3
          ? contextualTip(
              report?.publicCases.find((item) => item.message),
              language,
            )
          : hint === 4
            ? 'Divida o código em passos pequenos e teste cada condição de saída no Laboratório.'
            : '';

  return (
    <div className="academy" data-testid="academy">
      <nav aria-label="Seções da Academia" className="academy-nav">
        {pages.map((item) => (
          <button
            className="btn"
            key={item}
            aria-current={page === item ? 'page' : undefined}
            onClick={() => setPage(item)}
          >
            {item[0]!.toUpperCase() + item.slice(1)}
          </button>
        ))}
      </nav>
      {page === 'trilhas' && (
        <section className="academy-guide" aria-label="Trilhas de aprendizado">
          <label>
            Trilha
            <select
              value={track}
              onChange={(event) => {
                setTrack(Number(event.target.value));
                setLessonIndex(0);
                setExercise(false);
              }}
            >
              {TRACKS.map((item, i) => (
                <option value={i} key={item.title}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Modo
            <select value={study} onChange={(event) => setStudy(event.target.value as Study)}>
              <option>Guiado</option>
              <option>Independente</option>
              <option>Avaliação</option>
            </select>
          </label>
          <label>
            Lição
            <select
              value={lessonIndex}
              onChange={(event) => {
                setLessonIndex(Number(event.target.value));
                setExercise(false);
              }}
            >
              {activeTrack.lessons.map((id, i) => (
                <option key={id} value={i}>
                  {lessonFor(id, language)?.title ?? id}
                </option>
              ))}
            </select>
          </label>
          {lesson && (
            <article>
              <h3>{lesson.title}</h3>
              {lesson.what.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {!!requirements?.length && <p>Pré-requisitos na campanha · {requirements.join(' · ')}</p>}
              {study === 'Guiado' && (
                <>
                  <p>{lesson.why}</p>
                  <p>{lesson.inGame}</p>
                  <details>
                    <summary>Sintaxe, parâmetros e retorno</summary>
                    <pre>{lesson.syntax}</pre>
                    <p>{lesson.params}</p>
                    <p>{lesson.returns}</p>
                  </details>
                  <pre>{lesson.example}</pre>
                </>
              )}
              <div className="academy-actions">
                <button className="btn" onClick={() => open('grimoire', lesson.id)}>
                  Ler no Grimório
                </button>
                {study !== 'Avaliação' && (
                  <button
                    className="btn"
                    onClick={() =>
                      openLab({
                        scenario: { label: lesson.title, seed: 7, scenario: 'slime' },
                        agents: 1,
                        scripts: [lesson.example],
                      })
                    }
                  >
                    Executar exemplo no Laboratório
                  </button>
                )}
                <button className="btn" onClick={() => setExercise(!exercise)} aria-expanded={exercise}>
                  Exercício
                </button>
              </div>
              {exercise && <p>{lesson.exercise}</p>}
              {!!linked.length && (
                <div className="academy-actions">
                  {linked.map((contract) => (
                    <button
                      className="btn"
                      key={contract.id}
                      onClick={() => {
                        choose(contract);
                        setPage('contratos');
                      }}
                    >
                      {contract.title}
                    </button>
                  ))}
                </div>
              )}
            </article>
          )}
        </section>
      )}
      {page === 'competências' && (
        <section className="academy-skills" aria-label="Competências">
          {TRACKS.map((item) => {
            const related = CONTRACTS.filter((contract) =>
              contract.lessons.some((id) => item.lessons.includes(id)),
            );
            const claimed = related.filter((contract) => progress?.claims[contractKey(contract)]);
            const tried = progress?.history.some((receipt) =>
              related.some((contract) => contract.id === receipt.contract),
            );
            const mastered = claimed.some((contract) => progress?.claims[contractKey(contract)] === 'gold');
            const next = related.find((contract) => !progress?.claims[contractKey(contract)]);
            return (
              <article key={item.title}>
                <h3>{item.title}</h3>
                <p>
                  {mastered
                    ? 'Consolidada'
                    : claimed.length
                      ? 'Demonstrada'
                      : tried
                        ? 'Praticada · revisar'
                        : 'Introduzida'}
                </p>
                {!!claimed.length && <p>{claimed.map((contract) => contract.title).join(' · ')}</p>}
                {next && (
                  <button
                    className="btn"
                    onClick={() => {
                      choose(next);
                      setPage('contratos');
                    }}
                  >
                    Próximo · {next.title}
                  </button>
                )}
              </article>
            );
          })}
        </section>
      )}
      {(page === 'contratos' || page === 'torre') && (
        <div className="academy-workspace">
          <aside aria-label={page === 'torre' ? 'Andares da Torre' : 'Catálogo de contratos'}>
            {page === 'torre' && (
              <p data-testid="academy-tower">Checkpoint · {progress?.tower ?? 0}/30 andares</p>
            )}
            {SECTORS.map((sector, group) => (
              <section key={sector}>
                <h3>{sector}</h3>
                {CONTRACTS.filter(
                  (contract) => contract.floor !== undefined && Math.ceil(contract.floor / 5) === group + 1,
                ).map((contract) => {
                  const medal = progress?.claims[contractKey(contract)];
                  const ready = floorReady(contract, progress);
                  return (
                    <button
                      key={contract.id}
                      className="btn academy-floor"
                      type="button"
                      aria-pressed={selected.id === contract.id}
                      data-testid={'contract-' + contract.id}
                      onClick={() => choose(contract)}
                    >
                      <span>
                        {page === 'torre' ? contract.floor + ' · ' : ''}
                        {contract.title}
                      </span>
                      <small>
                        {medal
                          ? medals[medal]
                          : ready
                            ? isExam(contract)
                              ? 'Prova'
                              : contract.modality
                            : 'Bloqueado'}
                      </small>
                    </button>
                  );
                })}
              </section>
            ))}
            {page === 'contratos' && (
              <section>
                <h3>Contratos adicionais</h3>
                {CONTRACTS.filter((contract) => contract.floor === undefined).map((contract) => (
                  <button
                    key={contract.id}
                    className="btn academy-floor"
                    aria-pressed={selected.id === contract.id}
                    data-testid={'contract-' + contract.id}
                    onClick={() => choose(contract)}
                  >
                    <span>{contract.title}</span>
                    <small>
                      {progress?.claims[contractKey(contract)]
                        ? medals[progress.claims[contractKey(contract)]!]
                        : contract.modality}
                    </small>
                  </button>
                ))}
              </section>
            )}
          </aside>
          <section className="academy-contract" aria-label="Contrato selecionado">
            <h3>{selected.title}</h3>
            <p>{selected.description}</p>
            <p>
              {selected.modality}
              {selected.floor ? ' · ' + selected.floor + 'º andar' : ''} · {selected.agents}{' '}
              {selected.agents === 1 ? 'agente' : 'agentes'}
            </p>
            <p>
              Bronze {selected.reward} moedas · cada melhoria vale mais {Math.ceil(selected.reward / 2)} ·
              prata até {selected.targets[0]} e ouro até {selected.targets[1]} instruções em média. Ouro
              requer zero ações inválidas.
            </p>
            <div className="academy-actions" aria-label="Lições relacionadas">
              {selected.lessons.map(
                (id) =>
                  lessonFor(id, language) && (
                    <button className="btn ghost" key={id} onClick={() => studyLesson(id)}>
                      {lessonFor(id, language)!.title}
                    </button>
                  ),
              )}
            </div>
            {!unlocked ? (
              <p role="status">Conclua o andar {(selected.floor ?? 1) - 1} para desbloquear.</p>
            ) : (
              <>
                <div className="academy-public">
                  <label>
                    Casos públicos
                    <select value={caseIndex} onChange={(event) => setCaseIndex(Number(event.target.value))}>
                      {selected.cases.map((item, i) => (
                        <option value={i} key={item.label}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {c.args && (
                    <p>
                      Entrada <code>{JSON.stringify(c.args)}</code> · retorno{' '}
                      <code>{JSON.stringify(c.output)}</code>
                    </p>
                  )}
                  {c.params && (
                    <p>
                      Cenário <code>{c.scenario}</code> · seed {c.seed} · parâmetros{' '}
                      <code>{JSON.stringify(c.params)}</code>
                    </p>
                  )}
                  {selected.modality === 'Função' && (
                    <p>
                      O juiz chama <code>resolver</code> quando existe, ou a última função definida. O retorno
                      é avaliado sem consultas ao mundo.
                    </p>
                  )}
                </div>
                {scripts.map((code, i) => (
                  <label className="academy-editor" key={i}>
                    Script {i + 1} · {languageDefinition(language)?.name}
                    <textarea
                      data-testid={'academy-code-' + i}
                      spellCheck={false}
                      maxLength={19_500}
                      value={code}
                      onChange={(event) => write(i, event.target.value)}
                    />
                  </label>
                ))}
                <div className="academy-actions">
                  <button
                    className="btn"
                    data-testid="academy-practice"
                    disabled={evaluation?.busy}
                    onClick={() => assess(caseIndex)}
                  >
                    Executar caso público
                  </button>
                  <button
                    className="btn"
                    onClick={() =>
                      openLab({
                        scenario: c,
                        agents: selected.agents,
                        scripts: practiceSource(selected, c, scripts, language),
                        contract: selected.id,
                        caseIndex,
                      })
                    }
                  >
                    Depurar no Laboratório
                  </button>
                  <button
                    className="btn primary"
                    data-testid="academy-submit"
                    disabled={evaluation?.busy}
                    onClick={() => assess()}
                  >
                    Submeter ao juiz
                  </button>
                  {evaluation?.busy && (
                    <button
                      className="btn"
                      data-testid="academy-cancel"
                      onClick={() => send({ type: 'education-cancel' })}
                    >
                      Cancelar avaliação
                    </button>
                  )}
                </div>
                {evaluation?.busy && <p role="status">Avaliação em andamento…</p>}
                {evaluation?.notice && <p role="status">{evaluation.notice}</p>}
                <section className="academy-mentor" aria-label="Mentor Arcano">
                  <label>
                    <input
                      type="checkbox"
                      checked={mentor}
                      onChange={(event) => {
                        setMentor(event.target.checked);
                        if (preferenceKey)
                          void putKv(preferenceKey, event.target.checked).catch(() => undefined);
                      }}
                    />{' '}
                    Mentor Arcano
                  </label>
                  {mentor && (
                    <>
                      {report && (
                        <p>
                          Evidência · {verdicts[report.verdict]} em {report.metrics.instructions} instruções.
                        </p>
                      )}
                      <button className="btn" disabled={hint === 5} onClick={() => setHint(hint + 1)}>
                        Pedir dica {Math.min(5, hint + 1)}/5
                      </button>
                      {mentorHint && <p role="status">{mentorHint}</p>}
                      {hint === 5 && (
                        <details open>
                          <summary>Exemplo comentado</summary>
                          <p>Teste este caminho com o caso público antes de avaliar todos os casos.</p>
                          <pre>
                            {(language === 'javascript'
                              ? JAVASCRIPT_REFERENCES
                              : language === 'java'
                                ? JAVA_REFERENCES
                                : language === 'csharp'
                                  ? CSHARP_REFERENCES
                                  : language === 'go'
                                    ? GO_REFERENCES
                                    : language === 'c'
                                      ? C_REFERENCES
                                      : language === 'cpp'
                                        ? CPP_REFERENCES
                                        : language === 'rust'
                                          ? RUST_REFERENCES
                                          : undefined)?.[selected.id]?.join('\n\n') ??
                              (language === 'csharp' ||
                              language === 'go' ||
                              language === 'c' ||
                              language === 'cpp' ||
                              language === 'rust'
                                ? 'Referência pendente para este contrato.'
                                : selected.example)}
                          </pre>
                        </details>
                      )}
                    </>
                  )}
                </section>
              </>
            )}
            {!!history.length && (
              <div className="academy-actions academy-history">
                <label>
                  Histórico
                  <select value={submission} onChange={(event) => setSubmission(Number(event.target.value))}>
                    <option value={0}>Última execução</option>
                    {history.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        #{entry.id} · {verdicts[entry.verdict]} · {entry.hashes.join(', ')}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Comparar métricas
                  <select value={compare} onChange={(event) => setCompare(Number(event.target.value))}>
                    <option value={0}>Selecione uma versão</option>
                    {history.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        #{entry.id} · {entry.hashes.join(', ')}
                      </option>
                    ))}
                  </select>
                </label>
                {old && (
                  <button className="btn" onClick={() => editDraft(selected.id, old.scripts)}>
                    Restaurar no editor
                  </button>
                )}
              </div>
            )}
            {old && (
              <details>
                <summary>Código submetido</summary>
                {old.scripts.map((source, i) => (
                  <pre key={i}>{source}</pre>
                ))}
              </details>
            )}
            {report && (
              <Report
                report={report}
                reward={old?.reward ?? (currentReport ? evaluation?.reward : history[0]?.reward)}
                baseline={comparison}
              />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
