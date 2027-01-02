'use client'

import { motion, useReducedMotion, type Variants } from 'framer-motion'
import { Play } from 'lucide-react'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const card: Variants = { rest: { y: 0 }, hover: { y: -3 }, tap: { scale: 0.96 } }
const blob: Variants = { rest: { rotate: 0, scale: 1 }, hover: { rotate: 120, scale: 1.35 } }
const icon: Variants = { rest: { scale: 1 }, hover: { scale: 1.12 } }

export function RecapButton({ onClick }: { onClick: () => void }) {
  const reduced = useReducedMotion()
  const now = new Date()
  // Same default period as YearInReview: last year in January, otherwise last month.
  const period = now.getMonth() === 0 ? String(now.getFullYear() - 1) : MONTHS[now.getMonth() - 1]

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={`Play your ${period} recap`}
      variants={reduced ? undefined : card}
      initial="rest"
      animate="rest"
      whileHover="hover"
      whileFocus="hover"
      whileTap="tap"
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className="relative flex h-14 shrink-0 items-center gap-3 overflow-hidden rounded-2xl bg-[#3B2FD9] pl-3 pr-4 text-left text-[#FFF7E8] outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D1117]"
    >
      <motion.span
        aria-hidden
        variants={reduced ? undefined : blob}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="absolute -bottom-8 -right-5 h-16 w-16 rounded-[38%] bg-[#FF6B4A]"
      />
      <motion.span
        aria-hidden
        variants={reduced ? undefined : icon}
        className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF7E8] text-[#3B2FD9]"
      >
        <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
      </motion.span>
      <span className="relative leading-tight">
        <span className="block whitespace-nowrap text-sm font-black">{period} recap</span>
        <span className="hidden whitespace-nowrap text-[11px] font-medium opacity-80 sm:block">Play your story</span>
      </span>
    </motion.button>
  )
}