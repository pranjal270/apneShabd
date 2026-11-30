import { useCallback, useEffect, useState } from 'react';
import VoiceCommand from './VoiceCommand.jsx';
import VoiceStep from './VoiceStep.jsx';
import { parseChoice, parseNumber } from './commands.js';

const CLASSES = [8, 9, 10];
const SUBJECTS = ['Science', 'Social Science'];

export default function ChooseQuestion({ speechAvailable, onChosen }) {
  const [questions, setQuestions] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pick, setPick] = useState({}); // { classNumber, subject, ownQuestion }
  const [own, setOwn] = useState(null);

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const response = await fetch('/api/questions');
      if (!response.ok) throw new Error('questions');
      setQuestions((await response.json()).questions);
    } catch {
      setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const matches = (questions ?? []).filter((q) => q.class === pick.classNumber && q.subject === pick.subject);
  const ready = pick.classNumber && pick.subject;

  const choose = (q) =>
    onChosen({ id: q.id, text: q.question, verified: q.teacher_verified, label: `${q.board} · Class ${q.class} · ${q.subject} · ${q.chapter}` });

  const onFilter = useCallback((text) => {
    const choice = parseChoice(text);
    if (!choice) return false;
    setPick((current) => ({ ...current, ...choice }));
    return true;
  }, []);

  function onNumber(text) {
    const again = parseChoice(text);
    if (again?.ownQuestion || again?.subject || /\bclass\b/i.test(text)) return onFilter(text);
    const number = parseNumber(text);
    if (!number || !matches[number - 1]) return false;
    choose(matches[number - 1]);
    return true;
  }

  const confirmOwn = useCallback((value) => onChosen({ id: null, text: value.text, label: 'Aapka apna sawaal' }), [onChosen]);

  if (pick.ownQuestion) {
    return (
      <>
        <VoiceStep
          id="own"
          title="Apna sawaal boliye"
          prompt="Apna homework sawaal poora boliye."
          kind="question"
          maxSec={30}
          speechAvailable={speechAvailable}
          value={own}
          onChange={setOwn}
          onConfirm={confirmOwn}
        />
        <button type="button" onClick={() => setPick({})}>← Wapas</button>
      </>
    );
  }

  return (
    <section className="card">
      <h2>1. Sawaal chuniye</h2>
      {loadFailed && (
        <div className="error">
          <p>Sawaal load nahi ho paye.</p>
          <button type="button" onClick={load}>Retry</button>
        </div>
      )}
      <p className="prompt">
        Class: <strong>{pick.classNumber ?? '—'}</strong> · Subject: <strong>{pick.subject ?? '—'}</strong>
      </p>

      {!ready ? (
        <VoiceCommand
          key="filter"
          label="Class aur subject boliye"
          hint="Jaise: “Class 9, Science”. Apne homework ke liye: “Apna sawaal”."
          speechAvailable={speechAvailable}
          onCommand={onFilter}
        >
          {CLASSES.map((n) => (
            <button type="button" key={n} onClick={() => setPick((p) => ({ ...p, classNumber: n }))}>Class {n}</button>
          ))}
          {SUBJECTS.map((s) => (
            <button type="button" key={s} onClick={() => setPick((p) => ({ ...p, subject: s }))}>{s}</button>
          ))}
          <button type="button" onClick={() => setPick({ ownQuestion: true })}>Apna sawaal</button>
        </VoiceCommand>
      ) : (
        <>
          {matches.length ? (
            <ol className="questions">
              {matches.map((q) => (
                <li key={q.id}>
                  {q.question}
                  {!q.teacher_verified && <span className="badge">Unverified</span>}
                </li>
              ))}
            </ol>
          ) : (
            <p>Is class aur subject ka koi sawaal abhi nahi hai. Doosra chuniye ya “Apna sawaal” boliye.</p>
          )}
          <VoiceCommand
            key="number"
            label="Sawaal ka number boliye"
            hint="Jaise: “Number ek”. Badalne ke liye class aur subject dobara boliye."
            speechAvailable={speechAvailable}
            onCommand={onNumber}
          >
            {matches.map((q, i) => (
              <button type="button" key={q.id} onClick={() => choose(q)}>Sawaal {i + 1}</button>
            ))}
            <button type="button" onClick={() => setPick({})}>Class / subject badlein</button>
          </VoiceCommand>
        </>
      )}
    </section>
  );
}
