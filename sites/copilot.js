// Mr Octi in Copilot. If copilot.com is redesigned, fix SEL and turns().
// Copilot's chats are only read from the page you are looking at. Its login is never touched.
(() => {
  if (globalThis.__acbCopilot) return;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const QUESTION = '[data-testid="chatQuestion"] [data-testid="chatOutput"]';
  const ANSWER = '[data-testid="copilot-message-reply-div"]';
  const TEXT = '[data-testid="markdown-reply"]';
  const CODE = '.scriptor-component-code-block';
  const SKIP = 'button, svg, script, style, [role="status"], [aria-live], [data-testid="one-copilot-code-identity"]';
  const BLOCK = /^(?:P|DIV|LI|UL|OL|H[1-6]|PRE|TR|TABLE|BLOCKQUOTE|BR|SECTION)$/;

  /** The lines of a code block. Copilot only draws the ones near the screen, so it is scrolled past until every line was there: { code, whole }. */
  async function codeOf(block) {
    const lines = new Map();
    const look = () => block.querySelectorAll('[data-line-index]').forEach((l) => lines.set(Number(l.dataset.lineIndex), l.textContent.replace(/[\u200b\ufeff]/g, '')));
    const area = () => block.querySelector('[data-virtualized-code-find-root]') || block;
    look();
    const numbers = () => [...lines.keys()].sort((a, b) => a - b);
    const start = () => Math.min(1, numbers()[0] ?? 0); // counted from 0 or 1
    const gap = () => { const n = numbers(); let i = start(); while (lines.has(i)) i++; return i <= n.at(-1) ? i : -1; };
    // A line has the same height everywhere, unless it is wrapped. Then there are fewer lines than this.
    const height = () => block.querySelector('[data-line-index]')?.getBoundingClientRect().height || 20;
    const more = () => gap() >= 0 || (area().getBoundingClientRect().height / height() - lines.size > 1.5 && [...block.querySelectorAll('[data-line-index]')].at(-1)?.getBoundingClientRect().bottom < area().getBoundingClientRect().bottom - 1.5 * height());
    let quiet = 0;
    for (let i = 0; i < 150 && more() && quiet < 6; i++) {
      const before = lines.size;
      const missing = gap() >= 0 ? gap() - start() : lines.size;
      const mark = document.createElement('i'); // scrolls to where the next line has to appear
      mark.style.cssText = `position:absolute;top:${Math.min(missing * height(), area().getBoundingClientRect().height - 1)}px;height:1px;width:1px`;
      const home = area();
      const old = home.style.position;
      if (getComputedStyle(home).position === 'static') home.style.position = 'relative';
      home.append(mark);
      mark.scrollIntoView({ block: 'center' });
      mark.remove();
      home.style.position = old;
      await sleep(120);
      look();
      quiet = lines.size > before ? 0 : quiet + 1;
    }
    return { code: numbers().map((n) => lines.get(n)).join('\n').trimEnd(), whole: !more() };
  }

  /** The text of an answer, with ``` around code. */
  async function textOf(el) {
    const codes = [];
    for (const block of el.querySelectorAll(CODE)) {
      const { code, whole } = await codeOf(block);
      const language = (block.querySelector('[data-testid="one-copilot-code-identity"]')?.textContent || '').trim().toLowerCase().replace(/[^\w+#]+.*$/, '');
      codes.push([block, `\`\`\`${language}\n${code}\n\`\`\`${whole ? '' : '\n(Some lines of this code are missing here.)'}`]);
    }
    let out = '';
    (function walk(node) {
      if (node.nodeType === 3) { out += node.data; return; }
      if (node.nodeType !== 1) return;
      const n = codes.findIndex(([block]) => block === node);
      if (n >= 0) { out += `\n\0${n}\0\n`; return; }
      if (node.matches(SKIP)) return;
      const block = BLOCK.test(node.tagName);
      if (block) out += '\n';
      if (node.tagName === 'LI') out += '- ';
      node.childNodes.forEach(walk);
      if (block) out += '\n';
    })(el);
    return out.replace(/[\u200b\ufeff]/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/^- \n+/gm, '- ').replace(/\n{2,}/g, '\n').trim().replace(/\0(\d+)\0/g, (_, i) => codes[i][1]);
  }

  /** The messages that are on the page. In a long chat these are the newest ones, and those are what goes along. */
  async function turns() {
    const seen = document.activeElement;
    const out = [];
    for (const el of [...document.querySelectorAll(`${QUESTION}, ${ANSWER}`)]) {
      const mine = el.matches(QUESTION);
      const parts = mine ? [el] : [...el.querySelectorAll(TEXT)].filter((p) => !p.parentElement.closest(TEXT));
      const text = [];
      for (const p of parts) text.push(await textOf(p));
      if (text.join('').trim()) out.push({ role: mine ? 'You' : 'Copilot', text: text.join('\n\n') });
    }
    seen?.focus?.({ preventScroll: true });
    return out;
  }

  globalThis.__acbCopilot = { turns };
  globalThis.__acbBridge({
    here: 'Copilot',
    others: { chatgpt: 'ChatGPT', gemini: 'Gemini', claude: 'Claude' },
    turns,
    inChat: /\/chat\/conversation\/[\w-]+/i,
    SEL: {
      reply: `${ANSWER} ${TEXT}`,
      user: QUESTION,
      line: 'main p, main code', // used only if no reply is found
      composer: 'main [role="textbox"][data-lexical-editor], main [role="textbox"][contenteditable="true"]',
      send: 'main button[aria-label="Send"]',
    },
  });
})();
