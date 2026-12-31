// Finds the names in a message, also with typos: ChatGPT, Gemini, Claude and Copilot, and Mr Octi at the start.
// This is plain code and not the model's job, because the page must know at once whether a message is for him.
globalThis.__acbNames = (() => {
  /** How many letters are wrong, missing, extra or swapped. */
  function off(a, b) {
    const d = [Array.from({ length: b.length + 1 }, (_, i) => i)];
    for (let i = 1; i <= a.length; i++) {
      d[i] = [i];
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }

  const OTHER = /^(?:clause|claudia|claudius|geminis?hop|lemini|copilots)$/; // words that only look like a name
  function siteOf(word) {
    const w = word.toLowerCase().replace(/[\s-]+/g, '');
    if (OTHER.test(w)) return null;
    if (/^g(?:pt|tp)$/.test(w) || (/^c/.test(w) && /g[ptb]|pt$/.test(w) && w.length >= 5 && off(w, 'chatgpt') <= 2)) return 'chatgpt';
    if (/^[gj]e?m/.test(w) && w.length >= 5 && off(w, 'gemini') <= 2) return 'gemini';
    if (/^c/.test(w) && w.length >= 5 && off(w, 'claude') <= 1) return 'claude';
    if (/^co/.test(w) && w.length >= 6 && off(w, 'copilot') <= 1) return 'copilot';
    return null;
  }
  const NOT_APP = /\b(?:github|git hub|vs ?code|visual studio|365|office)\s+$/i; // other products with the same name
  /** The AIs that are named: [{ site, from, to }]. */
  function sites(text) {
    const out = [];
    for (const m of text.matchAll(/\bcha[a-z]?\s(?:g[ptb]{2}|gpt)\b|\bco[\s-]pilot\b|[a-z]+/gi)) {
      // GPT-J, GPT-4 or "GPT models" are models and not the ChatGPT app.
      if (/^gpt$/i.test(m[0]) && /^(?:-\w|\s?\d|\s(?:models?|api|neo)\b)/i.test(text.slice(m.index + 3))) continue;
      // Painters and engineers: "an essay about Claude Monet"
      if (/^claude$/i.test(m[0]) && /^\s(?:monet|debussy|shannon|van damme|rains|chabrol|bernard|juncker|makelele|giroux)\b/i.test(text.slice(m.index + 6))) continue;
      const site = siteOf(m[0]);
      if (site === 'copilot' && NOT_APP.test(text.slice(Math.max(0, m.index - 20), m.index))) continue;
      if (site) out.push({ site, from: m.index, to: m.index + m[0].length });
    }
    return out;
  }

  const HELLO = /^(?:hey|hi+|hello|yo|ok|okay|okk|so|uh|um|umm|please|pls|plz|dear|oh|and|now|listen|there|good|morning|afternoon|evening|night|thanks|alright|well|also|then|but|bro)$/i;
  const HIM = ['octi', 'octy', 'okti', 'octee', 'ochtee'];
  const REAL = /^(?:octet|octets|octa|okta|octo|octal)$/; // real words that are only one letter away from his name
  const ASKING = /^(?:is|was|are|am|be|do|does|did|has|had|can|will|who|whos|what|why|how|when|if|says?|said|by|vs)$/; // "is Octi working?" is about him
  const NOT_HIM = /^(?:about|for|by|of|named|called|is|was|are|like|as|and|or|with|without|meet|the|a|my|your|does|do|did|has|can|will|to|from|on|in|at|than|who|whos|what|see|love|hate|featuring|starring|into)$/i;
  const nearest = (x, names) => Math.min(...names.map((n) => off(x, n)));
  /**
   * Does the message begin with his name? Then where that is: { from, to }.
   * At the end is fine too: "get my logo from Gemini, Mr Octi". Then `last` is true.
   * And in the middle, if a job follows: "write a prompt and Mr Octi give it to Gemini". Then `middle` is true.
   * It compares letters instead of knowing typos: the better one half fits ("mr" or "octi"), the worse the other may be.
   */
  function called(text) {
    return atStart(text) || atEnd(text) || inside(text);
  }
  /** "A story about Mr Octi" is not for him, so there has to be a comma before his name, or the name of an AI in the message. */
  function atEnd(text) {
    const m = text.slice(-400).match(/([a-z]*)([\s,.!?]+)((?:mr|mister)\.?\s+(?:oct[iy]|octopus))[\s.!?]*$/i);
    if (!m || !(/[,.!?]/.test(m[2]) || (sites(text).length && !NOT_HIM.test(m[1])))) return null;
    const from = text.length - m[0].length + m[1].length + m[2].length;
    return /[a-z]{2}/i.test(text.slice(0, from)) ? { from, to: from + m[3].length, last: true } : null;
  }
  // "A story about a cat and Mr Octi, then…" is not for him: a job has to follow his name at once, with the name of an AI.
  const JOB = '(?:please\\s+|pls\\s+|can you\\s+)?(?:give|send|hand|pass|transfer|forward|share|move|bring|take|get|fetch|let|ask|tell|have)\\b';
  const INSIDE = new RegExp(`(?:[,.;:!?\\n]\\s*(?:(?:and|then|also|now|so)\\s+)*|\\s(?:and|then|also|now)\\s+)((?:mr|mister)\\.?\\s+(?:oct[iy]|octopus))(?=\\s+${JOB}|\\s*[,:]\\s*${JOB})`, 'gi');
  function inside(text) {
    for (const m of text.slice(0, 6000).matchAll(INSIDE)) {
      const to = m.index + m[0].length;
      // "An apple and Mr Octi, give it to Gemini": there he is in the picture
      if (/^\s*[,:]/.test(text.slice(to)) && /(?:^|\s)and\s+$/i.test(m[0].slice(0, -m[1].length))) continue;
      if (sites(text.slice(to).split(/[.!?\n]/)[0]).length) return { from: to - m[1].length, to, middle: true };
    }
    return null;
  }
  /** The message without his name. */
  function without(text) {
    const him = called(text);
    if (him?.middle) return `${text.slice(0, him.from)}${text.slice(him.to).replace(/^[\s,:]+/, '')}`;
    return !him ? text : him.last ? text.slice(0, him.from).replace(/[\s,]+$/, '') : text.slice(him.to).replace(/^[\s,.:;!?-]+/, '');
  }
  function atStart(text) {
    const w = [...text.slice(0, 80).matchAll(/[a-z]+/gi)].slice(0, 5);
    let i = 0;
    while (i < 3 && w[i] && HELLO.test(w[i][0])) i++;
    if (!w[i]) return null;
    const [a, b] = [w[i], w[i + 1]].map((m) => (m ? m[0].toLowerCase() : ''));
    const end = (m) => m.index + m[0].length;
    const both = () => ({ from: w[i].index, to: end(w[i + 1]) });
    const addressed = (m) => /^\s*[,:!]/.test(text.slice(end(m)));

    // "Mr" and something like his name. Voice typing writes what it hears, so after a clear "Mr" it can be further off.
    const title = /^(?:mr|mister)$/.test(a) ? 0 : Math.min(off(a, 'mr'), a.length > 4 ? off(a, 'mister') : 9);
    const name = b.length >= 3 ? nearest(b, HIM) : 9;
    if (title === 0 && (name <= 1 || b === 'octopus' || (name <= 2 && /^r?o/.test(b)) || /^(?:rocky|roctee|rocti|hockey)$/.test(b))) return both();
    if (title === 1 && name <= 1 && b.length >= 4 && !REAL.test(b)) return both(); // not "my oct 5 plans"
    // Any short word, if his name is right: "tmr octi", "yo octi"
    if (a.length <= 4 && /^(?:octi|octy|okti)$/.test(b) && !ASKING.test(a)) return both();
    // Written as one word: "mrocti"
    if (a.length >= 5 && nearest(a, ['mrocti', 'misterocti']) <= 1) return { from: w[i].index, to: end(w[i]) };
    // Only his name. "Octopus facts for kids" and "octet rule" are topics, "Octopus, find it" is not.
    if (/^o/.test(a) && a.length >= 4 && ((a !== 'octopus' && !REAL.test(a) && nearest(a, HIM) <= 1) || ((a === 'octopus' || REAL.test(a)) && addressed(w[i])))) return { from: w[i].index, to: end(w[i]) };
    return null;
  }

  return { sites, called, without };
})();
