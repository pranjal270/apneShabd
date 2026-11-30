// Turns a spoken command (romanised Hinglish or English) into an action.
// Plain rules, no language model. Anything unclear returns null so the app asks again.

const NUMBERS = {
  ek: 1, one: 1, pehla: 1, pehle: 1, pahla: 1, pahle: 1, pehli: 1, first: 1,
  do: 2, two: 2, doosra: 2, dusra: 2, doosre: 2, dusre: 2, doosri: 2, second: 2,
  teen: 3, three: 3, teesra: 3, tisra: 3, teesre: 3, tisre: 3, third: 3,
  chaar: 4, char: 4, four: 4, chautha: 4, chauthe: 4, fourth: 4,
  paanch: 5, panch: 5, five: 5, paanchva: 5, fifth: 5,
  chhe: 6, chah: 6, chhah: 6, che: 6, six: 6, sixth: 6,
  saat: 7, sat: 7, seven: 7, seventh: 7,
  aath: 8, ath: 8, eight: 8, aathvi: 8, aathvin: 8, eighth: 8,
  nau: 9, nine: 9, navi: 9, navin: 9, ninth: 9,
  das: 10, dus: 10, ten: 10, dasvi: 10, dasvin: 10, tenth: 10,
};

function words(text) {
  return String(text)
    .toLowerCase()
    .replace(/(\d+)(st|nd|rd|th)\b/g, '$1')
    .replace(/[^a-z0-9ऀ-ॿ]+/g, ' ')
    .trim()
    // "hata do", "kar do": here "do" means "please", not two.
    .replace(/\b(hata|hatao|kar|karo|rakh|nikal|mita|bata|de|le|badal) d[oe]\b/g, '$1')
    .split(' ')
    .filter(Boolean);
}

function numberAt(word) {
  if (/^\d+$/.test(word)) return Number(word);
  return Object.hasOwn(NUMBERS, word) ? NUMBERS[word] : null;
}

export function parseYesNo(text) {
  const list = words(text);
  if (!list.length || list.length > 6) return null;
  const no = list.some((w) => /^(nahi|nahin|nai|no|nope|not|wrong|again|dobara|phirse|galat|cancel|mat|नहीं|दोबारा)$/.test(w));
  const yes = list.some((w) => /^(haan|han|haa|ha|haanji|hanji|yes|yeah|yep|right|sahi|theek|thik|ok|okay|correct|हाँ|हां|सही)$/.test(w));
  if (no) return false; // "sahi nahi hai" is a no
  return yes ? true : null;
}

export function parseNumber(text) {
  const found = words(text).map(numberAt).filter((n) => n !== null);
  return found.length === 1 ? found[0] : null;
}

/** Returns { ownQuestion } or { classNumber, subject } with whichever parts were heard. */
export function parseChoice(text) {
  const joined = words(text).join(' ');
  if (/\b(speaking|speak|practice|practise|bolne|bolna)\b/.test(joined) && !/\bquestion|sawaal|sawal\b/.test(joined)) return { talk: true };
  if (/\b(apna|apni|mera|meri|my own|own|homework) ?(sawaal|sawal|saval|question|prashn)?\b/.test(joined) && !/\bclass\b/.test(joined)) {
    return { ownQuestion: true };
  }
  const result = {};
  let classNumber = words(text).map(numberAt).find((n) => n >= 8 && n <= 10);
  // Speech-to-text has written a spoken "aath" as "art" after "class".
  if (!classNumber && /\bclass (art|aat|aatth)\b/.test(joined)) classNumber = 8;
  if (classNumber) result.classNumber = classNumber;
  if (/\b(social|sst|samajik|history|civics|geography)\b/.test(joined)) result.subject = 'Social Science';
  else if (/\b(science|saince|vigyan|vigyaan)\b/.test(joined)) result.subject = 'Science';
  return Object.keys(result).length ? result : null;
}

/** True when she asks the app to produce the answer for her. */
export function asksForAnswer(text) {
  const joined = words(text).join(' ');
  return (
    /\b(answer|ans|jawab|jawaab|uttar)\b.*\b(likh|likho|likhdo|bata|batao|batado|banao|bana|de|dedo|write|tell|give)\b/.test(joined) ||
    /\b(write|tell|give|make)\b.*\b(answer|it for me)\b/.test(joined) ||
    /\b(tum|aap) (hi )?(likh|likho|likhiye|bata|batao|bataiye)\b/.test(joined) ||
    /\b(sentence|translate|translation)\b.*\b(bana|banao|likh|likho|bata|batao|kar|karo|do)\b/.test(joined) ||
    /\btranslate (it|this|that|my|the)\b|\b(write|make|give)\b.*\bsentence\b/.test(joined)
  );
}

/** Commands in speaking practice: { type: 'topic' | 'again' } | { type: 'minutes', minutes: 1 | 2 } */
export function parseTalkCommand(text) {
  const joined = words(text).join(' ');
  if (/\b(topic|next|agla|doosra|dusra|badlo|change)\b/.test(joined)) return { type: 'topic' };
  if (/\b(again|dobara|phirse|phir se|repeat)\b/.test(joined)) return { type: 'again' };
  if (/\bminutes?\b|\bminat\b/.test(joined)) {
    if (/\b(2|two|do)\b/.test(String(text).toLowerCase())) return { type: 'minutes', minutes: 2 };
    if (/\b(1|one|ek)\b/.test(joined)) return { type: 'minutes', minutes: 1 };
  }
  return null;
}

