'use client'

import React from 'react'
import { AlertTriangle, AlertCircle, ArrowUpRight } from 'lucide-react'

interface ConfirmationModalProps {
  isOpen: boolean
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  isDangerous?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmationModal({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText  = 'Cancel',
  isDangerous = false,
  onConfirm,
  onCancel,
}: ConfirmationModalProps) {
  if (!isOpen) return null

  // const Icon = isDangerous ? AlertTriangle : AlertCircle

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 backdrop-blur-md"
      style={{ background: 'rgba(13,17,23,0.80)' }}
      onClick={onCancel}
    >
      <div
        className="bg-[#0D1117] border border-[#30363D] rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-7 pt-7 pb-6 border-b border-[#21262D]">
          {/* Icon */}
          {/* <div className={`w-9 h-9 rounded-full flex items-center justify-center mb-5 border ${
            isDangerous
              ? 'bg-[#E8192C]/10 border-[#E8192C]/20'
              : 'bg-[#E8192C]/8 border-[#E8192C]/15'
          }`}>
            <Icon className="w-4 h-4 text-[#E8192C]" />
          </div> */}

          {/* Eyebrow */}
          <p className="text-[10px]  uppercase tracking-[0.25em] font-bold text-[#C1F85C] mb-1.5">
            {isDangerous ? 'Warning' : 'Confirm'}
          </p>

          {/* Title */}
          <h2 className="text-xl text-[#C9D1D9] tracking-tight leading-none mb-3">
            {title}
          </h2>

          {/* Message */}
          <p className="text-[12px] text-[#B1BAC4] leading-relaxed">
            {message}
          </p>

          {/* Danger strip */}
          {isDangerous && (
            <div className="flex items-center gap-2 px-3 py-2.5 mt-4 border border-[#9d7bf8]/15 rounded-xl bg-[#9d7bf8]/5">
              <div className="w-1 h-5 rounded-full bg-[#9d7bf8]/60 flex-shrink-0" />
              <p className="text-[11px] text-[#9d7bf8]/70">This action cannot be undone.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-7 py-5 border-t border-[#21262D]">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 border border-[#30363D] text-[#B1BAC4] text-[10px] font-bold uppercase tracking-widest hover:border-[#8B949E] hover:text-[#C9D1D9] transition-all"
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 px-4 py-2.5 bg-[#C1F85C] text-[#0D1117] text-[10px] font-bold uppercase tracking-widest hover:opacity-80 transition-all"
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}