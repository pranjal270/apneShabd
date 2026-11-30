import { useState } from 'react';
import VoiceCommand from './VoiceCommand.jsx';
import VoiceStep from './VoiceStep.jsx';
import { useSpeaker } from './useSpeaker.js';
import { postJson } from './api.js';
import { parseEnglishCommand } from './commands.js';
import { useT } from './i18n.jsx';
import { Failure, Icon, OwnWords } from './ui.jsx';

/** english: { index, sentences: { cardId: { text, typed } }, view: 'write' | 'compare' } */
export default function English({ cards, english, setEnglish, onBack, speechAvailable }) {
  const { lang, t } = useT();
  const [pending, setPending] = useState(null);
  const [help, setHelp] = useState(null); // { key | text } | { code, retry }
  const [busy, setBusy] = useState(false);
  const [differs, setDiffers] = useState(null);
  const speaker = useSpeaker();

  const index = Math.min(english.index, cards.length - 1);
  const card = cards[index];
  const saved = english.sentences[card.id];
  const written = cards.filter((c) => english.sentences[c.id]);
  // Her sentences exactly as confirmed, in card order.
  const answer = written.map((c) => english.sentences[c.id].text).join(' ');

  function go(change) {
    speaker.stop();
    setPending(null);
    setHelp(null);
    setDiffers(null);
    setEnglish((e) => ({ ...e, ...change }));
  }

  function save(value) {
    setEnglish((e) => ({
      ...e,
      sentences: { ...e.sentences, [card.id]: value },
      index: Math.min(index + 1, cards.length - 1),
      view: index === cards.length - 1 ? 'compare' : 'write',
    }));
    setPending(null);
    setHelp(null);
  }

  async function ask(request) {
    setBusy(true);
    setHelp(null);
    try {
      setHelp(await request());
    } catch (failure) {
      setHelp({ code: failure.code, retry: () => ask(request) });
    } finally {
      setBusy(false);
    }
  }

  const wordHelp = (phrase) =>
    ask(async () => ({ word: (await postJson('/api/word', { phrase })).word, phrase }));

  function grammarHelp() {
    const sentence = (pending ?? saved)?.text;
    if (!sentence) {
      setHelp({ key: 'speakFirst' });
      return;
    }
    ask(async () => {
      const reply = await postJson('/api/grammar', { sentence, lang });
      return { text: reply.near ? t('nearHint', { near: reply.near, hint: reply.hint }) : reply.hint };
    });
  }

  function compare() {
    ask(async () => {
      const reply = await postJson('/api/compare', {
        pairs: written.map((c) => ({ card: c.text, sentence: english.sentences[c.id].text })),
      });
      setDiffers(reply.differs.map((n) => written[n - 1].id));
      return { key: reply.differs.length ? 'compareDiffers' : 'compareSame' };
    });
  }

  function run(command) {
    if (command.type === 'refuse') setHelp({ key: 'refusalEnglish' });
    if (command.type === 'word') wordHelp(command.phrase);
    if (command.type === 'grammar') grammarHelp();
    if (command.type === 'cards') onBack();
    if (command.type === 'next') go({ index: Math.min(index + 1, cards.length - 1), view: 'write' });
    if (command.type === 'previous') go({ index: Math.max(index - 1, 0), view: 'write' });
    if (command.type === 'speak' && answer) speaker.speak(answer);
    if (command.type === 'compare') {
      if (english.view !== 'compare') go({ view: 'compare' });
      else if (answer) compare();
    }
  }

  function onCommand(text) {
    const command = parseEnglishCommand(text);
    if (!command || (command.type === 'speak' && !answer)) return false;
    run(command);
    return true;
  }

  const helpArea = (
    <div aria-live="polite">
      {busy && <p className="working">{t('thinking')}</p>}
      {help?.word && <p className="hint-box word">“{help.phrase}” <Icon name="arrow" /> <strong>{help.word}</strong></p>}
      {(help?.key || help?.text) && <p className="hint-box">{help.key ? t(help.key) : help.text}</p>}
      {help?.code && <Failure code={help.code} onRetry={help.retry} />}
    </div>
  );

  if (english.view === 'compare') {
    return (
      <>
        <section className="panel answer">
          <h2>{t('answerTitle')}</h2>
          {answer ? <OwnWords>{answer}</OwnWords> : <p className="empty">{t('noAnswer')}</p>}
          {cards.length > 0 && written.length === cards.length && (
            <>
              <p className="stamp"><Icon name="star" />{t('allDone')}</p>
              <div className="confetti" aria-hidden="true">
                {Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--i': i, '--d': (i * 7) % 11 }} />)}
              </div>
            </>
          )}
          <div className="actions">
            {speaker.phase === 'idle' ? (
              <button type="button" className="primary" disabled={!answer || !speechAvailable} onClick={() => speaker.speak(answer)}>
                <Icon name="sound" />{t('listen')}
              </button>
            ) : (
              <button type="button" className="primary" onClick={speaker.stop}>
                <Icon name="stop" />{speaker.phase === 'loading' ? t('preparing') : t('stop')}
              </button>
            )}
            <button type="button" disabled={!answer || busy || !speechAvailable} onClick={compare}>{t('compare')}</button>
          </div>
          {speaker.error && <Failure code={speaker.error} />}
          {helpArea}
        </section>

        <section className="panel">
          <ol className="pairs">
            {cards.map((c, i) => (
              <li key={c.id} className={differs?.includes(c.id) ? 'marked' : ''}>
                <span className="number">{i + 1}</span>
                <OwnWords label={t('youExplained')}>{c.text}</OwnWords>
                <OwnWords label={t('yourEnglish')}>{english.sentences[c.id]?.text ?? <em>{t('notYet')}</em>}</OwnWords>
              </li>
            ))}
          </ol>
          <VoiceCommand key="compare" label={t('command')} hint={t('compareHint')} speechAvailable={speechAvailable} onCommand={onCommand} />
          <div className="actions">
            <button type="button" onClick={() => go({ view: 'write', index: 0 })}>{t('editSentences')}</button>
            <button type="button" className="quiet" onClick={onBack}><Icon name="back" />{t('backToCards')}</button>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>{t('englishTitle')}</h2>
            <p className="note">{t('ideaOf', { n: index + 1, total: cards.length })}</p>
          </div>
          <button type="button" className="quiet" onClick={onBack}><Icon name="back" />{t('backToCards')}</button>
        </div>
        <div className="progress" aria-hidden="true">
          {cards.map((c, i) => (
            <span key={c.id} className={`${english.sentences[c.id] ? 'filled' : ''} ${i === index ? 'here' : ''}`} />
          ))}
        </div>
        <OwnWords label={t('youExplained')}>{card.text}</OwnWords>
        {saved && <OwnWords label={t('saved')}>{saved.text}</OwnWords>}
      </section>

      <VoiceStep
        key={card.id}
        id="sentence"
        title={t('sentenceTitle')}
        prompt={t('sentencePrompt')}
        kind="sentence"
        maxSec={30}
        speechAvailable={speechAvailable}
        value={pending}
        onChange={setPending}
        onConfirm={save}
      />

      <div className="actions spread idea-nav">
        <button type="button" disabled={index === 0} onClick={() => run({ type: 'previous' })}><Icon name="back" />{t('previous')}</button>
        {index < cards.length - 1 ? (
          <button type="button" onClick={() => run({ type: 'next' })}>{t('next')}<Icon name="arrow" /></button>
        ) : (
          <button type="button" onClick={() => run({ type: 'compare' })}>{t('compareNav')}<Icon name="arrow" /></button>
        )}
      </div>

      <section className="panel help">
        <h2>{t('help')}</h2>
        {helpArea}
        <VoiceCommand key="write" label={t('sayHelp')} hint={t('englishHint')} speechAvailable={speechAvailable} onCommand={onCommand} alwaysTap>
          <button type="button" onClick={grammarHelp}>{t('grammar')}</button>
          {/* Typing a word is a fallback, offered only when voice cannot work. */}
          {!speechAvailable && <WordForm onAsk={wordHelp} />}
        </VoiceCommand>
      </section>
    </>
  );
}

function WordForm({ onAsk }) {
  const { t } = useT();
  const [word, setWord] = useState('');
  return (
    <form
      className="word-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (word.trim()) onAsk(word.trim());
      }}
    >
      <input aria-label={t('wordPlaceholder')} placeholder={t('wordPlaceholder')} maxLength={60} value={word} onChange={(e) => setWord(e.target.value)} />
      <button type="submit">{t('wordButton')}</button>
    </form>
  );
}
