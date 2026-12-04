export const CONTROL_SIZES = ['xs', 'sm', 'md', 'lg', 'xl'] as const
export type ControlSize = (typeof CONTROL_SIZES)[number]

/** Shared box metrics. `md` matches the original control height and radius. */
export const controlMetrics: Record<
  ControlSize,
  {
    frame: string
    padX: string
    padLeft: string
    padRight: string
    iconLeft: string
    iconRight: string
    label: string
    fieldGap: string
    textarea: string
    textareaIcon: string
  }
> = {
  xs: {
    frame: 'h-7 rounded-lg text-xs',
    padX: 'px-2',
    padLeft: 'pl-7',
    padRight: 'pr-7',
    iconLeft: 'left-2',
    iconRight: 'right-2',
    label: 'text-[11px]',
    fieldGap: 'gap-0.5',
    textarea: 'min-h-14 rounded-lg px-2 py-1.5 text-xs',
    textareaIcon: 'top-1.5 left-2',
  },
  sm: {
    frame: 'h-8 rounded-[10px] text-sm',
    padX: 'px-2.5',
    padLeft: 'pl-8',
    padRight: 'pr-8',
    iconLeft: 'left-2.5',
    iconRight: 'right-2.5',
    label: 'text-xs',
    fieldGap: 'gap-1',
    textarea: 'min-h-16 rounded-[10px] px-2.5 py-2 text-sm',
    textareaIcon: 'top-2 left-2.5',
  },
  md: {
    frame: 'h-11 rounded-[14px] text-sm',
    padX: 'px-3.5',
    padLeft: 'pl-10',
    padRight: 'pr-10',
    iconLeft: 'left-3.5',
    iconRight: 'right-3.5',
    label: 'text-sm',
    fieldGap: 'gap-1.5',
    textarea: 'min-h-24 rounded-[14px] px-3.5 py-3 text-sm',
    textareaIcon: 'top-3.5 left-3.5',
  },
  lg: {
    frame: 'h-12 rounded-2xl text-[15px]',
    padX: 'px-4',
    padLeft: 'pl-11',
    padRight: 'pr-11',
    iconLeft: 'left-4',
    iconRight: 'right-4',
    label: 'text-sm',
    fieldGap: 'gap-2',
    textarea: 'min-h-28 rounded-2xl px-4 py-3 text-[15px]',
    textareaIcon: 'top-3.5 left-4',
  },
  xl: {
    frame: 'h-14 rounded-2xl text-base',
    padX: 'px-4',
    padLeft: 'pl-12',
    padRight: 'pr-12',
    iconLeft: 'left-4',
    iconRight: 'right-4',
    label: 'text-base',
    fieldGap: 'gap-2',
    textarea: 'min-h-32 rounded-2xl px-4 py-3.5 text-base',
    textareaIcon: 'top-4 left-4',
  },
}
