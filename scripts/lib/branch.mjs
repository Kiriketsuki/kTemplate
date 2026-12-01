// branch <issue>: makes the branch of an issue under "branching: local".
// Name: <level-id>/<n>-<slug>. Base (hierarchy spec R8): a valid "Branch off:"
// value, then the nearest ancestor issue with a branch, then main.

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// The built-in legacy map, for a repo with no hierarchy.json (hierarchy spec R9).
const LEGACY_LABELS = Object.freeze({ epic: 'epic', feature: 'feature', task: 'task', bug: 'bug', hotfix: 'hotfix' })

export function labelMap(target) {
  const path = join(target, 'hierarchy.json')
  if (!existsSync(path)) return { ...LEGACY_LABELS }
  const doc = JSON.parse(readFileSync(path, 'utf8'))
  const map = {}
  for (const [id, e] of [...Object.entries(doc.levels ?? {}), ...Object.entries(doc.kinds ?? {})]) {
    if (typeof e.label === 'string') map[e.label] = id
  }
  return map
}

export function levelOf(labels, map) {
  for (const name of labels) if (name in map) return map[name]
  return null
}

export const MAX_BRANCH = 100

// Drops the type prefix of an issue title, for example "[Task]:" (owner decision O1).
export function stripTypePrefix(title) {
  return title.replace(/^\s*\[[^\]]*\]\s*:?\s*/, '')
}

// The sKiss BranchName rule on UTF-8 bytes: ASCII letters go lower case, ASCII
// letters and digits stay, and each run of other bytes becomes one hyphen.
export function slugify(title) {
  let slug = ''
  let pending = false
  for (const byte of Buffer.from(stripTypePrefix(title), 'utf8')) {
    const c = byte >= 65 && byte <= 90 ? byte + 32 : byte
    if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57)) {
      if (pending && slug.length > 0) slug += '-'
      pending = false
      slug += String.fromCharCode(c)
    } else {
      pending = true
    }
  }
  return slug
}

// <level-id>/<n>-<slug>, cut to 100 bytes. A cut drops the trailing hyphens. A
// name with no slug left ends in "-issue".
export function branchName(level, number, title) {
  const head = `${level}/${number}`
  let name = `${head}-${slugify(title)}`
  if (name.length > MAX_BRANCH) {
    name = name.slice(0, MAX_BRANCH).replace(/-+$/, '')
    if (name === head) name = `${head}-issue`
  }
  return name
}

export function parseBranchOff(body) {
  const m = /^\s*(?:\*\*)?Branch off:?(?:\*\*)?:?\s*`?([\w./-]+)`?\s*$/im.exec(body ?? '')
  return m ? m[1] : null
}

// Picks the first candidate that exists. Candidates are in R8 order.
export function pickBase(candidates, exists) {
  for (const c of candidates) if (c && exists(c)) return c
  return 'main'
}

function sh(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' })
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() }
}

const remoteBranch = (target, name) => sh('git', ['ls-remote', '--heads', 'origin', name], target).out !== ''

function branchOfIssue(target, number) {
  const out = sh('git', ['ls-remote', '--heads', 'origin', `refs/heads/*/${number}-*`], target).out
  const line = out.split('\n').find(Boolean)
  return line ? line.split('refs/heads/')[1] : null
}

function parentOf(target, number) {
  const r = sh('gh', ['api', `repos/{owner}/{repo}/issues/${number}/parent`, '--jq', '.number'], target)
  return r.ok && /^\d+$/.test(r.out) ? Number(r.out) : null
}

const LEVEL_IDS = Object.freeze(['epic', 'feature', 'task', 'bug', 'hotfix'])

// Reads the issue with gh, or takes --title and --type with no network call.
function issueData(target, issue, { title, type }) {
  if (title !== undefined && type !== undefined) {
    if (!LEVEL_IDS.includes(type)) return { error: `--type must be one of: ${LEVEL_IDS.join(', ')}.`, code: 2 }
    return { number: issue, title, level: type, body: '', offline: true }
  }
  const view = sh('gh', ['issue', 'view', String(issue), '--json', 'number,title,labels,body'], target)
  if (!view.ok) return { error: `gh issue view ${issue} failed: ${view.err}`, code: 1 }
  const data = JSON.parse(view.out)
  const level = type ?? levelOf(data.labels.map((l) => l.name), labelMap(target))
  if (level === null) return { error: `Issue ${issue} has no type label of the skin. Pass --type.`, code: 1 }
  return { number: data.number, title: title ?? data.title, level, body: data.body, offline: false }
}

// R8: a valid "Branch off:" value, then the nearest ancestor issue with a
// branch, then main. A bug or a hotfix always starts from main.
function resolveBase(target, data) {
  if (data.offline) return 'main'
  const candidates = [parseBranchOff(data.body)]
  if (data.level !== 'bug' && data.level !== 'hotfix') {
    for (let n = parentOf(target, data.number), depth = 0; n !== null && depth < 5; n = parentOf(target, n), depth++) {
      candidates.push(branchOfIssue(target, n))
    }
  }
  return pickBase(candidates, (b) => remoteBranch(target, b))
}

// options: title, type, base, worktree, fetch, push, print, dryRun, branching.
export function makeBranch(target, issue, options = {}) {
  const branching = options.branching ?? 'local'
  if (branching !== 'local') return { code: 2, lines: [`branching is "${branching}". The branch command works only under "local".`] }
  const data = issueData(target, issue, options)
  if (data.error) return { code: data.code, lines: [data.error] }
  const name = branchName(data.level, data.number, data.title)
  if (options.print) return { code: 0, lines: [name] }
  const base = options.base ?? resolveBase(target, data)
  const cmds = []
  if (options.fetch || !data.offline) cmds.push(['git', ['fetch', 'origin', base]])
  const remoteRef = `origin/${base}`
  const start = cmds.length > 0 || sh('git', ['rev-parse', '--verify', '--quiet', remoteRef], target).ok ? remoteRef : base
  // A second run reuses the branch, so the command is safe to repeat.
  const exists = sh('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${name}`], target).ok
  if (options.worktree) cmds.push(['git', exists ? ['worktree', 'add', options.worktree, name] : ['worktree', 'add', '--no-track', '-b', name, options.worktree, start]])
  else cmds.push(['git', exists ? ['switch', name] : ['switch', '--no-track', '-c', name, start]])
  if (options.push) cmds.push(['git', ['push', '-u', 'origin', name]])
  if (options.dryRun) return { code: 0, lines: [`branch ${name} from ${exists ? 'the existing branch' : start}`, ...cmds.map(([c, a]) => `${c} ${a.join(' ')}`)] }
  for (const [c, a] of cmds) {
    const r = sh(c, a, target)
    if (!r.ok) return { code: 1, lines: [`${c} ${a.join(' ')} failed: ${r.err}`] }
  }
  // stdout holds the name only, so a script can read it.
  return { code: 0, lines: [name] }
}
