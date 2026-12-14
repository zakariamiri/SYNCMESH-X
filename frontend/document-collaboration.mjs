import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import * as Y from 'yjs';

const directory = resolve(process.env.MESHX_COLLAB_DIRECTORY ?? '.angular/document-collaboration');
const documentsUrl = process.env.MESHX_DOCUMENTS_URL ?? 'http://127.0.0.1:8081/api/documents';
const server = new WebSocketServer({ host: '127.0.0.1', port: Number(process.env.MESHX_COLLAB_PORT ?? 1234),
  path: '/document-collaboration', maxPayload: 128 * 1024 });
const queues = new Map();
const richPrefix = 'meshx-html:v1\n';
const checkpointPrefix = 'meshx-yjs:v1\n';
const pageBreakMarker = '\u240c';
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

class DocumentServiceUnavailable extends Error {}

async function readDocumentResource(path, token) {
  let response;
  try {
    response = await fetch(documentsUrl + '/' + path, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(12000)
    });
  } catch {
    throw new DocumentServiceUnavailable('Service Documents temporairement indisponible.');
  }
  if (response.status >= 500 || response.status === 429) {
    throw new DocumentServiceUnavailable('Service Documents temporairement indisponible.');
  }
  if (!response.ok) throw new Error('Accès au document indisponible.');
  return response.json();
}

async function loadState(id, document) {
  const source = document.content ?? '';
  const end = source.indexOf('\n', checkpointPrefix.length);
  const checkpoint = source.startsWith(checkpointPrefix) && end > checkpointPrefix.length
    ? Buffer.from(source.slice(checkpointPrefix.length, end), 'base64') : null;
  try {
    const file = await readFile(resolve(directory, id + '.yjs'));
    const header = file.subarray(0, 7).toString();
    if (header.startsWith('MESH1\n') || header.startsWith('MESH1\r\n')) {
      const saved = JSON.parse(file.subarray(file.indexOf(10) + 1).toString());
      const binary = Buffer.from(saved.state, 'base64');
      return { binary: checkpoint ? Y.mergeUpdates([binary, checkpoint]) : binary, changes: saved.changes };
    }
    return { binary: checkpoint ? Y.mergeUpdates([file, checkpoint]) : file, changes: [] };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (checkpoint) return { binary: checkpoint, changes: [] };
  const plain = source.startsWith(richPrefix) ? source.slice(richPrefix.length) : source;
  const paragraph = /^(?:<p>|<div>)?([^<>&\r\n]*?)(?:<\/p>|<\/div>)?$/.exec(plain);
  if (!paragraph) throw new Error('La coédition est disponible pour un paragraphe simple.');
  const state = new Y.Doc();
  try {
    state.getText('paragraph').insert(0, paragraph[1]);
    const binary = Y.encodeStateAsUpdate(state);
    await storeState(id, binary, []);
    return { binary, changes: [] };
  } finally {
    state.destroy();
  }
}

const escaped = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => escaped[character]);

