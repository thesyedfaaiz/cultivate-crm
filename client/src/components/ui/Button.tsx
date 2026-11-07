import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400/50 disabled:cursor-not-allowed disabled:opacity-55',
  {
    variants: {
      variant: {
        primary:
          'rounded-full bg-forest-800 text-white shadow-[0_8px_22px_rgba(157,127,48,0.28)] hover:bg-forest-700 dark:bg-forest-600 dark:hover:bg-forest-500 dark:shadow-[0_8px_22px_rgba(157,127,48,0.22)]',
        secondary:
          'rounded-full border border-gold-600/35 bg-gold-50 text-gold-700 hover:bg-gold-100 dark:border-gold-400/40 dark:bg-gold-500/15 dark:text-gold-300 dark:hover:bg-gold-500/25',
        outline:
          'rounded-full border border-line bg-cream-50 text-ink hover:bg-cream-200',
        ghost:
          'rounded-full bg-transparent text-ink hover:bg-cream-200/80',
        danger:
          'rounded-full bg-danger text-white hover:opacity-90',
        soft:
          'rounded-full bg-cream-200 text-ink hover:bg-cream-300',
        link:
          'rounded-none bg-transparent p-0 font-medium text-gold-700 underline-offset-4 hover:underline dark:text-gold-300',
      },
      size: {
        sm: 'h-9 px-3.5 text-sm',
        md: 'h-11 px-5 text-sm',
        lg: 'h-12 px-6 text-[15px]',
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
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  )
}
