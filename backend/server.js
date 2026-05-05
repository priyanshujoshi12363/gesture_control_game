import { SerialPort } from 'serialport'
import { ReadlineParser } from '@serialport/parser-readline'
import WebSocket, { WebSocketServer } from 'ws'

const port = new SerialPort({
  path: 'COM16',
  baudRate: 115200
})

const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }))

port.on('open', () => {
  console.log("Serial Connected:", port.path)
})

const wss = new WebSocketServer({ port: 3001 })

console.log("WS Server running on ws://localhost:3001")

wss.on('connection', () => {
  console.log("Game Connected")
})

parser.on('data', (line) => {
  line = line.trim()

  if (!line.startsWith('{')) return

  try {
    const data = JSON.parse(line)

    console.log(JSON.stringify(data))

    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(data))
      }
    })

  } catch {}
})

port.on('error', (err) => {
  console.error("Serial Error:", err.message)
})