function imageUrl(address) {
  if (typeof address !== 'string' || address.length > 2048) return null;
  try {
    const url = new URL(address);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function renderBlocks(state) {
  const rendered = [];
  for (const block of state.getArray('document-blocks').toArray()) {
    if (!(block instanceof Y.Map)) continue;
    if (block.get('kind') === 'table') {
      const rows = block.get('rows');
      const columns = block.get('columns');
      const cells = block.get('cells');
      if (!Number.isInteger(rows) || rows < 1 || rows > 30 || !Number.isInteger(columns) || columns < 1 || columns > 12
        || !(cells instanceof Y.Array) || cells.length !== rows * columns) continue;
      const lines = Array.from({ length: rows }, (_, row) => '<tr>' +
        Array.from({ length: columns }, (_, column) => {
          const cell = cells.get(row * columns + column);
          return '<td>' + (cell instanceof Y.Text ? escapeHtml(cell.toString()).replace(/\n/g, '<br>') : '') + '</td>';
        }).join('') + '</tr>');
      rendered.push('<table><tbody>' + lines.join('') + '</tbody></table>');
    } else if (block.get('kind') === 'image') {
      const fileId = block.get('fileId');
      const url = imageUrl(block.get('url'));
      const source = typeof fileId === 'string' && uuidPattern.test(fileId) ? 'title="meshx-file:' + fileId + '"'
        : url ? 'src="' + escapeHtml(url) + '"' : '';
      if (!source) continue;
      const width = block.get('width');
      const widthAttribute = typeof width === 'number' && width >= 32 && width <= 3000 ? ' width="' + Math.round(width) + '"' : '';
      const alt = block.get('alt');
      rendered.push('<img ' + source + ' alt="' + escapeHtml(typeof alt === 'string' ? alt.slice(0, 255) : 'Image du document') + '"' + widthAttribute + '>');
    }
  }
  return rendered.join('');
}

function renderCheckpoint(binary) {
  const state = new Y.Doc();
  try {
    Y.applyUpdate(state, binary);
    const pages = state.getText('paragraph').toString().split(pageBreakMarker);
    const style = state.getMap('paragraph-style');
    const heading = style.get('heading');
    const block = style.get('block');
    const tag = block === 'quote' ? 'blockquote' : block === 'code' ? 'pre'
      : [1, 2, 3].includes(heading) ? 'h' + (heading + 1) : 'p';
    const html = pages.map(page => '<' + tag + '>' + escapeHtml(page).replace(/\n/g, '<br>') + '</' + tag + '>')
      .join('<span class="document-page-break" title="Saut de page">' + pageBreakMarker + '</span>');
    return checkpointPrefix + Buffer.from(Y.encodeStateAsUpdate(state)).toString('base64') + '\n' + html + renderBlocks(state);
  } finally {
    state.destroy();
  }
}

async function saveCheckpoint(id, token, document, binary, changes) {
  const content = renderCheckpoint(binary);
  let response;
  try {
    response = await fetch(documentsUrl + '/' + id + '/collaboration', {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: document.version, content, changes }),
      signal: AbortSignal.timeout(12000)
    });
  } catch {
    throw new DocumentServiceUnavailable('Enregistrement temporairement indisponible.');
  }
  if (response.status >= 500 || response.status === 429) {
    throw new DocumentServiceUnavailable('Enregistrement temporairement indisponible.');
  }
  if (response.status === 401 || response.status === 403) throw new Error('Votre compte ne peut pas enregistrer ce document.');
  if (response.status === 409) return null;
  if (!response.ok) throw new Error('Document Service n’a pas pu enregistrer cette version.');
  return response.json();
}

async function storeState(id, binary, changes) {
  await mkdir(directory, { recursive: true });
  const path = resolve(directory, id + '.yjs');
  await writeFile(path + '.tmp', 'MESH1\n' + JSON.stringify({ state: Buffer.from(binary).toString('base64'), changes }));
  await rename(path + '.tmp', path);
}

function applyTextChanges(state, update) {
  const text = state.getText('paragraph');
  const before = text.toString();
  let delta = [];
  text.observe(event => { delta = event.delta; });
  Y.applyUpdate(state, update);

  const changes = [];
  let oldOffset = 0;
  let newOffset = 0;
  let start = 0;
  let added = '';
  let removed = '';
  const encode = (index, assoc) => Buffer.from(Y.encodeRelativePosition(
    Y.createRelativePositionFromTypeIndex(text, index, assoc)
  )).toString('base64');
  const finish = () => {
    if (!added && !removed) return;
    changes.push({
      added, removed,
      anchor: {
        start: encode(start, added || start < text.length ? 0 : -1),
        end: added ? encode(newOffset, -1) : null
      }
    });
    added = '';
    removed = '';
  };
  for (const op of delta) {
    if (op.retain) {
      finish();
      oldOffset += op.retain;
      newOffset += op.retain;
      start = newOffset;
    } else if (op.delete) {
      removed += before.slice(oldOffset, oldOffset + op.delete);
      oldOffset += op.delete;
    } else if (typeof op.insert === 'string') {
      added += op.insert;
      newOffset += op.insert.length;
    }
  }
  finish();
  return changes;
}

async function persistRoom({ id, token }, update) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const document = await readDocumentResource(id, token);
    if (document.archivedAt || document.canEdit !== true) throw new Error('Écriture refusée.');
    const stored = await loadState(id, document);
    const state = new Y.Doc();
    try {
      Y.applyUpdate(state, stored.binary);
      const textChanges = update ? applyTextChanges(state, update) : [];
      const binary = Y.encodeStateAsUpdate(state);
      if (binary.byteLength > 1024 * 1024) throw new Error('Limite de taille de la session atteinte.');
      const changes = await saveCheckpoint(id, token, document, binary, textChanges.slice(-100));
      if (changes === null) continue;
      return { binary, changes: [...stored.changes, ...changes].slice(-100) };
    } finally {
      state.destroy();
    }
  }
  throw new DocumentServiceUnavailable('Le document a changé dans l’espace. L’enregistrement sera retenté.');
}

