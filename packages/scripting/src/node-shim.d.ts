// Só para python-diff.test.ts (dev). O jogo publicado não usa Node nem Python.
declare module 'node:child_process' {
  export function spawnSync(
    cmd: string,
    args: string[],
    opts?: { encoding?: string; env?: Record<string, string | undefined> },
  ): { status: number | null; stdout: string; stderr: string };
}
declare const process: { env: Record<string, string | undefined> };
