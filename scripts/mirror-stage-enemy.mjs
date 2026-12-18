import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const store = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repository = 'yuanyan3060/ArknightsGameResource'
const revision = 'b1bb990f68e51b7f085516371021e5bdd8a8b653'
const inventoryPath = path.join(store, 'stage-enemy-source.json')
const manifestPath = path.join(store, 'stage-enemy-manifest.json')
const naming = JSON.parse(await fs.readFile(path.join(store, 'stage-enemy-names.json'), 'utf8'))
const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest('hex')
const blobHash = (bytes) => hash('sha1', Buffer.concat([Buffer.from('blob ' + bytes.length + '\0'), bytes]))
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

async function request(url) {
  let last
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(45000) })
      if (!response.ok) throw new Error('HTTP ' + response.status + ': ' + url)
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      last = error
      if (attempt < 3) await sleep(1000 * 2 ** attempt)
    }
  }
  throw last
}

let inventory
try {
  inventory = JSON.parse(await fs.readFile(inventoryPath, 'utf8'))
} catch (error) {
  if (error.code !== 'ENOENT') throw error
  const root = JSON.parse(await request('https://api.github.com/repos/' + repository + '/git/trees/' + revision))
  const trees = {}
  for (const kind of ['map', 'enemy']) {
    const entry = root.tree.find(entry => entry.path === kind)
    if (!entry || entry.type !== 'tree') throw new Error('Missing source collection: ' + kind)
    const tree = JSON.parse(await request('https://api.github.com/repos/' + repository + '/git/trees/' + entry.sha + '?recursive=1'))
    if (tree.truncated || tree.tree.some(entry => entry.type !== 'blob' || !entry.path.endsWith('.png'))) throw new Error('Incomplete or unsupported source tree: ' + kind)
    trees[kind] = { sha: entry.sha, files: tree.tree.map(({ path, sha, size }) => ({ path, sha, size })) }
  }
  inventory = { schemaVersion: 1, repository, revision, trees }
  await fs.writeFile(inventoryPath, JSON.stringify(inventory, null, 2) + '\n')
}
if (inventory.repository !== repository || inventory.revision !== revision) throw new Error('Inventory snapshot mismatch')

const tasks = Object.entries(inventory.trees).flatMap(([kind, tree]) => tree.files.map(file => ({ ...file, kind })))
const assets = new Array(tasks.length), failures = []
let cursor = 0, completed = 0, downloaded = 0, reused = 0
const progress = () => console.log(JSON.stringify({ completed, total: tasks.length, downloaded, reused, failures: failures.length }))
const timer = setInterval(progress, 10000)

try {
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (cursor < tasks.length) {
      const index = cursor++, entry = tasks[index]
      try {
        if (entry.path.includes('..') || path.isAbsolute(entry.path) || entry.path.includes('\\')) throw new Error('Unsafe asset path')
        const name = naming.files[entry.kind + '/' + entry.path]
        if (!name) throw new Error('Missing human-readable filename for ' + entry.path)
        const relative = name.path
        const target = path.join(store, relative)
        const source = 'https://raw.githubusercontent.com/' + repository + '/' + revision + '/' + entry.kind + '/' + entry.path.split('/').map(encodeURIComponent).join('/')
        const valid = bytes => bytes.length === entry.size && blobHash(bytes) === entry.sha
        let bytes
        try {
          bytes = await fs.readFile(target)
          if (!valid(bytes)) bytes = undefined
        } catch (error) {
          if (error.code !== 'ENOENT') throw error
        }
        if (bytes) reused++
        else {
          bytes = await request(source)
          if (!valid(bytes)) throw new Error('Source byte count or Git blob hash mismatch')
          await fs.mkdir(path.dirname(target), { recursive: true })
          await fs.writeFile(target + '.tmp', bytes)
          await fs.rename(target + '.tmp', target)
          downloaded++
        }
        if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || bytes.subarray(12, 16).toString() !== 'IHDR') throw new Error('Invalid PNG image')
        assets[index] = { ...name, kind: entry.kind === 'map' ? 'stage' : 'enemy', path: relative, source, gitBlob: entry.sha, bytes: bytes.length, sha256: hash('sha256', bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
      } catch (error) {
        failures.push({ path: entry.kind + '/' + entry.path, error: error.message })
      }
      completed++
    }
  }))
} finally {
  clearInterval(timer)
}
progress()
if (failures.length) {
  await fs.mkdir(path.join(store, '.tmp'), { recursive: true })
  await fs.writeFile(path.join(store, '.tmp/stage-enemy-failures.json'), JSON.stringify(failures, null, 2))
  throw new Error(failures.length + ' images failed; rerun to resume. Manifest was not published.')
}
const manifest = { schemaVersion: 1, repository, revision, namingRevision: naming.revision, counts: { stages: assets.filter(asset => asset.kind === 'stage').length, enemies: assets.filter(asset => asset.kind === 'enemy').length }, bytes: assets.reduce((total, asset) => total + asset.bytes, 0), assets }
await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
console.log(JSON.stringify({ success: true, counts: manifest.counts, bytes: manifest.bytes }))

for (const [kind, directory] of [['stage', 'maps'], ['enemy', 'enemies']]) {
  const entries = assets.filter(asset => asset.kind === kind).sort((a, b) => a.path.localeCompare(b.path))
  const heading = kind === 'stage' ? 'Stage map images' : 'Enemy images'
  await fs.writeFile(path.join(store, directory, 'INDEX.md'), '# ' + heading + '\n\n' +
    entries.length + ' PNG images from [' + repository + '](https://github.com/' + repository + '/tree/' + revision + '/' + (kind === 'stage' ? 'map' : 'enemy') + ').\n\n' +
    entries.map(asset => '- [' + path.basename(asset.path, '.png') + '](' + encodeURIComponent(path.basename(asset.path)) + ') — ' + asset.width + ' × ' + asset.height).join('\n') + '\n')
}
