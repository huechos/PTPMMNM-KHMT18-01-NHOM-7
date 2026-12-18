// Adapter PHP REST: gọi API, ánh xạ post/comment/live và quản lý runtime Qwen cục bộ.
import { createDefaultModerationSettings } from './commentModeration.js'
import { createInitialEngagement } from './engagement.js'
import { streams } from '../data.js'

const API_BASE = '/php-api/v1'
const PENDING_COMMENT_REQUEST_KEY = 'openlive.php.comment.pending.v1'
const PHP_TO_DEMO_STATUS = {
  published: 'visible',
  pending: 'held',
  hidden: 'removed',
}

async function requestJson(path, options) {
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, options)
  } catch (error) {
    throw new Error(`Không thể kết nối PHP API: ${error.message}`)
  }

  const body = await response.text()
  let result
  try {
    result = body ? JSON.parse(body) : null
  } catch {
    if (response.ok) throw new Error(`PHP API trả về dữ liệu không hợp lệ (${response.status}).`)
  }
  if (!response.ok) {
    const message = result?.error?.message || result?.error || `PHP API trả về ${response.status}.`
    throw new Error(typeof message === 'string' ? message : `PHP API trả về ${response.status}.`)
  }
  return result
}

function mapComment(comment) {
  if (!comment || !['published', 'pending', 'hidden'].includes(comment.status)) {
    throw new Error('PHP API trả về bình luận không hợp lệ.')
  }
  const timestamp = Date.parse(`${String(comment.created_at).replace(' ', 'T')}Z`)
  if (!Number.isFinite(timestamp)) throw new Error('PHP API trả về thời gian bình luận không hợp lệ.')

  return {
    id: String(comment.id),
    streamId: String(comment.post_id || '1') === '1'
      ? '1'
      : `php-${String(comment.post_id)}`,
    name: String(comment.author_name || 'Người xem'),
    text: String(comment.body || ''),
    role: 'viewer',
    status: PHP_TO_DEMO_STATUS[comment.status],
    flag: comment.classifier_label === 'spam'
      ? 'spam'
      : ['offensive', 'hate'].includes(comment.classifier_label) ? 'ai' : null,
    reason: String(comment.classifier_reason || comment.classifier_error || ''),
    classifierLabel: comment.classifier_label || null,
    classifierError: Boolean(comment.classifier_error),
    groundTruthLabel: comment.ground_truth_label || null,
    evaluationSource: comment.evaluation_source || null,
    evaluationLicense: comment.evaluation_license || null,
    ts: timestamp,
    color: '#6974d8',
  }
}

function validateModerationStatistics(value) {
  const statuses = value?.comments_by_status
  const evaluation = value?.classifier_evaluation
  const countFields = [
    'labeled_comments', 'evaluated_comments', 'excluded_comments',
    'true_positive', 'false_negative', 'false_positive', 'true_negative',
  ]
  if (!statuses || !evaluation
    || !['pending', 'published', 'hidden'].every((key) => Number.isSafeInteger(statuses[key]) && statuses[key] >= 0)
    || !countFields.every((key) => Number.isSafeInteger(evaluation[key]) && evaluation[key] >= 0)
    || !['precision', 'recall'].every((key) => evaluation[key] === null
      || (typeof evaluation[key] === 'number' && evaluation[key] >= 0 && evaluation[key] <= 1))) {
    throw new Error('PHP API trả về thống kê kiểm duyệt không hợp lệ.')
  }
  return value
}

export function mapPhpCommentToDemo(comment) {
  return mapComment(comment)
}

