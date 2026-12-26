// What starts asmora.exe: buttons, commands and tasks. It is the compiler that belongs to the
// language server, in the terminal of VS Code. No shell, so no name of a file needs quotes.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const vscode = require('vscode');

const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } };
const isDir = (f) => { try { return fs.statSync(f).isDirectory(); } catch (e) { return false; } };

// asmora.exe is beside the server, or one folder above it in a checkout of Asmora
function compilerOf(server) {
  if (!server) { return undefined; }
  const dir = path.dirname(server);
  return [path.join(dir, 'asmora.exe'), path.join(dir, '..', 'asmora.exe')].find(isFile);
}

// the folder with asmora.toml that a file or folder is in
function projectOf(place) {
  for (let dir = isDir(place) ? place : path.dirname(place); ; dir = path.dirname(dir)) {
    if (isFile(path.join(dir, 'asmora.toml'))) { return dir; }
    if (dir === path.dirname(dir)) { return undefined; }
  }
}

// the name `asmora test` has for a source of a project, undefined: it is no test
function testName(dir, file) {
  const parts = path.relative(dir, file).split(path.sep);
  if (parts.length < 2 || parts[0].toLowerCase() !== 'tests' || parts.slice(1, -1).includes('lib') || !/\.asmo$/i.test(file)) { return undefined; }
  return parts.slice(1).join('/').replace(/\.asmo$/i, '');
}

// how a file is built: with the project it belongs to, or alone. The program of a test can
// be run alone, too: then its output is seen.
function planOf(file, command, more = []) {
  const rest = more.length ? ['--', ...more] : [];
  const dir = projectOf(file);
  if (dir && !(command === 'run' && testName(dir, file))) { return { args: [command, ...rest], cwd: dir, name: path.basename(dir) }; }
  const cwd = dir || path.dirname(file);
  const name = path.relative(cwd, file);
  return { args: dir || more.length ? [command, '--file', name, ...rest] : [command, name], cwd, name: path.basename(file) };
}

// `a "b c" d` -> three arguments
const words = (text) => (text.match(/"[^"]*"|\S+/g) || []).map((w) => w.replace(/^"(.*)"$/, '$1'));

function taskOf(exe, args, cwd, name, scope = vscode.TaskScope.Workspace) {
  // paths in messages start at the folder it runs in
  const root = (vscode.workspace.workspaceFolders || []).some((f) => f.uri.fsPath.toLowerCase() === cwd.toLowerCase());
  const task = new vscode.Task({ type: 'asmora', command: args[0], args: args.slice(1), project: cwd }, scope, `${args[0]} ${name}`, 'Asmora', new vscode.ProcessExecution(exe, args, { cwd }), root ? ['$asmora'] : []);
  if (args[0] === 'build') { task.group = vscode.TaskGroup.Build; }
  if (args[0] === 'test') { task.group = vscode.TaskGroup.Test; }
  task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, panel: vscode.TaskPanelKind.Dedicated, clear: true, focus: true, showReuseMessage: false };
  return task;
}

// before a program is started: the folder is trusted, there is a compiler, files are saved
async function ready(server) {
  if (!vscode.workspace.isTrusted) {
    const choice = await vscode.window.showErrorMessage('Programs are only started from folders that you trust.', 'Manage Trust');
    if (choice) { vscode.commands.executeCommand('workbench.trust.manage'); }
    return undefined;
  }
  const exe = await server.compiler();
  if (!exe) { return undefined; }
  for (const d of vscode.workspace.textDocuments) {
    const ours = d.languageId === 'asmora' || path.basename(d.uri.fsPath).toLowerCase() === 'asmora.toml';
    if (ours && d.isDirty && !d.isUntitled && !(await d.save())) { return undefined; }
  }
  return exe;
}

// every project of the workspace
async function projects() {
  const found = await vscode.workspace.findFiles('**/asmora.toml', '**/{build,packages,node_modules}/**');
  return found.filter((u) => u.scheme === 'file').map((u) => path.dirname(u.fsPath)).sort();
}

