// @size medium
// E8 and E10: the rendered pre-push hook. git runs it through a real push, so the
// shell is the one git ships on each platform (Git Bash on Windows, sh on Linux).
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { git, gitOk, presetRepo, removeDir, tempDir } from '../helpers/repo.mjs'

const made = []
after(() => made.forEach(removeDir))

function withOrigin(preset) {
  const dir = presetRepo(preset)
  const origin = tempDir('hook-origin')
  made.push(dir, origin)
  gitOk(origin, ['init', '-q', '--bare', '-b', 'main'])
  gitOk(dir, ['remote', 'add', 'origin', origin])
  gitOk(dir, ['add', '-A'])
  gitOk(dir, ['commit', '-q', '--no-verify', '-m', 'chore: add the manifest'])
  return dir
}

test('the hook is POSIX sh with LF line ends', () => {
  const dir = withOrigin('agentic')
  const text = readFileSync(join(dir, '.githooks/pre-push'), 'utf8')
  assert.ok(text.startsWith('#!/bin/sh\n'))
  assert.ok(!text.includes('\r'))
  assert.doesNotMatch(text, /\[\[|^function |\$\{[^}]*\/\/|local /m)
})

test('a clean agentic repo pushes through the hook', () => {
  const dir = withOrigin('agentic')
  const m = JSON.parse(readFileSync(join(dir, 'ktemplate.json'), 'utf8'))
  // The repo has no package.json, so the Small slot runs a command that passes.
  m.modules.harness.testSizes.small.cmd = 'node -e 0'
  writeFileSync(join(dir, 'ktemplate.json'), `${JSON.stringify(m, null, 2)}\n`)
  gitOk(dir, ['commit', '-q', '--no-verify', '-am', 'chore: set the small command'])
  const push = git(dir, ['push', '-q', 'origin', 'main'])
  assert.equal(push.code, 0, push.out)
})

test('E10: with an empty npm cache and no network, the hook exits 1 and prints the sync command', () => {
  const dir = withOrigin('agentic')
  const cache = tempDir('npm-cache')
  made.push(cache)
  const push = git(dir, ['push', '-q', 'origin', 'main'], {
    KTEMPLATE_CLI: '',
    npm_config_cache: cache,
    npm_config_offline: 'true',
  })
  assert.notEqual(push.code, 0)
  assert.match(push.out, /not in the npm cache\. Run: npx --yes github:Kiriketsuki\/kTemplate#v0\.1\.0 sync/)
})
