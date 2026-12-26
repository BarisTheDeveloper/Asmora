// The buttons Run and Build, and new projects: they start the compiler that belongs to the
// language server, in the terminal of VS Code. No shell, so no name of a file needs quotes.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const vscode = require('vscode');

const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } };

// asmora.exe is beside the server, or one folder above it in a checkout of Asmora
function compilerOf(server) {
  if (!server) { return undefined; }
  const dir = path.dirname(server);
  return [path.join(dir, 'asmora.exe'), path.join(dir, '..', 'asmora.exe')].find(isFile);
}

// how a file is built: with the project it belongs to, or alone
function planOf(file, command) {
  for (let dir = path.dirname(file); ; dir = path.dirname(dir)) {
    if (isFile(path.join(dir, 'asmora.toml'))) { return { args: [command], cwd: dir, name: path.basename(dir) }; }
    if (dir === path.dirname(dir)) { break; }
  }
  return { args: [command, path.basename(file)], cwd: path.dirname(file), name: path.basename(file) };
}

function start(exe, args, cwd, name) {
  const task = new vscode.Task({ type: 'asmora', command: args[0] }, vscode.TaskScope.Workspace, `${args[0]} ${name}`, 'Asmora', new vscode.ProcessExecution(exe, args, { cwd }), []);
  task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, panel: vscode.TaskPanelKind.Dedicated, clear: true, focus: true, showReuseMessage: false };
  return vscode.tasks.executeTask(task);
}

// server.compiler() gives the path of asmora.exe or tells the user what is missing
function commands(server) {
  const compile = (command) => async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== 'asmora') { vscode.window.showErrorMessage('Open an Asmora file (.asmo) first.'); return; }
    if (!vscode.workspace.isTrusted) {
      const choice = await vscode.window.showErrorMessage('Programs are only started from folders that you trust.', 'Manage Trust');
      if (choice) { vscode.commands.executeCommand('workbench.trust.manage'); }
      return;
    }
    const exe = await server.compiler();
    if (!exe) { return; }
    if (editor.document.isUntitled) { vscode.window.showErrorMessage('Save the file first.'); vscode.commands.executeCommand('workbench.action.files.saveAs'); return; }
    for (const d of vscode.workspace.textDocuments) { if (d.isDirty && d.languageId === 'asmora' && !d.isUntitled) { if (!(await d.save())) { return; } } }
    const plan = planOf(editor.document.uri.fsPath, command);
    await start(exe, plan.args, plan.cwd, plan.name);
  };
  const create = async () => {
    const exe = await server.compiler();
    if (!exe) { return; }
    const name = await vscode.window.showInputBox({
      prompt: 'Name of the new project', value: 'hello',
      validateInput: (v) => (/^[a-z][a-z0-9_-]*$/.test(v) ? undefined : 'small letters, digits, - and _, a letter first'),
    });
    if (!name) { return; }
    const where = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, openLabel: 'Make the project here' });
    if (!where || !where.length) { return; }
    const error = await new Promise((done) => execFile(exe, ['new', name], { cwd: where[0].fsPath, windowsHide: true }, (e, out, err) => done(e ? (err || out || e.message).trim() : '')));
    if (error) { vscode.window.showErrorMessage(error); return; }
    await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(path.join(where[0].fsPath, name)));
  };
  return [
    vscode.commands.registerCommand('asmora.run', compile('run')),
    vscode.commands.registerCommand('asmora.build', compile('build')),
    vscode.commands.registerCommand('asmora.newProject', create),
  ];
}

module.exports = { commands, compilerOf, planOf };
