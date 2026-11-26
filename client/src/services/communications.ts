import { get, patch, query } from './http'
import type { Page, PageParams } from './pagination'

export interface MessageTemplateRecord {
  _id: string
  key: string
  name: string
  when: string
  sms: boolean
  email: boolean
  enabled: boolean
  body: string
  createdAt?: string
}

export interface MessageChannelAttempt {
  channel: 'Email' | 'SMS' | string
  to: string
  mode: 'smtp' | 'console' | 'twilio' | 'skipped' | string
  status: 'sent' | 'logged' | 'failed' | 'skipped' | string
  error?: string
}

export interface MessageLogRecord {
  _id: string
  sentAt: string
  createdAt?: string
  templateKey?: string
  templateName: string
  clientId?: string
  clientName: string
  projectId?: string
  projectName?: string
  stageName?: string
  amount?: string
  paymentStatus?: string
  dueDate?: string
  subject?: string
  to: string
  channels: string[]
  attempts?: MessageChannelAttempt[]
  outcome?: 'delivered' | 'logged' | 'partial' | 'failed' | 'skipped' | string
  delivery?: string
  body?: string
}

export type MessageTemplatePatch = Partial<Pick<MessageTemplateRecord, 'body' | 'sms' | 'email' | 'enabled'>>

export const communicationsService = {
  listTemplates() {
    return get<MessageTemplateRecord[]>('/communications/templates')
  },
  updateTemplate(templateId: string, payload: MessageTemplatePatch) {
    return patch<MessageTemplateRecord>(`/communications/templates/${templateId}`, payload)
  },
  listLog(params: PageParams = {}) {
    return get<Page<MessageLogRecord>>(`/communications/log${query(params)}`)
  },
  getLog(logId: string) {
    return get<MessageLogRecord>(`/communications/log/${logId}`)
  },
}