const WORD_FILLER = new Set(
  ('ko ka ki ke english angrezi mein me main kya kehte kahte bolte hain hai word batao bataiye meaning of for the what ' +
    'is in chahiye mujhe matlab kaise bolein bolen say how do').split(' '),
);

/**
 * Commands while writing English.
 * { type: 'refuse' | 'grammar' | 'next' | 'previous' | 'compare' | 'cards' | 'speak' } | { type: 'word', phrase }
 */
export function parseEnglishCommand(text) {
  if (asksForAnswer(text)) return { type: 'refuse' };
  const list = words(text);
  const joined = list.join(' ');
  if (/\b(english|angrezi) (mein|me|main)\b|\bword\b|\bkya (kehte|kahte|bolte)\b|\bmeaning\b/.test(joined)) {
    // Read the raw words: here "do" may be part of what she is asking about.
    const raw = String(text).toLowerCase().split(/[^a-z0-9ऀ-ॿ]+/).filter((w) => w && !WORD_FILLER.has(w));
    return raw.length >= 1 && raw.length <= 4 ? { type: 'word', phrase: raw.join(' ') } : null;
  }
  if (/\b(grammar|gramar|hint|galti|mistake)\b/.test(joined)) return { type: 'grammar' };
  if (/\b(sunao|sunaiye|sunna|listen|play|read|padho|padhiye)\b/.test(joined)) return { type: 'speak' };
  if (/\b(compare|milao|milaiye|poora answer|pura answer)\b/.test(joined)) return { type: 'compare' };
  if (/\b(cards?|ideas?)\b/.test(joined)) return { type: 'cards' };
  if (/\b(agla|next|aage)\b/.test(joined)) return { type: 'next' };
  if (/\b(pichla|pichhla|previous|peeche|piche|back)\b/.test(joined)) return { type: 'previous' };
  return null;
}

/**
 * Card commands. Card numbers are 1-based.
 * { type: 'check' | 'undo' | 'refuse' | 'english' } | { type: 'remove', card } | { type: 'move', from, to }
 */
export function parseCardCommand(text, count) {
  if (asksForAnswer(text)) return { type: 'refuse' };
  const list = words(text);
  const joined = list.join(' ');
  if (/\b(undo|andu|andoo|un do|an do|wapas|vapas|waapas)\b/.test(joined)) return { type: 'undo' };
  if (/\b(english|angrezi|inglish)\b/.test(joined)) return { type: 'english' };
  if (/\b(check|aage|next|ask( me)?|sawaal pooch\w*|sawal puch\w*|ho gaya)\b/.test(joined)) return { type: 'check' };

  // "pehle"/"pahle" mean "before/first" in a move, so they are not card numbers here.
  const numbers = list
    .map((w, i) => {
      if (/^(pehle|pahle)$/.test(w)) return null;
      // "do" is also a verb: count it as two only next to "card"/"number" or before "ko".
      if (w === 'do' && list.length > 1 && !/^(card|number)$/.test(list[i - 1] ?? '') && list[i + 1] !== 'ko') return null;
      return numberAt(w);
    })
    .filter((n) => n !== null);
  if (!numbers.length || numbers.some((n) => n < 1 || n > count)) return null;
  const [first, second] = numbers;

  if (/\b(hata|hatao|hataiye|hatana|delete|remove|nikal|nikalo|mita|mitao)\b/.test(joined)) {
    return numbers.length === 1 ? { type: 'remove', card: first } : null;
  }
  if (numbers.length > 2) return null;

  const before = /\b(pehle|pahle|before)\b/.test(joined);
  const after = /\b(baad|after)\b/.test(joined);
  const end = /\b(last|bottom|aakhir|akhir|ant|end|sabse neeche|sabse niche)\b/.test(joined);
  const top = /\b(sabse upar|sabse oopar|shuru|top|start)\b/.test(joined);
  const move = (to) => (to >= 1 && to <= count && to !== first ? { type: 'move', from: first, to } : null);

  if (numbers.length === 2) {
    if (first === second) return null;
    if (before) return move(first < second ? second - 1 : second);
    if (after) return move(first < second ? second : second + 1);
    return move(second); // "card 3 ko number 1 par"
  }
  if (end) return move(count);
  if (top || before) return move(1);
  if (after) return null;
  if (/\b(upar|oopar|up)\b/.test(joined)) return move(first - 1);
  if (/\b(neeche|niche|down)\b/.test(joined)) return move(first + 1);
  return null;
}

export function applyCardCommand(cards, command) {
  const next = [...cards];
  if (command.type === 'remove') next.splice(command.card - 1, 1);
  if (command.type === 'move') {
    const [card] = next.splice(command.from - 1, 1);
    next.splice(command.to - 1, 0, card);
  }
  return next;
}
