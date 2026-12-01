// Renders the thin workflow callers. Each caller calls a reusable workflow in
// kTemplate at templateRef. The CLI decides at render time which jobs exist, so
// no rendered workflow reads a toggle in an "if:" and no job starts only to skip
// (spec D5, S1 and Z1).

import { isOn } from './manifest.mjs'

const REPO = 'Kiriketsuki/kTemplate'
const HEAD = '# Owned by ktemplate. Edit ktemplate.json, then run ktemplate sync.\n'
const uses = (name, ref) => `${REPO}/.github/workflows/${name}@${ref}`
const q = (s) => JSON.stringify(s)

// Maps each ci.yml job to the module that turns it on.
export const CI_JOBS = Object.freeze({
  checks: 'ci',
  fitness: 'harness.fitness',
  verifier: 'harness.immutableVerifier',
  medium: 'harness.testSizes.medium',
  'ste-lint': 'steLint=ci',
})

export function jobOn(manifest, module) {
  if (module === 'steLint=ci') return manifest.modules.steLint === 'ci' && isOn(manifest, 'ci')
  return isOn(manifest, module) && isOn(manifest, 'ci')
}

export function renderCi(m) {
  const ref = m.templateRef
  const ci = m.modules.ci
  const jobs = []
  const job = (name, file, withLines, extra = []) => {
    jobs.push([`  ${name}:`, `    uses: ${uses(file, ref)}`, '    with:', `      template-ref: ${ref}`, ...withLines.map((l) => `      ${l}`), ...extra].join('\n'))
  }
  job('checks', 'reusable-checks.yml', [`runs-on: ${q(ci.runsOn)}`, `run: ${q(JSON.stringify(ci.run))}`])
  if (jobOn(m, CI_JOBS.fitness)) job('fitness', 'reusable-fitness.yml', [], ['    secrets: inherit'])
  if (jobOn(m, CI_JOBS.verifier)) {
    job('verifier', 'reusable-verifier.yml', [`approve-label: ${q(m.modules.harness.immutableVerifier.approveLabel)}`])
  }
  if (jobOn(m, CI_JOBS.medium)) {
    const medium = m.modules.harness.testSizes.medium
    job('medium', 'reusable-tests.yml', ['size: medium', `cmd: ${q(medium.cmd)}`, `select: ${medium.select}`])
  }
  if (jobOn(m, CI_JOBS['ste-lint'])) job('ste-lint', 'reusable-ste-lint.yml', [])
  return [
    HEAD,
    'name: CI',
    '',
    'on:',
    '  pull_request:',
    '    branches: [main]',
    '    types: [opened, edited, synchronize, reopened, labeled, unlabeled]',
    '  workflow_dispatch:',
    '',
    'permissions:',
    '  contents: read',
    '  pull-requests: read',
    '',
    'jobs:',
    jobs.join('\n\n'),
    '',
  ].join('\n')
}

export function renderRelease(m) {
  const ref = m.templateRef
  return [
    HEAD,
    'name: Release',
    '',
    'on:',
    '  push:',
    "    tags: ['v*.*.*']",
    '',
    'permissions:',
    '  contents: write',
    '  issues: write',
    '',
    'jobs:',
    '  release:',
    `    uses: ${uses('reusable-release.yml', ref)}`,
    '    with:',
    `      template-ref: ${ref}`,
    `      milestones: ${isOn(m, 'hierarchy')}`,
    '',
  ].join('\n')
}

export function renderPublish(m, kind) {
  const ref = m.templateRef
  return [
    HEAD,
    `name: Publish ${kind}`,
    '',
    'on:',
    '  release:',
    '    types: [published]',
    '',
    'permissions:',
    '  contents: read',
    '  packages: write',
    '',
    'jobs:',
    '  publish:',
    `    uses: ${uses(`reusable-publish-${kind}.yml`, ref)}`,
    '    with:',
    `      template-ref: ${ref}`,
    '    secrets: inherit',
    '',
  ].join('\n')
}

// Z1: returns the problems of one rendered workflow text.
export function deadStepProblems(path, text) {
  const problems = []
  if (/^\s{2}detect:\s*$/m.test(text)) problems.push(`Z1 ${path} holds a "detect" job.`)
  if (/hashFiles\(/.test(text)) problems.push(`Z1 ${path} holds a hashFiles gate.`)
  for (const line of text.split('\n')) {
    if (/^\s*if:/.test(line) && /ktemplate|toggle|modules\./i.test(line)) problems.push(`Z1 ${path} has an "if:" that reads a toggle.`)
  }
  return problems
}
