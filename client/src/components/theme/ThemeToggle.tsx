import { Moon, Sun } from 'lucide-react'
import { cn } from '../../lib/cn'
import { IconButton, outlineIconButtonClass } from '../ui/IconButton'
import { useTheme } from './ThemeProvider'

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, toggleTheme } = useTheme()

  return (
    <IconButton
      className={cn(outlineIconButtonClass, 'shrink-0', className)}
      aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggleTheme}
    >
      {resolvedTheme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </IconButton>
  )
}
