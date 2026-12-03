import { DurableObject } from 'cloudflare:workers'
import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as syncProtocol from 'y-protocols/sync'
import * as Y from 'yjs'

const messageSync = 0
const messageAwareness = 1
const messageQueryAwareness = 3

interface Env {
  SYNC_ROOM: DurableObjectNamespace
}

function bytes(view: Uint8Array) {
  return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength)
}

export class SyncRoom extends DurableObject<Env> {
  doc = new Y.Doc()
  awareness = new awarenessProtocol.Awareness(this.doc)

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS ydoc (id INTEGER PRIMARY KEY, state BLOB)',
      )
      const rows = [...this.ctx.storage.sql.exec('SELECT state FROM ydoc WHERE id = 1')]
      const stored = rows[0]?.state as ArrayBuffer | Uint8Array | undefined
      if (stored) Y.applyUpdate(this.doc, stored instanceof Uint8Array ? stored : new Uint8Array(stored))
      this.doc.on('update', (update: Uint8Array, origin: unknown) => {
        this.persist()
        this.broadcastSync(update, origin)
      })
      this.awareness.on(
        'update',
        (
          change: { added: number[]; updated: number[]; removed: number[] },
          origin: unknown,
        ) => {
          this.remember(origin, change)
          const changed = change.added.concat(change.updated, change.removed)
          if (changed.length === 0) return
          const encoder = encoding.createEncoder()
          encoding.writeVarUint(encoder, messageAwareness)
          encoding.writeVarUint8Array(
            encoder,
            awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed),
          )
          this.sendOthers(bytes(encoding.toUint8Array(encoder)), origin)
        },
      )
    })
  }

  async fetch(request: Request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Karteczki sync')
    }
    const pair = new WebSocketPair()
    const client = pair[0]
    const server = pair[1]
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ ids: [] as number[] })
    const hello = encoding.createEncoder()
    encoding.writeVarUint(hello, messageSync)
    syncProtocol.writeSyncStep1(hello, this.doc)
    server.send(bytes(encoding.toUint8Array(hello)))
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, message: ArrayBuffer | string) {
    if (typeof message === 'string') return
    const decoder = decoding.createDecoder(new Uint8Array(message))
    const messageType = decoding.readVarUint(decoder)
    if (messageType === messageSync) {
      const encoder = encoding.createEncoder()
      encoding.writeVarUint(encoder, messageSync)
      syncProtocol.readSyncMessage(decoder, encoder, this.doc, ws)
      if (encoding.length(encoder) > 1) ws.send(bytes(encoding.toUint8Array(encoder)))
      return
    }
    if (messageType === messageAwareness) {
      awarenessProtocol.applyAwarenessUpdate(
        this.awareness,
        decoding.readVarUint8Array(decoder),
        ws,
      )
      return
    }
    if (messageType === messageQueryAwareness) {
      const encoder = encoding.createEncoder()
      encoding.writeVarUint(encoder, messageAwareness)
      encoding.writeVarUint8Array(
        encoder,
        awarenessProtocol.encodeAwarenessUpdate(this.awareness, [...this.awareness.getStates().keys()]),
      )
      ws.send(bytes(encoding.toUint8Array(encoder)))
    }
  }

  async webSocketClose(ws: WebSocket) {
    const ids = (ws.deserializeAttachment() as { ids?: number[] } | null)?.ids ?? []
    if (ids.length > 0) awarenessProtocol.removeAwarenessStates(this.awareness, ids, null)
  }

  persist() {
    const state = Y.encodeStateAsUpdate(this.doc)
    this.ctx.storage.sql.exec('DELETE FROM ydoc WHERE id = 1')
    this.ctx.storage.sql.exec('INSERT INTO ydoc (id, state) VALUES (1, ?)', state)
  }

  broadcastSync(update: Uint8Array, origin: unknown) {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, messageSync)
    syncProtocol.writeUpdate(encoder, update)
    this.sendOthers(bytes(encoding.toUint8Array(encoder)), origin)
  }

  sendOthers(message: ArrayBuffer, origin: unknown) {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket !== origin) socket.send(message)
    }
  }

  remember(
    origin: unknown,
    change: { added: number[]; updated: number[]; removed: number[] },
  ) {
    if (!(origin instanceof WebSocket)) return
    const current = (origin.deserializeAttachment() as { ids?: number[] } | null)?.ids ?? []
    const ids = new Set(current)
    for (const id of change.added) ids.add(id)
    for (const id of change.updated) ids.add(id)
    for (const id of change.removed) ids.delete(id)
    origin.serializeAttachment({ ids: [...ids] })
  }
}

export default {
  async fetch(request: Request, env: Env) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response(
        'Karteczki — serwer synchronizacji. Klient łączy się WebSocketem pod /<kanał-pokoju>.',
        { headers: { 'content-type': 'text/plain; charset=utf-8' } },
      )
    }
    const room = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, '').split('/')[0] || 'dom')
    const id = env.SYNC_ROOM.idFromName(room)
    return env.SYNC_ROOM.get(id).fetch(request)
  },
}
