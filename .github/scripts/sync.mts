import * as fs from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'

const args = process.argv.slice(2)
const option = (key: string, fallback?: string) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback
const store = resolve(option('--store', '.')!)
const appRoot = resolve(option('--app', '.')!)
const { validArtworkPng } = await import(pathToFileURL(join(appRoot, 'src/shared/artworkDownload.ts')).href)
const sha256 = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex')
function canonical(value: unknown): string {
  const sort = (v: unknown): unknown => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, x]) => [k, sort(x)])) : v
  return JSON.stringify(sort(value)) + '\n'
}
type Entry = { sha256: string; bytes: number; path: string; source: string; gitBlob?: string }
type Manifest = { schemaVersion: 1; manifestId: string; publishedAt: string; assets: Record<string, Entry> }
let previous: Manifest | undefined
try { previous = JSON.parse(await fs.readFile(join(store, 'manifest.json'), 'utf8')) } catch { /* first import */ }
const assets: Record<string, Entry> = { ...previous?.assets }
const missing: string[] = []
let downloaded = 0, reused = 0
async function json(url: string) {
  const response = await fetch(url, { headers: { 'User-Agent': 'zoot-artwork-importer', ...(process.env['GH_TOKEN'] ? { Authorization: `Bearer ${process.env['GH_TOKEN']}` } : {}) }, signal: AbortSignal.timeout(60_000) })
  if (!response.ok) throw new Error(`${response.status}: ${url}`)
  return response.json()
}
const roots = new Map<string, Promise<string>>()
async function head(repo: string, ref = 'main'): Promise<string> {
  const key = repo + '@' + ref
  if (!roots.has(key)) roots.set(key, json(`https://api.github.com/repos/${repo}/commits/${ref}`).then(v => {
    if (!/^[a-f0-9]{40}$/.test(v.sha)) throw new Error('Invalid source revision')
    return v.sha as string
  }))
  return roots.get(key)!
}
const trees = new Map<string, Promise<Array<{ path: string; type: string; sha: string; size?: number }>>>()
async function tree(repo: string, sha: string) {
  const key = repo + '@' + sha
  if (!trees.has(key)) trees.set(key, json(`https://api.github.com/repos/${repo}/git/trees/${sha}`).then(v => {
    if (v.truncated || !Array.isArray(v.tree)) throw new Error('Incomplete source tree')
    return v.tree
  }))
  return trees.get(key)!
}
const jobs: Array<{ key: string; source: string; gitBlob?: string }> = []
async function directory(repo: string, path: string, category: string) {
  const revision = await head(repo)
  let entries = await tree(repo, revision)
  for (const segment of path.split('/')) {
    const child = entries.find(x => x.path === segment && x.type === 'tree')
    if (!child) throw new Error(`Missing image directory ${repo}/${path}`)
    entries = await tree(repo, child.sha)
  }
  for (const file of entries.filter(x => x.type === 'blob' && x.path.toLowerCase().endsWith('.png'))) {
    jobs.push({ key: `${category}/${file.path}`, source: `https://raw.githubusercontent.com/${repo}/${revision}/${path}/${encodeURIComponent(file.path)}`, gitBlob: file.sha })
  }
}
await Promise.all([
  directory('yuanyan3060/ArknightsGameResource', 'avatar', 'avatar'),
  directory('yuanyan3060/ArknightsGameResource', 'portrait', 'portrait'),
  directory('fexli/ArknightsResource', 'avatar/DEFAULT', 'profile'),
  directory('PuppiizSunniiz/Arknight-Images', 'classes', 'class-icons'),
  directory('PuppiizSunniiz/Arknight-Images', 'ui/subclass', 'subclass-icons'),
  directory('PuppiizSunniiz/Arknight-Images', 'factions', 'faction-icons'),
])
const oldRoot = 'https://raw.githubusercontent.com/ArknightsAssets/ArknightsAssets/c0be4e4428f79c7e87c6889067a6906361ae979b/assets/torappu/dynamicassets'
const newRoot = 'https://raw.githubusercontent.com/ArknightsAssets/ArknightsAssets2/727b9742c9f09db96e5365edfda5188752a8ab5e/assets/dyn'
const catalog = JSON.parse(await fs.readFile(join(appRoot, 'src/shared/isOpeningCatalog.json'), 'utf8')) as Array<{id: string; squads: Array<{id: string; artPath: string}>; voucherSets: Array<{id: string}>}>
const professions = ['all', 'pioneer', 'warrior', 'tank', 'sniper', 'caster', 'medic', 'support', 'special']
for (const theme of catalog) {
  const root = ['rogue_5', 'rogue_6'].includes(theme.id) ? newRoot : oldRoot
  for (const squad of theme.squads) jobs.push({ key: `is/squad/${squad.id}.png`, source: `${root}/ui/rogueliketopic/${squad.artPath}` })
  for (const profession of professions) jobs.push({ key: `is/voucher/${theme.id}_${profession}.png`, source: `${root}/arts/ui/rogueliketopic/itempic/${theme.id}_recruit_ticket_${profession}.png` })
  for (const set of theme.voucherSets) jobs.push({ key: `is/voucher-set/${set.id}.png`, source: `${newRoot}/arts/ui/rogueliketopic/recruitgrppic/${set.id}.png` })
}
// Read the app's registry, including entries excluded from ordinary recruitment.
const registry = await fs.readFile(join(appRoot, 'src/shared/isOpeningTemporaryOperators.ts'), 'utf8')
const ids = [...registry.matchAll(/^\s*\['(char_[a-z0-9_]+)'/gm)].map(match => match[1])
for (const id of ids) for (const kind of ['avatar', 'portrait']) jobs.push({ key: `is/temporary/${kind}/${id}.png`, source: `${oldRoot}/arts/${kind === 'avatar' ? 'charavatars' : 'charportraits'}/${id}${kind === 'avatar' ? '' : '_1'}.png` })
const unique = [...new Map(jobs.map(job => [job.key, job])).values()]
let next = 0, completed = 0
console.log(`Importing/checking ${unique.length} images across all app categories.`)
await Promise.all(Array.from({ length: 8 }, async () => {
  for (;;) {
    const job = unique[next++]
    if (!job) return
    const old = previous?.assets[job.key]
    let bytes: Uint8Array | undefined
    if (old && ((job.gitBlob && old.gitBlob === job.gitBlob) || old.source === job.source)) {
      try { const cached = await fs.readFile(join(store, old.path)); if (sha256(cached) === old.sha256 && validArtworkPng(cached)) bytes = cached } catch { /* repair from upstream */ }
    }
    if (bytes) reused++
    else {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const response = await fetch(job.source, { signal: AbortSignal.timeout(60_000) })
          if (response.status === 404 || response.status === 410) break
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          if (Number(response.headers.get('content-length')) > 24 * 1024 * 1024) throw new Error('Image too large')
          const candidate = new Uint8Array(await response.arrayBuffer())
          if (candidate.length > 24 * 1024 * 1024 || !validArtworkPng(candidate)) throw new Error(`Invalid PNG: ${job.key}`)
          if (job.gitBlob && createHash('sha1').update(`blob ${candidate.length}\0`).update(candidate).digest('hex') !== job.gitBlob) throw new Error('Git blob mismatch')
          bytes = candidate
          break
        } catch (error) { if (attempt === 2) throw error }
      }
      if (bytes) downloaded++
    }
    if (!bytes) {
      if (!old) missing.push(job.key)
    } else {
      const hash = sha256(bytes), objectPath = `objects/${hash.slice(0, 2)}/${hash}.png`
      await fs.mkdir(dirname(join(store, objectPath)), { recursive: true })
      await fs.writeFile(join(store, objectPath), bytes)
      // Stable owned aliases also support persisted historical image URLs and direct <img> consumers.
      const alias = join(store, 'images', job.key)
      if (!resolve(alias).startsWith(resolve(store, 'images') + (process.platform === 'win32' ? '\\' : '/'))) throw new Error('Invalid mirror path')
      await fs.mkdir(dirname(alias), { recursive: true })
      await fs.writeFile(alias, bytes)
      assets[job.key] = old?.sha256 === hash ? old : { sha256: hash, bytes: bytes.length, path: objectPath, source: job.source, ...(job.gitBlob ? { gitBlob: job.gitBlob } : {}) }
    }
    if (++completed % 200 === 0) console.log(`${completed}/${unique.length}: ${downloaded} downloaded, ${reused} reused`)
  }
}))
const payload = { schemaVersion: 1 as const, assets }
const manifestId = 'sha256:' + sha256(canonical(payload))
const manifest: Manifest = { ...payload, manifestId, publishedAt: previous?.manifestId === manifestId ? previous.publishedAt : new Date().toISOString() }
await fs.writeFile(join(store, 'manifest.json'), canonical(manifest))
const report = { manifestId, images: Object.keys(assets).length, downloaded, reused, unavailable: missing }
await fs.mkdir(join(appRoot, '.tmp/artwork-mirror'), { recursive: true })
await fs.writeFile(join(appRoot, '.tmp/artwork-mirror/import-report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
