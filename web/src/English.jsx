import { useState } from 'react';
import VoiceCommand from './VoiceCommand.jsx';
import VoiceStep from './VoiceStep.jsx';
import { useSpeaker } from './useSpeaker.js';
import { postJson } from './api.js';
import { parseEnglishCommand } from './commands.js';

const REFUSAL =
  'English answer aapko hi banana hai. Is card mein sabse pehle kis cheez ki baat hai, aur woh kya karti hai?';

/** english: { index, sentences: { cardId: { text, typed } }, view: 'write' | 'compare' } */
export default function English({ cards, english, setEnglish, onBack, speechAvailable }) {
  const [pending, setPending] = useState(null);
  const [help, setHelp] = useState(null); // { text } | { error, retry }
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
      setHelp({ text: await request() });
    } catch (failure) {
      setHelp({ error: failure.message, retry: () => ask(request) });
    } finally {
      setBusy(false);
    }
  }

  const wordHelp = (phrase) =>
    ask(async () => `“${phrase}” → ${(await postJson('/api/word', { phrase })).word}`);

  function grammarHelp() {
    const sentence = (pending ?? saved)?.text;
    if (!sentence) {
      setHelp({ text: 'Pehle apna English sentence boliye, phir hint maangiye.' });
      return;
    }
    ask(async () => {
      const reply = await postJson('/api/grammar', { sentence });
      return reply.near ? `“${reply.near}” ke paas dekhiye. ${reply.hint}` : reply.hint;
    });
  }

  function compare() {
    ask(async () => {
      const done = cards.filter((c) => english.sentences[c.id]);
      const reply = await postJson('/api/compare', {
        pairs: done.map((c) => ({ card: c.text, sentence: english.sentences[c.id].text })),
      });
      setDiffers(reply.differs.map((n) => done[n - 1].id));
      return reply.differs.length
        ? 'Nishaan wale cards ka matlab alag lag raha hai. Khud padh kar dekhiye. (AI ka andaza, galat ho sakta hai.)'
        : 'AI ko matlab mein koi saaf farak nahi dikha. Yeh andaza hai, teacher se confirm karein.';
    });
  }

  function run(command) {
    if (command.type === 'refuse') setHelp({ text: REFUSAL });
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
      {busy && <p className="label">Soch rahe hain…</p>}
      {help?.text && <p className="gap">{help.text}</p>}
      {help?.error && (
        <div className="error">
          <p>{help.error}</p>
          <button type="button" onClick={help.retry}>Retry</button>
        </div>
      )}
    </div>
  );

  if (english.view === 'compare') {
    return (
      <section className="card">
        <h2>5. Milaiye aur suniye</h2>
        <ol className="ideas">
          {cards.map((c) => (
            <li key={c.id} className={differs?.includes(c.id) ? 'doomed' : ''}>
              <p className="label">Aapne Hinglish mein kaha</p>
              <p>{c.text}</p>
              <p className="label">Aapka English</p>
              <p>{english.sentences[c.id]?.text ?? <em>Abhi nahi bola</em>}</p>
            </li>
          ))}
        </ol>
        <h3>Aapka answer</h3>
        <blockquote>{answer || 'Abhi koi English sentence nahi hai.'}</blockquote>
        <div className="row">
          {speaker.phase === 'idle' ? (
            <button type="button" className="primary" disabled={!answer || !speechAvailable} onClick={() => speaker.speak(answer)}>
              🔊 Sunaiye
            </button>
          ) : (
            <button type="button" onClick={speaker.stop}>{speaker.phase === 'loading' ? 'Awaaz ban rahi hai… Rokiye' : '■ Rokiye'}</button>
          )}
          <button type="button" disabled={!answer || busy || !speechAvailable} onClick={compare}>Matlab compare karein</button>
        </div>
        {speaker.error && <p className="error">{speaker.error}</p>}
        {helpArea}
        <VoiceCommand
          key="compare"
          label="Command boliye"
          hint="“Sunao” · “Compare” · “Pichla” · “Cards”"
          speechAvailable={speechAvailable}
          onCommand={onCommand}
        >
          <button type="button" onClick={() => go({ view: 'write', index: 0 })}>Sentences badlein</button>
          <button type="button" onClick={onBack}>Cards par wapas</button>
        </VoiceCommand>
      </section>
    );
  }

  return (
    <>
      <section className="card">
        <h2>4. English mein boliye: card {index + 1} / {cards.length}</h2>
        <blockquote>{card.text}</blockquote>
        {saved && (
          <>
            <p className="label">Save kiya hua sentence (jaisa suna gaya)</p>
            <blockquote>{saved.text}</blockquote>
          </>
        )}
        {helpArea}
        <VoiceCommand
          key="write"
          label="Madad ya command boliye"
          hint="“Paani ko English mein kya kehte hain” · “Grammar hint” · “Agla” · “Pichla” · “Compare” · “Cards”"
          speechAvailable={speechAvailable}
          onCommand={onCommand}
        >
          <button type="button" disabled={index === 0} onClick={() => run({ type: 'previous' })}>Pichla</button>
          <button type="button" disabled={index === cards.length - 1} onClick={() => run({ type: 'next' })}>Agla</button>
          <button type="button" onClick={grammarHelp}>Grammar hint</button>
          <button type="button" onClick={() => run({ type: 'compare' })}>Compare</button>
          <button type="button" onClick={onBack}>Cards par wapas</button>
          <WordForm onAsk={wordHelp} />
        </VoiceCommand>
      </section>
      <VoiceStep
        key={card.id}
        id="sentence"
        title="Is card ke liye ek English sentence"
        prompt="Say it in English. App aapki grammar correct nahi karta."
        kind="sentence"
        maxSec={30}
        speechAvailable={speechAvailable}
        value={pending}
        onChange={setPending}
        onConfirm={save}
      />
    </>
  );
}

function WordForm({ onAsk }) {
  const [word, setWord] = useState('');
  return (
    <form
      className="row"
      onSubmit={(event) => {
        event.preventDefault();
        if (word.trim()) onAsk(word.trim());
      }}
    >
      <input aria-label="Hinglish word" placeholder="Hinglish word" maxLength={60} value={word} onChange={(e) => setWord(e.target.value)} />
      <button type="submit">Word poochhein</button>
    </form>
  );
}