// server.compiler() gives the path of asmora.exe or tells the user what is missing
function commands(server) {
  const complain = (text) => { vscode.window.showErrorMessage(text); };

  // what a command is about: the file it was called for, the one in the editor, or the only project
  const place = async (uri) => {
    const editor = vscode.window.activeTextEditor;
    const d = uri ? vscode.workspace.textDocuments.find((x) => x.uri.toString() === uri.toString()) : editor && editor.document;
    if (d && d.isUntitled && d.languageId === 'asmora') {
      complain('Save the file first.');
      vscode.commands.executeCommand('workbench.action.files.saveAs');
      return undefined;
    }
    if (uri) { return uri.fsPath; }
    if (d && d.uri.scheme === 'file' && (d.languageId === 'asmora' || projectOf(d.uri.fsPath))) { return d.uri.fsPath; }
    const all = await projects();
    if (all.length === 1) { return all[0]; }
    complain('Open an Asmora file (.asmo) first.');
    return undefined;
  };

  const compile = (command, more) => async (uri) => {
    const file = await place(uri);
    if (!file) { return; }
    const exe = await ready(server);
    if (!exe) { return; }
    const plan = planOf(file, command, more);
    await vscode.tasks.executeTask(taskOf(exe, plan.args, plan.cwd, plan.name));
  };

  // for commands that need a project
  const inProject = async () => {
    const file = await place();
    const dir = file && projectOf(file);
    if (file && !dir) { complain('This needs a project: a folder with asmora.toml. "Asmora: New Project..." makes one.'); }
    return dir;
  };

  let before = '';
  const withArguments = async (uri) => {
    const text = await vscode.window.showInputBox({ prompt: 'Arguments for the program; one with blanks in "quotes"', value: before });
    if (text === undefined) { return; }
    before = text;
    await compile('run', words(text))(uri);
  };

  const test = async () => {
    const dir = await inProject();
    const exe = dir && await ready(server);
    if (exe) { await vscode.tasks.executeTask(taskOf(exe, ['test'], dir, path.basename(dir))); }
  };

  const add = async () => {
    const dir = await inProject();
    if (!dir) { return; }
    const text = await vscode.window.showInputBox({
      prompt: `Package for ${path.basename(dir)}: owner/repository on GitHub, or the path of a folder like ../name`, placeHolder: 'owner/repository',
      validateInput: (v) => (v.trim() && !v.trim().startsWith('-') ? undefined : 'owner/repository, or a folder'),
    });
    const what = text && text.trim();
    if (!what) { return; }
    const exe = await ready(server);
    if (!exe) { return; }
    const folder = /^\.|^[A-Za-z]:|\\/.test(what);
    await vscode.tasks.executeTask(taskOf(exe, folder ? ['add', '--path', what] : ['add', what], dir, what));
  };

  const create = async () => {
    const exe = await server.compiler();
    if (!exe) { return; }
    const kind = await vscode.window.showQuickPick([
      { label: '$(play) Program', description: 'something that runs', args: [] },
      { label: '$(library) Library', description: 'something other projects use', args: ['--lib'] },
    ], { title: 'New Asmora Project' });
    if (!kind) { return; }
    const name = await vscode.window.showInputBox({
      prompt: 'Name of the new project', value: 'hello',
      validateInput: (v) => (/^[a-z][a-z0-9_-]*$/.test(v) ? undefined : 'small letters, digits, - and _, a letter first'),
    });
    if (!name) { return; }
    const where = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, openLabel: 'Make the project here' });
    if (!where || !where.length) { return; }
    const error = await new Promise((done) => execFile(exe, ['new', name, ...kind.args], { cwd: where[0].fsPath, windowsHide: true }, (e, out, err) => done(e ? (err || out || e.message).trim() : '')));
    if (error) { complain(error); return; }
    await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(path.join(where[0].fsPath, name)));
  };

  const newFile = async () => {
    const d = await vscode.workspace.openTextDocument({ language: 'asmora', content: 'process main() {\n    io.println("Hello!");\n}\n' });
    await vscode.window.showTextDocument(d);
  };

  const menu = async () => {
    const choice = await vscode.window.showQuickPick([
      { label: '$(play) Run', command: 'asmora.run' }, { label: '$(tools) Build', command: 'asmora.build' },
      { label: '$(search) Check for Errors', command: 'asmora.check' }, { label: '$(beaker) Test', command: 'asmora.test' },
      { label: '$(package) Add Package...', command: 'asmora.addPackage' }, { label: '$(new-folder) New Project...', command: 'asmora.newProject' },
      { label: '$(book) Documentation', command: 'asmora.docs' }, { label: '$(output) Show Language Server Log', command: 'asmora.showLog' },
      { label: '$(refresh) Restart Language Server', command: 'asmora.restartServer' },
    ], { title: 'Asmora' });
    if (choice) { await vscode.commands.executeCommand(choice.command); }
  };

  const provider = {
    provideTasks: async () => {
      if (!vscode.workspace.isTrusted) { return []; }
      const exe = compilerOf(server.path);
      if (!exe) { return []; }
      const out = [];
      for (const dir of await projects()) {
        for (const args of [['run'], ['build'], ['build', '--release'], ['check'], ['test']]) { out.push(taskOf(exe, args, dir, [...args.slice(1), path.basename(dir)].join(' '))); }
      }
      return out;
    },
    // one that is written in tasks.json
    resolveTask: (t) => {
      const exe = compilerOf(server.path);
      const d = t.definition;
      const folder = t.scope && t.scope.uri ? t.scope : (vscode.workspace.workspaceFolders || [])[0];
      if (!exe || !folder || !vscode.workspace.isTrusted) { return undefined; }
      const made = taskOf(exe, [d.command, ...(d.args || [])], path.resolve(folder.uri.fsPath, d.project || '.'), t.name, t.scope);
      made.definition = d;                  // VS Code compares it
      return made;
    },
  };

  const c = vscode.commands;
  return [
    c.registerCommand('asmora.run', compile('run')),
    c.registerCommand('asmora.runWithArguments', withArguments),
    c.registerCommand('asmora.build', compile('build')),
    c.registerCommand('asmora.check', compile('check')),
    c.registerCommand('asmora.test', test),
    c.registerCommand('asmora.addPackage', add),
    c.registerCommand('asmora.newProject', create),
    c.registerCommand('asmora.newFile', newFile),
    c.registerCommand('asmora.menu', menu),
    vscode.tasks.registerTaskProvider('asmora', provider),
  ];
}

module.exports = { commands, compilerOf, planOf, projectOf, projects, testName, ready, words };
