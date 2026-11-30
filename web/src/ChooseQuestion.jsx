import { useCallback, useEffect, useState } from 'react';
import VoiceCommand from './VoiceCommand.jsx';
import VoiceStep from './VoiceStep.jsx';
import { parseChoice, parseNumber } from './commands.js';
import { useT } from './i18n.jsx';
import { Failure, Icon } from './ui.jsx';

const SUBJECTS = ['Science', 'Social Science'];
const SUBJECT_ICONS = { Science: 'flask', 'Social Science': 'globe' };
// Entries with this board are general practice questions, shown to every board.
const GENERAL_BOARD = 'Sample Board';

export default function ChooseQuestion({ profile, speechAvailable, onChosen, onTalk }) {
  const { t } = useT();
  const [questions, setQuestions] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pick, setPick] = useState({}); // { subject, ownQuestion }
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

  // Questions for her own board come first, then general practice questions.
  const matches = (questions ?? [])
    .filter((q) => q.class === profile.classNumber && q.subject === pick.subject)
    .filter((q) => q.board === profile.board || q.board === GENERAL_BOARD)
    .sort((a, b) => Number(a.board === GENERAL_BOARD) - Number(b.board === GENERAL_BOARD));

  const sourceOf = (q) => (q.board === GENERAL_BOARD ? t('practice') : q.board);

  const choose = (q) =>
    onChosen({
      id: q.id,
      subject: q.subject,
      text: q.question,
      label: `${sourceOf(q)} · Class ${q.class} · ${q.subject} · ${q.chapter}`,
    });

  const onSubject = useCallback((text) => {
    const choice = parseChoice(text);
    if (choice?.talk) {
      onTalk();
      return true;
    }
    if (!choice?.subject && !choice?.ownQuestion) return false;
    setPick(choice.ownQuestion ? { ownQuestion: true } : { subject: choice.subject });
    return true;
  }, [onTalk]);

  function onNumber(text) {
    if (onSubject(text)) return true;
    const number = parseNumber(text);
    if (!number || !matches[number - 1]) return false;
    choose(matches[number - 1]);
    return true;
  }

  const confirmOwn = useCallback((value) => onChosen({ id: null, text: value.text }), [onChosen]);

  if (pick.ownQuestion) {
    return (
      <>
        <button type="button" className="link" onClick={() => setPick({})}><Icon name="back" />{t('back')}</button>
        <VoiceStep
          id="own"
          title={t('ownTitle')}
          prompt={t('ownPrompt')}
          kind="question"
          maxSec={30}
          speechAvailable={speechAvailable}
          value={own}
          onChange={setOwn}
          onConfirm={confirmOwn}
        />
      </>
    );
  }

  return (
    <section className="panel">
      <h2>{t(pick.subject ? 'pickTitle' : 'pickSubject')}</h2>
      {loadFailed && <Failure code="question_bank" onRetry={load} />}

      <div className={`subjects ${pick.subject ? 'picked' : ''}`}>
        {SUBJECTS.map((subject) => (
          <button type="button" key={subject} aria-pressed={pick.subject === subject} onClick={() => setPick({ subject })}>
            <Icon name={SUBJECT_ICONS[subject]} />
            {t(subject)}
          </button>
        ))}
        <button type="button" onClick={() => setPick({ ownQuestion: true })}>
          <Icon name="question" />
          {t('ownQuestion')}
          <small>{t('ownQuestionNote')}</small>
        </button>
        <button type="button" onClick={onTalk}>
          <Icon name="mic" />
          {t('talkTitle')}
          <small>{t('talkNote')}</small>
        </button>
      </div>

      {!pick.subject ? (
        <VoiceCommand key="subject" label={t('saySubject')} hint={t('subjectHint')} speechAvailable={speechAvailable} onCommand={onSubject} />
      ) : (
        <>
          {questions && !matches.length && <p className="empty">{t('noQuestions')}</p>}
          <ol className="question-list">
            {matches.map((q, i) => (
              <li key={q.id}>
                <button type="button" onClick={() => choose(q)}>
                  <span className="number">{i + 1}</span>
                  <span>
                    <span className="question-text">{q.question}</span>
                    <small>
                      {sourceOf(q)} · {q.chapter}
                    </small>
                  </span>
                  <Icon name="arrow" />
                </button>
              </li>
            ))}
          </ol>
          <VoiceCommand key="number" label={t('sayNumber')} hint={t('numberHint')} speechAvailable={speechAvailable} onCommand={onNumber} />
        </>
      )}
    </section>
  );
}
