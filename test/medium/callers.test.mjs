// @size medium
// ktemplate sync and scripts/ci-modules.sh write the same caller bytes, so the
// two tools never fight over a file in .github/workflows/.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { ROOT, cli, initRepo, readJson, removeDir, tempDir, writeJson } from '../helpers/repo.mjs'

const made = []
after(() => made.forEach(removeDir))

const hasBash = spawnSync('bash', ['-c', 'exit 0']).status === 0
const MODULES = { ci: 'ci', release: 'release', 'ste-lint': 'ste-lint', docker: 'docker', npm: 'npm', 'visual-explainer': 'visual-explainer' }

test('each caller that sync writes equals the ci-modules.sh render', { skip: hasBash ? false : 'bash is not on the path' }, () => {
  const ours = tempDir('callers-kt')
  const theirs = tempDir('callers-sh')
  made.push(ours, theirs)
  initRepo(ours)
  initRepo(theirs)
  assert.equal(cli(ours, ['init', '--preset', 'agentic']).code, 0)
  const m = readJson(ours, 'ktemplate.json')
  m.modules.docs = true
  m.modules.publish = { docker: true, npm: true }
  writeJson(ours, 'ktemplate.json', m)
  const sync = cli(ours, ['sync'])
  assert.equal(sync.code, 0, sync.out)
  const script = join(ROOT, 'scripts', 'ci-modules.sh').split('\\').join('/')
  const r = spawnSync('bash', [script, 'enable', ...Object.keys(MODULES), '--ref', 'v0.1.0', '--no-self'], {
    cwd: theirs,
    encoding: 'utf8',
    env: { ...process.env, CI_TEMPLATES_DIR: join(ROOT, '.github', 'ci-templates').split('\\').join('/') },
  })
  assert.equal(r.status, 0, r.stderr)
  for (const name of Object.values(MODULES)) {
    const rel = join('.github', 'workflows', `${name}.yml`)
    assert.equal(readFileSync(join(ours, rel), 'utf8'), readFileSync(join(theirs, rel), 'utf8'), name)
  }
})
