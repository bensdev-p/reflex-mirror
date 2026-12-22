// Starts the Reflex backend and frontend together on Windows, macOS or Linux.
//   node scripts/dev.mjs                 both
//   node scripts/dev.mjs --web-only      interface only, no Python needed
//   node scripts/dev.mjs --test-backend  run the backend tests
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const backend = join(root, 'services', 'backend')
const venv = join(backend, '.venv')
const venvPython =
  process.platform === 'win32' ? join(venv, 'Scripts', 'python.exe') : join(venv, 'bin', 'python')
const testing = process.argv.includes('--test-backend')
const webOnly = process.argv.includes('--web-only')

const run = (command, args) => spawnSync(command, args, { cwd: backend, stdio: 'inherit' }).status === 0

function findPython() {
  const candidates = process.platform === 'win32' ? [['py', '-3'], ['python']] : [['python3'], ['python']]
  const check = 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)'
  return candidates.find(([command, ...args]) => spawnSync(command, [...args, '-c', check]).status === 0)
}

/** Creates the virtual environment, and reinstalls only when the requirements change. */
function prepareBackend() {
  if (!existsSync(venvPython)) {
    const python = findPython()
    if (!python) {
      console.error('\nPython 3.11 or newer was not found. Install it from https://www.python.org/downloads/')
      return false
    }
    console.log('Setting up the backend. This happens once and takes about a minute.')
    const [command, ...args] = python
    if (!run(command, [...args, '-m', 'venv', '.venv'])) return false
  }
  const file = testing ? 'requirements-dev.txt' : 'requirements.txt'
  const stamp = join(venv, `installed-${file}`)
  const wanted = readFileSync(join(backend, 'requirements.txt'), 'utf8') + readFileSync(join(backend, file), 'utf8')
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === wanted) return true
  if (!run(venvPython, ['-m', 'pip', 'install', '--disable-pip-version-check', '-q', '-r', file])) return false
  writeFileSync(stamp, wanted)
  return true
}

/** Voice commands are optional, so a computer that can't install them still runs everything else. */
function prepareVoice() {
  const stamp = join(venv, 'installed-voice')
  const wanted = readFileSync(join(backend, 'requirements-voice.txt'), 'utf8')
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === wanted) return
  console.log('Setting up voice commands.')
  if (run(venvPython, ['-m', 'pip', 'install', '--disable-pip-version-check', '-q', '--only-binary', ':all:', '-r', 'requirements-voice.txt'])) {
    writeFileSync(stamp, wanted)
  } else {
    console.error('Voice commands could not be installed. Everything else still works.')
  }
}

if (testing) {
  if (!prepareBackend()) process.exit(1)
  prepareVoice()
  process.exit(run(venvPython, ['-m', 'pytest', '-q']) ? 0 : 1)
}

const vite = join(root, 'node_modules', 'vite', 'bin', 'vite.js')
if (!existsSync(vite)) {
  console.error('Run "npm ci" first.')
  process.exit(1)
}

const children = []
const start = (command, args, cwd) => {
  const child = spawn(command, args, { cwd, stdio: 'inherit' })
  children.push(child)
  return child
}
const stop = (code) => {
  for (const child of children) child.kill()
  process.exit(code)
}
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

if (!webOnly) {
  if (prepareBackend()) {
    prepareVoice()
    const api = start(
      venvPython,
      ['-m', 'uvicorn', 'reflex_backend.main:create_app', '--factory', '--host', '127.0.0.1', '--port', '8000', '--reload', '--reload-dir', 'reflex_backend', '--log-level', 'warning'],
      backend,
    )
    api.on('exit', () => console.error('\nThe backend stopped. The interface keeps running on built-in sample data.'))
  } else {
    console.error('Continuing without the backend. The interface will use built-in sample data.\n')
  }
}

console.log('\nOpen http://127.0.0.1:5173 in Chrome or Edge. Press Ctrl+C here to stop.\n')
start(process.execPath, [vite], join(root, 'apps', 'mirror')).on('exit', (code) => stop(code ?? 0))
