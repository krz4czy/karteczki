import { useEffect, useState } from 'react'
import { IndexeddbPersistence } from 'y-indexeddb'
import * as awarenessProtocol from 'y-protocols/awareness'
import { WebsocketProvider } from 'y-websocket'
import * as Y from 'yjs'
import { roomChannel, roomKey, resolveSyncUrl } from './room.ts'
import { startRelay, type RelayHandle } from './relay.ts'

export type LiveStatus = 'connecting' | 'live' | 'offline'

export type RoomSession = {
  status: LiveStatus
  doc: Y.Doc | null
  awareness: awarenessProtocol.Awareness | null
  transport: 'server' | 'relay'
}

export function useRoomSession(code: string, pin: string, serverUrl: string | null): RoomSession {
  const [session, setSession] = useState<RoomSession>({
    status: 'connecting',
    doc: null,
    awareness: null,
    transport: serverUrl ? 'server' : 'relay',
  })

  useEffect(() => {
    const doc = new Y.Doc()
    const awareness = new awarenessProtocol.Awareness(doc)
    const handle: { relay: RelayHandle | null; provider: WebsocketProvider | null } = {
      relay: null,
      provider: null,
    }
    let cancelled = false
    const url = resolveSyncUrl(serverUrl)
    const transport = url ? 'server' : 'relay'

    const publish = (status: LiveStatus) => {
      if (!cancelled) setSession({ status, doc, awareness, transport })
    }

    void (async () => {
      const channel = await roomChannel(code, pin)
      if (cancelled) return
      const persistence = new IndexeddbPersistence(`karteczki:${channel}`, doc)
      await Promise.race([
        persistence.whenSynced,
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ])
      if (cancelled) return
      if (url) {
        const provider = new WebsocketProvider(url, channel, doc, {
          awareness,
          connect: true,
          resyncInterval: 20_000,
        })
        handle.provider = provider
        provider.on('status', (event: { status: string }) => {
          publish(event.status === 'connected' ? 'live' : event.status === 'connecting' ? 'connecting' : 'offline')
        })
        publish(provider.wsconnected ? 'live' : 'connecting')
        if (cancelled) provider.destroy()
        return
      }
      const key = await roomKey(code, pin)
      if (cancelled) return
      handle.relay = await startRelay({
        doc,
        code,
        pin,
        key,
        awareness,
        onStatus: publish,
      })
      if (cancelled) handle.relay.destroy()
      else publish('connecting')
    })()

    return () => {
      cancelled = true
      handle.relay?.destroy()
      handle.provider?.destroy()
      doc.destroy()
    }
  }, [code, pin, serverUrl])

  return session
}
