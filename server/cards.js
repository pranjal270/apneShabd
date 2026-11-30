// Splits her transcript into idea cards. Plain rules, no language model:
// every card is an unchanged slice of her own text, so nothing can be added or rewritten.

const MIN_WORDS = 4;
const MAX_WORDS = 28;
// Hinglish joining words where a long run-on may be cut (the word starts the next card).
const JOINERS = /\s(?=(?:isliye|isiliye|lekin|kyunki|kyonki|kyuki|phir|fir|because|but|so)\b)/i;

const countWords = (text) => text.split(/\s+/).filter(Boolean).length;

function ranges(text) {
  const found = [];
  // A sentence ends at ., ?, !, the Hindi danda (when followed by space) or a new line.
  const pattern = /[^\n]+?(?:[.?!।]+(?=\s|$)|(?=\n)|$)/g;
  for (const match of text.matchAll(pattern)) {
    let start = match.index;
    let piece = match[0];
    while (countWords(piece) > MAX_WORDS) {
      const joiner = [...piece.matchAll(new RegExp(JOINERS, 'gi'))].find(
        (m) => countWords(piece.slice(0, m.index)) >= MIN_WORDS && countWords(piece.slice(m.index)) >= MIN_WORDS,
      );
      if (!joiner) break;
      found.push([start, start + joiner.index]);
      start += joiner.index + 1;
      piece = piece.slice(joiner.index + 1);
    }
    found.push([start, start + piece.length]);
  }
  return found.filter(([start, end]) => /[\p{L}\p{N}]/u.test(text.slice(start, end)));
}

/** Returns [{ text, start, end }], where text === source.slice(start, end). */
export function splitIntoCards(source) {
  const merged = [];
  for (const [start, end] of ranges(source)) {
    const previous = merged.at(-1);
    // Very short fragments ("Haan.", "Bas.") stay with their neighbour.
    if (previous && (countWords(source.slice(start, end)) < MIN_WORDS || countWords(source.slice(...previous)) < MIN_WORDS)) {
      previous[1] = end;
    } else {
      merged.push([start, end]);
    }
  }
  return merged.map(([start, end]) => {
    const raw = source.slice(start, end);
    const from = start + (raw.length - raw.trimStart().length);
    const text = raw.trim();
    return { text, start: from, end: from + text.length };
  });
}
