import type { ReactNode } from 'react'
import { Button } from './Button'
import { Modal } from './Modal'

/** Shared confirmation step for destructive or irreversible actions. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  children,
  confirmLabel = 'Confirm',
  busyLabel,
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
  icon,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  description?: string
  children?: ReactNode
  confirmLabel?: string
  busyLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
  busy?: boolean
  icon?: ReactNode
}) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onClose()
      }}
      title={title}
      description={description}
      icon={icon}
      size="sm"
      footer={
        <>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button type="button" variant={tone} disabled={busy} onClick={onConfirm}>
            {busy ? (busyLabel ?? 'Working…') : confirmLabel}
          </Button>
        </>
      }
    >
      {children ?? null}
    </Modal>
  )
}
