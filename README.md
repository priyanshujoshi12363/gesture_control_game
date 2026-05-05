# Gesture-Based Motion Game Controller

A real-time motion-controlled game system using ESP32 and MPU6050 sensors. Control the game using hand and leg movements without a keyboard.

---

## Features

* Hand gesture detection (attack)
* Leg motion detection (movement)
* Real-time data transfer using ESP-NOW
* Low-latency USB communication to PC
* WebSocket integration with the frontend
* Smooth gameplay with live motion input

---

## System Architecture

```text
MPU6050 (Hand + Leg)
        ↓
ESP32 (2 devices)
        ↓  ESP-NOW
ESP32-C3 (Receiver)
        ↓  USB Serial
Node.js Server
        ↓  WebSocket
Next.js Frontend
```

---

## Screenshots

Add your screenshots in an `assets` folder and reference them here.

![Game UI](./assets/ui.png)
![Controller Setup](./assets/image.png)

---


## Hardware Used

* ESP32 (2 units)
* ESP32-C3 (receiver)
* MPU6050 (2 units)
* Jumper wires
* USB cable

---

## How It Works

1. MPU6050 reads tilt using the accelerometer.
2. ESP32 sender devices compute angles and transmit via ESP-NOW.
3. ESP32-C3 receives both streams and outputs combined JSON over USB.
4. Node.js reads serial data and broadcasts via WebSocket.
5. The frontend consumes the stream and drives game logic.

---

## Data Format

```json
{"hand": 32.1, "leg": 7.4}
```

---

## Backend Setup

```bash
npm install serialport ws
node server.js
```

---

## Frontend Setup

```bash
npm install
npm run dev
```

---

## WebSocket Connection

```js
const socket = new WebSocket('ws://localhost:3001')

socket.onmessage = (event) => {
  const data = JSON.parse(event.data)
  console.log(data)
}
```

---

## Example Game Logic

```js
if (data.leg > 40) {
  player.run()
}

if (data.hand > 50) {
  player.attack()
}
```

---

## Common Issues

* Serial port busy: close Arduino Serial Monitor or other tools using the port
* No data: ensure USB CDC is enabled on ESP32-C3 and correct COM port is selected
* ESP-NOW not working: ensure all devices are on the same WiFi channel

---

## Future Improvements

* Sensor fusion (complementary/Kalman filter)
* Bluetooth support
* Fully wireless PC connection
* Full-body tracking
* VR integration

---

## Author

Priyanshu Joshi

---

## Support

* Star the repository
* Share with others
* Contribute improvements

---
