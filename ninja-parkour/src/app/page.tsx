'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'

// ── Parallax layers ordered back→front ──────────────────────
const BG_LAYERS = [
  { src: '/assets/bg/Sky.png',            speed: 0.02 },
  { src: '/assets/bg/Clouds.png',         speed: 0.05 },
  { src: '/assets/bg/Fuji.png',           speed: 0.08 },
  { src: '/assets/bg/Mountain_Back.png',  speed: 0.12 },
  { src: '/assets/bg/Mountain_Middle.png',speed: 0.18 },
  { src: '/assets/bg/Mountain_Front.png', speed: 0.25 },
  { src: '/assets/bg/BackgroundTrees.png',speed: 0.35 },
  { src: '/assets/bg/Trees.png',          speed: 0.45 },
  { src: '/assets/bg/House.png',          speed: 0.55 },
  { src: '/assets/bg/Shrine_Single.png',  speed: 0.60 },
  { src: '/assets/bg/Gras.png',           speed: 0.75 },
  { src: '/assets/bg/Ground.png',         speed: 1.00 },
]

// ── Controls reference ────────────────────────────────────────
const CONTROLS = [
  { icon: '🦵', action: 'Raise Leg',        result: 'JUMP' },
  { icon: '🤸', action: 'Swing Leg Fast',   result: 'RUN SPEED' },
  { icon: '✊', action: 'Swing Hand Fast',  result: 'PUNCH' },
  { icon: '👇', action: 'Push Hand Down',   result: 'SLIDE' },
]

