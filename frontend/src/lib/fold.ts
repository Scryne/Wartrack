/**
 * Case- and accent-insensitive form of a text, one output character per input
 * character so that a match position in the folded text is also its position
 * in the original.
 *
 * toLowerCase() alone turns "İran" into "i̇ran" (i plus a combining dot), which
 * no typed "iran" ever matches; that silently disabled watch words, the
 * command palette and search highlighting for Turkish text.
 */
export function fold(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === 'İ' || ch === 'I' || ch === 'ı') out += 'i';
    else out += ch.toLowerCase().normalize('NFD')[0] ?? ch;
  }
  return out;
}

const isWordChar = (ch: string | undefined) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);

export interface TextRange {
  start: number;
  end: number;
}

/**
 * Where any of `terms` starts a word in `text`. Matching the start but not the
 * end of a word lets "İran" find "İran'ın" and "Iranian" without letting "war"
 * find "toward". Terms of up to three letters must match a whole word: "Şam"
 * would otherwise be found in "same".
 */
export function findWordStarts(text: string, terms: string[]): TextRange[] {
  const haystack = fold(text);
  const ranges: TextRange[] = [];
  for (const term of terms) {
    const needle = fold(term.trim());
    if (!needle) continue;
    for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + 1)) {
      const end = at + needle.length;
      if (isWordChar(haystack[at - 1])) continue;
      if (needle.length <= 3 && isWordChar(haystack[end])) continue;
      ranges.push({ start: at, end });
    }
  }
  return mergeRanges(ranges);
}

/** Where `query` occurs anywhere in `text`, as the server's search matches it. */
export function findAll(text: string, query: string): TextRange[] {
  const needle = fold(query.trim());
  if (!needle) return [];
  const haystack = fold(text);
  const ranges: TextRange[] = [];
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) {
    ranges.push({ start: at, end: at + needle.length });
  }
  return ranges;
}

function mergeRanges(ranges: TextRange[]): TextRange[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: TextRange[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}
