// Where the language server is. No path is built in.
'use strict';
const fs = require('fs');
const path = require('path');

const SERVER = 'asmora-lsp.exe';

function isFile(f) { try { return fs.statSync(f).isFile(); } catch (e) { return false; } }

// what a path may stand for: the server, a compiler beside it, a folder with either
function near(p) {
  const dir = /\.exe$/i.test(p) ? path.dirname(p) : p;
  const all = [path.join(dir, SERVER), path.join(dir, 'self', SERVER), path.join(dir, 'build', 'self', SERVER)];
  if (path.basename(p).toLowerCase() === SERVER || (isFile(p) && !/^asmorac?\.exe$/i.test(path.basename(p)))) { all.unshift(p); }
  return all;
}

// { path, from } or { error }; folders: those of the workspace, trusted: may a program
// be started from them?
function findServer({ setting, folders, trusted, env }) {
  const tried = [];
  const first = (candidates) => { for (const c of candidates) { tried.push(c); if (isFile(c)) { return c; } } return undefined; };
  if (setting) {
    const wanted = setting.trim().replace(/^"(.*)"$/, '$1').replace(/\$\{workspaceFolder\}/g, folders[0] || '');
    const places = path.isAbsolute(wanted) ? [wanted] : folders.map((f) => path.join(f, wanted));
    for (const p of places) { const found = first(near(path.normalize(p))); if (found) { return { path: found, from: 'the setting asmora.server.path' }; } }
    return { error: `asmora.server.path is '${setting}', but there is no ${SERVER} there.`, tried };
  }
  const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH');
  for (const raw of (key ? env[key] : '').split(path.delimiter)) {
    const dir = raw.trim().replace(/^"(.*)"$/, '$1');
    if (!path.isAbsolute(dir)) { continue; }
    const c = [path.join(dir, SERVER)];
    if (isFile(path.join(dir, 'asmora.exe')) || isFile(path.join(dir, 'asmorac.exe'))) { c.push(path.join(dir, 'self', SERVER)); }
    const found = first(c);
    if (found) { return { path: found, from: 'PATH' }; }
  }
  // where the installer puts it: VS Code may have been open then, and has the old PATH
  for (const [name, ...folder] of [['PROGRAMFILES', 'Asmora'], ['LOCALAPPDATA', 'Programs', 'Asmora']]) {
    const k = Object.keys(env).find((x) => x.toUpperCase() === name);
    if (!k || !path.isAbsolute(env[k])) { continue; }
    const found = first([path.join(env[k], ...folder, 'bin', SERVER)]);
    if (found) { return { path: found, from: 'the installed Asmora' }; }
  }
  if (trusted) {
    for (const f of folders) { const found = first([path.join(f, 'build', 'self', SERVER)]); if (found) { return { path: found, from: 'the workspace' }; } }
  }
  return { error: `The Asmora language server (${SERVER}) was not found. Set asmora.server.path, or add its folder to PATH.`, tried, missing: true };
}

module.exports = { findServer, SERVER };
