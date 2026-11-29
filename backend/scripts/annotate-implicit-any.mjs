// Migration helper: add explicit `any` annotations at positions reported by
// `tsc --noImplicitAny`. Positions come from the compiler, so no source text is
// rewritten except the insertion of a type annotation.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const backendDir = path.resolve(import.meta.dirname, '..');
const allowedPrefixes = process.argv.slice(2);
const maxPasses = 12;

const parseLine = (line) => {
  const match = line.match(/^(.+?)\((\d+),(\d+)\): error TS(\d+): (.*)$/);
  if (!match) return null;
  return {
    file: path.resolve(backendDir, match[1]),
    line: Number(match[2]),
    column: Number(match[3]),
    code: Number(match[4]),
    message: match[5],
  };
};

const diagnostics = () => {
  let output = '';
  try {
    execFileSync(
      process.execPath,
      [path.join(backendDir, 'node_modules/typescript/bin/tsc'), '--noEmit', '--noImplicitAny', '--pretty', 'false'],
      { cwd: backendDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
  } catch (error) {
    output = `${error.stdout || ''}${error.stderr || ''}`;
  }
  return output.split('\n').map(parseLine).filter(Boolean);
};

const isAllowed = (file) => {
  const relative = path.relative(backendDir, file).replaceAll(path.sep, '/');
  return allowedPrefixes.length === 0 || allowedPrefixes.some((prefix) => relative.startsWith(prefix));
};

const lineStartOffsets = (source) => {
  const offsets = [0];
  for (let cursor = 0; cursor < source.length; cursor += 1) {
    if (source[cursor] === '\n') offsets.push(cursor + 1);
  }
  return offsets;
};

const scanIdentifier = (source, index) => {
  let length = 0;
  while (/[A-Za-z0-9_$]/.test(source[index + length] || '')) length += 1;
  return length;
};

// Binding element diagnostics point at a name inside a destructuring pattern.
// Annotate the whole pattern (`({ a, b }: any)`), not the individual element.
const enclosingPatternEnd = (source, absolute) => {
  let depth = 0;
  for (let cursor = absolute; cursor >= 0; cursor -= 1) {
    const char = source[cursor];
    if (char === '}' || char === ']') depth += 1;
    if ((char === '{' || char === '[') && depth === 0) {
      const opening = char;
      const closing = opening === '{' ? '}' : ']';
      let inner = 0;
      for (let forward = cursor; forward < source.length; forward += 1) {
        if (source[forward] === opening) inner += 1;
        if (source[forward] === closing) {
          inner -= 1;
          if (inner === 0) return forward + 1;
        }
      }
      return null;
    }
    if (char === '{' || char === '[') depth -= 1;
  }
  return null;
};

const insertionPoint = (source, absolute) => {
  const lineStart = lineStartOffsets(source).findLast((offset) => offset <= absolute) ?? 0;
  const lineEnd = source.indexOf('\n', absolute);
  const line = source.slice(lineStart, lineEnd === -1 ? source.length : lineEnd);
  let index = absolute - lineStart;
  while (/\s/.test(line[index]) && index < line.length) index += 1;

  if (line.startsWith('...', index)) {
    index += 3;
    while (/\s/.test(line[index]) && index < line.length) index += 1;
    return { index: lineStart + index + scanIdentifier(source, lineStart + index), suffix: 'any[]' };
  }

  if (line[index] === '{' || line[index] === '[') {
    const end = enclosingPatternEnd(source, absolute);
    return end === null ? null : { index: end, suffix: 'any' };
  }

  return { index: absolute + scanIdentifier(source, absolute), suffix: 'any' };
};

const handledCodes = new Set([7005, 7006, 7031, 7034, 7041, 7042, 7044, 7045]);

let totalInserted = 0;
for (let pass = 0; pass < maxPasses; pass += 1) {
  const byFile = new Map();
  for (const diagnostic of diagnostics()) {
    if (!handledCodes.has(diagnostic.code) || !isAllowed(diagnostic.file)) continue;
    if (!byFile.has(diagnostic.file)) byFile.set(diagnostic.file, []);
    byFile.get(diagnostic.file).push(diagnostic);
  }

  let insertedThisPass = 0;
  for (const [file, items] of byFile) {
    const source = readFileSync(file, 'utf8');
    const offsets = lineStartOffsets(source);
    const edits = [];
    for (const item of items) {
      const absolute = (offsets[item.line - 1] || 0) + item.column - 1;
      const point = insertionPoint(source, absolute);
      if (!point) continue;
      const after = source.slice(point.index);
      if (/^\s*[:?]/.test(after)) continue;
      edits.push({ absolute: point.index, text: `: ${point.suffix}` });
    }

    const unique = new Map();
    for (const edit of edits) unique.set(edit.absolute, edit);
    const sorted = [...unique.values()].sort((a, b) => b.absolute - a.absolute);
    if (sorted.length === 0) continue;
    let updated = source;
    for (const edit of sorted) {
      updated = updated.slice(0, edit.absolute) + edit.text + updated.slice(edit.absolute);
    }
    writeFileSync(file, updated);
    insertedThisPass += sorted.length;
  }

  totalInserted += insertedThisPass;
  if (insertedThisPass === 0) break;
}

console.log(`annotate-implicit-any: inserted ${totalInserted} annotation(s)`);
