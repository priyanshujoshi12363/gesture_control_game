"use client"

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'

const SP = {
  FRAME_W: 48,
  FRAME_H: 32,
  SCALE:   4,
} as const

const ANIM = {
  idle:    { row: 0, frames: 4,  fps: 6  },
  walk:    { row: 1, frames: 4,  fps: 8  },
  run:     { row: 2, frames: 8,  fps: 14 },
  jump:    { row: 3, frames: 9,  fps: 12 },
  death:   { row: 4, frames: 4,  fps: 8  },
  hurt:    { row: 5, frames: 4,  fps: 10 },
  attack1: { row: 6, frames: 9,  fps: 10 },
  attack2: { row: 7, frames: 10, fps: 10 },
  attack3: { row: 8, frames: 15, fps: 10 },
} as const

type AnimKey = keyof typeof ANIM

const BG_LAYERS = [
  { src: '/assets/bg/Sky.png',             speed: 0.00 },
  { src: '/assets/bg/Clouds.png',          speed: 0.03 },
  { src: '/assets/bg/Fuji.png',            speed: 0.06 },
  { src: '/assets/bg/Mountain_Back.png',   speed: 0.10 },
  { src: '/assets/bg/Mountain_Middle.png', speed: 0.15 },
  { src: '/assets/bg/Mountain_Front.png',  speed: 0.20 },
  { src: '/assets/bg/BackgroundTrees.png', speed: 0.30 },
  { src: '/assets/bg/Trees.png',           speed: 0.42 },
  { src: '/assets/bg/House.png',           speed: 0.55 },
  { src: '/assets/bg/Shrine_Multiple.png', speed: 0.60 },
  { src: '/assets/bg/Shrine_Single.png',   speed: 0.65 },
  { src: '/assets/bg/Gras.png',            speed: 0.80 },
  { src: '/assets/bg/Ground.png',          speed: 1.00 },
]

const OBS_CFG = {
  oni:  { color: '#8B0000', accent: '#ff4444', label: '鬼', w: 36, h: 52, speed: 1.2 },
  wall: { color: '#3d2b1a', accent: '#8B5E3C', label: '壁', w: 20, h: 64, speed: 0 },
  log:  { color: '#6B3A2A', accent: '#A0522D', label: '木', w: 52, h: 20, speed: 0 },
} as const

type ObsType = keyof typeof OBS_CFG

interface Obstacle { 
  id: number
  x: number
  type: ObsType
  scored: boolean
  enemyType?: 'ronin' | 'samurai' | 'villager' | 'lord'
  isStatic?: boolean
}
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }

const enemyImgs = {
  ronin: null as HTMLImageElement | null,
  samurai: null as HTMLImageElement | null,
  villager: null as HTMLImageElement | null,
  lord: null as HTMLImageElement | null,
}

const ENEMY_SPEEDS = {
  ronin: 2.0,
  samurai: 1.5,
  villager: 1.0,
  lord: 0.8,
}

const ENEMY_TYPES: Array<'ronin' | 'samurai' | 'villager' | 'lord'> = [
  'ronin', 'samurai', 'villager', 'lord'
]

const GROUND_RATIO = 0.78
const PLAYER_X_RATIO = 0.13
const JUMP_VEL = -16
const GRAVITY = 0.55

const LEG_STEP_DEG   = 20
const HAND_ATTACK_DEG = 50
const HAND_JUMP_DEG   = 80