export async function fetchPhpState({ moderator = false, version = 1 } = {}) {
  const postsResult = await requestJson('/posts')
  if (!Array.isArray(postsResult?.data)) throw new Error('PHP API trả về danh sách bài đăng không hợp lệ.')
  const post = postsResult.data.find((item) => String(item.id) === '1') || postsResult.data[0] || null
  const commentPosts = postsResult.data
  const commentResults = await Promise.all(commentPosts.map(async (item) => {
    const path = moderator
      ? `/moderation/comments?${new URLSearchParams({ post_id: String(item.id), limit: '100' })}`
      : `/posts/${encodeURIComponent(item.id)}/comments`
    const result = await requestJson(path)
    if (!Array.isArray(result?.data)) throw new Error('PHP API trả về danh sách bình luận không hợp lệ.')
    return result.data
  }))
  const comments = commentResults.flat()

  const moderationSettings = createDefaultModerationSettings()
  let moderationStatistics = null
  if (moderator) {
    const [settingsResult, blockedResult, statisticsResult] = await Promise.all([
      requestJson('/moderation/settings'),
      requestJson('/moderation/blocked-users'),
      requestJson('/moderation/statistics'),
    ])
    if (!['default', 'qwen'].includes(settingsResult?.data?.classifier_mode)
      || !['strict', 'balanced', 'lenient'].includes(settingsResult?.data?.sensitivity)) {
      throw new Error('PHP API trả về cấu hình AI không hợp lệ.')
    }
    moderationSettings.ai = {
      enabled: settingsResult.data.classifier_mode === 'qwen',
      sensitivity: settingsResult.data.sensitivity,
    }
    if (!Array.isArray(blockedResult?.data)) {
      throw new Error('PHP API trả về danh sách người bị chặn không hợp lệ.')
    }
    moderationSettings.banned = blockedResult.data.map((entry) => ({
      name: String(entry.author_name || ''),
      at: Date.parse(`${String(entry.created_at).replace(' ', 'T')}Z`) || Date.now(),
    })).filter((entry) => entry.name)
    moderationStatistics = validateModerationStatistics(statisticsResult?.data)
  }

  const stream = streams[0]
  const engagement = createInitialEngagement([stream])[stream.id]
  const lives = postsResult.data
    .filter((item) => !post || String(item.id) !== String(post.id))
    .map((item, index) => ({
      id: `php-${String(item.id)}`,
      title: String(item.title || ''),
      description: String(item.body || ''),
      streamer: String(item.owner_name || 'Streamer'),
      handle: `@${String(item.owner_name || 'streamer').toLocaleLowerCase('vi').replace(/[^a-z0-9]+/gi, '').slice(0, 24)}`,
      category: 'Trò chuyện',
      viewers: 0,
      avatar: String(item.owner_name || 'S').slice(0, 1).toUpperCase(),
      color: ['violet', 'blue', 'orange'][index % 3],
      art: '◉',
      started: 'Đang phát trực tiếp',
      featured: false,
      owner: String(item.owner_id || item.owner_name || ''),
      postId: String(item.id),
    }))

  return {
    version,
    comments: comments.map(mapComment),
    lives,
    stream: post ? {
      id: '1',
      title: String(post.title || ''),
      description: String(post.body || ''),
      startedAt: Date.now() - 42 * 60 * 1000,
      viewers: stream.viewers,
      likes: engagement.likes,
      viewerLiked: false,
      subscribed: false,
      pinnedId: null,
      streamer: stream.streamer,
      handle: stream.handle,
      category: stream.category,
      avatar: stream.avatar,
      color: stream.color,
      art: stream.art,
      started: stream.started,
      postId: String(post.id),
      owner: String(post.owner_id || post.owner_name || ''),
    } : null,
    settings: moderationSettings,
    moderationStatistics,
  }
}

function createIdempotencyKey() {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error('Trình duyệt không hỗ trợ tạo khóa yêu cầu an toàn.')
  }
  return `viewer-${globalThis.crypto.randomUUID()}`
}

export async function endPhpLive(postId, ownerId) {
  postId = normalizePhpPostId(postId)
  const query = new URLSearchParams({ owner_id: String(ownerId || '') })
  const result = await requestJson(`/posts/${encodeURIComponent(postId)}?${query}`, { method: 'DELETE' })
  if (!result?.data?.ended) throw new Error('PHP API không xác nhận đã kết thúc livestream.')
  return result.data
}

function normalizePhpPostId(streamId) {
  const value = String(streamId || '')
  return value.startsWith('php-') ? value.slice(4) : value
}

export async function submitPhpComment(postId, authorName, body) {
  postId = normalizePhpPostId(postId)
  const pendingRequest = getPendingCommentRequest(postId, authorName, body)
  const result = await requestJson(`/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': pendingRequest.idempotencyKey,
    },
    body: JSON.stringify({ author_name: authorName, body }),
  })
  if (!result?.data) throw new Error('PHP API không trả lại bình luận vừa gửi.')
  globalThis.sessionStorage?.removeItem(PENDING_COMMENT_REQUEST_KEY)
  return result.data
}

export async function createPhpLive({ title, description, ownerName, ownerId }) {
  const result = await requestJson('/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title,
      body: description,
      owner_name: ownerName,
      owner_id: ownerId,
    }),
  })
  if (!result?.data?.id) throw new Error('PHP API không trả lại livestream vừa tạo.')
  return result.data
}

function getPendingCommentRequest(postId, authorName, body) {
  const request = { postId: String(postId), authorName, body }
  const storage = globalThis.sessionStorage
  if (!storage) return { ...request, idempotencyKey: createIdempotencyKey() }
  const saved = storage.getItem(PENDING_COMMENT_REQUEST_KEY)
  if (saved) {
    let pending
    try {
      pending = JSON.parse(saved)
    } catch {
      storage.removeItem(PENDING_COMMENT_REQUEST_KEY)
    }
    if (pending
      && pending.postId === request.postId
      && pending.authorName === request.authorName
      && pending.body === request.body
      && typeof pending.idempotencyKey === 'string') {
      return pending
    }
  }
  const pending = { ...request, idempotencyKey: createIdempotencyKey() }
  storage.setItem(PENDING_COMMENT_REQUEST_KEY, JSON.stringify(pending))
  return pending
}

export async function setPhpCommentStatus(commentId, status, reason) {
  if (!['published', 'hidden'].includes(status)) {
    throw new Error('PHP API chỉ nhận trạng thái đã đăng hoặc đã ẩn.')
  }
  const result = await requestJson(`/moderation/comments/${encodeURIComponent(commentId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, reason }),
  })
  if (!result?.data) throw new Error('PHP API không trả lại quyết định kiểm duyệt.')
  return result.data
}

