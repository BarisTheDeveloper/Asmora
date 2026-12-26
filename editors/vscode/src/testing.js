// The test panel: what `asmora test` runs (docs/STAGE12.md), one entry for each program in
// the folder `tests` of a project. `asmora test` does the work and decides what passed.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const vscode = require('vscode');
const { projects, projectOf, testName, ready } = require('./run');

// the lines of `asmora test -v`; on(name, undefined | the lines about its failure)
class Reader {
  constructor(on) { this.on = on; this.rest = ''; this.failed = undefined; this.lines = []; }
  take(text) {
    const all = (this.rest + text).split(/\r?\n/);
    this.rest = all.pop();
    for (const l of all) { this.line(l); }
  }
  line(l) {
    const fail = /^FAIL (.+)$/.exec(l);
    const good = /^      passed: (.+)$/.exec(l);
    if (this.failed !== undefined && l.startsWith('    ') && !good) { this.lines.push(l.slice(4)); return; }
    this.flush();
    if (fail) { this.failed = fail[1]; } else if (good) { this.on(good[1]); }
  }
  flush() {
    if (this.failed !== undefined) { this.on(this.failed, this.lines); }
    this.failed = undefined;
    this.lines = [];
  }
  end() { if (this.rest) { this.line(this.rest); } this.flush(); }
}

// the message of a failure: with both texts when the output is not the expected one
function messageOf(lines, dir) {
  const part = (title) => {
    const from = lines.indexOf(title);
    if (from < 0) { return undefined; }
    const out = [];
    for (let i = from + 1; i < lines.length && lines[i].startsWith('  '); i++) { out.push(lines[i].slice(2)); }
    return out;
  };
  const expected = part('expected:');
  const got = part('got:');
  const whole = (l) => l[l.length - 1] !== '...';        // it shows 20 lines
  const text = lines.join('\n');
  const m = /^different/.test(lines[0] || '') && expected && whole(expected) && whole(got || []) ? vscode.TestMessage.diff(lines[0], expected.join('\n'), (got || []).join('\n')) : new vscode.TestMessage(text);
  const at = /^\s*--> (.+):(\d+):(\d+)$/m.exec(text);
  if (at) { m.location = new vscode.Location(vscode.Uri.file(path.resolve(dir, at[1])), new vscode.Position(at[2] - 1, at[3] - 1)); }
  return m;
}

class Tests {
  constructor(server) {
    this.server = server;
    this.controller = vscode.tests.createTestController('asmora', 'Asmora');
    this.known = new Map();                  // item -> { dir, name } for a test, { dir } for a project
    this.controller.refreshHandler = () => this.scan();
    const profile = (label, args, usual) => this.controller.createRunProfile(label, vscode.TestRunProfileKind.Run, (request, token) => this.run(request, token, args), usual);
    profile('Run', [], true);
    profile('Run optimized (--release)', ['--release'], false);
  }

  dispose() { clearTimeout(this.timer); this.controller.dispose(); }

  // files came or went: soon, once
  changed() { clearTimeout(this.timer); this.timer = setTimeout(() => this.scan(), 200); }

  async scan() {
    const known = new Map();
    const roots = [];
    const make = (file, label, info) => {
      const item = this.controller.createTestItem(file.toLowerCase(), label, vscode.Uri.file(file));
      known.set(item, info);
      return item;
    };
    const walk = (dir, folder, found) => {
      let names;
      try { names = fs.readdirSync(folder, { withFileTypes: true }); } catch (e) { return; }
      for (const n of names) {
        const f = path.join(folder, n.name);
        if (n.isDirectory()) { if (n.name !== 'lib') { walk(dir, f, found); } }
        else if (testName(dir, f)) { found.push(f); }
      }
    };
    for (const dir of await projects()) {
      const found = [];
      walk(dir, path.join(dir, 'tests'), found);
      if (!found.length) { continue; }
      const root = make(path.join(dir, 'asmora.toml'), path.basename(dir), { dir });
      root.children.replace(found.sort().map((f) => {
        const item = make(f, testName(dir, f), { dir, name: testName(dir, f) });
        let line = 0;
        try { line = fs.readFileSync(f, 'utf8').split('\n').findIndex((l) => /\bprocess\s+main\b/.test(l)); } catch (e) { /* it is gone again */ }
        item.range = new vscode.Range(Math.max(line, 0), 0, Math.max(line, 0), 0);        // where the button is
        return item;
      }));
      roots.push(root);
    }
    this.known = known;
    this.controller.items.replace(roots);
  }

  find(file) { return [...this.known.keys()].find((i) => i.id === file.toLowerCase()); }

