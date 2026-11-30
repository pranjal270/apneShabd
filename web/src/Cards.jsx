import { useCallback, useState } from 'react';
import VoiceCommand from './VoiceCommand.jsx';
import VoiceStep from './VoiceStep.jsx';
import { postJson } from './api.js';
import { applyCardCommand, parseCardCommand, parseYesNo } from './commands.js';

const REFUSAL =
  'Answer main nahi likhta. Aap hi batayein: is sawaal mein sabse zaroori baat aapko kya lagti hai, aur kyun?';

export const newCards = (pieces) => pieces.map((piece) => ({ id: crypto.randomUUID(), text: piece.text }));

/** board: { cards, history, asked, gap, result } */
export default function Cards({ question, board, setBoard, onEnglish, speechAvailable }) {
  const { cards, history, asked, gap, result } = board;
  const [pendingRemove, setPendingRemove] = useState(null); // card number
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // { message, retry }
  const [addition, setAddition] = useState(null);

  const check = useCallback(
    async (current, askedSoFar) => {
      setBusy(true);
      setError(null);
      try {
        const reply = await postJson('/api/check', {
          ...(question.id ? { questionId: question.id } : { ownQuestion: question.text }),
          cards: current.map((card) => card.text),
          asked: askedSoFar,
        });
        setBoard((b) => ({
          ...b,
          gap: reply.next,
          result: { teacher: reply.teacher },
          // A question counts as asked once it has been shown.
          asked: reply.next ? { ...b.asked, [reply.next.key]: (b.asked[reply.next.key] ?? 0) + 1 } : b.asked,
        }));
      } catch (failure) {
        setError({ message: failure.message, retry: () => check(current, askedSoFar) });
      } finally {
        setBusy(false);
      }
    },
    [question, setBoard],
  );

  // Any edit makes the last check out of date.
  const edit = (change) => {
    setAddition(null);
    setBoard((b) => ({ ...b, ...change(b), gap: null, result: null }));
  };

  function run(command) {
    setRefused(command.type === 'refuse');
    if (command.type === 'check' && !busy && cards.length) check(cards, asked);
    if (command.type === 'english' && !busy && cards.length) onEnglish();
    if (command.type === 'remove') setPendingRemove(command.card);
    if (command.type === 'move') edit((b) => ({ cards: applyCardCommand(b.cards, command), history: [...b.history, b.cards] }));
    if (command.type === 'undo' && history.length) edit((b) => ({ cards: b.history.at(-1), history: b.history.slice(0, -1) }));
  }

  function onCommand(text) {
    const command = parseCardCommand(text, cards.length);
    if (!command || (command.type === 'undo' && !history.length)) return false;
    run(command);
    return true;
  }

  function removeConfirmed() {
    const command = { type: 'remove', card: pendingRemove };
    edit((b) => ({ cards: applyCardCommand(b.cards, command), history: [...b.history, b.cards] }));
    setPendingRemove(null);
  }

  function onRemoveAnswer(text) {
    const yes = parseYesNo(text);
    if (yes === null) return false;
    if (yes) removeConfirmed();
    else setPendingRemove(null);
    return true;
  }

  const addSaid = useCallback(
    async (value) => {
      setBusy(true);
      setError(null);
      try {
        const { cards: pieces } = await postJson('/api/cards', { text: value.text });
        const next = [...cards, ...newCards(pieces)];
        setAddition(null);
        setBoard((b) => ({ ...b, cards: next, history: [...b.history, b.cards], gap: null, result: null }));
        await check(next, asked);
      } catch (failure) {
        setError({ message: failure.message, retry: () => addSaid(value) });
        setBusy(false);
      }
    },
    [cards, asked, check, setBoard],
  );

  return (
    <>
      <section className="card">
        <h2>3. Aapke idea cards</h2>
        <p className="hint">Sirf aapke shabd. Kuch joda, badla ya translate nahi gaya.</p>
        <ol className="ideas">
          {cards.map((card, i) => (
            <li key={card.id} className={pendingRemove === i + 1 ? 'doomed' : ''}>{card.text}</li>
          ))}
        </ol>
        {!cards.length && <p>Koi card nahi bacha. “Undo” boliye.</p>}

        {pendingRemove ? (
          <VoiceCommand
            key="confirm-remove"
            label="Haan ya nahi boliye"
            hint={`Card ${pendingRemove} hata dein? “Haan” ya “nahi” boliye.`}
            speechAvailable={speechAvailable}
            onCommand={onRemoveAnswer}
          >
            <button type="button" className="primary" onClick={removeConfirmed}>Haan, hatayein</button>
            <button type="button" onClick={() => setPendingRemove(null)}>Nahi</button>
          </VoiceCommand>
        ) : (
          <VoiceCommand
            key="edit"
            label="Command boliye"
            hint="“Card 2 ko pehle rakho” · “Card 3 hatao” · “Undo” · “Aage” (guiding sawaal) · “English” (answer banayein)"
            speechAvailable={speechAvailable}
            onCommand={onCommand}
          >
            {cards.map((card, i) => (
              <span className="tapgroup" key={card.id}>
                Card {i + 1}:
                <button type="button" aria-label={`Card ${i + 1} upar`} disabled={i === 0} onClick={() => run({ type: 'move', from: i + 1, to: i })}>↑</button>
                <button type="button" aria-label={`Card ${i + 1} neeche`} disabled={i === cards.length - 1} onClick={() => run({ type: 'move', from: i + 1, to: i + 2 })}>↓</button>
                <button type="button" onClick={() => setPendingRemove(i + 1)}>Hatao</button>
              </span>
            ))}
            <button type="button" disabled={!history.length} onClick={() => run({ type: 'undo' })}>Undo</button>
            <button type="button" disabled={busy || !cards.length} onClick={() => run({ type: 'check' })}>Aage</button>
          </VoiceCommand>
        )}
        {refused && <p className="gap" role="status">{REFUSAL}</p>}
        <button type="button" className="primary next" disabled={busy || !cards.length} onClick={onEnglish}>
          English answer banayein →
        </button>
      </section>

      <div aria-live="polite">
        {busy && <p className="label">Soch rahe hain…</p>}
        {error && (
          <div className="error">
            <p>{error.message}</p>
            <button type="button" onClick={error.retry} disabled={busy}>Retry</button>
          </div>
        )}
        {result && !question.id && <p className="notice">Content check nahi hua. Teacher se confirm karein.</p>}
        {result && question.id && !question.verified && (
          <p className="notice">Unverified: is sawaal ke points teacher ne check nahi kiye hain.</p>
        )}
        {result?.teacher && <p className="notice">Ek baat par do baar poochh liya hai. Teacher se discuss karein.</p>}
        {result && !gap && !result.teacher && <p className="notice">Abhi koi aur sawaal nahi hai.</p>}
      </div>

      {gap && !busy && (
        <VoiceStep
          key={`${gap.key}-${asked[gap.key]}`}
          id="gap"
          title="Soch kar batayein"
          prompt={gap.question}
          kind="explanation"
          maxSec={90}
          speechAvailable={speechAvailable}
          value={addition}
          onChange={setAddition}
          onConfirm={addSaid}
        />
      )}
    </>
  );
}
