import { languageDefinition, type AvailableLanguage } from './languages';
import { pythonRuntime } from './pythonRuntime';
import { javaRuntime } from './java/runtime';
import { csharpRuntime } from './csharp/runtime';
import { javaScriptRuntime } from './javascript/runtime';
import { goRuntime } from './go/runtime';
import { cRuntime } from './c/runtime';
import { cppRuntime } from './cpp/runtime';
import { rustRuntime } from './rust/runtime';

const runtimes = Object.freeze({
  python: Object.freeze(pythonRuntime),
  javascript: Object.freeze(javaScriptRuntime),
  java: Object.freeze(javaRuntime),
  csharp: Object.freeze(csharpRuntime),
  go: Object.freeze(goRuntime),
  c: Object.freeze(cRuntime),
  cpp: Object.freeze(cppRuntime),
  rust: Object.freeze(rustRuntime),
});

export const registeredRuntimes = Object.freeze(Object.keys(runtimes) as AvailableLanguage[]);

export function runtimeFor<T extends AvailableLanguage>(id: T): (typeof runtimes)[T];
export function runtimeFor(id: unknown): (typeof runtimes)[AvailableLanguage];
export function runtimeFor(id: unknown) {
  const language = languageDefinition(id);
  if (language?.availability !== 'available')
    throw new Error(`Runtime indisponível: ${language?.name ?? 'linguagem desconhecida'}.`);
  return runtimes[language.id];
}
