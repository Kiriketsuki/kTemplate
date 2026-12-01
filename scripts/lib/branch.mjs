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

export function slugify(title) {
  const plain = title.replace(/^\s*\[[^\]]*\]:?\s*/, '').toLowerCase()
  return plain.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '')
}

export function branchName(level, number, title) {
  return `${level}/${number}-${slugify(title)}`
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

export function makeBranch(target, issue, { worktree = null, dryRun = false, branching = 'local' } = {}) {
  if (branching !== 'local') return { code: 2, lines: [`branching is "${branching}". The branch command works only under "local".`] }
  const view = sh('gh', ['issue', 'view', String(issue), '--json', 'number,title,labels,body'], target)
  if (!view.ok) return { code: 1, lines: [`gh issue view ${issue} failed: ${view.err}`] }
  const data = JSON.parse(view.out)
  const level = levelOf(data.labels.map((l) => l.name), labelMap(target))
  if (level === null) return { code: 1, lines: [`Issue ${issue} has no type label of the skin.`] }
  const name = branchName(level, data.number, data.title)
  const candidates = [parseBranchOff(data.body)]
  if (level !== 'bug' && level !== 'hotfix') {
    for (let n = parentOf(target, data.number), depth = 0; n !== null && depth < 5; n = parentOf(target, n), depth++) {
      candidates.push(branchOfIssue(target, n))
    }
  }
  const base = pickBase(candidates, (b) => remoteBranch(target, b))
  const cmds = worktree ? [['git', ['fetch', 'origin', base]], ['git', ['worktree', 'add', '-b', name, worktree, `origin/${base}`]]] : [['git', ['fetch', 'origin', base]], ['git', ['switch', '-c', name, `origin/${base}`]]]
  if (dryRun) return { code: 0, lines: [`branch ${name} from ${base}`, ...cmds.map(([c, a]) => `${c} ${a.join(' ')}`)] }
  for (const [c, a] of cmds) {
    const r = sh(c, a, target)
    if (!r.ok) return { code: 1, lines: [`${c} ${a.join(' ')} failed: ${r.err}`] }
  }
  return { code: 0, lines: [`branch ${name} from ${base}`] }
}
