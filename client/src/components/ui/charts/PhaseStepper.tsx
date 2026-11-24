import { Check } from 'lucide-react'
import { cn } from '../../../lib/cn'

export type PhaseStep = {
  id: string
  label: string
  status: 'completed' | 'current' | 'pending'
  detail?: string
}

export function PhaseStepper({
  steps,
  className,
}: {
  steps: PhaseStep[]
  className?: string
}) {
  if (steps.length === 0) return null

  return (
    <ol
      className={cn(
        'flex gap-3 overflow-x-auto pb-1 sm:grid sm:gap-0 sm:overflow-visible',
        steps.length <= 3 && 'sm:grid-cols-3',
        steps.length === 4 && 'sm:grid-cols-4',
        steps.length === 5 && 'sm:grid-cols-5',
        steps.length >= 6 && 'sm:grid-cols-6',
        className,
      )}
    >
      {steps.map((step, index) => {
        const done = step.status === 'completed'
        const current = step.status === 'current'
        const connectorDone =
          step.status === 'completed' ||
          steps[index + 1]?.status === 'completed' ||
          steps[index + 1]?.status === 'current'

        return (
          <li key={step.id} className="relative min-w-[7.5rem] flex-1 sm:min-w-0">
            {index < steps.length - 1 ? (
              <span
                className={cn(
                  'absolute top-3.5 left-[calc(50%+16px)] hidden h-0.5 w-[calc(100%-32px)] sm:block',
                  connectorDone ? 'bg-brand' : 'bg-line',
                )}
                aria-hidden
              />
            ) : null}
            <div className="flex flex-col items-center text-center">
              <span
                className={cn(
                  'relative z-[1] flex size-7 items-center justify-center rounded-full border-2 text-xs font-bold',
                  done && 'border-brand bg-brand text-white',
                  current &&
                    'border-forest-500 bg-white/55 text-forest-700 ring-4 ring-forest-500/15 backdrop-blur-md dark:bg-white/10',
                  !done && !current && 'border-white/50 bg-white/35 text-muted backdrop-blur-md dark:border-white/10 dark:bg-white/5',
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} /> : null}
                {current ? <span className="size-2.5 rounded-full bg-brand" /> : null}
                {!done && !current ? <span className="size-2 rounded-full bg-cream-400" /> : null}
              </span>
              <span className="mt-2.5 truncate text-sm font-bold text-ink">{step.label}</span>
              <span
                className={cn(
                  'mt-0.5 line-clamp-2 text-xs',
                  current ? 'font-medium text-forest-700 dark:text-forest-300' : 'text-muted',
                )}
              >
                {step.detail ?? (done ? 'Completed' : current ? 'In progress' : 'Pending')}
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
