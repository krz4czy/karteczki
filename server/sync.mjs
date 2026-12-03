import { WebSocketServer } from 'ws'
import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as syncProtocol from 'y-protocols/sync'
import * as Y from 'yjs'

const messageSync = 0
const messageAwareness = 1
const messageQueryAwareness = 3
const port = Number(process.env.SYNC_PORT || 47322)
const host = process.env.SYNC_HOST || '0.0.0.0'
const rooms = new Map()

function send(socket, bytes) {
  if (socket.readyState === 1) socket.send(bytes)
}

function roomOf(name) {
  const existing = rooms.get(name)
  if (existing) return existing
  const doc = new Y.Doc()
  const awareness = new awarenessProtocol.Awareness(doc)
  const room = { doc, awareness, controlled: new Map() }
  awareness.on('update', ({ added, updated, removed }, origin) => {
    const controlled = origin ? room.controlled.get(origin) : undefined
    if (controlled) {
      for (const id of added) controlled.add(id)
      for (const id of updated) controlled.add(id)
      for (const id of removed) controlled.delete(id)
    }
    const changed = added.concat(updated, removed)
    if (changed.length === 0) return
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, messageAwareness)
    encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(awareness, changed))
    const message = encoding.toUint8Array(encoder)
    for (const socket of room.controlled.keys()) {
      if (socket !== origin) send(socket, message)
    }
  })
  doc.on('update', (update, origin) => {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, messageSync)
    syncProtocol.writeUpdate(encoder, update)
    const message = encoding.toUint8Array(encoder)
    for (const socket of room.controlled.keys()) {
      if (socket !== origin) send(socket, message)
    }
  })
  rooms.set(name, room)
  return room
}

function handleMessage(socket, room, data) {
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data)
  const decoder = decoding.createDecoder(bytes)
  const messageType = decoding.readVarUint(decoder)
  if (messageType === messageSync) {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, messageSync)
    syncProtocol.readSyncMessage(decoder, encoder, room.doc, socket)
    if (encoding.length(encoder) > 1) send(socket, encoding.toUint8Array(encoder))
    return
  }
  if (messageType === messageAwareness) {
    awarenessProtocol.applyAwarenessUpdate(room.awareness, decoding.readVarUint8Array(decoder), socket)
    return
  }
  if (messageType === messageQueryAwareness) {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, messageAwareness)
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(room.awareness, [...room.awareness.getStates().keys()]),
    )
    send(socket, encoding.toUint8Array(encoder))
  }
}

const wss = new WebSocketServer({ host, port })
wss.on('connection', (socket, request) => {
  const name = decodeURIComponent((request.url || '/').slice(1).split('?')[0] || 'dom')
  const room = roomOf(name)
  room.controlled.set(socket, new Set())
  socket.on('message', (data) => handleMessage(socket, room, data))
  socket.on('close', () => {
    const ids = room.controlled.get(socket)
    room.controlled.delete(socket)
    if (ids && ids.size > 0) {
      awarenessProtocol.removeAwarenessStates(room.awareness, [...ids], null)
    }
    if (room.controlled.size === 0) {
      rooms.delete(name)
      room.doc.destroy()
    }
  })
  const hello = encoding.createEncoder()
  encoding.writeVarUint(hello, messageSync)
  syncProtocol.writeSyncStep1(hello, room.doc)
  send(socket, encoding.toUint8Array(hello))
})

wss.on('listening', () => {
  console.log(`synchronizacja karteczek: ws://${host}:${port}`)
})