export default function GamePage() {
  const router = useRouter()
  const mainCanvasRef = useRef<HTMLCanvasElement>(null)
  const bgCanvasRef   = useRef<HTMLCanvasElement>(null)
  const spriteRef     = useRef<HTMLImageElement | null>(null)
  const bgImgsRef     = useRef<(HTMLImageElement | null)[]>([])
  const wsRef         = useRef<WebSocket | null>(null)
  const lastDataTs    = useRef(0)

  const [size, setSize] = useState({ w: 1280, h: 520 })

  const [ui, setUi] = useState({
    phase:       'connecting' as 'connecting' | 'ready' | 'playing' | 'dead',
    score:       0,
    health:      100,
    combo:       0,
    highScore:   0,
    wsConnected: false,
    wsRetry:     0,
    legAngle:    0,
    handAngle:   0,
    action:      'IDLE',
  })
  const patchUi = useCallback((p: Partial<typeof ui>) =>
    setUi(prev => ({ ...prev, ...p })), [])

  const G = useRef({
    phase:       'connecting' as typeof ui.phase,
    worldX:      0,
    playerY:     0,
    velY:        0,
    onGround:    true,
    stepRemaining: 0,
    stepSpeed:     0,
    anim:        'idle' as AnimKey,
    animFrame:   0,
    animTimer:   0,
    attackTimer: 0,
    hurtTimer:   0,
    score:       0,
    health:      100,
    combo:       0,
    highScore:   0,
    obstacles:      [] as Obstacle[],
    particles:      [] as Particle[],
    obsCounter:     0,
    nextSpawnX:     0,
    frameCount:     0,
    screenFlash:    0,
    bgOffsets: BG_LAYERS.map(() => 0),
    handAngle:     0,
    legAngle:      90,
    prevHandAngle: 0,
    prevLegAngle:  90,
    lastAttackMs: 0,
    lastJumpMs:   0,
    lastStepMs:   0,
    wsConnected: false,
    wsRetry:     0,
  })

  useEffect(() => {
    const update = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  useEffect(() => {
    const spr = new Image()
    spr.src = '/assets/character/Samurai.png'
    spr.onload = () => {
      spriteRef.current = spr
      console.log(`✅ Sprite loaded: ${spr.naturalWidth}×${spr.naturalHeight}`)
    }
    spr.onerror = () => console.log('❌ Sprite failed to load!')

    BG_LAYERS.forEach((layer, i) => {
      const img = new Image()
      img.src = layer.src
      img.onload  = () => { bgImgsRef.current[i] = img }
      img.onerror = () => { bgImgsRef.current[i] = null }
    })

    const enemyPaths = {
      ronin: '/assets/character/NPC_Ronin.png',
      samurai: '/assets/character/NPC_Samurai.png',
      villager: '/assets/character/NPC_Villager.png',
      lord: '/assets/character/NPC_Lord.png',
    }

    Object.entries(enemyPaths).forEach(([key, path]) => {
      const img = new Image()
      img.src = path
      img.onload = () => {
        (enemyImgs as any)[key] = img
        console.log(`✅ Enemy loaded: ${key}`)
      }
    })
  }, [])

  const connectWS = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return
    try {
      const ws = new WebSocket('ws://localhost:3001')
      wsRef.current = ws

      ws.onopen = () => {
        G.current.wsConnected = true
        G.current.wsRetry = 0
        G.current.phase = 'ready'
        lastDataTs.current = Date.now()
        patchUi({ wsConnected: true, wsRetry: 0, phase: 'ready' })
      }

      ws.onmessage = evt => {
        try {
          const d = JSON.parse(evt.data)
          lastDataTs.current = Date.now()
          if (typeof d.hand === 'number') G.current.handAngle = d.hand
          if (typeof d.leg  === 'number') G.current.legAngle  = d.leg
        } catch (_) {}
      }

      ws.onclose = ws.onerror = () => {
        G.current.wsConnected = false
        G.current.wsRetry++
        G.current.phase = 'connecting'
        const r = G.current.wsRetry
        patchUi({ wsConnected: false, wsRetry: r, phase: 'connecting' })
        setTimeout(connectWS, Math.min(5000, r * 1000 + 1000))
      }
    } catch (_) {
      G.current.wsRetry++
      setTimeout(connectWS, 3000)
    }
  }, [patchUi])

  useEffect(() => {
    connectWS()
    const hb = setInterval(() => {
      if (
        Date.now() - lastDataTs.current > 4000 &&
        wsRef.current?.readyState === WebSocket.OPEN
      ) {
        G.current.wsConnected = false
        G.current.phase = 'connecting'
        patchUi({ wsConnected: false, phase: 'connecting' })
      }
    }, 2000)
    return () => {
      clearInterval(hb)
      wsRef.current?.close()
    }
  }, [connectWS, patchUi])

  const groundY  = (h: number) => h * GROUND_RATIO + 80
  const playerX  = (w: number) => w * PLAYER_X_RATIO

  const spawnParticles = (
    x: number, y: number, color: string, n = 12
  ) => {
    const g = G.current
    for (let i = 0; i < n; i++) {
      g.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 8,
        vy: (Math.random() - 0.5) * 8 - 2,
        life: 1,
        color,
        size: 3 + Math.random() * 5,
      })
    }
  }

  const startGame = useCallback(() => {
    const g = G.current
    const gY = groundY(size.h)

    g.phase = 'playing'
    g.worldX = 0
    g.playerY = gY
    g.velY = 0
    g.onGround = true
    g.stepRemaining = 0
    g.stepSpeed = 0
    g.anim = 'run'
    g.animFrame = 0
    g.animTimer = 0
    g.attackTimer = 0
    g.hurtTimer = 0
    g.score = 0
    g.health = 100
    g.combo = 0
    g.obstacles = []
    g.particles = []
    g.nextSpawnX = g.worldX + 300
    g.frameCount = 0
    g.screenFlash = 0
    g.bgOffsets = BG_LAYERS.map(() => 0)
    g.prevHandAngle = g.handAngle
    g.prevLegAngle  = g.legAngle
    g.lastAttackMs = 0
    g.lastJumpMs   = 0
    g.lastStepMs   = 0

    patchUi({ phase: 'playing', score: 0, health: 100, combo: 0, action: 'RUN' })
  }, [size.h, patchUi])

  const killPlayer = useCallback(() => {
    const g = G.current
    g.phase = 'dead'
    g.stepSpeed = 0
    g.stepRemaining = 0
    g.anim = 'death'
    g.animFrame = 0
    g.animTimer = 0
    g.highScore = Math.max(g.highScore, Math.floor(g.score))
    spawnParticles(playerX(size.w), g.playerY - 30, '#ff3333', 30)
    patchUi({ phase: 'dead', score: Math.floor(g.score), highScore: g.highScore })
  }, [size.w, patchUi])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const g = G.current
      if (g.wsConnected) return
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        g.legAngle = 10
        setTimeout(() => { g.legAngle = 90 }, 200)
      }
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        g.handAngle = 85
        setTimeout(() => { g.handAngle = 0 }, 150)
      }
      if (e.code === 'KeyZ') {
        g.handAngle = 55
        setTimeout(() => { g.handAngle = 0 }, 150)
      }
      if (e.code === 'KeyX') {
        g.handAngle = 70
        setTimeout(() => { g.handAngle = 0 }, 150)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const canvas = mainCanvasRef.current
    const bgCvs  = bgCanvasRef.current
    if (!canvas || !bgCvs) return

    const ctx  = canvas.getContext('2d')!
    const bctx = bgCvs.getContext('2d')!
    ctx.imageSmoothingEnabled  = false
    bctx.imageSmoothingEnabled = false

    let rafId = 0

    const drawBG = (offsets: number[], W: number, H: number) => {
      bctx.clearRect(0, 0, W, H)
      const grad = bctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#fce4b0')
      grad.addColorStop(1, '#fcd5a0')
      bctx.fillStyle = grad
      bctx.fillRect(0, 0, W, H)

      BG_LAYERS.forEach((layer, i) => {
        const img = bgImgsRef.current[i]
        if (!img?.complete || img.naturalWidth === 0) return
        const scaleH = H / img.naturalHeight
        const sw     = img.naturalWidth * scaleH
        const off    = ((offsets[i] % sw) + sw) % sw
        bctx.drawImage(img, off - sw, 0, sw, H)
        bctx.drawImage(img, off,      0, sw, H)
        bctx.drawImage(img, off + sw, 0, sw, H)
      })
    }

    const drawSprite = (
      anim: AnimKey,
      frame: number,
      cx: number,
      footY: number
    ) => {
      const spr = spriteRef.current
      const cfg = ANIM[anim]

      const dw = SP.FRAME_W * SP.SCALE
      const dh = SP.FRAME_H * SP.SCALE

      const dx = Math.round(cx - dw / 2)
      const dy = Math.round(footY - dh)

      if (!spr?.complete || spr.naturalWidth === 0) {
        ctx.fillStyle = '#1a3a6b'
        ctx.fillRect(dx, dy, dw, dh)
        ctx.fillStyle = '#fff'
        ctx.font = '10px monospace'
        ctx.textAlign = 'center'
        ctx.fillText('LOADING', cx, dy + dh / 2)
        return
      }

      const sx = (frame % cfg.frames) * SP.FRAME_W
      const sy = cfg.row               * SP.FRAME_H

      ctx.drawImage(
        spr,
        sx, sy,
        SP.FRAME_W,
        SP.FRAME_H,
        dx, dy,
        dw, dh
      )
    }

    const drawObstacle = (obs: Obstacle, worldX: number, gY: number, W: number) => {
      const sx  = obs.x - worldX
      if (sx < -100 || sx > W + 100) return

      if (obs.enemyType) {
        const img = enemyImgs[obs.enemyType]
        if (img?.complete) {
          const size = 90
          ctx.drawImage(img, sx - size/2, gY - size, size, size)
        }
      }
    }

    const drawParticles = () => {
      G.current.particles.forEach(p => {
        ctx.save()
        ctx.globalAlpha = p.life
        ctx.fillStyle   = p.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      })
    }

    const drawHUD = (W: number) => {
      const g = G.current
      ctx.save()
      ctx.imageSmoothingEnabled = false

      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(12, 8, 180, 56)
      ctx.fillStyle    = '#ffd700'
      ctx.font         = 'bold 10px monospace'
      ctx.textAlign    = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText('SCORE', 22, 14)
      ctx.font = 'bold 28px monospace'
      ctx.fillText(String(Math.floor(g.score)).padStart(6, '0'), 22, 28)

      const hx = W / 2 - 100
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(hx - 10, 8, 220, 42)
      ctx.fillStyle = '#111'
      ctx.fillRect(hx, 24, 200, 16)
      const hpPct = g.health / 100
      ctx.fillStyle = hpPct > 0.6 ? '#33ee55' : hpPct > 0.3 ? '#ffaa00' : '#ff3333'
      ctx.fillRect(hx, 24, 200 * hpPct, 16)
      ctx.strokeStyle = '#555'
      ctx.lineWidth   = 1
      ctx.strokeRect(hx, 24, 200, 16)
      ctx.fillStyle    = '#fff'
      ctx.font         = 'bold 10px monospace'
      ctx.textAlign    = 'center'
      ctx.textBaseline = 'top'
      ctx.fillText('HP', hx + 100, 11)

      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(12, 70, 180, 44)
      ctx.font      = 'bold 11px monospace'
      ctx.textAlign = 'left'
      ctx.fillStyle = '#88ff88'
      ctx.fillText(`LEG : ${g.legAngle.toFixed(1)}°`, 20, 74)
      ctx.fillStyle = '#88ccff'
      ctx.fillText(`HAND: ${g.handAngle.toFixed(1)}°`, 20, 92)

      if (g.combo > 1) {
        const hue = (g.frameCount * 4) % 360
        ctx.fillStyle = `hsl(${hue},100%,65%)`
        ctx.font      = `bold ${Math.min(38, 14 + g.combo * 0.6)}px Georgia`
        ctx.textAlign = 'right'
        ctx.fillText(`×${g.combo} COMBO`, W - 16, 16)
      }

      ctx.restore()
    }

    const processInput = (gY: number, pX: number, now: number) => {
      const g = G.current
      if (g.phase !== 'playing') return

      const prevHand = g.prevHandAngle
      const prevLeg  = g.prevLegAngle
      g.prevHandAngle = g.handAngle
      g.prevLegAngle  = g.legAngle

      if (
        prevLeg > LEG_STEP_DEG &&
        g.legAngle <= LEG_STEP_DEG &&
        g.hurtTimer <= 0 &&
        g.attackTimer <= 0 &&
        now - g.lastStepMs > 250
      ) {
        g.lastStepMs   = now
        g.stepRemaining = 28
        g.combo = Math.min(g.combo + 1, 99)
        spawnParticles(pX - 20, gY, '#d4a76a88', 5)
      }

      if (
        prevHand <= HAND_ATTACK_DEG &&
        g.handAngle > HAND_ATTACK_DEG &&
        now - g.lastAttackMs > 500 &&
        g.hurtTimer <= 0
      ) {
        g.lastAttackMs = now
        g.attackTimer  = 24
        g.anim = g.handAngle > 65 ? 'attack2' : 'attack1'
        g.animFrame = 0
        g.animTimer = 0
        spawnParticles(pX + 60, g.playerY - 40, '#ffdd44', 18)

        g.obstacles = g.obstacles.filter(obs => {
          const sx = obs.x - g.worldX
          if (obs.enemyType) {
            if (sx > pX - 60 && sx < pX + 140) {
              g.score += 200
              g.combo  = Math.min(g.combo + 1, 99)
              spawnParticles(sx, gY - 30, '#ff8800', 20)
              spawnParticles(sx, gY - 30, '#00ffff', 10)
              return false
            }
          }
          return true
        })
      }

      if (
        prevHand <= HAND_JUMP_DEG &&
        g.handAngle > HAND_JUMP_DEG &&
        g.onGround &&
        g.hurtTimer <= 0 &&
        now - g.lastJumpMs > 600
      ) {
        g.lastJumpMs = now
        g.velY       = JUMP_VEL
        g.onGround   = false
        g.anim       = 'jump'
        g.animFrame  = 0
        g.animTimer  = 0
        spawnParticles(pX, gY, '#ffffff88', 10)
      }
    }

    const tick = () => {
      const g   = G.current
      const W   = size.w
      const H   = size.h
      const gY  = groundY(H)
      const pX  = playerX(W)
      const now = Date.now()
      const dw  = SP.FRAME_W * SP.SCALE
      const dh  = SP.FRAME_H * SP.SCALE

      g.frameCount++
      processInput(gY, pX, now)

      if (g.phase === 'playing') {

        let targetSpeed = 0
        if (g.stepRemaining > 0) {
          const t    = 1 - g.stepRemaining / 28
          targetSpeed = (90 / 28) * Math.sin(t * Math.PI) * 2
          g.stepRemaining--
        }
        g.stepSpeed += (targetSpeed - g.stepSpeed) * 0.28
        g.worldX    += g.stepSpeed

        BG_LAYERS.forEach((layer, i) => {
          g.bgOffsets[i] -= layer.speed * g.stepSpeed
        })

        g.velY     += GRAVITY
        g.playerY  += g.velY
        if (g.playerY >= gY) {
          g.playerY  = gY
          g.velY     = 0
          g.onGround = true
        }

        if (g.hurtTimer > 0) {
          if (g.anim !== 'hurt') { g.anim = 'hurt'; g.animFrame = 0; g.animTimer = 0 }
        } else if (g.attackTimer > 0) {
        } else if (!g.onGround) {
          if (g.anim !== 'jump') { g.anim = 'jump' }
        } else if (g.stepRemaining > 0 || g.stepSpeed > 0.5) {
          if (g.anim !== 'run') { g.anim = 'run'; g.animFrame = 0; g.animTimer = 0 }
        } else {
          if (g.anim !== 'idle') { g.anim = 'idle'; g.animFrame = 0; g.animTimer = 0 }
        }

        const acfg = ANIM[g.anim]
        g.animTimer++
        if (g.animTimer >= Math.ceil(60 / acfg.fps)) {
          g.animTimer = 0
          g.animFrame = (g.animFrame + 1) % acfg.frames
        }

        if (g.attackTimer > 0) g.attackTimer--
        if (g.hurtTimer   > 0) g.hurtTimer--
        if (g.screenFlash > 0) g.screenFlash--

        if (g.worldX > g.nextSpawnX) {
          const spacing = 200 + Math.random() * 200
          g.nextSpawnX = g.worldX + spacing

          const last = g.obstacles[g.obstacles.length - 1]
          if (!last || (g.worldX + W - last.x >= 180)) {
            const enemyType = ENEMY_TYPES[Math.floor(Math.random() * ENEMY_TYPES.length)]
            g.obstacles.push({
              id: g.obsCounter++,
              x: g.worldX + W + 120,
              type: 'oni',
              scored: false,
              enemyType,
              isStatic: true,
            })
          }
        }

        g.obstacles = g.obstacles.filter(obs => {
          const sx  = obs.x - g.worldX
          if (sx < -120) return false

          if (g.attackTimer > 0 && Math.abs(sx - pX) < 140) {
            return true
          }

          if (obs.enemyType) {
            const size = 90
            const hL = sx - size/2 + 10
            const hR = sx + size/2 - 10

            if (
              pX + dw * 0.25 > hL &&
              pX - dw * 0.25 < hR
            ) {
              g.stepSpeed = 0
              return true
            }
          }

          if (!obs.scored && sx < pX - 60) {
            obs.scored = true
            g.score += 100
          }
          return true
        })

        g.particles = g.particles
          .map(p => ({
            ...p,
            x: p.x + p.vx, y: p.y + p.vy,
            vy: p.vy + 0.22,
            life: p.life - 0.022,
          }))
          .filter(p => p.life > 0)

        if (g.stepSpeed > 0.4) g.score += 0.035

        if (g.frameCount % 8 === 0) {
          let action = 'IDLE'
          if (!g.onGround)        action = 'JUMP'
          else if (g.attackTimer) action = 'ATTACK'
          else if (g.stepSpeed > 0.5) action = 'RUN'
          patchUi({
            score:     Math.floor(g.score),
            health:    g.health,
            combo:     g.combo,
            action,
            handAngle: g.handAngle,
            legAngle:  g.legAngle,
          })
        }

      } else if (g.phase === 'dead') {
        const acfg = ANIM['death']
        g.animTimer++
        if (g.animTimer >= Math.ceil(60 / acfg.fps)) {
          g.animTimer = 0
          g.animFrame = Math.min(g.animFrame + 1, acfg.frames - 1)
        }
        g.particles = g.particles
          .map(p => ({ ...p, x: p.x + p.vx, y: p.y + p.vy, vy: p.vy + 0.22, life: p.life - 0.018 }))
          .filter(p => p.life > 0)
      }

      drawBG(g.bgOffsets, W, H)

      ctx.clearRect(0, 0, W, H)

      ctx.fillStyle = 'rgba(0,0,0,0.10)'
      ctx.fillRect(0, gY + 2, W, H - gY)

      drawParticles()

      g.obstacles.forEach(obs => drawObstacle(obs, g.worldX, gY, W))

      ctx.save()
      ctx.globalAlpha = 0.25
      ctx.fillStyle   = '#000'
      ctx.beginPath()
      ctx.ellipse(pX, gY + 6, 28, 8, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      const blink = g.hurtTimer > 0 && g.frameCount % 6 < 3
      if (!blink) {
        drawSprite(g.anim, g.animFrame, pX, g.playerY)
      }

      if (g.screenFlash > 0) {
        ctx.save()
        ctx.globalAlpha = g.screenFlash / 20
        ctx.fillStyle   = '#ff0000'
        ctx.fillRect(0, 0, W, H)
        ctx.restore()
      }

      if (g.phase === 'playing') drawHUD(W)

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [size, killPlayer, patchUi])

  const { phase, score, health, highScore, combo, wsConnected, wsRetry, handAngle, legAngle, action } = ui

  return (
    <main className="fixed inset-0 overflow-hidden bg-black">

      <canvas ref={bgCanvasRef} width={size.w} height={size.h}
        className="absolute inset-0 w-full h-full"
        style={{ imageRendering: 'pixelated' }} />

      <canvas ref={mainCanvasRef} width={size.w} height={size.h}
        className="absolute inset-0 w-full h-full"
        style={{ imageRendering: 'pixelated' }} />

      <div className="absolute top-3 right-3 z-30 flex items-center gap-2
        bg-black/70 backdrop-blur px-3 py-1.5 rounded-full border border-yellow-500/30 text-xs font-mono">
        <div className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-green-400 animate-pulse' : 'bg-red-500'}`} />
        <span className="text-gray-300">
          {wsConnected ? 'ESP32 LIVE' : wsRetry > 0 ? `RETRY ${wsRetry}` : 'CONNECTING…'}
        </span>
        {wsConnected && phase === 'playing' && (
          <span className="text-yellow-400 ml-1">{action}</span>
        )}
      </div>

      <button onClick={() => router.push('/')}
        className="fixed top-3 left-3 z-50 bg-black/60 hover:bg-black/80 text-white
          text-sm px-4 py-2 rounded-xl backdrop-blur transition border border-white/10">
        ← 戻る
      </button>

      {phase === 'connecting' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/90 backdrop-blur-sm">
          <div className="text-center max-w-sm px-6">
            <div className="text-6xl mb-5 animate-spin" style={{ display: 'inline-block' }}>⚙️</div>
            <h1 className="text-3xl font-bold text-yellow-400 mb-2 tracking-widest"
              style={{ fontFamily: 'Georgia,serif' }}>待機中</h1>
            <p className="text-gray-300 mb-1">Waiting for ESP32 Controller</p>
            <p className="text-gray-500 text-sm mb-5">
              {wsRetry > 0 ? `Attempt ${wsRetry} — retrying…` : 'ws://localhost:3001'}
            </p>
            <div className="flex justify-center gap-2 mb-5">
              {[0,1,2].map(i => (
                <div key={i} className="w-2 h-2 bg-yellow-500 rounded-full animate-bounce"
                  style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
            <div className="bg-yellow-950/60 border border-yellow-800/40 rounded-xl p-4 text-left text-xs font-mono space-y-1">
              <p className="text-yellow-400">📡 ESP32 sends JSON:</p>
              <p className="text-gray-300">{'{ "hand": 59.08, "leg": 10.42 }'}</p>
            </div>
          </div>
        </div>
      )}

      {phase === 'ready' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="text-center px-8 max-w-lg">
            <div className="text-7xl mb-3">⚔️</div>
            <h1 className="text-5xl font-bold text-yellow-400 tracking-widest mb-1"
              style={{ fontFamily: 'Georgia,serif', textShadow: '0 0 30px #ffd700' }}>
              侍ランナー
            </h1>
            <p className="text-gray-300 text-lg tracking-widest mb-6">SAMURAI RUNNER</p>

            <div className="grid grid-cols-3 gap-3 mb-6 text-sm">
              {[
                { icon: '🦵', title: 'LEG < 20°',  desc: 'Take a step forward' },
                { icon: '⚔️', title: 'HAND > 50°', desc: 'Slash enemies'       },
                { icon: '🙌', title: 'HAND > 80°', desc: 'Jump over obstacles' },
              ].map(c => (
                <div key={c.title} className="bg-white/5 border border-white/10 rounded-xl p-3">
                  <div className="text-2xl mb-1">{c.icon}</div>
                  <div className="text-yellow-400 font-bold text-xs">{c.title}</div>
                  <div className="text-gray-400 text-xs mt-1">{c.desc}</div>
                </div>
              ))}
            </div>

            <div className="flex justify-center gap-6 mb-6 font-mono text-sm">
              <span className="text-green-400">🦵 {legAngle.toFixed(1)}°</span>
              <span className="text-blue-400">✋ {handAngle.toFixed(1)}°</span>
            </div>

            <button onClick={startGame}
              className="bg-yellow-500 hover:bg-yellow-400 active:scale-95 text-black
                font-bold text-xl px-12 py-4 rounded-2xl transition-all tracking-widest
                shadow-lg shadow-yellow-500/30"
              style={{ fontFamily: 'Georgia,serif' }}>
              ⚔ 開始 START ⚔
            </button>

            <p className="text-gray-600 text-xs mt-3 font-mono">
              (Keyboard: → step &nbsp;|&nbsp; Space jump &nbsp;|&nbsp; Z attack)
            </p>
          </div>
        </div>
      )}

      {phase === 'dead' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/88 backdrop-blur-sm">
          <div className="text-center px-8">
            <div className="text-7xl mb-3 animate-bounce">💀</div>
            <h2 className="text-5xl font-bold text-red-500 tracking-widest mb-1"
              style={{ fontFamily: 'Georgia,serif', textShadow: '0 0 24px #ff000099' }}>
              GAME OVER
            </h2>
            <p className="text-gray-500 mb-6 tracking-widest">敗北</p>

            <div className="flex gap-10 justify-center mb-8">
              <div>
                <div className="text-gray-500 text-xs tracking-widest mb-1">SCORE</div>
                <div className="text-4xl font-bold text-yellow-400 font-mono">
                  {String(score).padStart(6, '0')}
                </div>
              </div>
              <div className="w-px bg-white/10" />
              <div>
                <div className="text-gray-500 text-xs tracking-widest mb-1">BEST</div>
                <div className="text-4xl font-bold text-orange-400 font-mono">
                  {String(highScore).padStart(6, '0')}
                </div>
              </div>
            </div>

            {combo > 2 && (
              <p className="text-purple-400 text-sm mb-4">Best combo: ×{combo}</p>
            )}

            <button onClick={startGame} disabled={!wsConnected}
              className={`font-bold text-xl px-12 py-4 rounded-2xl tracking-widest transition-all
                ${wsConnected
                  ? 'bg-yellow-500 hover:bg-yellow-400 active:scale-95 text-black shadow-yellow-500/30'
                  : 'bg-gray-800 text-gray-600 cursor-not-allowed'}`}
              style={{ fontFamily: 'Georgia,serif' }}>
              {wsConnected ? '⚔ 再挑戦 RETRY ⚔' : '⏳ Waiting for ESP32…'}
            </button>
          </div>
        </div>
      )}

      {phase === 'playing' && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20
          bg-black/55 px-5 py-1.5 rounded-full flex gap-5 text-xs text-gray-400 font-mono whitespace-nowrap">
          <span>🦵 Leg &lt;20° → Step</span>
          <span>⚔️ Hand &gt;50° → Slash</span>
          <span>🙌 Hand &gt;80° → Jump</span>
        </div>
      )}

    </main>
  )
}