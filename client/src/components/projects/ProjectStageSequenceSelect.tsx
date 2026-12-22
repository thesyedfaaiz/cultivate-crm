import { Select } from '../ui'
import type { ProjectServiceStage } from '../../types/project'
import { sortedProjectStages, type StageInsertAfter } from '../../lib/stageReorder'

type ProjectStageSequenceSelectProps = {
  id: string
  stages: ProjectServiceStage[]
  /** Stage being positioned; omitted when adding a new stage. */
  excludeStageId?: string
  value: StageInsertAfter
  disabled?: boolean
  onChange: (value: StageInsertAfter) => void
}

export function ProjectStageSequenceSelect({
  id,
  stages,
  excludeStageId,
  value,
  disabled,
  onChange,
}: ProjectStageSequenceSelectProps) {
  const rows = sortedProjectStages(stages).filter((stage) => stage._id !== excludeStageId)
  if (rows.length === 0) return null

  return (
    <Select
      id={id}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as StageInsertAfter)}
    >
      <option value="start">First in sequence</option>
      {rows.map((stage, index) => (
        <option key={stage._id} value={stage._id}>
          After #{index + 1} — {stage.name}
        </option>
      ))}
      <option value="end">Last in sequence</option>
    </Select>
  )
}