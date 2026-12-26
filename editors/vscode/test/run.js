// Tests of the extension without VS Code: node editors/vscode/test/run.js [--verbose]
// The module `vscode` is a stand-in (mock.js); the language server is the real one.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { make, Uri, Position } = require('./mock');
const { load } = require('./textmate');

const EXT = path.resolve(__dirname, '..');
const ROOT = path.resolve(EXT, '..', '..');
const SERVER = process.env.ASMORA_LSP || path.join(ROOT, 'build', 'self', 'asmora-lsp.exe');
const W = path.join(ROOT, 'build', 'vscode_tmp');
const verbose = process.argv.includes('--verbose');
let pass = 0;
let fail = 0;
function ok(name, good, detail) {
  if (good) { pass++; if (verbose) { console.log(`ok   vscode/${name}`); } return; }
  fail++;
  console.log(`FAIL vscode/${name}`);
  if (detail !== undefined) { console.log('     ' + JSON.stringify(detail).slice(0, 1200)); }
}
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), { want, got });
const json = (f) => JSON.parse(fs.readFileSync(path.join(EXT, f), 'utf8'));
async function until(what, f, time = 10000) {
  const end = Date.now() + time;
  while (Date.now() < end) { const r = f(); if (r) { return r; } await new Promise((d) => setTimeout(d, 10)); }
  throw new Error(`waited too long for ${what}`);
}
function write(name, text) {
  const f = path.join(W, name);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  return f;
}
function running(pid) { try { process.kill(pid, 0); return true; } catch (e) { return false; } }

// the extension in an editor; its server is stopped afterwards
async function editor(options, run) {
  const e = make(options);
  const ext = e.extension(path.join(EXT, 'src', 'extension.js'));
  const context = { subscriptions: [], extension: { packageJSON: json('package.json') } };
  const api = await ext.activate(context);
  e.server = api.server;
  try { await run(e); } finally {
    const pid = api.server.live && api.server.live.child && api.server.live.child.pid;
    await ext.deactivate();
    for (const s of context.subscriptions) { s.dispose(); }
    if (pid) { ok(`${options.name}/server_gone`, !running(pid)); }
  }
}

