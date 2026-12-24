import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextPortalMilestone, portalTimeline } from '../dist/modules/portal/domain/portalTimeline.js'

const project = {
  recurringBilling: { enabled: false },
  services: [
    { _id: 'later', name: 'Planting', sortOrder: 2, progressPercent: 0, stages: [{ _id: 'later-stage', name: 'Install', sortOrder: 1, status: 'not_started', dueDate: new Date('2027-02-01') }] },
    { _id: 'first', name: 'Design', sortOrder: 1, progressPercent: 50, stages: [{ _id: 'review', name: 'Review', sortOrder: 2, status: 'in_progress', dueDate: new Date('2027-01-15') }, { _id: 'concept', name: 'Concept', sortOrder: 1, status: 'done', dueDate: new Date('2027-01-01') }] },
  ],
}

test('orders services and stages and finds the next unfinished milestone', () => {
  assert.deepEqual(portalTimeline(project).map((service) => service.name), ['Design', 'Planting'])
  assert.deepEqual(portalTimeline(project)[0].stages.map((stage) => stage.name), ['Concept', 'Review'])
  assert.equal(nextPortalMilestone(project).name, 'Review')
  assert.equal(nextPortalMilestone(project).serviceName, 'Design')
})

test('summarizes recurring work without a stage board', () => {
  const recurring = { ...project, recurringBilling: { enabled: true }, targetCompletionDate: new Date('2027-03-01') }
  assert.deepEqual(portalTimeline(recurring), [])
  assert.equal(nextPortalMilestone(recurring).name, 'Recurring service')
})
