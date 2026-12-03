import * as awarenessProtocol from 'y-protocols/awareness'
import * as Y from 'yjs'
import { roomKey } from '../src/lib/room.ts'
import { startRelay } from '../src/lib/relay.ts'

const code = `smoke-${Math.random().toString(16).slice(2)}`
const pin = '2580'
const key = await roomKey(code, pin)

const left = new Y.Doc()
const right = new Y.Doc()
const leftAwareness = new awarenessProtocol.Awareness(left)
const rightAwareness = new awarenessProtocol.Awareness(right)
const status = { left: 'offline', right: 'offline' }

const relayLeft = await startRelay({
  doc: left,
  code,
  pin,
  key,
  awareness: leftAwareness,
  onStatus: (next) => {
    status.left = next
  },
})
const relayRight = await startRelay({
  doc: right,
  code,
  pin,
  key,
  awareness: rightAwareness,
  onStatus: (next) => {
    status.right = next
  },
})

await waitFor(() => status.left === 'live' && status.right === 'live', 'połączenie z przekaźnikiem')
await sleep(600)

const leftText = left.getText('tresc')
const rightText = right.getText('tresc')
for (const letter of ['M', 'l', 'e', 'k', 'o']) {
  leftText.insert(leftText.length, letter)
  await waitFor(() => rightText.toString() === leftText.toString(), `litera „${letter}”`)
}

leftText.delete(leftText.length - 1, 1)
await waitFor(() => rightText.toString() === 'Mlek', 'usunięcie litery')

const strokes = left.getArray<number>('kreska')
const remoteStrokes = right.getArray<number>('kreska')
for (const point of [10, 12, 40, 48, 80, 90]) {
  strokes.push([point])
  await waitFor(
    () => remoteStrokes.toArray().length === strokes.length,
    `punkt ${point}`,
  )
}

strokes.delete(strokes.length - 1, 1)
await waitFor(() => remoteStrokes.length === strokes.length, 'usunięcie punktu')

relayLeft.destroy()
relayRight.destroy()
left.destroy()
right.destroy()
console.log('relay ok', code)
process.exit(0)

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitFor(predicate: () => boolean, label: string) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > 20_000) {
      throw new Error(`Timeout: ${label}. Status ${status.left}/${status.right}`)
    }
    await sleep(40)
  }
}
