// Speaking practice: a topic, up to two minutes of talking, then feedback from the AI coach.
import { useCallback, useState } from 'react';
import VoiceCommand from './VoiceCommand.jsx';
import VoiceStep from './VoiceStep.jsx';
import { postJson } from './api.js';
import { parseTalkCommand } from './commands.js';
import { useT } from './i18n.jsx';
import { TOPICS } from './topics.js';
import { Failure, Icon, OwnWords } from './ui.jsx';

export const newTalk = (previous) => {
  // A different topic from the last one.
  const topic = previous
    ? (previous.topic + 1 + Math.floor(Math.random() * (TOPICS.length - 1))) % TOPICS.length
    : Math.floor(Math.random() * TOPICS.length);
  return { topic, seconds: previous?.seconds ?? 60, said: null, result: null };
};

/** talk: { topic, seconds, said, result } */
export default function Talk({ talk, setTalk, speechAvailable }) {
  const { lang, t } = useT();
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // { code, retry }
  const topic = TOPICS[talk.topic % TOPICS.length];

  const coach = useCallback(
    async (value) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      try {
        const result = await postJson('/api/coach', { topic: topic.en, text: value.text, lang });
        setPending(null);
        setTalk((current) => ({ ...current, said: value.text, result }));
      } catch (failure) {
        setError({ code: failure.code, retry: () => coach(value) });
      } finally {
        setBusy(false);
      }
    },
    [topic, lang, setTalk, busy],
  );

  function run(command) {
    setPending(null);
    setError(null);
    if (command.type === 'topic') setTalk((current) => newTalk(current));
    if (command.type === 'again') setTalk((current) => ({ ...current, said: null, result: null }));
    if (command.type === 'minutes') setTalk((current) => ({ ...current, seconds: command.minutes * 60 }));
  }

  function onCommand(text) {
    const command = parseTalkCommand(text);
    if (!command) return false;
    run(command);
    return true;
  }

  const { result } = talk;
  if (result) {
    const checks = [
      [result.onTopic, 'checkTopic'],
      [result.gaveReason, 'checkReason'],
      [result.gaveExample, 'checkExample'],
    ];
    return (
      <>
        <section className="panel">
          <h2>{t('coachTitle')}</h2>
          <p className="note">{topic.en}</p>
          <ul className="checks">
            {checks.map(([passed, label]) => (
              <li key={label} className={passed ? 'passed' : ''}>
                <Icon name={passed ? 'check' : 'arrow'} />
                {t(label)} <small>{t(passed ? 'checkDone' : 'checkTry')}</small>
              </li>
            ))}
          </ul>
          <p>{t('talkCount', { words: result.words, fillers: result.fillers })}</p>
          {result.quote && <OwnWords label={t('bestPart')}>{result.quote}</OwnWords>}
          <p className="hint-box">
            {result.grammar.near ? t('nearHint', { near: result.grammar.near, hint: result.grammar.hint }) : result.grammar.hint}
          </p>
          <p className="prompt"><strong>{t('thinkTitle')}:</strong> {result.question}</p>
          <VoiceCommand label={t('command')} hint={t('talkAfterHint')} speechAvailable={speechAvailable} onCommand={onCommand} alwaysTap>
            <button type="button" className="primary" onClick={() => run({ type: 'again' })}>{t('talkAgain')}</button>
            <button type="button" onClick={() => run({ type: 'topic' })}>{t('newTopic')}</button>
          </VoiceCommand>
          <p className="note">{t('aiNote')}</p>
        </section>
        <section className="panel">
          <OwnWords label={t('youSaid')}>{talk.said}</OwnWords>
        </section>
      </>
    );
  }

  return (
    <>
      <VoiceStep
        key={`${talk.topic}-${talk.seconds}`}
        id="talk"
        title={t('talkTitle')}
        prompt={t('talkPrompt', { n: talk.seconds / 60 })}
        kind="talk"
        maxSec={talk.seconds}
        speechAvailable={speechAvailable}
        value={pending}
        onChange={setPending}
        onConfirm={coach}
      >
        <p className="topic">{topic.en}</p>
        {lang === 'hi' && <p className="note">{topic.hi}</p>}
        <div className="talk-options">
          {[1, 2].map((n) => (
            <button type="button" key={n} aria-pressed={talk.seconds === n * 60} onClick={() => run({ type: 'minutes', minutes: n })}>
              {t('minutes', { n })}
            </button>
          ))}
          <button type="button" className="quiet" onClick={() => run({ type: 'topic' })}>{t('newTopic')}</button>
        </div>
      </VoiceStep>
      {busy && <p className="working" role="status">{t('thinking')}</p>}
      {error && <Failure code={error.code} onRetry={busy ? null : error.retry} />}
      {!pending && (
        <section className="panel">
          <VoiceCommand label={t('command')} hint={t('talkHint')} speechAvailable={speechAvailable} onCommand={onCommand} />
        </section>
      )}
    </>
  );
}
