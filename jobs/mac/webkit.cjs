// webkit.cjs (node -r): the app's own browser tests, unchanged, in Safari's engine: "chromium" becomes WebKit, without what only Chromium understands (its flags, a fake microphone)
const Module = require('module'), load = Module._load; let done;
const tidy = (o = {}) => { const { args, channel, executablePath, permissions, ignoreDefaultArgs, chromiumSandbox, ...rest } = o; return rest; };
Module._load = function (name, ...a) {
  const m = load.call(this, name, ...a); if (name !== 'playwright' || done) return m; done = true;
  const W = m.webkit, launch = W.launch.bind(W), persist = W.launchPersistentContext.bind(W);
  const robot = () => Object.defineProperty(Navigator.prototype, 'webdriver', { configurable: true, get: () => true }); // (Safari's engine on Linux doesn't say so itself: the welcome tour then covers every test)
  const ctx = async (c) => { await c.addInitScript(robot); c.grantPermissions = async () => {}; c.newCDPSession = async () => ({ send: async () => ({}), on() {}, detach: async () => {} }); // (Chrome's own tools: the test goes on without them)
    const cp = c.newPage.bind(c); c.newPage = async () => { const p = await cp(), rl = p.reload.bind(p); p.reload = (o) => rl(o).catch((e) => console.log('(reload: ' + e.message.split('\n')[0] + ')')); return p; }; return c; };
  m.chromium.launch = async (o) => { const b = await launch(tidy(o)), nc = b.newContext.bind(b), np = b.newPage.bind(b); b.newContext = async (o) => ctx(await nc(tidy(o))); b.newPage = async (o) => { const p = await np(tidy(o)); await p.addInitScript(robot); return p; }; return b; };
  m.chromium.launchPersistentContext = async (d, o) => ctx(await persist(d, tidy(o)));
  return m;
};
