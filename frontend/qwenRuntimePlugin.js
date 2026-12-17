// Plugin Vite điều phối cài đặt, khởi động, trạng thái và dừng dịch vụ Qwen cục bộ.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'ai-service')
const BOOTSTRAP = path.join(ROOT, 'bootstrap.py')
const STATUS_FILE = path.join(ROOT, '.runtime', 'status.json')
const PORT = Number(process.env.OPENLIVE_QWEN_PORT || 3001)
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('OPENLIVE_QWEN_PORT phải là cổng từ 1 đến 65535.')
}
const SERVICE_URL = `http://127.0.0.1:${PORT}`

function sendJson(response, status, body) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(body))
}

function isLoopback(address = '') {
  return address === '127.0.0.1'
    || address === '::1'
    || address === '::ffff:127.0.0.1'
}

function sameOrigin(request) {
  const origin = request.headers.origin
  const host = request.headers.host
  if (!origin || !host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

async function readSetupStatus() {
  try {
    return JSON.parse(await readFile(STATUS_FILE, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

async function getServiceStatus() {
  let health
  try {
    const response = await fetch(`${SERVICE_URL}/api/health`, {
      signal: AbortSignal.timeout(1500),
    })
    if (!response.ok) return { occupied: true }
    health = await response.json()
  } catch (error) {
    if (error instanceof TypeError || error.name === 'TimeoutError' || error.name === 'AbortError') {
      return null
    }
    throw error
  }
  if (health?.service !== 'openlive-qwen') return { occupied: true }

  let response
  try {
    response = await fetch(`${SERVICE_URL}/api/status`, {
      signal: AbortSignal.timeout(3000),
    })
  } catch (error) {
    if (error instanceof TypeError || error.name === 'TimeoutError' || error.name === 'AbortError') {
      return { status: 'loading', message: 'Đang khởi động model Qwen…', serviceRunning: true }
    }
    throw error
  }
  if (!response.ok) throw new Error(`Qwen trả trạng thái HTTP ${response.status}.`)
  const result = await response.json()
  const modelState = result?.model_load
  if (modelState?.status === 'ready') {
    return { status: 'ready', message: 'Qwen đã sẵn sàng.', serviceRunning: true }
  }
  if (modelState?.status === 'error') {
    return {
      status: 'error',
      message: modelState.error || 'Không thể nạp model Qwen.',
      serviceRunning: true,
    }
  }
  return {
    status: 'loading',
    message: modelState?.current_model
      ? 'Đang tải và nạp model Qwen…'
      : 'Đang khởi động dịch vụ Qwen…',
    serviceRunning: true,
  }
}

export function qwenRuntimePlugin() {
  let launcher = null
  let launcherExitedAt = null
  let launchError = ''
  let shutdownToken = ''
  let stoppedByUser = false
  let launchInProgress = false

  function getPythonCandidates() {
    if (process.env.OPENLIVE_PYTHON) {
      return [{ command: process.env.OPENLIVE_PYTHON, args: [BOOTSTRAP] }]
    }
    return process.platform === 'win32'
      ? [{ command: 'py', args: ['-3', BOOTSTRAP] }, { command: 'python', args: [BOOTSTRAP] }]
      : [{ command: 'python3', args: [BOOTSTRAP] }, { command: 'python', args: [BOOTSTRAP] }]
  }

  async function launchBootstrap() {
    try {
      await unlink(STATUS_FILE)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }

    const candidates = getPythonCandidates()
    const token = randomUUID()
    shutdownToken = token
    stoppedByUser = false
    launcherExitedAt = null
    launchError = ''

    const tryLaunch = (index) => {
      const candidate = candidates[index]
      if (!candidate) {
        launchError = 'Không tìm thấy Python 3.10–3.13. Hãy cài Python rồi khởi động lại Vite.'
        return
      }

      const child = spawn(candidate.command, candidate.args, {
        cwd: ROOT,
        detached: true,
        stdio: 'ignore',
        env: {
          ...process.env,
          OPENLIVE_QWEN_PORT: String(PORT),
          OPENLIVE_QWEN_STATUS_FILE: STATUS_FILE,
          OPENLIVE_QWEN_SHUTDOWN_TOKEN: token,
        },
      })
      launcher = child
      child.once('error', () => {
        if (launcher === child) tryLaunch(index + 1)
      })
      child.once('exit', (code) => {
        if (launcher !== child) return
        launcherExitedAt = Date.now()
        if (code !== 0 && !stoppedByUser) {
          launchError = 'Không thể cài hoặc khởi động Qwen. Xem ai-service/.runtime/setup.log để biết chi tiết.'
        }
      })
      child.unref()
    }

    tryLaunch(0)
  }

  async function currentStatus() {
    const service = await getServiceStatus()
    if (service?.occupied) {
      return { status: 'error', message: `Cổng ${PORT} đang được dịch vụ khác sử dụng.` }
    }
    if (service) return service
    if (stoppedByUser) return { status: 'stopped', message: 'Dịch vụ Qwen đã dừng.' }

    const saved = await readSetupStatus()
    if (saved?.status === 'error') {
      return { status: 'error', message: saved.error || saved.message || 'Không thể cài Qwen.' }
    }
    if (launchError) return { status: 'error', message: launchError }
    if (!launcher) return { status: 'stopped', message: 'Qwen chưa được khởi động.' }
    if (saved?.status === 'installing') {
      return { status: 'installing', message: saved.message || 'Đang cài thư viện Qwen…' }
    }
    if (saved?.status === 'loading') {
      if (launcherExitedAt && Date.now() - launcherExitedAt > 30000) {
        return { status: 'error', message: 'Dịch vụ Qwen không khởi động được. Xem ai-service/.runtime/setup.log.' }
      }
      return { status: 'loading', message: saved.message || 'Đang tải model Qwen…' }
    }
    if (launcher && launcher.exitCode === null) {
      return { status: 'installing', message: 'Đang khởi chạy trình cài đặt Qwen…' }
    }
    return { status: 'stopped', message: 'Qwen chưa được khởi động.' }
  }

  async function stopRuntime() {
    const service = await getServiceStatus()
    if (service?.occupied) {
      throw new Error(`Cổng ${PORT} đang được dịch vụ khác sử dụng; không thể dừng an toàn.`)
    }
    if (service) {
      const saved = await readSetupStatus()
      const token = shutdownToken || saved?.shutdown_token
      if (!token) throw new Error('Thiếu mã xác thực nội bộ để dừng dịch vụ Qwen.')
      const response = await fetch(`${SERVICE_URL}/api/shutdown`, {
        method: 'POST',
        headers: { 'X-OpenLive-Shutdown-Token': token },
        signal: AbortSignal.timeout(3000),
      })
      if (!response.ok) throw new Error(`Không thể dừng dịch vụ Qwen (HTTP ${response.status}).`)
      let stopped = false
      for (let attempt = 0; attempt < 20; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 250))
        if (!await getServiceStatus()) {
          stopped = true
          break
        }
      }
      if (!stopped) throw new Error('Dịch vụ Qwen chưa dừng sau yêu cầu tắt.')
    } else if (launcher && launcher.exitCode === null) {
      launcher.kill()
    }
    stoppedByUser = true
    launcher = null
    launcherExitedAt = null
    launchError = ''
    return { status: 'stopped', message: 'Dịch vụ Qwen đã dừng; model đã tải vẫn được giữ trong cache.' }
  }

  return {
    name: 'openlive-local-qwen-runtime',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        let pathname
        try {
          pathname = new URL(request.url || '/', 'http://localhost').pathname
        } catch {
          return next()
        }
        if (!pathname.startsWith('/__local-ai/qwen/')) return next()
        if (!isLoopback(request.socket.remoteAddress)) {
          return sendJson(response, 403, { error: 'Chỉ cho phép quản lý Qwen từ máy cục bộ.' })
        }
        if (request.method !== 'GET' && !sameOrigin(request)) {
          return sendJson(response, 403, { error: 'Yêu cầu quản lý Qwen không cùng nguồn.' })
        }

        try {
          if (pathname === '/__local-ai/qwen/status' && request.method === 'GET') {
            return sendJson(response, 200, await currentStatus())
          }
          if (pathname === '/__local-ai/qwen/start' && request.method === 'POST') {
            if (launchInProgress) {
              return sendJson(response, 202, { status: 'installing', message: 'Đang chuẩn bị dịch vụ Qwen…' })
            }
            launchInProgress = true
            try {
              const existing = await currentStatus()
              if (existing.status === 'ready' || existing.status === 'loading' || existing.status === 'installing') {
                return sendJson(response, 200, existing)
              }
              if (existing.serviceRunning) await stopRuntime()
              if (existing.status === 'error' && existing.message.startsWith('Cổng ')) {
                return sendJson(response, 409, existing)
              }
              await launchBootstrap()
              const status = await currentStatus()
              return sendJson(response, status.status === 'error' ? 500 : 202, status)
            } finally {
              launchInProgress = false
            }
          }
          if (pathname === '/__local-ai/qwen/stop' && request.method === 'POST') {
            return sendJson(response, 200, await stopRuntime())
          }
          return sendJson(response, 404, { error: 'Không tìm thấy endpoint Qwen.' })
        } catch (error) {
          return sendJson(response, 500, { error: error.message || 'Không thể quản lý dịch vụ Qwen.' })
        }
      })
    },
  }
}