function publishPresence(id) {
  const peers = [...server.clients].filter(client => client.readyState === WebSocket.OPEN && client.documentSession?.id === id);
  const presence = [...new Set(peers.map(client => client.documentSession.authorId))];
  for (const peer of peers) peer.send(JSON.stringify({ presence }));
}

server.on('connection', socket => {
  let identity;
  let pending = Promise.resolve();
  const authDeadline = setTimeout(() => socket.close(1008, 'Authentification requise'), 15000);
  socket.on('close', () => {
    clearTimeout(authDeadline);
    if (socket.documentSession) publishPresence(socket.documentSession.id);
  });
  socket.on('error', () => socket.close());
  socket.on('message', (message, binary) => {
    pending = pending.then(async () => {
      if (socket.readyState !== WebSocket.OPEN) return;
      let checkpointId;
      if (!identity) {
        if (binary) throw new Error('Authentification requise.');
        const { id, token } = JSON.parse(message.toString());
        if (typeof id !== 'string' || !uuidPattern.test(id) || typeof token !== 'string') {
          throw new Error('Session invalide.');
        }
        const document = await readDocumentResource(id, token);
        if (document.archivedAt || typeof document.canEdit !== 'boolean') throw new Error('Droits de coédition indisponibles.');
        const authorId = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub;
        if (typeof authorId !== 'string' || !authorId) throw new Error('Identité de session indisponible.');
        identity = { id: id.toLowerCase(), token, authorId };
        clearTimeout(authDeadline);
      } else if (!binary) {
        const request = JSON.parse(message.toString());
        if (typeof request.checkpoint !== 'string' || !uuidPattern.test(request.checkpoint)) throw new Error('Commande de coédition inconnue.');
        checkpointId = request.checkpoint;
      }
      const { id, token } = identity;
      const task = (queues.get(id) ?? Promise.resolve()).catch(() => {}).then(async () => {
        if (checkpointId) {
          try {
            await persistRoom(identity);
            socket.send(JSON.stringify({ checkpointId }));
          } catch (error) {
            socket.send(JSON.stringify({ checkpointId, checkpointError: error instanceof Error && error.name !== 'TimeoutError'
              && !(error instanceof TypeError) ? error.message : 'Document Service est indisponible. Réessayez l’enregistrement.' }));
          }
          return;
        }
        if (!binary) {
          const document = await readDocumentResource(id, token);
          if (document.archivedAt) throw new Error('Document archivé.');
          const stored = await loadState(id, document);
          const changes = await readDocumentResource(id + '/collaboration/changes', token);
          socket.documentSession = identity;
          socket.send(JSON.stringify({ canEdit: document.canEdit === true }));
          socket.send(stored.binary);
          socket.send(JSON.stringify({ changes: [...stored.changes, ...changes].slice(-100) }));
          publishPresence(id);
          return;
        }
        const committed = await persistRoom(identity, new Uint8Array(message));
        const history = JSON.stringify({ changes: committed.changes });
        socket.send(committed.binary);
        socket.send(JSON.stringify({ saved: true }));
        socket.send(history);
        for (const peer of server.clients) {
          if (peer === socket || peer.documentSession?.id !== id || peer.readyState !== WebSocket.OPEN) continue;
          try {
            const access = await readDocumentResource(id, peer.documentSession.token);
            if (access.archivedAt || typeof access.canEdit !== 'boolean') peer.close(1008);
            else {
              peer.send(committed.binary);
              peer.send(history);
            }
          } catch (error) {
            peer.close(error instanceof DocumentServiceUnavailable ? 1013 : 1008);
          }
        }
      });
      queues.set(id, task);
      try {
        await task;
      } finally {
        if (queues.get(id) === task) queues.delete(id);
      }
    }).catch(error => {
      if (socket.readyState !== WebSocket.OPEN) return;
      if (error instanceof DocumentServiceUnavailable) {
        socket.close(1013);
        return;
      }
      socket.send(JSON.stringify({ error: error instanceof Error ? error.message : 'Session indisponible.' }));
      socket.close(1008);
    });
  });
});
