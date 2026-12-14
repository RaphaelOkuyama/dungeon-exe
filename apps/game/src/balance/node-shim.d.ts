// Só para bench.test.ts (dev). O jogo publicado não usa Node.
declare module 'node:fs' {
  export function writeFileSync(path: string, data: string): void;
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function existsSync(path: string): boolean;
  export function appendFileSync(path: string, data: string): void;
}
declare module 'node:os' {
  export function cpus(): { model: string }[];
}
declare const process: {
  env: Record<string, string | undefined>;
  version: string;
  platform: string;
  memoryUsage(): { heapUsed: number };
  argv: string[];
};
declare module 'node:vm' {
  export function runInNewContext(source: string, context?: object, options?: { timeout?: number }): unknown;
}
