// Kiểm thử adapter PHP API, idempotency, blocking và runtime Qwen cục bộ.
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  blockPhpCommentAuthor, unblockPhpCommentAuthor,
  fetchPhpState, retryPhpCommentClassification, savePhpClassifierSettings, savePhpCommentEvaluation,
  startLocalQwenRuntime, stopLocalQwenRuntime,
  setPhpCommentStatus, submitPhpComment,
} from './phpApi.js'

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(data),
  }
}

test('loads the latest PHP post and maps public comments into the app state', async () => {
  const originalFetch = globalThis.fetch
  const paths = []
  globalThis.fetch = async (path) => {
    paths.push(path)
    if (path === '/php-api/v1/posts') {
      return jsonResponse({ data: [{ id: 8, title: 'Bài mẫu', body: 'Mô tả' }] })
    }
    return jsonResponse({
      data: [{
        id: 12,
        author_name: 'viewer@example.com',
        body: 'Bình luận đã đăng',
        status: 'published',
        created_at: '2026-12-17 00:00:00',
      }],
    })
  }

  try {
    const state = await fetchPhpState({ version: 3 })
    assert.equal(state.stream.title, 'Bài mẫu')
    assert.equal(state.stream.postId, '8')
    assert.equal(state.comments[0].id, '12')
    assert.equal(state.comments[0].status, 'visible')
    assert.equal(paths[1], '/php-api/v1/posts/8/comments')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('moderator mode reads the protected queue for the selected PHP post', async () => {
  const originalFetch = globalThis.fetch
  const paths = []
  globalThis.fetch = async (path) => {
    paths.push(path)
    if (path === '/php-api/v1/posts') return jsonResponse({ data: [{ id: 4, title: 'Post', body: 'Body' }] })
    if (path.startsWith('/php-api/v1/moderation/comments?')) return jsonResponse({ data: [{
      id: 2,
      author_name: 'Viewer',
      body: 'Qwen flagged this',
      status: 'pending',
      classifier_label: 'hate',
      classifier_reason: 'Qwen review',
      created_at: '2026-12-17 00:00:00',
    }] })
    if (path === '/php-api/v1/moderation/blocked-users') return jsonResponse({ data: [] })
    if (path === '/php-api/v1/moderation/statistics') return jsonResponse({ data: {
      comments_by_status: { pending: 1, published: 2, hidden: 0 },
      classifier_evaluation: {
        labeled_comments: 0,
        evaluated_comments: 0,
        excluded_comments: 0,
        true_positive: 0,
        false_negative: 0,
        false_positive: 0,
        true_negative: 0,
        precision: null,
        recall: null,
      },
    } })
    return jsonResponse({ data: { classifier_mode: 'qwen', sensitivity: 'strict' } })
  }

  try {
    const state = await fetchPhpState({ moderator: true })
    assert.equal(paths[1], '/php-api/v1/moderation/comments?post_id=4&limit=100')
    assert.deepEqual(new Set(paths.slice(2)), new Set([
      '/php-api/v1/moderation/settings',
      '/php-api/v1/moderation/blocked-users',
      '/php-api/v1/moderation/statistics',
    ]))
    assert.deepEqual(state.settings.ai, { enabled: true, sensitivity: 'strict' })
    assert.equal(state.comments[0].flag, 'ai')
    assert.deepEqual(state.moderationStatistics.comments_by_status, { pending: 1, published: 2, hidden: 0 })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('saves moderator-provided ground-truth labels with source and license', async () => {
  const originalFetch = globalThis.fetch
  let request
  globalThis.fetch = async (path, options) => {
    request = { path, options }
    return jsonResponse({ data: {
      comment_id: 7,
      ground_truth_label: 'spam',
      source_name: 'Reviewed fixture',
      license: 'CC BY 4.0',
      annotator_id: 'moderator',
    } })
  }

  try {
    const saved = await savePhpCommentEvaluation(7, {
      label: 'spam',
      sourceName: 'Reviewed fixture',
      license: 'CC BY 4.0',
    })
    assert.equal(request.path, '/php-api/v1/moderation/comments/7/evaluation')
    assert.equal(request.options.method, 'PUT')
    assert.deepEqual(JSON.parse(request.options.body), {
      ground_truth_label: 'spam',
      source_name: 'Reviewed fixture',
      license: 'CC BY 4.0',
    })
    assert.equal(saved.ground_truth_label, 'spam')
    await assert.rejects(savePhpCommentEvaluation(7, {
      label: 'unknown',
      sourceName: 'Reviewed fixture',
      license: 'CC BY 4.0',
    }), /Nhãn dữ liệu chuẩn/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('submits comments with idempotency and updates decisions through PHP routes', async () => {
  const originalFetch = globalThis.fetch
  const requests = []
  globalThis.fetch = async (path, options) => {
    requests.push({ path, options })
    return jsonResponse({ data: { id: 5 } })
  }

  try {
    await submitPhpComment(3, 'viewer@example.com', 'Hello')
    await setPhpCommentStatus(5, 'hidden', 'Review reason')
    assert.equal(requests[0].path, '/php-api/v1/posts/3/comments')
    assert.match(requests[0].options.headers['Idempotency-Key'], /^viewer-[0-9a-f-]{36}$/)
    assert.equal(requests[1].path, '/php-api/v1/moderation/comments/5')
    assert.equal(requests[1].options.method, 'PATCH')
    await retryPhpCommentClassification(5)
    assert.equal(requests[2].path, '/php-api/v1/moderation/comments/5/retry-classification')
    assert.equal(requests[2].options.method, 'POST')
    globalThis.fetch = async (path, options) => {
      requests.push({ path, options })
      return jsonResponse({ data: { classifier_mode: 'qwen', sensitivity: 'lenient' } })
    }
    const settings = await savePhpClassifierSettings({ enabled: true, sensitivity: 'lenient' })
    assert.deepEqual(settings, { enabled: true, sensitivity: 'lenient' })
    assert.equal(requests[3].path, '/php-api/v1/moderation/settings')
    assert.equal(requests[3].options.method, 'PUT')
    assert.deepEqual(JSON.parse(requests[3].options.body), { classifier: 'qwen', sensitivity: 'lenient' })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('reuses the same idempotency key after a network failure', async () => {
  const originalFetch = globalThis.fetch
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  const values = new Map()
  const headers = []
  let calls = 0
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) || null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  globalThis.fetch = async (_path, options) => {
    headers.push(options.headers['Idempotency-Key'])
    calls++
    if (calls === 1) throw new Error('temporary network failure')
    return jsonResponse({ data: { id: 8 } })
  }

  try {
    await assert.rejects(submitPhpComment(3, 'viewer@example.com', 'Hello'), /Không thể kết nối/)
    await submitPhpComment(3, 'viewer@example.com', 'Hello')
    assert.equal(headers[0], headers[1])
  } finally {
    globalThis.fetch = originalFetch
    if (originalStorage) Object.defineProperty(globalThis, 'sessionStorage', originalStorage)
    else delete globalThis.sessionStorage
  }
})

test('surfaces PHP API validation errors', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => jsonResponse({
    error: { code: 'invalid_reason', message: 'A reason is required.' },
  }, 422)

  try {
    await assert.rejects(setPhpCommentStatus(5, 'hidden', ''), /A reason is required/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('blocks and unblocks PHP comment authors through moderator routes', async () => {
  const originalFetch = globalThis.fetch
  const requests = []
  globalThis.fetch = async (path, options) => {
    requests.push({ path, options })
    if (options?.method === 'POST') {
      return jsonResponse({ data: { author_name: 'blocked@example.test', moderator_id: 'moderator' } })
    }
    if (options?.method === 'DELETE') {
      return jsonResponse({ data: { author_name: 'blocked@example.test', unblocked: true } })
    }
    return jsonResponse({ data: [] })
  }

  try {
    await blockPhpCommentAuthor('blocked@example.test', 'Repeated harassment')
    await unblockPhpCommentAuthor('blocked@example.test')
    assert.equal(requests[0].path, '/php-api/v1/moderation/blocked-users')
    assert.equal(requests[0].options.method, 'POST')
    assert.deepEqual(JSON.parse(requests[0].options.body), {
      author_name: 'blocked@example.test',
      reason: 'Repeated harassment',
    })
    assert.equal(requests[1].path, '/php-api/v1/moderation/blocked-users?author_name=blocked%40example.test')
    assert.equal(requests[1].options.method, 'DELETE')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('starts local Qwen and waits until its model is ready', async () => {
  const originalFetch = globalThis.fetch
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const paths = []
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { setTimeout: (callback) => setTimeout(callback, 0) },
  })
  globalThis.fetch = async (path, options) => {
    paths.push({ path, method: options?.method || 'GET' })
    const data = paths.length === 1
      ? { status: 'installing', message: 'Installing Qwen' }
      : { status: 'ready', message: 'Qwen ready' }
    return { ok: true, status: 200, json: async () => data }
  }

  try {
    const progress = []
    await startLocalQwenRuntime((message) => progress.push(message))
    assert.deepEqual(paths, [
      { path: '/__local-ai/qwen/start', method: 'POST' },
      { path: '/__local-ai/qwen/status', method: 'GET' },
    ])
    assert.deepEqual(progress, ['Installing Qwen', ''])
  } finally {
    globalThis.fetch = originalFetch
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow)
    else delete globalThis.window
  }
})

test('reports local Qwen setup failures and requests a clean stop', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (path, options) => {
    calls.push({ path, method: options?.method || 'GET' })
    if (path.endsWith('/start')) {
      return { ok: true, status: 202, json: async () => ({ status: 'installing' }) }
    }
    if (path.endsWith('/status')) {
      return { ok: true, status: 200, json: async () => ({ status: 'error', message: 'Python is required.' }) }
    }
    return { ok: true, status: 200, json: async () => ({ status: 'stopped' }) }
  }
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { setTimeout: (callback) => setTimeout(callback, 0) },
  })

  try {
    await assert.rejects(startLocalQwenRuntime(), /Python is required/)
    await stopLocalQwenRuntime()
    assert.equal(calls[2].path, '/__local-ai/qwen/stop')
    assert.equal(calls[2].method, 'POST')
  } finally {
    globalThis.fetch = originalFetch
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow)
    else delete globalThis.window
  }
})