export async function savePhpClassifierSettings({ enabled, sensitivity }) {
  if (typeof enabled !== 'boolean' || !['strict', 'balanced', 'lenient'].includes(sensitivity)) {
    throw new Error('Cấu hình Qwen không hợp lệ.')
  }
  const result = await requestJson('/moderation/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ classifier: enabled ? 'qwen' : 'default', sensitivity }),
  })
  if (!['default', 'qwen'].includes(result?.data?.classifier_mode)
    || !['strict', 'balanced', 'lenient'].includes(result?.data?.sensitivity)) {
    throw new Error('PHP API trả về cấu hình AI không hợp lệ.')
  }
  return {
    enabled: result.data.classifier_mode === 'qwen',
    sensitivity: result.data.sensitivity,
  }
}

export async function savePhpCommentEvaluation(commentId, { label, sourceName, license }) {
  if (!['spam', 'not_spam'].includes(label)) {
    throw new Error('Nhãn dữ liệu chuẩn phải là spam hoặc not_spam.')
  }
  const result = await requestJson(`/moderation/comments/${encodeURIComponent(commentId)}/evaluation`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ground_truth_label: label,
      source_name: sourceName,
      license,
    }),
  })
  if (!result?.data || result.data.ground_truth_label !== label) {
    throw new Error('PHP API không xác nhận đã lưu nhãn dữ liệu chuẩn.')
  }
  return result.data
}

export async function blockPhpCommentAuthor(author, reason = '') {
  const normalizedAuthor = String(author || '').trim()
  if (!normalizedAuthor) throw new Error('Không xác định được người gửi.')
  const result = await requestJson('/moderation/blocked-users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ author_name: normalizedAuthor, reason }),
  })
  if (!result?.data?.author_name) throw new Error('PHP API không trả lại người gửi đã chặn.')
  return result.data
}

export async function unblockPhpCommentAuthor(author) {
  const normalizedAuthor = String(author || '').trim()
  if (!normalizedAuthor) throw new Error('Không xác định được người gửi.')
  const query = new URLSearchParams({ author_name: normalizedAuthor })
  const result = await requestJson(`/moderation/blocked-users?${query}`, { method: 'DELETE' })
  if (!result?.data) throw new Error('PHP API không trả lại kết quả bỏ chặn.')
  return result.data
}

async function requestLocalQwenRuntime(path, method = 'GET') {
  let response
  try {
    response = await fetch(`/__local-ai/qwen/${path}`, { method, cache: 'no-store' })
  } catch (error) {
    throw new Error(`Không thể kết nối trình quản lý Qwen cục bộ: ${error.message}`)
  }
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(result?.error || `Trình quản lý Qwen trả về HTTP ${response.status}.`)
  }
  if (!result || typeof result.status !== 'string') {
    throw new Error('Trình quản lý Qwen trả trạng thái không hợp lệ.')
  }
  return result
}

export async function startLocalQwenRuntime(onProgress = () => {}) {
  const started = await requestLocalQwenRuntime('start', 'POST')
  if (started.status === 'ready') return
  onProgress(started.message || 'Đang chuẩn bị dịch vụ Qwen…')

  while (true) {
    await new Promise((resolve) => window.setTimeout(resolve, 2000))
    const status = await requestLocalQwenRuntime('status')
    if (status.status === 'ready') {
      onProgress('')
      return
    }
    if (status.status === 'error' || status.status === 'stopped') {
      throw new Error(status.message || 'Không thể khởi động dịch vụ Qwen.')
    }
    onProgress(status.message || 'Đang cài hoặc tải model Qwen…')
  }
}

export async function stopLocalQwenRuntime() {
  await requestLocalQwenRuntime('stop', 'POST')
}

export async function retryPhpCommentClassification(commentId) {
  const result = await requestJson(`/moderation/comments/${encodeURIComponent(commentId)}/retry-classification`, {
    method: 'POST',
  })
  if (!result?.data) throw new Error('PHP API không trả lại kết quả phân loại.')
  return result.data
}

export function connectToPhpApi({ moderator = false, onState, onStatus, onError }) {
  let active = true
  let timer
  let version = Date.now()
  let loaded = false

  const poll = async () => {
    if (!active) return
    if (!loaded) onStatus('loading', '')
    try {
      version = Math.max(version + 1, Date.now())
      const state = await fetchPhpState({ moderator, version })
      if (!active) return
      loaded = true
      onState(state)
      onStatus('connected', '')
    } catch (error) {
      if (active) {
        const failure = error instanceof Error ? error : new Error('Không thể kết nối PHP API.')
        onStatus(loaded ? 'disconnected' : 'error', failure.message)
        onError(failure)
      }
    } finally {
      if (active) timer = window.setTimeout(poll, 3000)
    }
  }

  void poll()
  return () => {
    active = false
    window.clearTimeout(timer)
  }
}
