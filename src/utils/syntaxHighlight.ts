export type CodeLanguage = 'kotlin' | 'dart' | 'yaml' | 'xml';

export type TokenKind =
  | 'plain'
  | 'keyword'
  | 'type'
  | 'string'
  | 'comment'
  | 'number'
  | 'annotation'
  | 'tag'
  | 'attr';

export interface CodeToken {
  kind: TokenKind;
  text: string;
}

const KOTLIN_KEYWORDS = new Set([
  'package', 'import', 'class', 'object', 'interface', 'fun', 'val', 'var',
  'override', 'private', 'public', 'protected', 'internal', 'companion',
  'return', 'if', 'else', 'when', 'try', 'catch', 'finally', 'throw',
  'true', 'false', 'null', 'this', 'super', 'is', 'as', 'in', 'const',
]);

const DART_KEYWORDS = new Set([
  'import', 'export', 'library', 'class', 'abstract', 'enum', 'extension',
  'extends', 'implements', 'with', 'mixin', 'final', 'const', 'var', 'late',
  'static', 'void', 'return', 'if', 'else', 'switch', 'case', 'default',
  'for', 'while', 'do', 'break', 'continue', 'try', 'on', 'catch', 'finally',
  'throw', 'async', 'await', 'future', 'stream', 'true', 'false', 'null',
  'this', 'super', 'new', 'required', 'is', 'as', 'in', 'get', 'set', 'factory',
]);

function isIdentStart(ch: string): boolean {
  return /[A-Za-z_]/.test(ch);
}

function isIdentPart(ch: string): boolean {
  return /[A-Za-z0-9_]/.test(ch);
}

/**
 * Lightweight, safe token-based syntax highlighter returning structured tokens.
 * Avoids raw HTML injection completely.
 */
export function tokenizeLine(line: string, language: CodeLanguage): CodeToken[] {
  if (language === 'yaml') {
    return tokenizeYamlLine(line);
  }
  if (language === 'xml') {
    return tokenizeXmlLine(line);
  }
  return tokenizeCLikeLine(line, language === 'kotlin' ? KOTLIN_KEYWORDS : DART_KEYWORDS);
}

function tokenizeCLikeLine(line: string, keywords: Set<string>): CodeToken[] {
  const tokens: CodeToken[] = [];
  let i = 0;

  while (i < line.length) {
    const ch = line[i];
    const next = line[i + 1];

    // Single-line comment
    if (ch === '/' && next === '/') {
      tokens.push({ kind: 'comment', text: line.slice(i) });
      break;
    }

    // String literals (single or double quotes)
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ kind: 'string', text: line.slice(i, j) });
      i = j;
      continue;
    }

    // Annotations (@override, @Override)
    if (ch === '@' && i + 1 < line.length && isIdentStart(line[i + 1])) {
      let j = i + 1;
      while (j < line.length && isIdentPart(line[j])) j++;
      tokens.push({ kind: 'annotation', text: line.slice(i, j) });
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !isIdentPart(line[i - 1]))) {
      let j = i + 1;
      while (j < line.length && /[0-9._xXa-fAL]/.test(line[j])) j++;
      tokens.push({ kind: 'number', text: line.slice(i, j) });
      i = j;
      continue;
    }

    // Identifiers, keywords, and PascalCase types
    if (isIdentStart(ch)) {
      let j = i + 1;
      while (j < line.length && isIdentPart(line[j])) j++;
      const word = line.slice(i, j);
      if (keywords.has(word)) {
        tokens.push({ kind: 'keyword', text: word });
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && word !== word.toUpperCase()) {
        tokens.push({ kind: 'type', text: word });
      } else if (/^[A-Z][A-Z0-9_]{2,}$/.test(word)) {
        tokens.push({ kind: 'annotation', text: word });
      } else {
        tokens.push({ kind: 'plain', text: word });
      }
      i = j;
      continue;
    }

    tokens.push({ kind: 'plain', text: ch });
    i++;
  }

  return mergePlainTokens(tokens);
}