  // the button above `main` in a test
  async runFile(uri) {
    if (!this.find(uri.fsPath)) { await this.scan(); }
    const item = this.find(uri.fsPath);
    if (item) { await this.run(new vscode.TestRunRequest([item]), undefined, []); }
  }

  async run(request, token, args) {
    const exe = await ready(this.server);
    if (!exe) { return; }
    const run = this.controller.createTestRun(request);
    try {
      const leaves = (item) => { const out = []; item.children.forEach((c) => out.push(c)); return out; };
      const out = new Set((request.exclude || []).flatMap((i) => [i, ...leaves(i)]));
      const roots = [];
      this.controller.items.forEach((r) => roots.push(r));
      const asked = new Set((request.include || roots).flatMap((i) => (this.known.get(i) || {}).name ? [i] : leaves(i)));
      for (const root of roots) {
        const all = leaves(root);
        const wanted = all.filter((i) => asked.has(i) && !out.has(i));
        for (const i of wanted) { run.enqueued(i); }
        const dir = (this.known.get(root) || {}).dir;
        if (!wanted.length || !dir) { continue; }
        // all at once when it is all of them: that is one start of the compiler
        if (wanted.length === all.length) { await this.start(exe, dir, args, wanted, run, token); continue; }
        for (const i of wanted) {
          if (token && token.isCancellationRequested) { break; }
          await this.start(exe, dir, [...args, '--only', this.known.get(i).name], [i], run, token);
        }
      }
    } finally { run.end(); }
  }

  start(exe, dir, args, items, run, token) {
    return new Promise((done) => {
      const waiting = new Map(items.map((i) => [this.known.get(i).name, i]));
      let last = Date.now();
      const next = () => { const i = waiting.values().next(); if (!i.done) { run.started(i.value); } };
      const reader = new Reader((name, lines) => {
        const item = waiting.get(name);
        if (!item) { return; }
        waiting.delete(name);
        const time = Date.now() - last;
        last = Date.now();
        if (!lines) { run.passed(item, time); }
        else {
          const m = messageOf(lines, dir);
          if (!m.location) { m.location = new vscode.Location(item.uri, item.range); }
          run.failed(item, m, time);
        }
        next();
      });
      let said = '';
      let stopped = false;
      const hear = (text) => { said = (said + text).slice(-4000); run.appendOutput(text.replace(/\r?\n/g, '\r\n')); };
      const child = spawn(exe, ['test', '-v', ...args], { cwd: dir, windowsHide: true });
      // the program under test, too
      const stop = token && token.onCancellationRequested(() => { stopped = true; if (child.pid) { spawn('taskkill', ['/T', '/F', '/PID', String(child.pid)], { windowsHide: true }).on('error', () => child.kill()); } });
      child.stdout.setEncoding('utf8').on('data', (t) => { hear(t); reader.take(t); });
      child.stderr.setEncoding('utf8').on('data', hear);
      next();
      let over = false;
      const end = (error) => {
        if (over) { return; }
        over = true;
        if (stop) { stop.dispose(); }
        reader.end();
        // no word about these: the project has an error, or it was stopped
        for (const i of waiting.values()) { if (stopped) { run.skipped(i); } else { run.errored(i, new vscode.TestMessage(error || said.trim() || 'asmora test said nothing about this test')); } }
        done();
      };
      child.on('error', (e) => end(`cannot run ${exe}: ${e.message}`));
      child.on('close', () => end());
    });
  }
}

// `Run` above `process main`, and `Run Test` where it is one
function lenses(server, changed) {
  return {
    onDidChangeCodeLenses: changed,
    provideCodeLenses: async (d, token) => {
      if (!server.settings().get('codeLens', true)) { return []; }
      const symbols = await server.ask('textDocument/documentSymbol', { textDocument: { uri: d.uri.toString() } }, token);
      const main = (symbols || []).find((s) => s.name === 'main' && s.kind === 12);
      if (!main) { return []; }
      const { start, end } = main.selectionRange;
      const r = new vscode.Range(start.line, start.character, end.line, end.character);
      const lens = (title, command) => new vscode.CodeLens(r, { title, command, arguments: [d.uri] });
      const dir = d.uri.scheme === 'file' && projectOf(d.uri.fsPath);
      if (dir && testName(dir, d.uri.fsPath)) { return [lens('$(beaker) Run Test', 'asmora.runTest'), lens('$(play) Show Output', 'asmora.run')]; }
      return [lens('$(play) Run', 'asmora.run'), lens('$(tools) Build', 'asmora.build')];
    },
  };
}

module.exports = { Tests, Reader, messageOf, lenses };
