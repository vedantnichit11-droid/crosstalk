// "Mr Octi, …": a message that begins with his name is for him. He catches it before the AI on this page gets it, the small model
// reads it (lib/understand.js), and he does the job. What is meant for the AI goes into the message box, and you press Enter.
// If there is nothing for him to do, or anything goes wrong, the AI gets the message as usual.
globalThis.__acbOcti = {
  start({ me, here, sites, look: canSearch = sites, nameOf, isSend, messageBox, typedIn, clear, fillIn, pressSend, userKey, answered, sleep, panel, button, close, make, hide, feel, ask,
    search, keywords, wordsInput, giveNow, giveTask, withoutBackup, backUp, tour }) {
    const { sites: namesIn, called, without } = globalThis.__acbNames;
    const GREETING = /^(?:(?:hi+|hello|hey|yo|sup|there|thanks?|thank you|help(?: me)?|are you (?:there|working|ok(?:ay)?|ready)|what can you do|what do you do|how does this work|how (?:do i|to) use (?:you|this|it)|show me how|who are you|how are you|search|find|get|send|open|good (?:morning|afternoon|evening|night)|bye)\b[\s!?.,]*)+$/i;
    const QUESTION = /^(?:how|why|what|when|where|who|which|is|are|do|does|did|if|can i|could i|should i|may i|will)\b/i;
    // "Where is my friend Arjun?" may be in your other chats. "What should I cook?" and "do you know my name?" are for the AI.
    const ABOUT_YOU = /^(?=[^]*\b(?:my|mine|our|ours|we|us|i|me)\b)(?!.*\b(?:(?:should|can|could|would|must|to) (?:i|we)|(?:do|can|could|would|will|are) you)\b)(?:where|who|when|what|which|whats|wheres|whos|did|was|were|is|are|does|do|have|has)\b/i;
    const LOOK = /^(?:(?:please|pls|can you|could you)\s+)*(?:retr\w+|find|fetch|look (?:up|for)|search|recall|remember|remind)\b/i;
    const DONT = /^(?:please\s+)?(?:do not|don['’]?t|never|stop)\b/i;
    const CREATE = /\b(?:make|create|build|write|design|draw|generate|develop|plan|start)\b/i;
    // About himself: where to switch him off. The AI on this page would only guess.
    const LEAVE = /^(?:(?:please|pls|can you|could you|how (?:do|can) i|i want to)\s+)*(?:turn (?:yourself |it |you )?off|switch (?:yourself |you )?off|go away|leave(?: me alone)?|hide(?: yourself| you)?|shut up|get lost|close yourself|(?:delete|remove|uninstall|disable) (?:you|yourself|this extension|the extension|mr octi))[\s!?.]*$/i;
    const SURE = 0.9; // without his name he only asks if he is at least this sure
    const PATIENCE = 3; // after this many times "no" he stops asking
    let reading = false;
    let through = null; // this message is for the AI: { text, key }
    let plan = null; // what happens after your next message: { goal, mine, steps, results, key, at }
    let guess = null; // what you may have meant with a message without his name: { key, asks }

    // A photo or file that waits in the message box is not part of this chat yet.
    const FILE = '[data-testid="file-thumbnail"], uploader-file-preview, img[src^="blob:"], button[aria-label*="remove" i], button[aria-label*="delete" i]';
    /** Copilot has no form around its message box, so take the part that also has the button for files. */
    function withPlus(box) {
      let el = box;
      for (let i = 0; el && i < 8 && !el.querySelector('button[aria-label="Add attachments"]'); i++) el = el.parentElement;
      return el?.querySelector('button[aria-label="Add attachments"]') ? el : null;
    }
    function waiting() {
      const box = messageBox();
      const around = box?.closest('form, fieldset, input-area-v2') || withPlus(box) || box?.parentElement?.parentElement;
      return !!around && around !== document.body && [...around.querySelectorAll(FILE)].some((el) => el.getClientRects().length);
    }
    let leaveIt = ''; // you said that it should stay behind

    const list = (names) => names.join(', ').replace(/, ([^,]*)$/, ' and $1');
    /** What is in the message box, with its lines. */
    const written = () => { const box = messageBox(); return ((box && (box.value ?? box.innerText)) || '').replace(/[\u200b-\u200d\u2060\ufeff]/g, '').replace(/\n\s*\n+/g, '\n\n').trim(); };

    // On the window, so that this runs before anything on the page.
    function look(e) {
      const text = written();
      if (!called(text) || (through?.text === text && through.key === userKey())) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!reading) read(text).catch(() => { reading = false; passOn(text); });
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && messageBox()?.contains(e.target)) look(e);
    }, true);
    window.addEventListener('click', (e) => { if (isSend(e)) look(e); }, true);

    /** Lets the AI have the message after all. You already pressed Enter for it. */
    async function passOn(text) {
      hide();
      through = { text, key: userKey() };
      const box = messageBox();
      const before = typedIn(box);
      if (!await pressSend(box, () => typedIn(box) === before)) panel(`This one is for ${here}. Press Enter once more to send it.`, close());
    }

    async function read(text) {
      reading = true;
      feel('think');
      const found = await Promise.race([ask({ type: 'understand', text, here: me, named: true }), sleep(4000)]);
      reading = false;
      if (written() !== text) { feel('idle'); return; } // you changed it
      const words = without(text);
      plan = null;
      if (!words || GREETING.test(words)) { await clear(text); hello(); return; }
      if (LEAVE.test(words)) {
        await clear(text);
        panel('You can put me away: click the Crosstalk icon at the top right of your browser (maybe behind the puzzle piece), open Options and untick “Show Mr Octi”. To remove Crosstalk completely, right-click that icon and choose Remove.', close());
        return;
      }
      if (!found && !globalThis.chrome?.runtime?.id) { panel('I was updated. Refresh this page, then ask me again. Copy your message first, so that it doesn’t get lost.', close()); feel('dizzy'); return; }
      if (!found) { passOn(text); return; }
      const { asks, anywhere, steps, now, mine, backup } = found;
      if (asks.some((a) => !canSearch[a.word] && (a.word !== me || me === 'copilot'))) { // its chats cannot be searched yet
        panel(me === 'copilot' ? 'I can’t search your old Copilot chats yet. Open the chat yourself, then ask me there to send it on.'
          : `I can’t search your Copilot chats yet. Open the chat in Copilot and tell me there: “Mr Octi, send this to ${here}”.`, button(`Send it to ${here}`, () => passOn(text)), close());
        feel('puzzled');
        return;
      }
      const next = { goal: words, mine, steps, key: userKey(), at: Date.now() };

      if (backup.length) backUp(backup);
      if (asks.length) { // the rest comes after the results
        const go = (list) => { if (steps.length) plan = { ...next, results: true }; search(list, words, text); };
        if (anywhere) offerLook(text, words, asks[0].query, go); else go(asks); // no AI was named, so he asks before he looks in all of them
        return;
      }
      if (now && steps.length === 1 && steps[0].open) { // into a chat that is already open
        if (steps[0].text) { await clear(text); giveTask(steps[0]); return; }
        if (waiting() && leaveIt !== text) {
          panel('The file in your message box was not sent yet, so I can’t take it along. Add it in the other chat yourself, or send it here first and then ask me.',
            button('Go without it', () => { leaveIt = text; hide(); read(text).catch(() => { reading = false; }); }, true), close());
          feel('puzzled');
          return;
        }
        if (!answered()) { panel(`This chat is still empty, so there is nothing to take along yet. If you want to send a text, write it after a colon: “Mr Octi, send this to ${steps[0].site ? `my open ${sites[steps[0].site] || here} chat` : 'my other open chat'}: …”`, close()); feel('puzzled'); return; }
        await clear(text);
        giveNow(steps, words);
        return;
      }
      if (now && steps.length === 1 && steps[0].text) { await clear(text); giveTask(steps[0]); return; } // a new chat gets these words
      // Is there something to do here first? "Make a shop site and let Claude do the CSS"
      const first = !now && (mine || CREATE.test(steps.reduce((t, s) => t.replace(s.task || ' ', ' '), words)));
      if (steps.length && !first && waiting() && leaveIt !== text) {
        const to = nameOf(steps[0]);
        panel(`The file in your message box was not sent yet, so I can’t take it along. Add it in ${to} yourself, or send it here first and then ask me.`,
          button(`Go to ${to} without it`, () => { leaveIt = text; hide(); read(text).catch(() => { reading = false; }); }, true), close());
        feel('puzzled');
        return;
      }
      if (steps.length && !first && answered()) { await clear(text); giveNow(steps, words); return; }
      if (steps.length === 1 && !first) { // an empty chat
        if (steps[0].task) { await clear(text); giveTask(steps[0]); return; }
        panel(`This chat is still empty, so there is nothing to hand to ${nameOf(steps[0])} yet.`, button(`Send it to ${here}`, () => passOn(text)), close());
        feel('puzzled');
        return;
      }
      if (steps.length) {
        const after = list([...new Set(steps.map((s) => (s.last ? `${here} again` : nameOf(s))))]);
        if (steps.length === 1 && steps[0].new && mine) { // "make a prompt about bees and start working on it in a new chat"
          const only = /\bprompts?\b/i.test(mine) ? 'Give me only the finished prompt, in one code block. Do not carry it out: that happens in another chat.' : 'Do only this here. I go on with it in another chat.';
          await fillOwn(text, `${mine}\n\n(${only})`, { ...next, results: false }, `${here} makes it first. When it is done, I’ll offer to take it to ${after}. Press Enter.`);
          return;
        }
        const own = `${withoutBackup(words)}\n\n(Do only your own part now${mine ? `: ${mine}` : ''}. After that comes ${after}, so leave the other parts out.)`;
        await fillOwn(text, own, { ...next, results: false }, `${here} starts. When it is done, I’ll offer to hand over to ${after}. Press Enter.`);
        return;
      }
      if (backup.length) {
        const promise = `If your ${here} limit runs out, I’ll offer to go on in ${list(backup.map((s) => sites[s]))}.`;
        const rest = withoutBackup(words);
        if ((mine || rest !== words) && /\w{2}.*\s\w{2}/.test(rest)) { await fillOwn(text, rest, null, `${promise} Press Enter to start.`); return; }
        await clear(text);
        panel(`Okay! ${promise}`, close());
        feel('happy');
        return;
      }
      unsure(text, words, found.other);
    }

    async function fillOwn(text, own, next, news) {
      if (!await clear(text) || !await fillIn(messageBox(), own)) { panel('I could not change the text in the message box. Clear it and write the message once more.', close()); feel('dizzy'); return; }
      plan = next;
      panel(news, close());
      feel('happy');
    }

    function hello() {
      const other = Object.values(sites);
      const menu = make('ol');
      menu.append(...[`Mr Octi, get my logo from ${other[0]}`, `Mr Octi, send this chat to ${other[1]}`, `Mr Octi, make a website. You do the HTML, ${other[0]} the CSS`].map((t) => make('li', t)));
      panel('Hi! Start a message with my name and I’ll do it. For example:', menu, ...(tour ? [button('Show me how', tour, true)] : []), close());
      feel('happy');
    }

    /** He found no job in it. With another AI in the message there may be one, so he asks. */
    function unsure(text, words, other) {
      if (other && !QUESTION.test(words) && !CREATE.test(words)) { // the AI here cannot reach that chat and would only pretend
        const go = async () => { const say = input.value.trim(); if (say) { await clear(text); giveTask({ site: other.site, task: '', open: true, text: say }); } };
        const input = wordsInput(other.text, go);
        input.setAttribute('aria-label', 'What to write in the other chat');
        panel('Is this for another chat that is open? Then I’ll write there:', input, button('Choose the chat', go, true), button(`Send it to ${here}`, () => passOn(text)), close());
        feel('puzzled');
        return;
      }
      const others = [...new Set(namesIn(words).map((n) => n.site))].filter((s) => s !== me);
      if (!others.length && words.length < 200 && (ABOUT_YOU.test(words) || LOOK.test(words))) { offerLook(text, words); return; }
      if (!others.length || QUESTION.test(words)) { passOn(text); return; }
      if (DONT.test(words)) { clear(text); panel('Okay, I won’t. I only do something when you ask me to.', close()); feel('happy'); return; }
      panel('I’m not sure what you mean. Should I…', ...others.flatMap((site) => [
        ...(answered() ? [button(`Hand this chat to ${sites[site]}`, async () => { await clear(text); giveNow([{ site, task: '' }], words); })] : []),
        ...(canSearch[site] ? [button(`Search ${sites[site]}`, () => search([{ word: site, query: keywords(words) || 'latest' }], words, text))] : [])]),
      button(`Send it to ${here}`, () => passOn(text)), close());
      feel('puzzled', others);
    }

    /** It may be in your chats with the others, but you did not say with which one. */
    function offerLook(text, words, query = '', start = (list) => search(list, words, text)) {
      const go = () => { if (input.value.trim()) start(Object.keys(canSearch).map((word) => ({ word, query: input.value.trim() }))); };
      const input = wordsInput(query || keywords(words.replace(LOOK, ' ').replace(/\b(?:where|who|when|what|which|how|why|does|has|whats|wheres|whos|our|ours|we|us|mine)\b/gi, ' ')) || words, go);
      const both = list(Object.values(canSearch));
      panel(`Should I look in your ${both} chats? I will look for:`, input, button(`Search ${both}`, go, true), button(`Send it to ${here}`, () => passOn(text)), close());
      feel('idea', Object.keys(canSearch));
    }

    // ---- Without his name ----
    const refused = async () => (await chrome.storage.local.get('guessNo').catch(() => ({}))).guessNo || 0;

    return {
      /** You sent a message. What was planned after it, or null. results: it was the old chats he found. before: userKey() before it, so that it is the same chat. */
      next(results, before) {
        const p = plan;
        plan = null;
        return p && p.results === results && p.key === before && Date.now() - p.at < 3600000 ? p : null;
      },
      /** A message without his name that names another AI, and that is no plan for the simple rules (team.js). */
      async wonder(text, begin) {
        const key = userKey();
        if (called(text) || !namesIn(text).some((n) => n.site !== me) || await refused() >= PATIENCE) return;
        const found = await ask({ type: 'understand', text, here: me });
        if (!found || found.sure < SURE || userKey() !== key) return;
        if (found.asks.length) guess = { key, asks: found.asks };
        else if (found.steps.length) begin(found);
      },
      /** What you may have wanted to search for with your last message. */
      wondered: () => (guess?.key === userKey() ? guess.asks : null),
      tip: () => make('p', 'Tip: Start a message with “Mr Octi” and I’ll do it right away.'),
      /** Your answer to such a question. */
      async answer(yes) { chrome.storage.local.set({ guessNo: yes ? 0 : await refused() + 1 }).catch(() => {}); },
    };
  },
};
