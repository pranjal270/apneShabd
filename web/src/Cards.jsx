import { useCallback, useState } from 'react';
import VoiceCommand from './VoiceCommand.jsx';
import VoiceStep from './VoiceStep.jsx';
import { postJson } from './api.js';
import { applyCardCommand, parseCardCommand, parseYesNo } from './commands.js';
import { useT } from './i18n.jsx';
import { Failure, Icon, useReveal } from './ui.jsx';

// A note keeps its colour when it moves.
const toneOf = (id) => parseInt(id.slice(0, 2), 16) % 4;

export const newCards = (pieces) => pieces.map((piece) => ({ id: crypto.randomUUID(), text: piece.text }));

/** board: { cards, history, asked, gap, result } */
export default function Cards({ question, board, setBoard, onEnglish, speechAvailable }) {
  const { lang, t } = useT();
  const { cards, history, asked, gap, result } = board;
  const [pendingRemove, setPendingRemove] = useState(null); // card number
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // { code, retry }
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
          lang,
        });
        setBoard((b) => ({
          ...b,
          gap: reply.next,
          result: { teacher: reply.teacher },
          // A question counts as asked once it has been shown.
          asked: reply.next ? { ...b.asked, [reply.next.key]: (b.asked[reply.next.key] ?? 0) + 1 } : b.asked,
        }));
      } catch (failure) {
        setError({ code: failure.code, retry: () => check(current, askedSoFar) });
      } finally {
        setBusy(false);
      }
    },
    [question, setBoard, lang],
  );

  // Any edit makes the last check out of date.
  const edit = (change) => {
    setAddition(null);
    setBoard((b) => ({ ...b, ...change(b), gap: null, result: null }));
  };
  const apply = (command) => edit((b) => ({ cards: applyCardCommand(b.cards, command), history: [...b.history, b.cards] }));

  function run(command) {
    setRefused(command.type === 'refuse');
    if (command.type === 'check' && !busy && cards.length) check(cards, asked);
    if (command.type === 'english' && !busy && cards.length) onEnglish();
    if (command.type === 'remove') setPendingRemove(command.card);
    if (command.type === 'move') apply(command);
    if (command.type === 'undo' && history.length) edit((b) => ({ cards: b.history.at(-1), history: b.history.slice(0, -1) }));
  }

  function onCommand(text) {
    const command = parseCardCommand(text, cards.length);
    if (!command || (command.type === 'undo' && !history.length)) return false;
    run(command);
    return true;
  }

  // Only commands that would work right now, using card numbers that exist.
  const examples = [
    cards.length > 1 && ['Move', cards.length],
    cards.length > 0 && ['Remove', cards.length],
    history.length > 0 && ['Undo'],
    cards.length > 0 && ['Ask'],
    cards.length > 0 && ['English'],
  ].filter(Boolean);
  const commandHelp = (
    <>
      <p>{t('youCanSay')}</p>
      <ul className="say-list">
        {examples.map(([name, n]) => (
          <li key={name}>
            <q>{t(`say${name}`, { n })}</q> {t(`do${name}`)}
          </li>
        ))}
      </ul>
    </>
  );

  const removeRef = useReveal(pendingRemove);
  const statusRef = useReveal(refused || (result && !gap));

  const notices = (
    <>
      {result && <p className="note">{t('aiNote')}</p>}
      {result?.teacher && <p className="notice">{t('movedOn')}</p>}
    </>
  );

  function removeConfirmed() {
    apply({ type: 'remove', card: pendingRemove });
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
        setError({ code: failure.code, retry: () => addSaid(value) });
        setBusy(false);
      }
    },
    [cards, asked, check, setBoard],
  );

  if (gap && !busy) {
    return (
      <>
        <button type="button" className="quiet back" onClick={() => setBoard((b) => ({ ...b, gap: null, result: null }))}>
          <Icon name="back" />{t('backToCards')}
        </button>
        <VoiceStep
          key={`${gap.key}-${asked[gap.key]}`}
          id="gap"
          title={t('thinkTitle')}
          prompt={gap.question}
          kind="explanation"
          maxSec={90}
          speechAvailable={speechAvailable}
          value={addition}
          onChange={setAddition}
          onConfirm={addSaid}
        />
        {error && <Failure code={error.code} onRetry={error.retry} />}
        {notices}
      </>
    );
  }

  return (
    <>
      <section className="panel ideas-panel">
        <div className="panel-head">
          <div>
            <h2>{t('ideasTitle')}</h2>
            <p className="note">{t('ideasNote')}</p>
          </div>
          <button type="button" className="quiet" disabled={!history.length} onClick={() => run({ type: 'undo' })}>
            <Icon name="undo" />{t('undo')}
          </button>
        </div>

        <ol className="ideas">
          {cards.map((card, i) => (
            <li key={card.id} className={`tone-${toneOf(card.id)} ${pendingRemove === i + 1 ? 'marked' : ''}`}>
              <span className="number" aria-label={t('ideaN', { n: i + 1 })}>{i + 1}</span>
              <p>{card.text}</p>
              <span className="tools">
                <button type="button" aria-label={t('moveUp', { n: i + 1 })} disabled={i === 0} onClick={() => run({ type: 'move', from: i + 1, to: i })}><Icon name="up" /></button>
                <button type="button" aria-label={t('moveDown', { n: i + 1 })} disabled={i === cards.length - 1} onClick={() => run({ type: 'move', from: i + 1, to: i + 2 })}><Icon name="down" /></button>
                <button type="button" aria-label={`${t('remove')} ${i + 1}`} onClick={() => setPendingRemove(i + 1)}><Icon name="trash" /></button>
              </span>
            </li>
          ))}
        </ol>
        {!cards.length && <p className="empty">{t('noIdeas')}</p>}

        {pendingRemove ? (
          <div className="hint-box reveal" ref={removeRef}>
            <p>{t('removeAsk', { n: pendingRemove })}</p>
            <VoiceCommand key="confirm-remove" label={t('sayYesNo')} speechAvailable={speechAvailable} onCommand={onRemoveAnswer} alwaysTap>
              <button type="button" className="primary" onClick={removeConfirmed}>{t('yesRemove')}</button>
              <button type="button" onClick={() => setPendingRemove(null)}>{t('no')}</button>
            </VoiceCommand>
          </div>
        ) : (
          <VoiceCommand key="edit" label={t('command')} hint={commandHelp} speechAvailable={speechAvailable} onCommand={onCommand} />
        )}
        <div className="reveal" ref={statusRef} aria-live="polite">
          {refused && <p className="hint-box" role="status">{t('refusalCards')}</p>}
          {error && <Failure code={error.code} onRetry={busy ? null : error.retry} />}
          {notices}
          {result && !gap && !result.teacher && <p className="notice">{t('noMore')}</p>}
        </div>

        <div className="actions end dock">
          <button type="button" disabled={busy || !cards.length} onClick={() => run({ type: 'check' })}>
            {busy ? <span className="working" role="status">{t('thinking')}</span> : t('askMe')}
          </button>
          <button type="button" className="primary" disabled={busy || !cards.length} onClick={onEnglish}>
            {t('toEnglish')}<Icon name="arrow" />
          </button>
        </div>
      </section>
    </>
  );
}
