// Between the types of the protocol and those of VS Code.
'use strict';
const vscode = require('vscode');

const SELECTOR = [{ language: 'asmora', scheme: 'file' }, { language: 'asmora', scheme: 'untitled' }];
const PROJECT = { scheme: 'file', pattern: '**/asmora.toml' };        // the server knows its keys

const positionOut = (p) => ({ line: p.line, character: p.character });
const rangeOut = (r) => ({ start: positionOut(r.start), end: positionOut(r.end) });
const range = (r) => new vscode.Range(r.start.line, r.start.character, r.end.line, r.end.character);
const location = (l) => new vscode.Location(vscode.Uri.parse(l.uri), range(l.range));
const edit = (e) => new vscode.TextEdit(range(e.range), e.newText);
const markup = (m) => (m.kind === 'markdown' ? new vscode.MarkdownString(m.value) : m.value);

function diagnostic(d) {
  const out = new vscode.Diagnostic(range(d.range), d.message, d.severity - 1);      // VS Code counts from 0
  out.source = d.source;
  out.code = d.code;
  out.tags = d.tags;
  return out;
}

function symbol(s) {
  const out = new vscode.DocumentSymbol(s.name, s.detail || '', s.kind - 1, range(s.range), range(s.selectionRange));
  out.children = (s.children || []).map(symbol);
  return out;
}

function completion(i) {
  const out = new vscode.CompletionItem(i.label, i.kind - 1);
  out.detail = i.detail;
  out.sortText = i.sortText;
  if (i.documentation) { out.documentation = markup(i.documentation); }
  if (i.insertText !== undefined) {
    out.insertText = i.insertTextFormat === 2 ? new vscode.SnippetString(i.insertText) : i.insertText;
    // the cursor is in the brackets of a call then: show what belongs there
    if (i.insertText.endsWith('($0)')) { out.command = { command: 'editor.action.triggerParameterHints', title: 'Parameters' }; }
  }
  if (i.additionalTextEdits) { out.additionalTextEdits = i.additionalTextEdits.map(edit); }
  return out;
}

function workspaceEdit(r) {
  const out = new vscode.WorkspaceEdit();
  for (const c of (r && r.documentChanges) || []) { out.set(vscode.Uri.parse(c.textDocument.uri), c.edits.map(edit)); }
  for (const [uri, edits] of Object.entries((r && r.changes) || {})) { out.set(vscode.Uri.parse(uri), edits.map(edit)); }
  return out;
}

const kindOf = (k) => k.split('.').reduce((a, b) => a.append(b), vscode.CodeActionKind.Empty);
// known: the problems at that place; a fix is for them
function action(known) {
  return (a) => {
    const out = new vscode.CodeAction(a.title, kindOf(a.kind));
    out.edit = workspaceEdit(a.edit);
    out.isPreferred = a.isPreferred;
    if (a.kind === 'quickfix') { out.diagnostics = known.filter((d) => d.source === 'Asmora'); }
    return out;
  };
}

function hint(h) {
  const out = new vscode.InlayHint(new vscode.Position(h.position.line, h.position.character), h.label, h.kind);
  out.paddingRight = h.paddingRight;
  return out;
}

const FOLDS = { comment: 'Comment', imports: 'Imports' };
const fold = (f) => new vscode.FoldingRange(f.startLine, f.endLine, f.kind && vscode.FoldingRangeKind[FOLDS[f.kind]]);

// an entry of a call list keeps what the server said: it wants it back
function caller(i) {
  const out = new vscode.CallHierarchyItem(i.kind - 1, i.name, i.detail || '', vscode.Uri.parse(i.uri), range(i.range), range(i.selectionRange));
  out.said = i;
  return out;
}
const said = (i) => i.said || { name: i.name, kind: i.kind + 1, uri: i.uri.toString(), range: rangeOut(i.range), selectionRange: rangeOut(i.selectionRange) };

