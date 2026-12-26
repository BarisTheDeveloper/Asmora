// Asmora for VS Code: finds and runs the language server and hands it what the editor
// asks for. What Asmora means is decided in the server alone (docs/LSP.md).
'use strict';
const path = require('path');
const vscode = require('vscode');
const { Connection, CANCELLED } = require('./client');
const { findServer } = require('./find');
const features = require('./features');
const { commands, compilerOf } = require('./run');
const { Tests, lenses } = require('./testing');

const DOWNLOAD = 'https://github.com/BarisTheDeveloper/Asmora/releases/latest';
const DOCS = 'https://github.com/BarisTheDeveloper/Asmora/blob/HEAD/docs/BEGINNER_GUIDE.md';
const MAX_CRASHES = 4;                    // in CRASH_TIME; then the user decides
const CRASH_TIME = 3 * 60 * 1000;

let server;                               // the one Server of this window

// documents the server is to know: Asmora files and project files, on the disk or new
function isOurs(document) {
  const scheme = document.uri.scheme;
  if (document.languageId === 'asmora') { return scheme === 'file' || scheme === 'untitled'; }
  return scheme === 'file' && path.basename(document.uri.fsPath).toLowerCase() === 'asmora.toml';
}

class Server {
  constructor(context) {
    this.output = vscode.window.createOutputChannel('Asmora Language Server');
    this.diagnostics = vscode.languages.createDiagnosticCollection('asmora');
    this.status = vscode.window.createStatusBarItem('asmora.server', vscode.StatusBarAlignment.Right, 0);
    this.status.name = 'Asmora Language Server';
    this.status.command = 'asmora.menu';
    this.hints = new vscode.EventEmitter();        // the settings of inlay hints or buttons changed
    this.connection = undefined;          // set while the server is ready
    this.starting = undefined;
    this.capabilities = undefined;
    this.registered = false;
    this.crashes = [];
    this.over = false;                    // the extension is being unloaded
    this.turn = 0;                        // each start and stop makes earlier ones void
    this.context = context;
    context.subscriptions.push(this.output, this.diagnostics, this.status, this.hints);
  }

  log(text) { this.output.appendLine(`[${new Date().toISOString().slice(11, 23)}] ${text}`); }
  settings() { return vscode.workspace.getConfiguration('asmora'); }
  level() { return this.settings().get('trace.server', 'off'); }
  options() {
    return {
      debounce: this.settings().get('diagnostics.delay', 120), log: this.level() !== 'off',
      inlayHints: { types: this.settings().get('inlayHints.types', true), parameterNames: this.settings().get('inlayHints.parameterNames', 'literals') },
    };
  }
  show(text, tip) { this.status.text = text; this.status.tooltip = tip; this.status.show(); }

  // one at a time: a second call waits for the first
  start() {
    if (!this.starting) { this.starting = this.run().finally(() => { this.starting = undefined; }); }
    return this.starting;
  }

