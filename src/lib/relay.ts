import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as syncProtocol from 'y-protocols/sync'
import * as Y from 'yjs'
import { connectMqtt, type MqttStatus } from './mqtt.ts'
import { decryptBytes, encryptBytes, roomChannel } from './room.ts'

const MESSAGE_SYNC = 0
const MESSAGE_AWARENESS = 1
const REMOTE = 'relay'

export type RelayHandle = {
  destroy: () => void
}

export async function startRelay(options: {
  doc: Y.Doc
  code: string
  pin: string
  key: CryptoKey
  awareness: awarenessProtocol.Awareness
  onStatus: (status: MqttStatus) => void
}): Promise<RelayHandle> {
  const channel = await roomChannel(options.code, options.pin)
  const liveTopic = `krt1/${channel}/live`
  const snapTopic = `krt1/${channel}/snap`
  const clientId = crypto.getRandomValues(new Uint8Array(8))
  let closed = false
  let online = false
  let bootstrapped = false
  let sawRemote = false
  const queue: Uint8Array[] = []
  let snapTimer: ReturnType<typeof setTimeout> | undefined
  let helloTimer: ReturnType<typeof setTimeout> | undefined
  let channelBc: BroadcastChannel | null = null

  const sameClient = (payload: Uint8Array) => {
    if (payload.length < 8) return false
    for (let i = 0; i < 8; i += 1) if (payload[i] !== clientId[i]) return false
    return true
  }

  const seal = async (message: Uint8Array) => {
    const secret = await encryptBytes(options.key, message)
    const out = new Uint8Array(clientId.length + secret.length)
    out.set(clientId, 0)
    out.set(secret, clientId.length)
    return out
  }

  const openMessage = async (payload: Uint8Array) => {
    if (payload.length <= 8) return null
    return decryptBytes(options.key, payload.subarray(8))
  }

  const link = connectMqtt([liveTopic, snapTopic], {
    onStatus(status) {
      if (closed) return
      online = status === 'live'
      options.onStatus(status)
      if (status === 'live') {
        void flush()
        if (helloTimer) clearTimeout(helloTimer)
        helloTimer = setTimeout(() => {
          bootstrapped = true
          void sendSyncStep1()
          void sendState()
          scheduleSnap()
        }, 250)
      }
    },
    onMessage(topic, payload, retained) {
      if (closed) return
      if (!retained && sameClient(payload)) return
      void accept(topic, payload, retained)
    },
  })

  async function publish(topic: string, message: Uint8Array, retain = false) {
    const sealed = await seal(message)
    if (closed) return
    if (!online) {
      if (!retain) queue.push(sealed)
      return
    }
    link.publish(topic, sealed, retain)
  }

  async function flush() {
    const batch = queue.splice(0)
    for (const sealed of batch) link.publish(liveTopic, sealed, false)
    await sendSyncStep1()
  }

  async function sendSyncStep1() {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE_SYNC)
    syncProtocol.writeSyncStep1(encoder, options.doc)
    await publish(liveTopic, encoding.toUint8Array(encoder))
  }

  async function sendState() {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE_SYNC)
    syncProtocol.writeSyncStep2(encoder, options.doc)
    await publish(liveTopic, encoding.toUint8Array(encoder))
  }

  function scheduleSnap() {
    if (!bootstrapped) return
    if (snapTimer) clearTimeout(snapTimer)
    snapTimer = setTimeout(() => {
      void publishSnapshot()
    }, 900)
  }

  async function publishSnapshot() {
    const vector = Y.encodeStateVector(options.doc)
    if (vector.length <= 1 && !sawRemote) return
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE_SYNC)
    syncProtocol.writeSyncStep2(encoder, options.doc)
    await publish(snapTopic, encoding.toUint8Array(encoder), true)
  }

  async function accept(topic: string, payload: Uint8Array, retained: boolean) {
    const message = await openMessage(payload)
    if (!message || closed) return
    if (topic === snapTopic || retained) sawRemote = true
    const decoder = decoding.createDecoder(message)
    const messageType = decoding.readVarUint(decoder)
    if (messageType === MESSAGE_SYNC) {
      const encoder = encoding.createEncoder()
      encoding.writeVarUint(encoder, MESSAGE_SYNC)
      syncProtocol.readSyncMessage(decoder, encoder, options.doc, REMOTE)
      if (encoding.length(encoder) > 1) {
        await publish(liveTopic, encoding.toUint8Array(encoder))
      }
      return
    }
    if (messageType === MESSAGE_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(
        options.awareness,
        decoding.readVarUint8Array(decoder),
        REMOTE,
      )
    }
  }

  const onUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === REMOTE || origin === 'bc') return
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE_SYNC)
    syncProtocol.writeUpdate(encoder, update)
    const bytes = encoding.toUint8Array(encoder)
    void publish(liveTopic, bytes)
    channelBc?.postMessage(bytes)
    scheduleSnap()
  }

  const onAwareness = (
    {
      added,
      updated,
      removed,
    }: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ) => {
    if (origin === REMOTE || origin === 'bc') return
    const changed = added.concat(updated, removed)
    if (changed.length === 0) return
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE_AWARENESS)
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(options.awareness, changed),
    )
    const bytes = encoding.toUint8Array(encoder)
    void publish(liveTopic, bytes)
    channelBc?.postMessage(bytes)
  }

  options.doc.on('update', onUpdate)
  options.awareness.on('update', onAwareness)

  if (typeof BroadcastChannel !== 'undefined') {
    channelBc = new BroadcastChannel(`karteczki-${channel}`)
    channelBc.onmessage = (event: MessageEvent<Uint8Array>) => {
      if (!(event.data instanceof Uint8Array)) return
      const bytes = event.data
      const decoder = decoding.createDecoder(bytes)
      const messageType = decoding.readVarUint(decoder)
      if (messageType === MESSAGE_SYNC) {
        const encoder = encoding.createEncoder()
        encoding.writeVarUint(encoder, MESSAGE_SYNC)
        syncProtocol.readSyncMessage(decoder, encoder, options.doc, 'bc')
        return
      }
      if (messageType === MESSAGE_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(
          options.awareness,
          decoding.readVarUint8Array(decoder),
          'bc',
        )
      }
    }
  }

  return {
    destroy() {
      if (snapTimer) clearTimeout(snapTimer)
      if (helloTimer) clearTimeout(helloTimer)
      awarenessProtocol.removeAwarenessStates(
        options.awareness,
        [options.doc.clientID],
        'local',
      )
      closed = true
      options.doc.off('update', onUpdate)
      options.awareness.off('update', onAwareness)
      channelBc?.close()
      link.close()
    },
  }
}
