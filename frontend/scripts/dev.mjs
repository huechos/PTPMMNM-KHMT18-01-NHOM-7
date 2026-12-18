// Khởi động Vite dev server an toàn: không tạo instance trùng cổng 5173.
import { spawn } from 'node:child_process'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const viteEntry = path.join(frontendRoot, 'node_modules', 'vite', 'bin', 'vite.js')
const viteLockDirectory = path.join(frontendRoot, 'node_modules', '.vite', 'lock')

async function serverIsAlreadyRunning() {
  try {
    const response = await fetch('http://localhost:5173/', {
      signal: AbortSignal.timeout(750),
    })
    return response.ok
  } catch {
    return false
  }
}

if (await serverIsAlreadyRunning()) {
  console.log('Vite đã chạy tại http://localhost:5173/. Không khởi động instance thứ hai.')
  process.exit(0)
}

await rm(viteLockDirectory, { recursive: true, force: true })

const child = spawn(process.execPath, [viteEntry, '--bypass-lock'], {
  cwd: frontendRoot,
  env: process.env,
  stdio: 'inherit',
})

child.once('error', (error) => {
  console.error(`Không thể khởi động Vite: ${error.message}`)
  process.exitCode = 1
})

child.once('exit', (code, signal) => {
  process.exitCode = signal ? 1 : (code ?? 1)
})