  async run() {
    if (this.over) { return false; }
    if (this.connection) { return true; }
    const turn = ++this.turn;
    const folders = (vscode.workspace.workspaceFolders || []).filter((f) => f.uri.scheme === 'file');
    const found = findServer({
      setting: this.settings().get('server.path', ''), folders: folders.map((f) => f.uri.fsPath), trusted: vscode.workspace.isTrusted, env: process.env,
    });
    if (!found.path) {
      this.log(found.error);
      for (const t of found.tried) { this.log(`  not there: ${t}`); }
      this.show('$(warning) Asmora', found.error);
      if (found.missing) { this.offer('Asmora was not found on this computer. Highlighting works; suggestions, errors and the Run button need it.', 'Get Asmora', 'Open Settings', 'Show Log'); }
      else { this.offer(found.error, 'Open Settings', 'Show Log'); }
      return false;
    }
    this.path = found.path;
    this.log(`starting ${found.path} (from ${found.from})`);
    this.show('$(sync~spin) Asmora', 'The Asmora language server is starting');
    const connection = new Connection(found.path, [], { cwd: path.dirname(found.path) }, {
      notification: (method, params) => { if (turn === this.turn) { this.notified(method, params); } },
      end: (code, wanted) => this.ended(turn, code, wanted),
      log: (text) => this.log(text),
      trace: (text) => { if (this.level() === 'verbose') { this.log(text); } },
    });
    this.live = connection;
    try {
      const result = await connection.request('initialize', {
        processId: process.pid,
        clientInfo: { name: 'vscode-asmora', version: this.context.extension ? this.context.extension.packageJSON.version : '' },
        rootUri: folders.length ? folders[0].uri.toString() : null,
        workspaceFolders: folders.map((f) => ({ uri: f.uri.toString(), name: f.name })),
        initializationOptions: this.options(),
        capabilities: {
          workspace: { workspaceEdit: { documentChanges: true }, workspaceFolders: true, didChangeWatchedFiles: { dynamicRegistration: false } },
          textDocument: { hover: { contentFormat: ['markdown', 'plaintext'] }, publishDiagnostics: { versionSupport: true }, rename: { prepareSupport: true }, completion: { completionItem: { snippetSupport: true, documentationFormat: ['markdown', 'plaintext'] } } },
          general: { positionEncodings: ['utf-16'] },
        },
      });
      if (turn !== this.turn) { return false; }
      this.capabilities = result.capabilities;
      connection.notify('initialized', {});
      this.connection = connection;
      for (const d of vscode.workspace.textDocuments) { this.open(d); }
      if (!this.registered) { this.registered = true; this.context.subscriptions.push(...features.register(this, this.hints.event)); }
      this.show('$(check) Asmora', `${result.serverInfo.name} ${result.serverInfo.version}\n${found.path}`);
      this.log(`ready: ${result.serverInfo.name} ${result.serverInfo.version}`);
      return true;
    } catch (e) {
      if (turn === this.turn) { this.log(`the start failed: ${e.message}`); connection.kill(); }
      return false;
    }
  }

  // the compiler that belongs to the server
  async compiler() {
    if (!this.connection) { await this.start(); }
    const exe = compilerOf(this.path);
    if (!exe && this.path) { this.offer(`There is no asmora.exe beside ${this.path}.`, 'Get Asmora'); }
    return exe;
  }

  async stop() {
    this.turn += 1;
    const old = this.live;
    this.live = undefined;
    this.connection = undefined;
    this.diagnostics.clear();
    if (old) { await old.stop(); }
  }

  async restart() {
    this.crashes = [];
    await this.stop();
    if (this.starting) { await this.starting; }
    return this.start();
  }

  ended(turn, code, wanted) {
    if (wanted || turn !== this.turn) { return; }
    this.connection = undefined;
    this.live = undefined;
    this.diagnostics.clear();             // nobody would take them back
    this.turn += 1;
    this.log(`the server ended unexpectedly (exit code ${code})`);
    const now = Date.now();
    this.crashes = this.crashes.filter((t) => now - t < CRASH_TIME);
    this.crashes.push(now);
    if (this.crashes.length < MAX_CRASHES) {
      this.log('it is started again');
      Promise.resolve(this.starting).then(() => this.start());
      return;
    }
    this.show('$(error) Asmora', 'The Asmora language server has stopped');
    this.offer(`The Asmora language server ended ${this.crashes.length} times in a short time and is not started again.`, 'Restart', 'Show Log');
  }

  offer(text, ...choices) {
    Promise.resolve(vscode.window.showErrorMessage(text, ...choices)).then((choice) => {
      if (choice === 'Restart') { this.restart(); }
      if (choice === 'Get Asmora') { vscode.env.openExternal(vscode.Uri.parse(DOWNLOAD)); }
      if (choice === 'Show Log') { this.output.show(); }
      if (choice === 'Open Settings') { vscode.commands.executeCommand('workbench.action.openSettings', 'asmora.server.path'); }
    });
  }

