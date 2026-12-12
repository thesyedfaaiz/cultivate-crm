import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap font-semibold transition focus:outline-none focus:ring-0 focus-visible:ring-1 focus-visible:ring-forest-500/25 disabled:cursor-not-allowed disabled:opacity-40 disabled:saturate-50 disabled:shadow-none',
  {
    variants: {
      variant: {
        primary: 'cultivate-brand-fill rounded-full text-white',
        secondary:
          'rounded-full border border-gold-500/35 bg-gold-100/55 text-gold-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)] backdrop-blur-md hover:bg-gold-100/80 dark:border-gold-400/30 dark:bg-gold-500/15 dark:text-gold-300 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] dark:hover:bg-gold-500/25',
        outline:
          'rounded-full border border-line bg-white text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-md hover:bg-cream-100 dark:border-white/15 dark:bg-white/6 dark:shadow-none dark:hover:bg-white/10',
        ghost:
          'rounded-full bg-transparent text-ink hover:bg-cream-200/80 dark:hover:bg-white/8',
        danger:
          'rounded-full border border-red-300/40 bg-danger/90 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_20px_rgba(192,57,43,0.22)] backdrop-blur-md hover:bg-danger',
        soft:
          'rounded-full border border-line bg-cream-100 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-md hover:bg-cream-200 dark:border-white/15 dark:bg-white/6 dark:shadow-none dark:hover:bg-white/10',
        link:
          'rounded-none bg-transparent p-0 font-medium text-gold-700 underline-offset-4 hover:underline dark:text-gold-300',
      },
      size: {
        xs: 'h-7 gap-1 px-2.5 text-xs',
        sm: 'h-7 gap-1 px-2.5 text-xs',
        md: 'h-11 px-5 text-sm',
        lg: 'h-12 px-6 text-[15px]',
        xl: 'h-14 px-7 text-base',
        icon: 'size-9 rounded-full p-0',
        'icon-sm': 'size-8 rounded-full p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
)

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  icon?: ReactNode
}

export function Button({
  className,
  variant,
  size,
  type = 'button',
  icon,
  children,
  ...props
}: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props}>
      {icon}
      {children}
    </button>
  )
}
