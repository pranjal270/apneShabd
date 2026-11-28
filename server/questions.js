import { readFile } from 'node:fs/promises';

const SUBJECTS = new Set(['Science', 'Social Science']);
const CLASSES = new Set([8, 9, 10]);

function problemWith(q) {
  for (const field of ['id', 'board', 'chapter', 'question', 'source']) {
    if (typeof q?.[field] !== 'string' || !q[field].trim()) return `missing "${field}"`;
  }
  if (!CLASSES.has(q.class)) return '"class" must be 8, 9 or 10';
  if (!SUBJECTS.has(q.subject)) return '"subject" must be "Science" or "Social Science"';
  if (!Array.isArray(q.key_points) || !q.key_points.length || q.key_points.some((p) => typeof p !== 'string' || !p.trim())) {
    return '"key_points" must be a non-empty list of text';
  }
  if (typeof q.teacher_verified !== 'boolean') return '"teacher_verified" must be true or false';
  return null;
}

/** Reads the bank on every call, so edits apply without a code change or restart. */
export async function loadQuestions(path) {
  const entries = JSON.parse(await readFile(path, 'utf8'));
  if (!Array.isArray(entries)) throw new Error('Question bank must be a JSON list');
  const seen = new Set();
  return entries.filter((entry, index) => {
    const problem = problemWith(entry) ?? (seen.has(entry.id) ? 'duplicate "id"' : null);
    if (problem) {
      console.warn(`Question bank entry ${index + 1} skipped: ${problem}`);
      return false;
    }
    seen.add(entry.id);
    return true;
  });
}

/** Key points and sources stay on the server: they would give away the answer. */
export function publicQuestion(q) {
  return {
    id: q.id,
    board: q.board,
    class: q.class,
    subject: q.subject,
    chapter: q.chapter,
    question: q.question,
    teacher_verified: q.teacher_verified,
  };
}
