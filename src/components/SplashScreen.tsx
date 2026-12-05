'use client'

import { useState, useEffect } from 'react'
import EagleMascot from './EagleMascot'

export default function SplashScreen() {
  const [fading, setFading] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 3500)
    const goneTimer = setTimeout(() => setGone(true), 5000)
    return () => {
      clearTimeout(fadeTimer)
      clearTimeout(goneTimer)
    }
  }, [])

  if (gone) return null

  return (
    <div
      className={`fixed inset-0 z-50 bg-gradient-to-br from-teen-purple via-purple-600 to-parent-blue flex flex-col items-center justify-center transition-opacity duration-[1500ms] ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <EagleMascot width={200} height={240} animate />
      <p className="text-rose-200/70 text-sm mt-8 tracking-widest uppercase animate-pulse">
        preparando o voo...
      </p>
    </div>
  )
}