// ---------------------------------------------------------------- manifest ---
function manifest() {
  const p = json('package.json');
  same('manifest/language', p.contributes.languages.map((l) => [l.id, l.extensions || l.filenames]), [['asmora', ['.asmo']], ['asmora-toml', ['asmora.toml', 'asmora.lock']]]);
  for (const f of [p.main, ...p.contributes.languages.map((l) => l.configuration), ...p.contributes.grammars.map((g) => g.path), ...p.contributes.walkthroughs[0].steps.map((s) => s.media.markdown)]) { ok(`manifest/${path.basename(f)}`, fs.existsSync(path.join(EXT, f))); }
  same('manifest/activation', p.activationEvents, ['onLanguage:asmora', 'workspaceContains:asmora.toml', 'workspaceContains:*/asmora.toml', 'onTaskType:asmora', ...['newProject', 'newFile', 'menu', 'welcome', 'docs'].map((c) => `onCommand:asmora.${c}`)]);
  const icons = p.contributes.languages[0].icon;
  for (const f of [p.icon, icons.light, icons.dark]) { ok(`manifest/${path.basename(f)}`, fs.existsSync(path.join(EXT, f))); }
  const png = fs.readFileSync(path.join(EXT, p.icon));
  same('manifest/icon_size', [png.toString('latin1', 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)], ['PNG', 256, 256]);
  const known = p.contributes.commands.map((c) => c.command);
  ok('manifest/menus', [...Object.values(p.contributes.menus).flat(), ...p.contributes.keybindings].every((m) => known.includes(m.command)));
  // what a text leads to exists
  const linked = JSON.stringify([p.contributes.walkthroughs, p.contributes.viewsWelcome]).match(/(?:command|onCommand):asmora\.\w+/g).map((c) => c.replace(/^.*:/, ''));
  ok('manifest/links', linked.length > 8 && linked.every((c) => known.includes(c)), linked);
  ok('manifest/no_packages', !p.dependencies && !p.devDependencies && !fs.existsSync(path.join(EXT, 'node_modules')));
  const sources = fs.readdirSync(path.join(EXT, 'src')).map((f) => fs.readFileSync(path.join(EXT, 'src', f), 'utf8')).join('\n');
  const used = [...sources.matchAll(/settings\(\)\.get\('([\w.]+)'/g)].map((m) => `asmora.${m[1]}`);
  same('manifest/settings', [...new Set(used)].sort(), Object.keys(p.contributes.configuration.properties).sort());
  const commands = [...sources.matchAll(/registerCommand\('([\w.]+)'/g)].map((m) => m[1]);
  same('manifest/commands', commands.sort(), p.contributes.commands.map((c) => c.command).sort());
  ok('manifest/no_developer_paths', !/[A-Za-z]:[\\/]{1,2}\w/.test(sources.replace(/https?:\/\/\S+/g, '')) && !/Users/.test(sources));
}

function packaging() {
  const out = path.join(W, 'asmora.vsix');
  const run = () => execFileSync(process.execPath, [path.join(ROOT, 'tools', 'package_vscode.js'), out]);
  run();
  const first = fs.readFileSync(out);
  // Windows' own tar reads zip files and checks their sums
  const tar = path.join(process.env.SystemRoot, 'System32', 'tar.exe');
  const names = execFileSync(tar, ['-tf', out]).toString().trim().split(/\r?\n/);
  ok('package/files', ['[Content_Types].xml', 'extension.vsixmanifest', 'extension/package.json', 'extension/src/extension.js', 'extension/syntaxes/asmora.tmLanguage.json', 'extension/toml-configuration.json', 'extension/media/run.md'].every((n) => names.includes(n))
    && !names.some((n) => /(^|\/)test\//.test(n) || n.includes('mock')), names);
  const text = execFileSync(tar, ['-xOf', out, 'extension/src/client.js']).toString();
  ok('package/content', text === fs.readFileSync(path.join(EXT, 'src', 'client.js'), 'utf8').replace(/\r\n/g, '\n'));
  run();
  ok('package/repeatable', first.equals(fs.readFileSync(out)));
}

function language() {
  const l = json('language-configuration.json');
  same('language/comments', l.comments, { lineComment: '//', blockComment: ['/*', '*/'] });
  same('language/brackets', l.brackets.map((b) => b.join('')), ['{}', '[]', '()']);
  const up = new RegExp(l.indentationRules.increaseIndentPattern);
  const down = new RegExp(l.indentationRules.decreaseIndentPattern);
  const lines = [['process main() {', 1, 0], ['    if (a) {   // why', 1, 0], ['    } else {', 1, 1], ['}', 0, 1], ['struct P { Int x; }', 0, 0], ['    Int a = 1;', 0, 0]];
  same('language/indentation', lines.map(([t]) => [t, up.test(t) ? 1 : 0, down.test(t) ? 1 : 0]), lines);
}

// ----------------------------------------------------------------- grammar ---
function grammar() {
  const tokenize = load(json('syntaxes/asmora.tmLanguage.json'));
  const scope = (text, word, nth = 0) => {
    const all = tokenize(text).flat().filter((t) => t.text === word);
    return all[nth] ? all[nth].scopes.slice(1).map((s) => s.replace(/\.asmora$/, '')).join(' ') : 'not a token';
  };
  const cases = [
    ['process add(Int left) -> Int {', 'process', 'storage.type.function'], ['process add(Int left) -> Int {', 'add', 'entity.name.function'],
    ['process add(Int left) -> Int {', 'Int', 'support.type.primitive'], ['process add(Int left) -> Int {', 'left', 'variable.other'],
    ['process add(Int left) -> Int {', '->', 'keyword.operator.arrow'], ['process add(Point p, Int b) {', 'Point', 'entity.name.type'],
    ['struct Point { Int x; }', 'struct', 'storage.type.struct'], ['struct Point { Int x; }', 'Point', 'entity.name.type.struct'],
    ['pub const Int A = 1;', 'pub', 'storage.modifier.visibility'], ['priv global Int A;', 'global', 'storage.modifier'], ['prot process f() {', 'prot', 'storage.modifier.visibility'],
    ['pub const Int A = 1;', 'const', 'storage.modifier'], ['Point[3] all;', 'Point', 'entity.name.type'], ['Point p = q;', 'Point', 'entity.name.type'],
    ['Ptr[Point] p = new Point;', 'Ptr', 'support.type.pointer'], ['Ptr[Point] p = new Point;', 'Point', 'entity.name.type'], ['Ptr[Point] p = new Point;', 'new', 'keyword.operator.memory'],
    ['x = new Point;', 'Point', 'entity.name.type'], ['delete p;', 'delete', 'keyword.operator.memory'], ['p = null;', 'null', 'constant.language.null'],
    ['#use std.math', 'use', 'keyword.control.import'], ['#use std.math', '#', 'keyword.control.import'], ['#use std.math', 'std.math', 'entity.name.namespace'],
    ['#use "lib/a.asmo"', '"', 'string.quoted.double'], ['#use "lib/a.asmo"', 'lib/a.asmo', 'string.quoted.double'],
    ['Int use = 1;', 'use', 'variable.other'], ['if (a == true) { }', 'if', 'keyword.control'], ['if (a == true) { }', 'true', 'constant.language.boolean'],
    ['if (a == true) { }', '==', 'keyword.operator.comparison'], ['return x;', 'return', 'keyword.control'], ['return x;', 'x', 'variable.other'],
    ['io.println(a);', 'io', 'support.module'], ['io.println(a);', 'println', 'support.function.io'], ['io.print(a);', 'print', 'support.function.io'],
    ['f(1);', 'f', 'entity.name.function.call'], ['math.abs(1);', 'abs', 'entity.name.function.call'], ['p.x = 1;', 'x', 'variable.other.member'], ['p.x = 1;', '.', 'punctuation.accessor'],
    ['a = 12;', '12', 'constant.numeric.integer'], ['a = 1.50;', '1.50', 'constant.numeric.float'], ['a1 = 2;', 'a1', 'variable.other'],
    ['a = "x // y"; // z', 'x // y', 'string.quoted.double'], ['a = "x // y"; // z', '// z', 'comment.line.double-slash'],
    ['a = "x\\n";', '\\n', 'string.quoted.double constant.character.escape'], ['a = "x\\q";', '\\q', 'string.quoted.double invalid.illegal.escape'],
    ['a = "x\\\\"; b = 1;', 'b', 'variable.other'], ['a = "\\""; b = 1;', 'b', 'variable.other'], ["c = '\\''; b = 1;", 'b', 'variable.other'], ["c = 'x';", 'x', 'string.quoted.single'],
    ['a = "open\nb = 1;', 'b', 'variable.other'], ['/* a\n b */ c = 1;', ' b ', 'comment.block'], ['/* a\n b */ c = 1;', 'c', 'variable.other'], ['/* "a */ b;', 'b', 'variable.other'],
    ['"/*"; b;', 'b', 'variable.other'], ['class x;', 'class', 'keyword.other.reserved'], ['a <<= 1;', '<<=', 'keyword.operator.assignment.compound'], ['a << 1;', '<<', 'keyword.operator.shift'],
    ['a && !b', '&&', 'keyword.operator.logical'], ['a && !b', '!', 'keyword.operator.logical'], ['i++', '++', 'keyword.operator.increment'], ['a % ~b', '~', 'keyword.operator.bitwise'],
    ['"a ${b} c";', 'a ', 'string.quoted.double'], ['"a ${b} c";', '${', 'string.quoted.double meta.embedded punctuation.section.embedded.begin'], ['"a ${b} c";', 'b', 'string.quoted.double meta.embedded variable.other'],
    ['"a ${b} c";', ' c', 'string.quoted.double'], ['"${f("x")}"; b;', 'x', 'string.quoted.double meta.embedded string.quoted.double'], ['"${f("x")}"; b;', 'b', 'variable.other'],
    ['"\\${b}"', '\\$', 'string.quoted.double constant.character.escape'], ['"${a\nb;', 'b', 'variable.other'], ['"${a\nb;', 'a', 'string.quoted.double meta.embedded variable.other'],
    ['let x = 1;', 'let', 'storage.type.let'], ['let x = 1;', 'x', 'variable.other'], ['let = 1;', 'let', 'variable.other'], ['const X = 1;', 'X', 'variable.other'],
    ['for each (x in xs) { }', 'for each', 'keyword.control'], ['for each (x in xs) { }', 'in', 'keyword.control.in'], ['for each (x in "ab") { }', 'x', 'variable.other'],
    ['enum Color { Red }', 'enum', 'storage.type.enum'], ['enum Color { Red }', 'Color', 'entity.name.type.enum'], ['switch (x) { case Red: }', 'switch', 'keyword.control'], ['switch (x) { case Red: }', 'case', 'keyword.control'], ['default:', 'default', 'keyword.control'],
    ['Int in = 1;', 'in', 'variable.other'], ['for each (Int in in xs) { }', 'xs', 'variable.other'], ['for (each;', 'each', 'keyword.other.reserved'],
    ['processor = 1;', 'processor', 'variable.other'], ['iff = 1;', 'iff', 'variable.other'], ['Integer = 1;', 'Integer', 'variable.other'],
  ];
  for (const [text, word, want] of cases) { const got = scope(text, word); ok(`grammar/${text.replace(/\s+/g, ' ')}/${word}`, got === want, { want, got }); }

  const toml = load(json('syntaxes/asmora-toml.tmLanguage.json'));
  const part = (text, word) => { const t = toml(text).flat().find((x) => x.text === word); return t ? t.scopes[t.scopes.length - 1].replace('.asmora-toml', '') : 'not a token'; };
  for (const [text, word, want] of [['[build.debug] # x', 'build.debug', 'entity.name.section'], ['[a] # x', '# x', 'comment.line.number-sign'], ['name = "a # b"', 'name', 'variable.other.key'], ['name = "a # b"', 'a # b', 'string.quoted.double'],
    ['optimize = true', 'true', 'constant.language.boolean'], ['indent = 4', '4', 'constant.numeric.integer'], ['x = { git = "a/b" }', 'git', 'variable.other.key']]) { ok(`grammar/toml/${text}/${word}`, part(text, word) === want, part(text, word)); }

  // every token of every source of this repository gets the kind it has for the lexer
  const sources = fs.readFileSync(path.join(ROOT, 'selfhost', '10_lexer.asmo'), 'utf8');
  const words = [...sources.slice(sources.indexOf('process kw_name'), sources.indexOf('global String[65536] NAMES')).matchAll(/return "(\w+)"/g)].map((m) => m[1]);
  same('grammar/keywords_of_the_lexer', words.length, 47);
  const kind = (t) => {
    const s = t.scopes.slice(t.scopes.lastIndexOf('meta.embedded.asmora') + 1);       // in `${}`: what it is there
    return (s.find((x) => /^(comment|string)\./.test(x)) || s[s.length - 1]).split('.')[0];
  };
  const all = [];
  const walk = (d) => { for (const n of fs.readdirSync(d)) { const f = path.join(d, n); if (fs.statSync(f).isDirectory()) { walk(f); } else if (n.endsWith('.asmo')) { all.push(f); } } };
  for (const d of ['selfhost', 'lsp', 'std', 'tests/run', 'tests/runtime', 'tests/warnings', 'tests/lifetime', 'tests/modules', 'tests/std']) { walk(path.join(ROOT, d)); }
  const wrong = [];
  let count = 0;
  for (const f of all) {
    const text = fs.readFileSync(f, 'utf8');
    const byLine = tokenize(text);
    const lines = text.split(/\r\n|\r|\n/);
    // the lexer's own rules, over the whole text
    const re = /\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|\$(?!\{)|[^"\\\r\n$])*(?:"|\$\{)|'(?:\\.|[^'\\\r\n])*'|[A-Za-z_]\w*|\d+(?:\.\d+)?|[^\s\w]/g;
    let line = 0;
    let begin = 0;
    let from = 0;
    let m;
    let before = '';
    const open = [];                                 // per `${`: the braces open in it
    const behind = /\}(?:\\.|\$(?!\{)|[^"\\\r\n$])*(?:"|\$\{)/y;
    while ((m = re.exec(text))) {
      let piece = false;                             // `} text` behind a value
      if (open.length && m[0] === '{') { open[open.length - 1]++; }
      if (open.length && m[0] === '}' && --open[open.length - 1] < 0) {
        behind.lastIndex = m.index;
        m = behind.exec(text);
        re.lastIndex = behind.lastIndex;
        open.pop();
        piece = true;
      }
      if ((m[0][0] === '"' || piece) && m[0].endsWith('${')) { open.push(0); }
      for (let i = from; i < m.index; i++) { if (text[i] === '\n' || (text[i] === '\r' && text[i + 1] !== '\n')) { line++; begin = i + 1; } }
      from = m.index;
      const col = m.index - begin;
      const t = byLine[line].find((x) => x.start <= col && col < x.start + x.text.length);
      const c = m[0][0];
      let want;
      if (piece) { want = ['punctuation']; }
      else if (m[0].startsWith('//') || m[0].startsWith('/*')) { want = ['comment']; }
      else if (c === '"' || c === "'") { want = ['string']; }
      else if (/\d/.test(c)) { want = ['constant']; }
      else if (words.includes(m[0])) { want = ['keyword', 'storage', 'constant', 'support']; }
      else if (/\w/.test(c)) { want = before === '#' ? ['keyword'] : m[0] === 'let' ? ['storage', 'variable'] : m[0] === 'in' ? ['keyword', 'variable'] : ['variable', 'entity', 'support']; }
      else if (c === '.') { want = ['punctuation', 'entity']; }
      else if (/[(){}[\],;#:+\-*/%&|^~!=<>]/.test(c)) { want = ['keyword', 'punctuation']; }
      else { want = ['source']; }                    // no token of the language
      const got = t ? kind(t) : 'nothing';
      if (!want.includes(got)) { wrong.push(`${path.relative(ROOT, f)}:${line + 1}: ${m[0].slice(0, 20)} is ${got}`); }
      before = m[0];
      count++;
    }
    if (lines.length !== byLine.length) { wrong.push(f); }
  }
  ok('grammar/repository', wrong.length === 0 && count > 100000, { count, wrong: wrong.slice(0, 5) });
}

// ------------------------------------------------------- finding the server ---
function finding() {
  const { findServer } = require('../src/find');
  const a = write('find/bin dir/asmora-lsp.exe', '');
  const b = write('find/asmora/build/self/asmora-lsp.exe', '');
  write('find/asmora/build/asmora.exe', '');
  const d = (n) => path.join(W, 'find', n);
  const find = (o) => { const r = findServer(Object.assign({ setting: '', folders: [], trusted: true, env: {} }, o)); return r.path; };
  same('find/exe', find({ setting: a }), a);
  same('find/folder', find({ setting: d('bin dir') }), a);
  same('find/quotes_and_slashes', find({ setting: `"${a.replace(/\\/g, '/')}"` }), a);
  same('find/compiler', find({ setting: d('asmora/build/asmora.exe') }), b);
  same('find/repository', find({ setting: d('asmora') }), b);
  same('find/relative', find({ setting: 'bin dir', folders: [d('nothing'), d('.')] }), a);
  same('find/workspace_variable', find({ setting: '${workspaceFolder}\\bin dir', folders: [d('.')] }), a);
  same('find/path', find({ env: { Path: `relative;;"${d('bin dir')}";${d('asmora/build')}` } }), a);
  same('find/path_with_compiler', find({ env: { PATH: d('asmora/build') } }), b);
  same('find/workspace', find({ folders: [d('nothing'), d('asmora')] }), b);
  const installed = write('find/local/Programs/Asmora/bin/asmora-lsp.exe', '');
  same('find/installed', find({ env: { LOCALAPPDATA: d('local') }, trusted: false }), installed);
  const everybody = write('find/program files/Asmora/bin/asmora-lsp.exe', '');
  same('find/installed_for_all', find({ env: { LOCALAPPDATA: d('local'), ProgramFiles: d('program files') }, trusted: false }), everybody);
  same('find/path_before_installed', find({ env: { PATH: d('bin dir'), LocalAppData: d('local') } }), a);
  same('find/not_from_untrusted', find({ folders: [d('asmora')], trusted: false }), undefined);
  same('find/wrong_setting_is_an_error', find({ setting: d('no'), env: { PATH: d('bin dir') } }), undefined);
  ok('find/error', /asmora\.server\.path/.test(findServer({ setting: '', folders: [], trusted: true, env: {} }).error));
}

// --------------------------------------------------------------- the editor ---
async function features() {
  const lib = write('one/lib.asmo', '// Doubles.\npub process twice(Int n) -> Int { return 2 * n; }\n');
  const main = write('one/main file \u00e4.asmo', '#use "lib.asmo"\nstruct P { Int x; }\nprocess main( ) {\n    P p;\n    p.x = twice(1);\n    io.println(p.x);\n}\n');
  await editor({ name: 'features', folders: [path.join(W, 'one')], config: { 'asmora.server.path': SERVER, 'asmora.diagnostics.delay': 0 } }, async (e) => {
    const P = e.seen.providers;
    const token = { onCancellationRequested: () => ({ dispose() {} }) };
    const d = e.open(main);
    const problems = () => e.seen.diagnostics.get(d.uri.toString());
    await until('diagnostics', problems);
    same('features/no_problems', problems(), []);
    ok('features/status', e.seen.status.includes('$(check)'), e.seen.status);
    e.insert(d, 5, 18, 'q');
    const bad = await until('an error', () => problems() && problems().length && problems());
    same('features/diagnostic', [bad[0].code, bad[0].source, bad[0].severity, bad[0].range.start], ['E0112', 'Asmora', 0, { line: 5, character: 17 }]);
    e.replace(d, d.text.replace('p.xq', 'p.x'));
    await until('no error', () => problems() && problems().length === 0);
    const c = await P.CompletionItem.provideCompletionItems(d, new Position(4, 6), token);
    same('features/completion', c.items.map((i) => [i.label, i.kind, i.detail]), [['x', 4, 'Int']]);
    same('features/triggers', P['CompletionItem/args'].slice(2), ['.', '"', '/', '#']);
    const h = await P.Hover.provideHover(d, new Position(4, 12), token);
    ok('features/hover', h.contents.value.includes('Doubles.') && h.range.start.character === 10, h);
    const def = await P.Definition.provideDefinition(d, new Position(4, 12), token);
    same('features/definition', [def.uri.fsPath.toLowerCase(), def.range.start.line], [lib.toLowerCase(), 1]);
    same('features/references', (await P.Reference.provideReferences(d, new Position(4, 12), { includeDeclaration: false }, token)).length, 1);
    same('features/highlight', (await P.DocumentHighlight.provideDocumentHighlights(d, new Position(3, 6), token)).length, 3);
    const pre = await P.Rename.prepareRename(d, new Position(4, 12), token);
    same('features/prepare_rename', pre.placeholder, 'twice');
    const r = await P.Rename.provideRenameEdits(d, new Position(4, 12), 'double_it', token);
    same('features/rename', [...r.files.keys()].map((u) => path.basename(Uri.parse(u).fsPath)).sort(), ['lib.asmo', 'main file \u00e4.asmo']);
    const refused = await P.Rename.provideRenameEdits(d, new Position(4, 12), 'while', token).then(() => '', (x) => x.message);
    ok('features/rename_refused', refused.includes('keyword'), refused);
    const s = await P.SignatureHelp.provideSignatureHelp(d, new Position(4, 16), token);
    same('features/signature', [s.signatures[0].label, s.activeParameter], ['pub process twice(Int n) -> Int', 0]);
    ok('features/symbols', (await P.DocumentSymbol.provideDocumentSymbols(d, token)).some((x) => x.name === 'P' && x.children[0].name === 'x'));
    ok('features/workspace_symbols', (await P.WorkspaceSymbol.provideWorkspaceSymbols('twice', token)).some((x) => x.name === 'twice'));
    same('features/format', (await P.Formatting.provideDocumentFormattingEdits(d, { tabSize: 4, insertSpaces: true }, token)).map((x) => x.newText), ['']);
    const whole = { start: new Position(0, 0), end: new Position(1, 0) };
    same('features/format_range', await P.RangeFormatting.provideDocumentRangeFormattingEdits(d, whole, { tabSize: 4, insertSpaces: true }, token), []);
    const t = await P.SemanticTokens.provideDocumentSemanticTokens(d, token);
    ok('features/semantic_tokens', t.data.length > 0 && t.data.length % 5 === 0 && P['SemanticTokens/args'][2].types.includes('function'));
    // cancelled: no answer and no error
    let cancel;
    const gone = P.Hover.provideHover(d, new Position(4, 12), { isCancellationRequested: true, onCancellationRequested: (f) => { cancel = f; return { dispose() {} }; } });
    cancel();
    const got = await gone;
    ok('features/cancel', got === undefined || got.contents);
    // a document of another language is not the server's
    const other = e.open(write('one/notes.txt', 'x'), 'plaintext');
    e.close(other);
    // never saved
    const u = e.open('untitled:Untitled-1', 'asmora', 'process main() { a = 1; }');
    await until('an unsaved document', () => (e.seen.diagnostics.get(u.uri.toString()) || []).length === 1);
    e.close(u);
    // a file changes behind the editor's back
    fs.writeFileSync(lib, 'pub process thrice(Int n) -> Int { return 3 * n; }\n');
    e.on.Change.fire(Uri.file(lib));
    await until('the file to be read again', () => problems().some((x) => x.code === 'E0103'));
    e.close(d);
    await until('closed', () => problems().length === 0);
    ok('features/log_is_quiet', !e.seen.log.some((l) => /ignored|failed|could not|not a message/.test(l)), e.seen.log);
    same('features/no_messages', e.seen.errors, []);
    e.configure({ 'asmora.trace.server': 'verbose' });
    e.open(main);
    await until('the trace', () => e.seen.log.some((l) => l.includes('-> {"jsonrpc"')) && e.seen.log.some((l) => l.includes('diagnostics: ')));
  });
}

// Run, Build and New Project: which program is started, where, with what
async function tools() {
  const here = path.join(W, 'tools');
  const main = write('tools/app/src/main.asmo', '#use std.sys\nprocess main() { for (Int i = 0; i < sys.argument_count(); i++) { io.println("[" + sys.argument(i) + "]"); } }\n');
  const toml = write('tools/app/asmora.toml', '[package]\nname = "app"\n');
  const test = write('tools/app/tests/one.asmo', 'process main() { io.println("seen"); }\n');
  write('tools/app/tests/one.expected', 'seen\n');
  write('tools/part/asmora.toml', '[package]\nname = "part"\n');
  write('tools/part/src/lib.asmo', 'pub process f() { }\n');
  const start = (t) => execFileSync(t.execution.process, t.execution.args, { cwd: t.execution.options.cwd }).toString().trim().split(/\r?\n/);
  await editor({ name: 'tools', folders: [path.join(here, 'app'), path.join(here, 'part')], config: { 'asmora.server.path': SERVER, 'asmora.diagnostics.delay': 0 } }, async (e) => {
    const c = e.seen.commands;
    const last = () => e.seen.tasks[e.seen.tasks.length - 1];
    const d = e.open(main);
    e.vscode.window.activeTextEditor = { document: d };
    e.seen.input = 'a "b c"  d';
    await c['asmora.runWithArguments']();
    same('tools/arguments', [last().execution.args, start(last()).slice(-3)], [['run', '--', 'a', 'b c', 'd'], ['[a]', '[b c]', '[d]']]);
    await c['asmora.runWithArguments']();
    same('tools/arguments_again', e.seen.box.value, 'a "b c"  d');
    // the program of a test, alone: its output is seen
    await c['asmora.run'](Uri.file(test));
    same('tools/output_of_a_test', [last().execution.args, start(last())], [['run', '--file', 'tests\\one.asmo'], ['seen']]);
    await c['asmora.check']();
    same('tools/check', [last().execution.args, last().problemMatchers, start(last())[0].startsWith('ok')], [['check'], ['$asmora'], true]);
    await c['asmora.test']();
    same('tools/test', [last().execution.args, last().group, start(last()).pop()], [['test'], 'test', 'passed: 1   failed: 0']);
    // asmora.toml is in front, and it is saved first
    const t = e.open(toml, 'asmora-toml');
    e.vscode.window.activeTextEditor = { document: t };
    e.replace(t, '[package]\nname = "app"\nversion = "0.2.0"\n');
    t.isDirty = true;
    e.seen.input = '../part';
    await c['asmora.addPackage']();
    same('tools/add', [last().execution.args, fs.readFileSync(toml, 'utf8').includes('0.2.0')], [['add', '--path', '../part'], true]);
    ok('tools/added', start(last()).join().includes('added part') && fs.readFileSync(toml, 'utf8').includes('part = {'));
    same('tools/add_checks', ['a/b', ' ', '--x'].map((v) => e.seen.box.validateInput(v) === undefined), [true, false, false]);
    e.seen.input = 'owner/repository';
    await c['asmora.addPackage']();
    same('tools/add_github', last().execution.args, ['add', 'owner/repository']);
    // no editor: two projects, so it has to ask
    e.vscode.window.activeTextEditor = undefined;
    const before = e.seen.tasks.length;
    await c['asmora.build']();
    ok('tools/which_project', e.seen.tasks.length === before && e.seen.errors.length === 1, e.seen.errors);
    e.folders([], [path.join(here, 'part')]);
    await c['asmora.build']();
    same('tools/only_project', last().execution.args, ['build']);
    // tasks
    const all = await e.seen.taskProvider.provideTasks();
    same('tools/tasks', all.map((x) => x.name), ['run app', 'build app', 'build --release app', 'check app', 'test app']);
    const mine = { type: 'asmora', command: 'build', args: ['--release'] };
    const made = e.seen.taskProvider.resolveTask({ definition: mine, name: 'mine', scope: 2 });
    ok('tools/task_of_a_file', made.definition === mine && start(made).join().includes('release'), made);
    e.seen.pick = 'Check';
    await c['asmora.menu']();
    same('tools/menu', [e.seen.executed.pop(), e.seen.offered.every((o) => c[o.command])], ['asmora.check', true]);
    await c['asmora.welcome']();
    same('tools/welcome', e.seen.executed.pop(), 'workbench.action.openWalkthrough asmora-lang.asmora-language#start false');
    await c['asmora.docs']();
    ok('tools/docs', e.seen.executed.pop().endsWith('BEGINNER_GUIDE.md') && fs.existsSync(path.join(ROOT, 'docs', 'BEGINNER_GUIDE.md')));
    await c['asmora.newFile']();
    const n = e.vscode.window.activeTextEditor.document;
    await until('the new file to be checked', () => e.seen.diagnostics.get(n.uri.toString()));
    same('tools/new_file', [n.languageId, e.seen.diagnostics.get(n.uri.toString())], ['asmora', []]);
    await c['asmora.run']();
    ok('tools/not_saved', /Save the file/.test(e.seen.errors.pop().text));
  });
}

// the test panel, with what `asmora test` really says
async function testing() {
  const put = (n, t) => write(`panel/app/${n}`, t);
  put('asmora.toml', '[package]\nname = "app"\n');
  put('src/main.asmo', 'process main() { }\n');
  put('tests/good.asmo', '// a test\nprocess main() { io.println("1"); }\n'); put('tests/good.expected', '1\n');
  put('tests/sub/other.asmo', 'process main() { io.println("a"); io.println("b"); }\n'); put('tests/sub/other.expected', 'a\nc\n');
  put('tests/broken.asmo', 'process main() {\n    x = 1;\n}\n'); put('tests/broken.expected', '1\n');
  put('tests/lib/part.asmo', 'pub process f() { }\n');
  await editor({ name: 'testing', folders: [path.join(W, 'panel')], config: { 'asmora.server.path': SERVER, 'asmora.diagnostics.delay': 0 } }, async (e) => {
    const c = e.seen.tests;
    const roots = () => [...c.items.all.values()];
    const tests = () => [...roots()[0].children.all.values()];
    same('testing/found', [roots().map((r) => r.label), tests().map((t) => [t.label, t.range.start.line])], [['app'], [['broken', 0], ['good', 1], ['sub/other', 0]]]);
    const states = (r) => Object.fromEntries(r.states.map(([n, s]) => [n, s]));
    await c.profiles[0].run({}, undefined);
    let r = e.seen.runs.pop();
    same('testing/all', [states(r), r.ended], [{ broken: 'failed', good: 'passed', 'sub/other': 'failed' }, true]);
    const message = (n) => r.states.find((s) => s[0] === n && s[1] === 'failed')[2];
    same('testing/difference', [message('sub/other').message, message('sub/other').expectedOutput, message('sub/other').actualOutput], ['different output', 'a\nc', 'a\nb']);
    ok('testing/place_of_the_error', message('broken').message.includes('E0102') && message('broken').location.range.line === 1 && message('broken').location.uri.fsPath.toLowerCase().endsWith('tests\\broken.asmo'), message('broken'));
    ok('testing/output', r.output.includes('passed: 1   failed: 2\r\n'), r.output);
    // some of them, and optimized
    await c.profiles[1].run({ include: [tests()[1], roots()[0]], exclude: [tests()[0]] }, undefined);
    r = e.seen.runs.pop();
    same('testing/some', [states(r), (r.output.match(/, release/g) || []).length], [{ good: 'passed', 'sub/other': 'failed' }, 2]);
    // the button above `main`
    const d = e.open(path.join(W, 'panel', 'app', 'tests', 'good.asmo'));
    const lens = async (x) => (await e.seen.providers.CodeLens.provideCodeLenses(x, undefined)).map((l) => [l.command.title, l.command.command, l.range.start.line]);
    same('testing/lens', await lens(d), [['$(beaker) Run Test', 'asmora.runTest', 1], ['$(play) Show Output', 'asmora.run', 1]]);
    const m = e.open(path.join(W, 'panel', 'app', 'src', 'main.asmo'));
    same('testing/lens_of_a_program', (await lens(m)).map((l) => l[1]), ['asmora.run', 'asmora.build']);
    same('testing/lens_of_a_module', await lens(e.open(path.join(W, 'panel', 'app', 'tests', 'lib', 'part.asmo'))), []);
    e.configure({ 'asmora.codeLens': false });
    same('testing/lens_off', await lens(d), []);
    await e.seen.commands['asmora.runTest'](d.uri);
    same('testing/run_one', states(e.seen.runs.pop()), { good: 'passed' });
    // a new test is found, a project that is wrong tells it
    e.on.Create.fire(Uri.file(put('tests/new.asmo', 'process main() { }\n')));
    await until('the new test', () => tests().length === 4);
    put('asmora.toml', '[package]\nname = "app"\nwhat = 1\n');
    await c.profiles[0].run({ include: [tests()[1]] }, undefined);
    r = e.seen.runs.pop();
    ok('testing/wrong_project', states(r).good === 'errored' && /what/.test(r.states.pop()[2].message), r.states);
    // stopped
    put('asmora.toml', '[package]\nname = "app"\n');
    fs.writeFileSync(path.join(W, 'panel', 'app', 'tests', 'good.asmo'), 'process main() { while (true) { } }\n');
    let stop;
    const run = c.profiles[0].run({ include: [tests()[1]] }, { isCancellationRequested: false, onCancellationRequested: (f) => { stop = f; return { dispose() {} }; } });
    await until('the test to run', () => stop);
    await new Promise((done) => setTimeout(done, 1500));
    stop();
    await run;
    same('testing/stopped', states(e.seen.runs.pop()), { good: 'skipped' });
    e.vscode.workspace.isTrusted = false;
    await c.profiles[0].run({}, undefined);
    ok('testing/not_trusted', e.seen.runs.length === 0 && e.seen.errors.length === 1);
  });
}

// light bulb, hints, folding, types, calls, asmora.toml
async function views() {
  const main = write('views/src/main.asmo', '#use "lib.asmo"\nstruct P {\n    Int x;\n}\nprocess low(Int first) -> Int {\n    return first;\n}\nprocess main() {\n    let p = lib.make();\n    var n = low(1);\n    io.println(n);\n}\n');
  write('views/src/lib.asmo', 'pub struct Q { Int x; }\npub process make() -> Q { Q q; return q; }\n');
  const toml = write('views/asmora.toml', '[package]\nname = "views"\n\n');
  await editor({ name: 'views', folders: [path.join(W, 'views')], config: { 'asmora.server.path': SERVER, 'asmora.diagnostics.delay': 0 } }, async (e) => {
    const P = e.seen.providers;
    const d = e.open(main);
    const problems = () => e.seen.diagnostics.get(d.uri.toString()) || [];
    await until('diagnostics', () => problems().length);
    const at = (l, c, m, n) => ({ start: new Position(l, c), end: new Position(m === undefined ? l : m, n === undefined ? c : n) });
    const fixes = await P.CodeAction.provideCodeActions(d, at(9, 5), { diagnostics: problems() }, undefined);
    const fix = fixes.find((f) => f.isPreferred);
    same('views/fix', [fix.kind.value, fix.diagnostics.length / problems().length, [...fix.edit.files.values()][0].map((x) => x.newText)], ['quickfix', 1, ['let']]);
    same('views/fix_kinds', P['CodeAction/args'][2].providedCodeActionKinds.map((k) => k.value), ['quickfix', 'source.organizeImports']);
    e.replace(d, d.text.replace('var n', 'let n'));
    await until('no error', () => problems().every((x) => x.severity > 0));
    const hints = async () => (await P.InlayHints.provideInlayHints(d, at(0, 0, 12, 0), undefined)).map((h) => [h.label, h.kind, h.position.line, h.paddingRight]);
    same('views/hints', await hints(), [[': lib.Q', 1, 8, undefined], [': Int', 1, 9, undefined], ['first:', 2, 9, true]]);
    let told = 0;
    P.InlayHints.onDidChangeInlayHints(() => { told++; });
    e.configure({ 'asmora.inlayHints.types': false });
    same('views/hints_off', [await hints(), told], [[['first:', 2, 9, true]], 1]);
    same('views/folding', (await P.FoldingRange.provideFoldingRanges(d, {}, undefined)).map((f) => [f.start, f.end]), [[1, 2], [4, 5], [7, 10]]);
    const ty = await P.TypeDefinition.provideTypeDefinition(d, new Position(8, 8), undefined);
    same('views/type', [path.basename(ty.uri.fsPath), ty.range.start.line], ['lib.asmo', 0]);
    const [item] = await P.CallHierarchy.prepareCallHierarchy(d, new Position(4, 9), undefined);
    same('views/calls', (await P.CallHierarchy.provideCallHierarchyIncomingCalls(item, undefined)).map((x) => [x.from.name, x.fromRanges.length]), [['main', 1]]);
    delete item.said;                    // VS Code gives back a copy without it
    same('views/calls_of_a_copy', (await P.CallHierarchy.provideCallHierarchyIncomingCalls(item, undefined)).length, 1);
    const [top] = await P.CallHierarchy.prepareCallHierarchy(d, new Position(7, 9), undefined);
    same('views/calls_out', (await P.CallHierarchy.provideCallHierarchyOutgoingCalls(top, undefined)).map((x) => x.to.name), ['make', 'low']);
    const t = e.open(toml, 'asmora-toml');
    ok('views/project_file', (await P.CompletionItem.provideCompletionItems(t, new Position(2, 0), undefined)).items.some((i) => i.label === 'version'));
    ok('views/project_file_hover', (await P.Hover.provideHover(t, new Position(1, 1), undefined)).contents.value.includes('name of the project'));
    ok('views/log_is_quiet', !e.seen.log.some((l) => /failed|not a message|unknown/.test(l)), e.seen.log);
  });
}

async function running_programs() {
  const here = path.join(W, 'run');
  const alone = write('run/a b/alone & more.asmo', '#use std.io\nprocess main() { io.println("alone"); }\n');
  const inside = write('run/project/src/main.asmo', '#use std.io\nprocess main() { io.println("project"); }\n');
  write('run/project/asmora.toml', '[package]\nname = "project"\n');
  const exe = path.join(ROOT, 'build', 'asmora.exe');
  const plan = (t) => [t.execution.process.toLowerCase(), t.execution.args, t.execution.options.cwd.toLowerCase()];
  const start = (t) => execFileSync(t.execution.process, t.execution.args, { cwd: t.execution.options.cwd }).toString().trim().split(/\r?\n/).pop();
  const config = { 'asmora.server.path': SERVER, 'asmora.diagnostics.delay': 0 };
  await editor({ name: 'run', folders: [here], config }, async (e) => {
    const c = e.seen.commands;
    // nothing is open, and there is not one project that could be meant (`tools/only_project`)
    e.folders([], [here]);
    await c['asmora.run']();
    ok('run/no_file', e.seen.errors.length === 1 && e.seen.tasks.length === 0, e.seen.errors);
    e.folders([here], []);
    const d = e.open(alone);
    e.vscode.window.activeTextEditor = { document: d };
    e.replace(d, d.text.replace('"alone"', '"alone, saved"'));
    d.isDirty = true;
    await c['asmora.run']();
    same('run/file', plan(e.seen.tasks[0]), [exe.toLowerCase(), ['run', 'alone & more.asmo'], path.dirname(alone).toLowerCase()]);
    same('run/file_is_saved_and_runs', start(e.seen.tasks[0]), 'alone, saved');
    e.vscode.window.activeTextEditor = { document: e.open(inside) };
    await c['asmora.build']();
    same('run/project', plan(e.seen.tasks[1]), [exe.toLowerCase(), ['build'], path.join(here, 'project').toLowerCase()]);
    await c['asmora.run']();
    same('run/project_runs', start(e.seen.tasks[2]), 'project');
    e.seen.tasks.splice(3);
    e.seen.pick = 'Program';
    e.seen.input = 'fresh';
    e.seen.folder = here;
    await c['asmora.newProject']();
    ok('run/new_project', fs.existsSync(path.join(here, 'fresh', 'asmora.toml')) && e.seen.executed.some((x) => x.startsWith('vscode.openFolder ') && x.endsWith('/fresh')), e.seen.executed);
    same('run/names', ['ok', 'a-b_2', 'Big', '2a', 'a b', '..', ''].filter((n) => e.seen.box.validateInput(n) === undefined), ['ok', 'a-b_2']);
    e.seen.pick = 'Library';
    e.seen.input = 'shapes';
    await c['asmora.newProject']();
    ok('run/new_library', fs.existsSync(path.join(here, 'shapes', 'src', 'lib.asmo')) && !fs.existsSync(path.join(here, 'shapes', 'src', 'main.asmo')));
    const before = e.seen.errors.length;
    await c['asmora.newProject']();
    ok('run/new_project_is_there', e.seen.errors.length === before + 1, e.seen.errors);
    e.vscode.workspace.isTrusted = false;
    await c['asmora.run']();
    ok('run/not_trusted', e.seen.tasks.length === 3 && /trust/.test(e.seen.errors[e.seen.errors.length - 1].text), e.seen.errors);
  });
  // a server without a compiler beside it
  const { compilerOf } = e_run();
  same('run/no_compiler', compilerOf(write('run/bin/asmora-lsp.exe', '')), undefined);
}
function e_run() {
  const e = make({});
  return e.extension(path.join(EXT, 'src', 'run.js'));
}

// what the editor is given to put into the text
async function forms() {
  const main = write('forms/main.asmo', 'process twice(Int n) -> Int { return 2 * n; }\nprocess main() {\n    tw\n}\n');
  await editor({ name: 'forms', folders: [path.join(W, 'forms')], config: { 'asmora.server.path': SERVER, 'asmora.diagnostics.delay': 0 } }, async (e) => {
    const d = e.open(main);
    const c = await e.seen.providers.CompletionItem.provideCompletionItems(d, new Position(2, 6), { onCancellationRequested: () => ({ dispose() {} }) });
    const of = (n) => c.items.find((i) => i.label === n);
    same('forms/call', [of('twice').insertText, of('twice').command && of('twice').command.command], [{ value: 'twice($0)' }, 'editor.action.triggerParameterHints']);
    ok('forms/if', of('if').insertText.value.startsWith('if (${1:condition})') && !of('if').command);
    same('forms/import', of('math').additionalTextEdits.map((x) => [x.newText, x.range.start.line]), [['#use std.math\n\n', 0]]);
    ok('forms/plain', of('true').insertText === undefined);
  });
}

async function lifecycle() {
  const main = write('life/main.asmo', 'process main() { a = 1; }\n');
  const config = { 'asmora.server.path': SERVER, 'asmora.diagnostics.delay': 0 };
  await editor({ name: 'lifecycle', folders: [path.join(W, 'life')], config }, async (e) => {
    const d = e.open(main);
    const problems = () => (e.seen.diagnostics.get(d.uri.toString()) || []).length;
    const pid = () => e.server.connection && e.server.connection.child.pid;
    await until('diagnostics', problems);
    let old = pid();
    await e.seen.commands['asmora.restartServer']();
    ok('lifecycle/restart', pid() && pid() !== old && !running(old));
    await until('diagnostics after the restart', problems);
    // two at once end with one server
    await Promise.all([e.seen.commands['asmora.restartServer'](), e.seen.commands['asmora.restartServer']()]);
    ok('lifecycle/two_restarts', pid() && running(pid()));
    // the server dies: it is started again and knows the documents
    for (let i = 1; i < 4; i++) {
      old = pid();
      process.kill(old);
      await until(`start ${i} after a crash`, () => pid() && pid() !== old);
      await until('diagnostics after a crash', problems);
    }
    same('lifecycle/no_message_yet', e.seen.errors, []);
    process.kill(pid());
    await until('the message', () => e.seen.errors.length);
    same('lifecycle/gives_up', [e.server.connection, e.seen.errors[0].choices, problems()], [undefined, ['Restart', 'Show Log'], 0]);
    const h = await e.seen.providers.Hover.provideHover(d, new Position(0, 9), undefined);
    same('lifecycle/no_server_no_answer', h, undefined);
    const r = await e.seen.providers.Rename.provideRenameEdits(d, new Position(0, 9), 'x', undefined).then(() => '', (x) => x.message);
    ok('lifecycle/no_server_no_rename', r.includes('not running'), r);
    await e.seen.commands['asmora.restartServer']();
    await until('diagnostics', problems);
    e.seen.commands['asmora.showLog']();
    same('lifecycle/show_log', e.seen.executed, ['show log']);
    // the setting changes to nonsense and back
    e.configure({ 'asmora.server.path': 'Z:\\nowhere' });
    await until('the message', () => e.seen.errors.length === 2);
    ok('lifecycle/wrong_setting', e.seen.errors[1].text.includes('Z:\\nowhere') && !e.server.connection && e.seen.status.includes('$(warning)'), e.seen.errors);
    e.configure({ 'asmora.server.path': SERVER });
    await until('the server', pid);
    await until('diagnostics', problems);
  });

  await editor({ name: 'missing', folders: [path.join(W, 'life')], config: { 'asmora.server.path': path.join(W, 'none') } }, async (e) => {
    same('missing/message', e.seen.errors.map((x) => x.choices), [['Open Settings', 'Show Log']]);
    ok('missing/log', e.seen.log.some((l) => l.includes('not there: ')), e.seen.log);
    e.open(main);                         // nothing happens, nothing is thrown
    e.seen.choice = 'Open Settings';
    await e.seen.commands['asmora.restartServer']();
    await until('the settings', () => e.seen.executed.includes('workbench.action.openSettings asmora.server.path'));
  });

  // a program that is no language server
  await editor({ name: 'not_a_server', folders: [], config: { 'asmora.server.path': write('bad/asmora-lsp.exe', 'not a program') } }, async (e) => {
    await until('the message', () => e.seen.errors.length, 20000);
    ok('not_a_server/gives_up', !e.server.connection && e.seen.log.some((l) => l.includes('cannot run')), e.seen.log);
  });
}

async function folders() {
  const a = write('two/a/src/main.asmo', 'process main() { }\n');
  write('two/a/asmora.toml', '[package]\nname = "a"\n');
  const b = write('two/b b/src/main.asmo', '#use "part.asmo"\nprocess main() { part(); }\n');
  write('two/b b/src/part.asmo', 'pub process part() { }\n');
  const toml = write('two/b b/asmora.toml', '[package]\nname = "b"\n');
  await editor({ name: 'folders', folders: [path.join(W, 'two', 'a')], config: { 'asmora.server.path': SERVER, 'asmora.diagnostics.delay': 0 } }, async (e) => {
    const names = async () => (await e.seen.providers.WorkspaceSymbol.provideWorkspaceSymbols('', undefined)).map((s) => s.name);
    same('folders/one', await names(), ['main']);
    e.folders([path.join(W, 'two', 'b b')], []);
    ok('folders/added', (await names()).includes('part'), await names());
    e.folders([], [path.join(W, 'two', 'b b')]);
    same('folders/removed', await names(), ['main']);
    e.open(a);
    const d = e.open(b);
    await until('diagnostics', () => e.seen.diagnostics.get(d.uri.toString()));
    same('folders/file_of_no_folder', e.seen.diagnostics.get(d.uri.toString()), []);
    // asmora.toml is the server's too, whatever language the editor sees in it
    const t = e.open(toml, 'toml');
    e.replace(t, '[package]\nname = "b"\n[what]\n');
    await until('the error in asmora.toml', () => (e.seen.diagnostics.get(t.uri.toString()) || []).length === 1);
    same('folders/watches', e.seen.watchers, ['**/{*.asmo,asmora.toml,asmora.lock}']);
  });
}

async function main() {
  fs.rmSync(W, { recursive: true, force: true });
  for (const f of [manifest, packaging, language, grammar, finding, features, views, forms, running_programs, tools, testing, lifecycle, folders]) {
    try { await f(); } catch (e) { ok(`${f.name}/completed`, false, e.stack); }
  }
  console.log(`passed: ${pass}   failed: ${fail}`);
  process.exit(fail ? 1 : 0);
}
main();
