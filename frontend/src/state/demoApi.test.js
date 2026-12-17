// Kiểm thử adapter Node demo API, ánh xạ và xử lý phản hồi không hợp lệ.
import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchDemoState } from './demoApi.js'

test('reports an HTTP status when the proxy returns a non-JSON error page', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: false,
    status: 502,
    text: async () => '<html>Bad Gateway</html>',
  })

  try {
    await assert.rejects(fetchDemoState(), /Máy chủ LiveTube trả về 502/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('preserves a JSON error returned by the API', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: false,
    status: 400,
    text: async () => JSON.stringify({ error: 'Yêu cầu không hợp lệ.' }),
  })

  try {
    await assert.rejects(fetchDemoState(), /Yêu cầu không hợp lệ/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('rejects JSON responses that do not match the demo API state shape', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ comments: [], stream: {}, settings: {} }),
  })

  try {
    await assert.rejects(fetchDemoState(), /dữ liệu không hợp lệ/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('allows an empty API state so the caller can initialize the demo', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    text: async () => 'null',
  })

  try {
    assert.equal(await fetchDemoState(), null)
  } finally {
    globalThis.fetch = originalFetch
  }
})