export default function HomePage() {
  const router = useRouter()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imagesRef = useRef<HTMLImageElement[]>([])
  const offsetsRef = useRef<number[]>(BG_LAYERS.map(() => 0))
  const rafRef = useRef<number>(0)
  
  const [showControls, setShowControls] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [petals, setPetals] = useState<Array<any>>([])
  
  // Generate falling petals
  useEffect(() => {
    const generatedPetals = Array.from({ length: 18 }, (_, i) => ({
      id: i,
      left: `${Math.random() * 100}%`,
      delay: `${Math.random() * 8}s`,
      duration: `${6 + Math.random() * 8}s`,
      size: `${6 + Math.random() * 6}px`,
    }))
    setPetals(generatedPetals)
  }, [])
  
  // ── Load background images ──────────────────────────────────
  useEffect(() => {
    let loadedCount = 0
    const imgs: HTMLImageElement[] = BG_LAYERS.map((layer) => {
      const img = new Image()
      img.src = layer.src
      img.onload = () => {
        loadedCount++
        if (loadedCount === BG_LAYERS.length) setLoaded(true)
      }
      img.onerror = () => {
        loadedCount++
        if (loadedCount === BG_LAYERS.length) setLoaded(true)
      }
      return img
    })
    imagesRef.current = imgs
  }, [])
  
  // ── Parallax canvas loop ────────────────────────────────────
  useEffect(() => {
    if (!loaded) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = false
  
    const resizeCanvas = () => {
      const container = canvas.parentElement
      if (container) {
        const rect = container.getBoundingClientRect()
        canvas.width = rect.width
        canvas.height = rect.height
      }
    }
    
    resizeCanvas()
    window.addEventListener('resize', resizeCanvas)
  
    function draw() {
      if (!canvas || !ctx) return
      const W = canvas.width
      const H = canvas.height
      
      ctx.clearRect(0, 0, W, H)
  
      BG_LAYERS.forEach((layer, i) => {
        const img = imagesRef.current[i]
        if (!img || !img.complete || img.naturalWidth === 0) return
  
        // Move offset
        offsetsRef.current[i] -= layer.speed
        if (offsetsRef.current[i] <= -W) offsetsRef.current[i] = 0
  
        const x = offsetsRef.current[i]
  
        // Draw twice for seamless loop
        ctx.drawImage(img, x, 0, W, H)
        ctx.drawImage(img, x + W, 0, W, H)
      })
  
      rafRef.current = requestAnimationFrame(draw)
    }
  
    draw()
    return () => {
      cancelAnimationFrame(rafRef.current)
      window.removeEventListener('resize', resizeCanvas)
    }
  }, [loaded])
  
  const handleStart = useCallback(() => {
    router.push('/game')
  }, [router])
  
  // Don't render petals until they're generated
  if (petals.length === 0) {
    return null
  }
  
  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[var(--night)]">
 
      {/* ── Falling sakura petals ── */}
      {petals.map(p => (
        <div
          key={p.id}
          className="petal"
          style={{
            left: p.left,
            top: '-10px',
            width: p.size,
            height: p.size,
            animationDuration: p.duration,
            animationDelay: p.delay,
          }}
        />
      ))}
      
      {/* ── Parallax canvas ── */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full object-cover opacity-60"
        style={{ imageRendering: 'pixelated' }}
      />
 
      {/* ── Dark gradient overlay ── */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/80" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/30 via-transparent to-black/30" />
 
      {/* ── Vertical Japanese text decorations ── */}
      <div className="absolute left-6 top-1/2 -translate-y-1/2 vertical-text">
        忍者の道・侍の魂・桜の風
      </div>
      <div className="absolute right-6 top-1/2 -translate-y-1/2 vertical-text">
        武士道・名誉・勝利・伝説
      </div>
 
      {/* ── Top bar ── */}
      <div className="absolute top-0 left-0 right-0 flex justify-between items-center px-8 py-4 z-50">
        <div className="controller-badge">
          <div className="dot-connected animate-pulse" />
          <span className="font-mono">
            🎮 READY TO PLAY
          </span>
        </div>
        
        <div className="controller-badge">
          <span>⚔️</span>
          <span className="font-cinzel text-xs tracking-widest">NINJA PARKOUR</span>
          <span>⚔️</span>
        </div>
      </div>
 
      {/* ── Main content ── */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-6">
 
        {/* Title block */}
        <div
          className="text-center"
          style={{ animation: 'flickerIn 0.8s ease forwards' }}
        >
          {/* Japanese subtitle */}
          <p
            className="font-noto text-sm tracking-[0.5em] text-[var(--gold)] opacity-80 mb-2"
            style={{ animation: 'slideUp 0.6s ease 0.2s both' }}
          >
            忍 者 パ ル ク ー ル
          </p>
 
          {/* Main title */}
          <h1
            className="font-cinzel font-black text-gold-shimmer leading-none mb-1"
            style={{
              fontSize: 'clamp(2.5rem, 8vw, 5rem)',
              animation: 'slideUp 0.6s ease 0.3s both',
              textShadow: '0 0 40px rgba(212,160,23,0.3)',
            }}
          >
            NINJA
          </h1>
          <h1
            className="font-cinzel font-black text-gold-shimmer leading-none"
            style={{
              fontSize: 'clamp(2.5rem, 8vw, 5rem)',
              animation: 'slideUp 0.6s ease 0.4s both',
              textShadow: '0 0 40px rgba(212,160,23,0.3)',
            }}
          >
            PARKOUR
          </h1>
 
          {/* Story tagline */}
          <div
            className="ink-divider my-4 w-64 mx-auto"
            style={{ animation: 'slideUp 0.6s ease 0.5s both' }}
          />
          <p
            className="font-noto text-sm tracking-widest text-[var(--sakura)]"
            style={{ animation: 'slideUp 0.6s ease 0.6s both' }}
          >
            ✦ Rescue Princess Hime ✦
          </p>
        </div>
 
        {/* Buttons */}
        <div
          className="flex flex-col items-center gap-4 mt-4"
          style={{ animation: 'slideUp 0.6s ease 0.7s both' }}
        >
          <button 
            className="btn-primary text-sm hover:scale-105 transition-transform" 
            onClick={handleStart}
          >
            ⚔ &nbsp; START GAME &nbsp; ⚔
          </button>
 
          <button
            className="btn-secondary text-xs"
            onClick={() => setShowControls(v => !v)}
          >
            {showControls ? '✕  Close' : '?  How to Play'}
          </button>
        </div>
 
        {/* Controls panel */}
        {showControls && (
          <div
            className="mt-2 border border-[rgba(212,160,23,0.2)] bg-black/70 backdrop-blur-sm p-6"
            style={{
              animation: 'slideUp 0.3s ease both',
              clipPath: 'polygon(12px 0%, 100% 0%, calc(100% - 12px) 100%, 0% 100%)',
            }}
          >
            <p className="font-cinzel text-xs tracking-[0.3em] text-[var(--gold)] text-center mb-4">
              BODY CONTROLS
            </p>
            <div className="grid grid-cols-2 gap-3">
              {CONTROLS.map((c) => (
                <div
                  key={c.action}
                  className="flex items-center gap-3 bg-white/5 px-4 py-2"
                  style={{ clipPath: 'polygon(6px 0%, 100% 0%, calc(100% - 6px) 100%, 0% 100%)' }}
                >
                  <span className="text-2xl">{c.icon}</span>
                  <div>
                    <p className="font-noto text-xs text-[var(--mist)]">{c.action}</p>
                    <p className="font-cinzel text-xs font-bold text-[var(--crimson)] tracking-wider">
                      {c.result}
                    </p>
                  </div>
                </div>
              ))}
            </div>
 
            <div className="ink-divider mt-4 mb-3" />
 
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { e: '👹', l: 'Ronin', d: 'Punch' },
                { e: '⛩️', l: 'Wall',  d: 'Climb' },
                { e: '🪵', l: 'Hurdle',d: 'Jump'  },
              ].map(item => (
                <div key={item.l} className="bg-white/5 py-2 px-1">
                  <div className="text-xl mb-1">{item.e}</div>
                  <div className="font-cinzel text-[10px] text-[var(--rice)]">{item.l}</div>
                  <div className="font-noto text-[10px] text-[var(--crimson)]">→ {item.d}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
 
      {/* ── Bottom credits ── */}
      <div
        className="absolute bottom-4 left-0 right-0 flex justify-center"
        style={{ animation: 'slideUp 0.6s ease 1s both' }}
      >
        <p className="font-noto text-[10px] tracking-[0.4em] text-[var(--mist)] opacity-40">
          USE YOUR BODY AS THE CONTROLLER &nbsp;⚔&nbsp; POWERED BY ESP32 + MPU6050
        </p>
      </div>
 
      {/* CSS animations */}
      <style jsx>{`
        @keyframes slideIn {
          from {
            opacity: 0;
            transform: translateX(20px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
        .animate-slideIn {
          animation: slideIn 0.3s ease-out;
        }
      `}</style>
    </main>
  )
}