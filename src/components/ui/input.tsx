import type { InputHTMLAttributes } from 'react'
import { cn } from '../../lib/utils.ts'

function Input({ className, type = 'text', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-12 w-full rounded-xl border border-black/10 bg-white/45 px-3 text-base text-foreground shadow-inner outline-none transition placeholder:text-foreground/35 focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
