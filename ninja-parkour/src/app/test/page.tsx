'use client'
import { useEffect, useState } from 'react'

export default function GamePage() {

  const [hand, setHand] = useState(0)
  const [leg, setLeg] = useState(0)

  useEffect(() => {
    const socket = new WebSocket('ws://localhost:3001')

    socket.onopen = () => {
      console.log('Connected to server')
    }

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)

        setHand(data.hand)
        setLeg(data.leg)

      } catch {}
    }

    socket.onclose = () => {
      console.log('Disconnected')
    }

    return () => socket.close()
  }, [])

  return (
    <div style={{ padding: 20 }}>
      <h1>Game Data</h1>
      <p>Hand: {hand}</p>
      <p>Leg: {leg}</p>
    </div>
  )
}