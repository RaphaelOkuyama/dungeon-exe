/** `action` vem do jogo e `internal` sinaliza falha da infraestrutura. */
export type DiagnosticKind =
  'syntax' | 'unsupported' | 'locked' | 'unknown-name' | 'runtime' | 'action' | 'internal';

export interface Diagnostic {
  kind: DiagnosticKind;
  message: string;
  line: number;
  column: number;
}
