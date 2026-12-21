import { motion } from 'motion/react'
import { useEffect } from 'react'
import { LogoMark } from './Logo'

export function Boot({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 1900)
    return () => window.clearTimeout(timer)
  }, [onDone])
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-12 bg-black">
      <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9 }}>
        <LogoMark className="h-36 text-mint" />
      </motion.div>
      <motion.p className="text-7xl font-medium tracking-tight" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.7 }}>
        reflex
      </motion.p>
    </div>
  )
}
