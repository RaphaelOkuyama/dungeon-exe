import type { AvailableLanguage } from '@dungeon/scripting';

const EXT: Record<AvailableLanguage, string> = {
  python: 'py',
  javascript: 'js',
  java: 'java',
  csharp: 'cs',
  go: 'go',
  c: 'c',
  cpp: 'cpp',
  rust: 'rs',
};

const MAIN: Record<AvailableLanguage, string> = {
  python: 'main.py',
  javascript: 'main.js',
  java: 'Main.java',
  csharp: 'Program.cs',
  go: 'main.go',
  c: 'main.c',
  cpp: 'main.cpp',
  rust: 'main.rs',
};

export function fileExtension(language: AvailableLanguage): string {
  return EXT[language];
}

export function mainFilename(language: AvailableLanguage): string {
  return MAIN[language];
}

export function normalizeFilename(raw: string, language: AvailableLanguage): string | null {
  const clean = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '');
  if (!clean || clean.length > 48 || clean.startsWith('.')) return null;
  const ext = EXT[language];
  return clean.includes('.') ? clean : `${clean}.${ext}`;
}

export function defaultFileStub(name: string, language: AvailableLanguage): string {
  const base = name.replace(/\.[^.]+$/, '');
  switch (language) {
    case 'python':
      return `# ${name}\ndef ${base}():\n    attack()\n`;
    case 'javascript':
      return `// ${name}\nfunction ${base}() {\n  attack();\n}\n`;
    case 'rust':
      return `// ${name}\npub fn ${base}() {\n    attack();\n}\n`;
    case 'go':
      return `// ${name}\nfunc ${base}() {\n\tattack()\n}\n`;
    case 'c':
    case 'cpp':
      return `// ${name}\nvoid ${base}(void) {\n  attack();\n}\n`;
    case 'java':
    case 'csharp':
      return `// ${name}\nstatic void ${base}() {\n  attack();\n}\n`;
  }
}

/** Localiza um arquivo do projeto pelo nome exato, sem extensão ou com extensão da linguagem. */
export function lookupProjectFile(
  files: Record<string, string>,
  name: string,
  language: AvailableLanguage,
): { key: string; code: string } | null {
  const trimmed = name.trim().replace(/^\.\//, '');
  if (!trimmed) return null;
  if (files[trimmed] !== undefined) return { key: trimmed, code: files[trimmed]! };
  const ext = EXT[language];
  const withExt = trimmed.endsWith(`.${ext}`) ? trimmed : `${trimmed}.${ext}`;
  if (files[withExt] !== undefined) return { key: withExt, code: files[withExt]! };
  const lower = trimmed.toLowerCase();
  for (const [k, v] of Object.entries(files)) {
    const stem = k.replace(/\.[^.]+$/, '').toLowerCase();
    if (k.toLowerCase() === lower || stem === lower) return { key: k, code: v };
  }
  return null;
}

/**
 * Resolve imports/includes locais contra os arquivos do projeto antes da compilação.
 * 100% determinístico, sem acesso ao sistema de arquivos do host e protegido contra ciclos.
 */
export function resolveModules(
  entryCode: string,
  files: Record<string, string> | undefined,
  language: AvailableLanguage,
  visited = new Set<string>(),
): string {
  if (!files || Object.keys(files).length === 0) return entryCode;

  const inline = (target: string, wrapRustMod = false): string | null => {
    const found = lookupProjectFile(files, target, language);
    if (!found || visited.has(found.key)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(found.key);
    const body = resolveModules(found.code, files, language, nextVisited);
    if (wrapRustMod) {
      const modName = target.replace(/\.rs$/, '').replace(/[^a-zA-Z0-9_]/g, '_');
      return `mod ${modName} {\n${body}\n}`;
    }
    return body;
  };

  let out = entryCode;
  if (language === 'python') {
    out = out.replace(
      /^[ \t]*(?:from[ \t]+([a-zA-Z_]\w*)[ \t]+import[ \t]+[^\r\n]+|import[ \t]+([a-zA-Z_]\w*))[ \t]*$/gm,
      (m, fromMod, impMod) => {
        const mod = (fromMod ?? impMod) as string;
        const body = inline(mod);
        return body !== null ? body : m;
      },
    );
  } else if (language === 'javascript') {
    out = out.replace(
      /^[ \t]*import[ \t]+(?:[\s\S]*?from[ \t]+)?['"]\.\/([^'"]+)['"];?[ \t]*$/gm,
      (m, target: string) => {
        const body = inline(target);
        return body !== null ? body : m;
      },
    );
  } else if (language === 'rust') {
    out = out.replace(/^[ \t]*mod[ \t]+([a-zA-Z_]\w*)[ \t]*;[ \t]*$/gm, (m, modName: string) => {
      const body = inline(modName, true);
      return body !== null ? body : m;
    });
  } else if (language === 'c' || language === 'cpp') {
    out = out.replace(/^[ \t]*#include[ \t]+"([^"]+)"[ \t]*$/gm, (m, target: string) => {
      const body = inline(target);
      return body !== null ? body : m;
    });
  } else {
    // Go, Java, C#: diretiva // @include nome
    out = out.replace(
      /^[ \t]*\/\/[ \t]*@(?:include|import)[ \t]+([a-zA-Z0-9._-]+)[ \t]*$/gm,
      (m, target: string) => {
        const body = inline(target);
        return body !== null ? body : m;
      },
    );
  }

  return out;
}