function tokenizeYamlLine(line: string): CodeToken[] {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) {
    return [{ kind: 'comment', text: line }];
  }

  const hashIdx = findUnquotedHash(line);
  const codePart = hashIdx >= 0 ? line.slice(0, hashIdx) : line;
  const commentPart = hashIdx >= 0 ? line.slice(hashIdx) : '';

  const tokens: CodeToken[] = [];
  const keyMatch = /^(\s*)(-?\s*)([A-Za-z0-9_.-]+)(:)(\s*)(.*)$/.exec(codePart);
  if (keyMatch) {
    const [, indent, dash, key, colon, space, value] = keyMatch;
    if (indent) tokens.push({ kind: 'plain', text: indent });
    if (dash) tokens.push({ kind: 'plain', text: dash });
    tokens.push({ kind: 'tag', text: key });
    tokens.push({ kind: 'plain', text: colon + space });
    if (value) {
      if (/^["']/.test(value)) {
        tokens.push({ kind: 'string', text: value });
      } else if (/^(true|false|null)$/i.test(value)) {
        tokens.push({ kind: 'keyword', text: value });
      } else if (/^[0-9.^><=]+$/.test(value)) {
        tokens.push({ kind: 'number', text: value });
      } else {
        tokens.push({ kind: 'string', text: value });
      }
    }
  } else {
    tokens.push({ kind: 'plain', text: codePart });
  }

  if (commentPart) {
    tokens.push({ kind: 'comment', text: commentPart });
  }
  return tokens;
}

function tokenizeXmlLine(line: string): CodeToken[] {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('<!--')) {
    return [{ kind: 'comment', text: line }];
  }

  const tokens: CodeToken[] = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] === '<') {
      const end = line.indexOf('>', i);
      if (end === -1) {
        tokens.push({ kind: 'tag', text: line.slice(i) });
        break;
      }
      const tagContent = line.slice(i, end + 1);
      tokens.push(...tokenizeXmlTag(tagContent));
      i = end + 1;
      continue;
    }
    const nextLt = line.indexOf('<', i);
    const end = nextLt === -1 ? line.length : nextLt;
    tokens.push({ kind: 'plain', text: line.slice(i, end) });
    i = end;
  }
  return tokens;
}

function tokenizeXmlTag(tag: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const match = /^(<\/?[A-Za-z0-9_.:-]+)([\s\S]*?)(\/?>)$/.exec(tag);
  if (!match) return [{ kind: 'tag', text: tag }];
  const [, open, attrs, close] = match;
  tokens.push({ kind: 'tag', text: open });

  const attrRegex = /(\s+)([A-Za-z0-9_.:-]+)(=)("[^"]*"|'[^']*')/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(attrs)) !== null) {
    if (m.index > last) {
      tokens.push({ kind: 'plain', text: attrs.slice(last, m.index) });
    }
    tokens.push({ kind: 'plain', text: m[1] });
    tokens.push({ kind: 'attr', text: m[2] });
    tokens.push({ kind: 'plain', text: m[3] });
    tokens.push({ kind: 'string', text: m[4] });
    last = attrRegex.lastIndex;
  }
  if (last < attrs.length) {
    tokens.push({ kind: 'plain', text: attrs.slice(last) });
  }
  tokens.push({ kind: 'tag', text: close });
  return tokens;
}

function findUnquotedHash(line: string): number {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '#') {
      return i;
    }
  }
  return -1;
}

function mergePlainTokens(tokens: CodeToken[]): CodeToken[] {
  const merged: CodeToken[] = [];
  for (const tok of tokens) {
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === 'plain' && tok.kind === 'plain') {
      prev.text += tok.text;
    } else {
      merged.push({ ...tok });
    }
  }
  return merged;
}
