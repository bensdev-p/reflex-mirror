import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Logo } from './Logo'

export function Screen({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex h-full flex-col px-24 pt-24">
      <header className="flex h-20 shrink-0 items-center justify-between">
        <Logo />
        {aside}
      </header>
      {children}
    </div>
  )
}

export function Title({ children, subtitle }: { children: ReactNode; subtitle?: string }) {
  return (
    <div className="mt-24">
      <div className="h-3 w-28 rounded-full bg-lavender" />
      <h1 className="mt-10 text-[124px] leading-[1.02] font-semibold tracking-[-0.03em] text-balance">{children}</h1>
      {subtitle && <p className="mt-7 text-5xl font-light">{subtitle}</p>}
    </div>
  )
}

export function MainButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      data-autofocus
      className={`flex w-full items-center justify-center gap-8 rounded-[36px] bg-mint py-11 text-[52px] leading-none font-semibold text-ink active:brightness-90 ${className}`}
      {...props}
    />
  )
}

export function QuietButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`flex items-center justify-center gap-5 rounded-[32px] border-2 border-edge bg-glass px-10 py-8 text-[38px] leading-none font-medium active:bg-white/20 ${className}`}
      {...props}
    />
  )
}
