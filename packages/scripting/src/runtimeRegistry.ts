import { languageDefinition, type AvailableLanguage } from './languages';
import { pythonRuntime } from './pythonRuntime';
import { javaRuntime } from './java/runtime';
import { csharpRuntime } from './csharp/runtime';
import { javaScriptRuntime } from './javascript/runtime';

const runtimes = Object.freeze({
  python: Object.freeze(pythonRuntime),
  javascript: Object.freeze(javaScriptRuntime),
  java: Object.freeze(javaRuntime),
  csharp: Object.freeze(csharpRuntime),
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
