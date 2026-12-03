export type MqttStatus = 'connecting' | 'live' | 'offline'

type Handlers = {
  onMessage: (topic: string, payload: Uint8Array, retained: boolean) => void
  onStatus: (status: MqttStatus) => void
}

const BROKERS = [
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://broker.emqx.io:8084/mqtt',
  'wss://test.mosquitto.org:8081',
]

export type MqttLink = {
  publish: (topic: string, payload: Uint8Array, retain?: boolean) => void
  close: () => void
}

export function connectMqtt(topics: string[], handlers: Handlers): MqttLink {
  let closed = false
  let socket: WebSocket | null = null
  let brokerIndex = 0
  let attempt = 0
  let ping: ReturnType<typeof setInterval> | undefined
  let reconnect: ReturnType<typeof setTimeout> | undefined
  let buffer: Uint8Array<ArrayBufferLike> = new Uint8Array(0)
  let packetId = 1

  const send = (packet: Uint8Array) => {
    if (socket?.readyState !== WebSocket.OPEN) return
    const copy = new Uint8Array(packet.byteLength)
    copy.set(packet)
    socket.send(copy)
  }

  const fail = () => {
    if (closed) return
    handlers.onStatus('offline')
    attempt += 1
    if (attempt % 2 === 0) brokerIndex = (brokerIndex + 1) % BROKERS.length
    const delay = Math.min(15_000, 700 * 2 ** Math.min(attempt, 4))
    reconnect = setTimeout(open, delay)
  }

  const open = () => {
    if (closed) return
    handlers.onStatus('connecting')
    buffer = new Uint8Array(0)
    const url = BROKERS[brokerIndex] ?? BROKERS[0]
    let opened = false
    try {
      socket = new WebSocket(url, ['mqtt'])
    } catch {
      fail()
      return
    }
    socket.binaryType = 'arraybuffer'
    socket.onopen = () => {
      opened = true
      const clientId = `k${Math.random().toString(16).slice(2, 14)}`
      send(connectPacket(clientId))
    }
    socket.onerror = () => {
      if (!opened) socket?.close()
    }
    socket.onclose = () => {
      if (ping) clearInterval(ping)
      ping = undefined
      if (!closed) fail()
    }
    socket.onmessage = (event) => {
      const chunk =
        event.data instanceof ArrayBuffer
          ? new Uint8Array(event.data)
          : new Uint8Array()
      buffer = concat(buffer, chunk)
      while (true) {
        const parsed = takePacket(buffer)
        if (!parsed) break
        buffer = parsed.rest
        handlePacket(parsed.packet)
      }
    }
  }

  const handlePacket = (packet: Uint8Array) => {
    const type = packet[0] >> 4
    if (type === 2) {
      const code = packet[3] ?? 1
      if (code !== 0) {
        socket?.close()
        return
      }
      attempt = 0
      const pid = packetId++
      send(subscribePacket(topics, pid))
      return
    }
    if (type === 9) {
      handlers.onStatus('live')
      if (ping) clearInterval(ping)
      ping = setInterval(() => send(new Uint8Array([0xc0, 0x00])), 20_000)
      return
    }
    if (type === 3) {
      const qos = (packet[0] >> 1) & 0x03
      const retain = (packet[0] & 0x01) === 1
      const length = readRemaining(packet, 1)
      if (!length) return
      const start = 1 + length.size
      const end = start + length.value
      let offset = start
      const topicLen = (packet[offset] << 8) | packet[offset + 1]
      offset += 2
      const topic = new TextDecoder().decode(packet.subarray(offset, offset + topicLen))
      offset += topicLen
      if (qos > 0) offset += 2
      handlers.onMessage(topic, packet.subarray(offset, end), retain)
    }
  }

  open()

  return {
    publish(topic, payload, retain = false) {
      send(publishPacket(topic, payload, retain))
    },
    close() {
      closed = true
      if (ping) clearInterval(ping)
      if (reconnect) clearTimeout(reconnect)
      try {
        socket?.close()
      } catch {
        /* already closing */
      }
    },
  }
}

function connectPacket(clientId: string) {
  const body = [...utf8('MQTT'), 0x04, 0x02, 0x00, 0x3c, ...utf8(clientId)]
  return Uint8Array.from([0x10, ...remaining(body.length), ...body])
}

function subscribePacket(topics: string[], packetId: number) {
  const body = [packetId >> 8, packetId & 0xff]
  for (const topic of topics) body.push(...utf8(topic), 0)
  return Uint8Array.from([0x82, ...remaining(body.length), ...body])
}

function publishPacket(topic: string, payload: Uint8Array, retain: boolean) {
  const head = retain ? 0x31 : 0x30
  const topicBytes = utf8(topic)
  const body = new Uint8Array(topicBytes.length + payload.length)
  body.set(topicBytes, 0)
  body.set(payload, topicBytes.length)
  const prefix = Uint8Array.from([head, ...remaining(body.length)])
  return concat(prefix, body)
}

function utf8(value: string) {
  const bytes = new TextEncoder().encode(value)
  return [bytes.length >> 8, bytes.length & 0xff, ...bytes]
}

function remaining(length: number) {
  const out: number[] = []
  do {
    let byte = length % 128
    length = Math.floor(length / 128)
    if (length > 0) byte |= 0x80
    out.push(byte)
  } while (length > 0)
  return out
}

function readRemaining(packet: Uint8Array, offset: number) {
  let value = 0
  let shift = 0
  let size = 0
  for (let i = 0; i < 4; i += 1) {
    const byte = packet[offset + i]
    if (byte === undefined) return null
    size += 1
    value += (byte & 0x7f) << shift
    if ((byte & 0x80) === 0) return { value, size }
    shift += 7
  }
  return null
}

function takePacket(buffer: Uint8Array) {
  if (buffer.length < 2) return null
  const length = readRemaining(buffer, 1)
  if (!length) return null
  const total = 1 + length.size + length.value
  if (buffer.length < total) return null
  return { packet: buffer.subarray(0, total), rest: buffer.subarray(total) }
}

function concat(left: Uint8Array, right: Uint8Array) {
  const out = new Uint8Array(left.length + right.length)
  out.set(left, 0)
  out.set(right, left.length)
  return out
}