  notified(method, params) {
    if (method === 'textDocument/publishDiagnostics') {
      const uri = vscode.Uri.parse(params.uri);
      const open = vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString());
      if (open && params.version !== undefined && params.version !== null && params.version !== open.version) { return; }    // newer ones follow
      this.diagnostics.set(uri, params.diagnostics.map(features.diagnostic));
    } else if (method === 'window/logMessage') { this.log(params.message); }
    else if (method === 'window/showMessage') { vscode.window.showInformationMessage(params.message); }
  }

  // an answer, or undefined when there is none; `strict`: the reason is for the user
  async ask(method, params, token, strict) {
    const connection = this.connection;
    if (!connection) {
      if (strict) { throw new Error('the Asmora language server is not running'); }
      return undefined;
    }
    try {
      const result = await connection.request(method, params, token);
      return result === null ? undefined : result;
    } catch (e) {
      if (e.code === CANCELLED || (token && token.isCancellationRequested)) { return undefined; }
      if (strict) { throw e; }
      this.log(`${method}: ${e.message}`);
      return undefined;
    }
  }

  tell(method, params) { if (this.connection) { this.connection.notify(method, params); } }

  open(d) {
    if (!isOurs(d)) { return; }
    this.tell('textDocument/didOpen', { textDocument: { uri: d.uri.toString(), languageId: d.languageId, version: d.version, text: d.getText() } });
  }
  close(d) {
    if (!isOurs(d)) { return; }
    this.tell('textDocument/didClose', { textDocument: { uri: d.uri.toString() } });
  }
  change(e) {
    if (!isOurs(e.document) || e.contentChanges.length === 0) { return; }
    this.tell('textDocument/didChange', {
      textDocument: { uri: e.document.uri.toString(), version: e.document.version },
      contentChanges: e.contentChanges.map((c) => ({ range: features.rangeOut(c.range), text: c.text })),
    });
  }
}

async function activate(context) {
  server = new Server(context);
  const add = (...d) => context.subscriptions.push(...d);
  const w = vscode.workspace;
  const tests = new Tests(server);
  add(
    tests,
    vscode.commands.registerCommand('asmora.runTest', (uri) => tests.runFile(uri)),
    vscode.commands.registerCommand('asmora.docs', () => vscode.env.openExternal(vscode.Uri.parse(DOCS))),
    vscode.commands.registerCommand('asmora.welcome', () => vscode.commands.executeCommand('workbench.action.openWalkthrough', 'asmora-lang.asmora-language#start', false)),
    vscode.languages.registerCodeLensProvider(features.SELECTOR, lenses(server, server.hints.event)),
    vscode.commands.registerCommand('asmora.restartServer', () => server.restart()),
    vscode.commands.registerCommand('asmora.showLog', () => server.output.show()),
    ...commands(server),
    w.onDidOpenTextDocument((d) => server.open(d)),
    w.onDidCloseTextDocument((d) => server.close(d)),
    w.onDidChangeTextDocument((e) => server.change(e)),
    w.onDidSaveTextDocument((d) => { if (isOurs(d)) { server.tell('textDocument/didSave', { textDocument: { uri: d.uri.toString() } }); } }),
    w.onDidChangeWorkspaceFolders((e) => {
      const list = (l) => l.filter((f) => f.uri.scheme === 'file').map((f) => ({ uri: f.uri.toString(), name: f.name }));
      server.tell('workspace/didChangeWorkspaceFolders', { event: { added: list(e.added), removed: list(e.removed) } });
      if (!server.connection) { server.start(); }           // it may be in the new folder
      tests.changed();
    }),
    w.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('asmora.server.path')) { server.restart(); }
      else if (e.affectsConfiguration('asmora')) { server.tell('workspace/didChangeConfiguration', { settings: { asmora: server.options() } }); server.hints.fire(); }
    }),
    w.onDidGrantWorkspaceTrust(() => { if (!server.connection) { server.restart(); } }),
  );
  // files that change without an editor: Git, `asmora install`, other programs
  let changes = new Map();
  let timer;
  const changed = (type) => (uri) => {
    changes.set(uri.toString(), type);
    if (type !== 2) { tests.changed(); }
    clearTimeout(timer);
    timer = setTimeout(() => {
      server.tell('workspace/didChangeWatchedFiles', { changes: [...changes].map(([u, t]) => ({ uri: u, type: t })) });
      changes = new Map();
    }, 100);
  };
  const watcher = w.createFileSystemWatcher('**/{*.asmo,asmora.toml,asmora.lock}');
  add(watcher, watcher.onDidCreate(changed(1)), watcher.onDidChange(changed(2)), watcher.onDidDelete(changed(3)), { dispose: () => clearTimeout(timer) });
  await server.start();
  await tests.scan();
  return { server, tests };                      // for tests
}

async function deactivate() {
  if (server) { server.over = true; await server.stop(); }
  server = undefined;
}

module.exports = { activate, deactivate };
