// Adapter kết nối frontend React với Node demo API và ánh xạ dữ liệu API sang model UI.
import { initialComments, streams } from '../data.js'
import { createInitialEngagement } from './engagement.js'
import { createDefaultModerationSettings } from './commentModeration.js'

const API_COMMENT_STATUS = {
  visible: 'published',
  held: 'pending',
  removed: 'hidden',
}

const DEMO_COMMENT_STATUS = {
  published: 'visible',
  pending: 'held',
  hidden: 'removed',
}

function validateDemoState(state) {
  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  const stream = state?.stream
  const settings = state?.settings
  const validComments = Array.isArray(state?.comments) && state.comments.every((comment) => (
    isObject(comment)
    && typeof comment.id === 'string'
    && typeof comment.text === 'string'
    && ['visible', 'held', 'removed'].includes(comment.status)
    && Number.isFinite(comment.ts)
  ))
  const validStream = isObject(stream)
    && typeof stream.title === 'string'
    && typeof stream.description === 'string'
    && Number.isFinite(stream.viewers)
    && Number.isFinite(stream.likes)
    && typeof stream.viewerLiked === 'boolean'
    && typeof stream.subscribed === 'boolean'
  const validSettings = isObject(settings)
    && isObject(settings.link)
    && isObject(settings.spam)
    && isObject(settings.words)
    && Array.isArray(settings.banned)
  if (!isObject(state) || !validComments || !validStream || !validSettings) {
    throw new Error('Máy chủ LiveTube trả về dữ liệu không hợp lệ.')
  }
  return state
}

async function requestJson(path, options) {
  let response
  try {
    response = await fetch(path, options)
  } catch (error) {
    throw new Error(`Không thể kết nối máy chủ LiveTube: ${error.message}`)
  }
  const body = await response.text()
  let result
  try {
    result = body ? JSON.parse(body) : null
  } catch {
    if (response.ok) throw new Error(`Máy chủ LiveTube trả về dữ liệu không hợp lệ (${response.status}).`)
  }
  if (!response.ok) throw new Error(result?.error || `Máy chủ LiveTube trả về ${response.status}.`)
  return result
}

export function createDemoBootstrapState() {
  const stream = streams[0]
  const engagement = createInitialEngagement([stream])[stream.id]
  return {
    comments: initialComments.filter((comment) => comment.streamId === stream.id).map((comment) => ({
      id: comment.id,
      name: comment.authorName || comment.author,
      text: comment.content,
      role: 'viewer',
      status: DEMO_COMMENT_STATUS[comment.status] || 'visible',
      flag: comment.flag || null,
      reason: comment.reason || '',
      ts: comment.createdAt,
      color: '#6974d8',
    })),
    stream: {
      title: stream.title,
      description: stream.description,
      startedAt: Date.now() - 42 * 60 * 1000,
      viewers: stream.viewers,
      likes: engagement.likes,
      viewerLiked: false,
      subscribed: false,
      pinnedId: null,
    },
    settings: createDefaultModerationSettings(),
  }
}

export function mapDemoComment(comment, accounts = [], moderationReasons = {}) {
  const author = String(comment.name || 'Người xem')
  const account = accounts.find((item) => item.contact === author)
  return {
    id: comment.id,
    streamId: String(comment.streamId || '1'),
    content: String(comment.text || ''),
    status: API_COMMENT_STATUS[comment.status] || 'pending',
    flag: comment.flag || null,
    reason: moderationReasons[comment.id] || comment.reason || '',
    classifierError: Boolean(comment.classifierError),
    groundTruthLabel: comment.groundTruthLabel || null,
    evaluationSource: comment.evaluationSource || null,
    evaluationLicense: comment.evaluationLicense || null,
    author,
    authorName: account?.name || author,
    createdAt: Number.isFinite(comment.ts) ? comment.ts : Date.now(),
  }
}

export function mapDemoStatus(status) {
  const mapped = DEMO_COMMENT_STATUS[status]
  if (!mapped) throw new Error('Trạng thái kiểm duyệt không hợp lệ.')
  return mapped
}

export async function fetchDemoState() {
  const state = await requestJson('/api/state')
  return state === null ? null : validateDemoState(state)
}

export async function bootstrapDemoState(state) {
  return validateDemoState(await requestJson('/api/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state }),
  }))
}

export async function postDemoAction(action) {
  return validateDemoState(await requestJson('/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(action),
  }))
}

export function connectToDemoApi({ onState, onStatus, onError }) {
  let active = true
  let events

  const initialize = async () => {
    onStatus('loading', '')
    try {
      let state = await fetchDemoState()
      if (!state) state = await bootstrapDemoState(createDemoBootstrapState())
      if (!active) return
      onState(state)
      onStatus('connected', '')

      events = new EventSource('/api/events')
      events.onopen = () => {
        if (active) onStatus('connected', '')
      }
      events.onmessage = (event) => {
        try {
          onState(validateDemoState(JSON.parse(event.data)))
          onStatus('connected', '')
        } catch (error) {
          const failure = error instanceof Error ? error : new Error('Không đọc được dữ liệu đồng bộ từ LiveTube.')
          onStatus('error', failure.message)
          onError(failure)
        }
      }
      events.onerror = () => {
        if (active) onStatus('disconnected', 'Mất kết nối thời gian thực; đang thử kết nối lại…')
      }
    } catch (error) {
      if (active) {
        onStatus('error', error.message || 'Không thể kết nối máy chủ LiveTube.')
        onError(error)
      }
    }
  }

  initialize()
  return () => {
    active = false
    events?.close()
  }
}