// server: what answers (extension.js); hints: the event that they have changed. Returns what
// is to be disposed
function register(server, hints) {
  const L = vscode.languages;
  const C = server.capabilities;
  const at = (d, p) => ({ textDocument: { uri: d.uri.toString() }, position: positionOut(p) });
  const file = (d) => ({ textDocument: { uri: d.uri.toString() } });
  const list = async (method, params, token, f) => ((await server.ask(method, params, token)) || []).map(f);
  const formatting = (o) => ({ tabSize: o.tabSize, insertSpaces: o.insertSpaces });
  const newer = [];                        // an older server does not have these
  if (C.codeActionProvider) {
    newer.push(L.registerCodeActionsProvider(SELECTOR, {
      provideCodeActions: (d, r, context, token) => list('textDocument/codeAction', Object.assign(file(d), {
        range: rangeOut(r), context: { diagnostics: [], only: context.only ? [context.only.value] : undefined },
      }), token, action([...context.diagnostics])),
    }, { providedCodeActionKinds: C.codeActionProvider.codeActionKinds.map(kindOf) }));
  }
  if (C.inlayHintProvider) {
    newer.push(L.registerInlayHintsProvider(SELECTOR, {
      onDidChangeInlayHints: hints,
      provideInlayHints: (d, r, token) => list('textDocument/inlayHint', Object.assign(file(d), { range: rangeOut(r) }), token, hint),
    }));
  }
  if (C.foldingRangeProvider) { newer.push(L.registerFoldingRangeProvider(SELECTOR, { provideFoldingRanges: (d, context, token) => list('textDocument/foldingRange', file(d), token, fold) })); }
  if (C.typeDefinitionProvider) {
    newer.push(L.registerTypeDefinitionProvider(SELECTOR, {
      provideTypeDefinition: async (d, p, token) => { const r = await server.ask('textDocument/typeDefinition', at(d, p), token); return r && location(r); },
    }));
  }
  if (C.callHierarchyProvider) {
    const calls = (way, key) => (item, token) => list(`callHierarchy/${way}Calls`, { item: said(item) }, token, (c) => ({ [key]: caller(c[key]), fromRanges: c.fromRanges.map(range) }));
    newer.push(L.registerCallHierarchyProvider(SELECTOR, {
      prepareCallHierarchy: (d, p, token) => list('textDocument/prepareCallHierarchy', at(d, p), token, caller),
      provideCallHierarchyIncomingCalls: calls('incoming', 'from'),
      provideCallHierarchyOutgoingCalls: calls('outgoing', 'to'),
    }));
  }
  return [
    ...newer,
    L.registerCompletionItemProvider([...SELECTOR, PROJECT], {
      provideCompletionItems: async (d, p, token) => {
        const r = await server.ask('textDocument/completion', at(d, p), token);
        return r && new vscode.CompletionList(r.items.map(completion), r.isIncomplete);
      },
    }, ...C.completionProvider.triggerCharacters),
    L.registerHoverProvider([...SELECTOR, PROJECT], {
      provideHover: async (d, p, token) => {
        const r = await server.ask('textDocument/hover', at(d, p), token);
        return r && new vscode.Hover(markup(r.contents), r.range && range(r.range));
      },
    }),
    L.registerDefinitionProvider(SELECTOR, {
      provideDefinition: async (d, p, token) => { const r = await server.ask('textDocument/definition', at(d, p), token); return r && location(r); },
    }),
    L.registerReferenceProvider(SELECTOR, {
      provideReferences: (d, p, context, token) => list('textDocument/references', Object.assign(at(d, p), { context: { includeDeclaration: context.includeDeclaration } }), token, location),
    }),
    L.registerDocumentHighlightProvider(SELECTOR, {
      provideDocumentHighlights: (d, p, token) => list('textDocument/documentHighlight', at(d, p), token, (h) => new vscode.DocumentHighlight(range(h.range), h.kind ? h.kind - 1 : undefined)),
    }),
    L.registerRenameProvider(SELECTOR, {
      // what goes wrong here is told to the user: a rename that is not safe is refused
      prepareRename: async (d, p, token) => {
        const r = await server.ask('textDocument/prepareRename', at(d, p), token, true);
        if (!r) { throw new Error('nothing here can be renamed'); }
        return { range: range(r.range), placeholder: r.placeholder };
      },
      provideRenameEdits: async (d, p, newName, token) => {
        const r = await server.ask('textDocument/rename', Object.assign(at(d, p), { newName }), token, true);
        return workspaceEdit(r);
      },
    }),
    L.registerSignatureHelpProvider(SELECTOR, {
      provideSignatureHelp: async (d, p, token) => {
        const r = await server.ask('textDocument/signatureHelp', at(d, p), token);
        if (!r) { return undefined; }
        const out = new vscode.SignatureHelp();
        out.signatures = r.signatures.map((s) => {
          const i = new vscode.SignatureInformation(s.label, s.documentation && markup(s.documentation));
          i.parameters = (s.parameters || []).map((q) => new vscode.ParameterInformation(q.label));
          return i;
        });
        out.activeSignature = r.activeSignature || 0;
        out.activeParameter = r.activeParameter || 0;
        return out;
      },
    }, ...C.signatureHelpProvider.triggerCharacters),
    L.registerDocumentSymbolProvider(SELECTOR, { provideDocumentSymbols: (d, token) => list('textDocument/documentSymbol', file(d), token, symbol) }),
    L.registerWorkspaceSymbolProvider({
      provideWorkspaceSymbols: (query, token) => list('workspace/symbol', { query }, token,
        (s) => new vscode.SymbolInformation(s.name, s.kind - 1, s.containerName || '', location(s.location))),
    }),
    L.registerDocumentFormattingEditProvider(SELECTOR, {
      provideDocumentFormattingEdits: (d, o, token) => list('textDocument/formatting', Object.assign(file(d), { options: formatting(o) }), token, edit),
    }),
    L.registerDocumentRangeFormattingEditProvider(SELECTOR, {
      provideDocumentRangeFormattingEdits: (d, r, o, token) => list('textDocument/rangeFormatting', Object.assign(file(d), { range: rangeOut(r), options: formatting(o) }), token, edit),
    }),
    L.registerDocumentSemanticTokensProvider(SELECTOR, {
      provideDocumentSemanticTokens: async (d, token) => {
        const r = await server.ask('textDocument/semanticTokens/full', file(d), token);
        return r && new vscode.SemanticTokens(new Uint32Array(r.data));
      },
    }, new vscode.SemanticTokensLegend(C.semanticTokensProvider.legend.tokenTypes, C.semanticTokensProvider.legend.tokenModifiers)),
  ];
}

module.exports = { register, diagnostic, rangeOut, range, SELECTOR };
