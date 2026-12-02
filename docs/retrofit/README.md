# Retrofit map: 15 repos on the old kTemplate CI

Issue #27. Live state read on 2026-12-02. The general steps are in the [CI/CD guide](../../.github/CI-CD-Guide.md#migrate-an-older-repo), section "Migrate an older repo". This page gives each repo its flags, its files and its risks. A child thread follows its row and the guide. It does not run `init` from the preset alone.

For a private repo, this page gives counts and numbers only. It names no open PR title and no deploy target.

## Decisions that apply to every repo

- Each retrofit runs `init --preset standard`, plus the modules that the repo uses today.
- Each retrofit passes `--set steLint=ci`. The user decided on 2026-12-02 that the 15 repos keep STE lint in CI (spec P2).
- A calver repo passes `--set release.scheme=calver`. A semver repo keeps semver.
- `--template-ref <tag>` names a kTemplate tag that holds this tooling. kTemplate has no tag today (see [Open questions](#open-questions)).

The base command, with `<tag>` filled in:

```bash
npx --yes github:Kiriketsuki/kTemplate#<tag> init --preset standard --template-ref <tag> \
  --set steLint=ci --set release.scheme=calver
```

## Blockers found

1. **Actions often do not start in private repos.** On 2026-12-02, each job in kinopy and skiss ended at once. GitHub did not start the job, and its annotation named failed account payments or a spending limit that is too low. The same annotation shows on lekse `ci.yml` (2026-11-10). It also shows on skiss `docker-publish.yml` and `release.yml` (2026-11-28). skiss `ci.yml` was green on 2026-12-01, so the block comes and goes. It can hit each of the 7 private repos. These are kinopy, skiss, lekse, trKip-planner, tetsudev, spin-ring and private-sKills. A retrofit PR there gets green CI only while billing allows it. The 8 public repos run.
2. **Some code reads `VERSION`.** The retrofit deletes `VERSION`. These readers break or change:

   | Repo | Reader | Effect when `VERSION` is gone |
   |:-----|:-------|:------------------------------|
   | kinopy | `vite.config.ts` reads `./VERSION` into `__APP_VERSION__` | The build fails |
   | kinopy | `scripts/seo/patch-notes.ts`, `scripts/release-local.ts`, `scripts/local-ci/version.ts`, `scripts/local-ci/release.ts` | The patch notes page and the local release scripts fail |
   | seeKi | `build.rs` reads `VERSION` into `SEEKI_VERSION` | The build fails |
   | seeKi | `deploy-sg.sh` reads `VERSION` and compares it to `Cargo.toml` | The deploy script fails |
   | skiss | `deploy/build.Dockerfile` passes `$(cat VERSION)` to `-ldflags` | The image build fails |
   | agenKic-orKistrator | `godot/scripts/ui/title_screen.gd` | The title screen shows `dev`. It has a fallback |

   Each of these repos needs a code change in its retrofit PR. Read the version from `git describe --tags --abbrev=0` at build time, or from the package manifest. Do not keep `VERSION` as a file that nothing updates.
3. **actionlint fails on 3 kept workflows.** The `checks` job runs `actionlint` with shellcheck, and any finding fails the job. Fix these lines in the retrofit PR:

   | Repo | Workflow | Finding |
   |:-----|:---------|:--------|
   | dots | `shell-lint.yml:36` | SC2086, an unquoted `$SCRIPTS` |
   | kinopy | `extend-dailies.yml:54` | SC2010, `ls` piped to `grep` |
   | kinopy | `extend-dailies.yml:140` | SC2034, an unused loop variable |
   | kinopy | `game-checks.yml:56` | SC2015, `A && B \|\| C` |
   | tetsudev | `ci.yml:92` (later `ci-go.yml`) | SC2046, an unquoted command substitution |

   The other 12 repos pass with shellcheck on.
4. **README version badges go stale.** agenKic-orKistrator, seeKi and trKip-planner have a `version-<x>-blue` badge that `version-bump.yml` rewrote. Remove the badge, or point it at the latest GitHub release.

## Summary

| Repo | Visibility | Scheme | Baseline | First tag after the retrofit | Tests that CI runs today | Live publish or deploy | Open PRs | Wave |
|:-----|:-----------|:-------|:---------|:-----------------------------|:-------------------------|:-----------------------|:---------|:-----|
| ralph-loop | public | calver | `VERSION` 26.0.0.1 | v26.0.0.2 | none | none | 0 | pilot A |
| kinopy | private | semver | `VERSION` 1.52.2 | v1.52.3 | `game-checks.yml` | `extend-dailies.yml` (monthly schedule) | 2 | pilot B |
| private-sKills | private | calver | `VERSION` 26.0.0.3 | v26.0.0.4 | none | none | 0 | 1 |
| chrysaki | public | calver | `VERSION` 26.0.2.5 | v26.0.2.6 | none | none | 0 | 1 |
| chrysaki-claude | public | calver | `VERSION` 26.3.12.6 | v26.3.12.7 | none | none | 2 | 1 |
| dots | public | calver | `VERSION` 26.3.4.1 | v26.3.5.0 | `shell-lint.yml` | none | 1 | 1 |
| usaki | public | calver | `VERSION` 26.0.0.3 | v26.0.1.0 | none | none | 1 | 1 |
| spin-ring | private | calver | `VERSION` 26.0.1.3 | v26.0.1.4 | `firmware.yml` | none | 2 | 2 |
| tetsudev | private | calver | `VERSION` 26.3.1.1 | v26.3.1.2 | `ci.yml` (3 jobs) | none | 1 | 2 |
| lekse | private | semver | `VERSION` 0.0.0 | v0.1.0 | `ci.yml` (matrix, kilint) | none | 2 | 2 |
| trKip-planner | private | calver | `VERSION` 26.7.0.2 | v26.7.0.3 | `ci-bdd`, `ci-e2e`, `ci-lint`, `ci-type-check`, `ci-unit` | none | 5 | 2 |
| agenKic-orKistrator | public | calver | `VERSION` 26.4.0.2 | v26.4.0.3 | `ci.yml` (Redis service) | Pages from a `docs` branch that a person pushes | 11 | 3 |
| seeKi | public | calver | `VERSION` 26.8.1.1 | v26.8.1.2 | `ci.yml`, `e2e.yml` (manual) | `release.yml`, `deploy-docs.yml` (Pages) | 2 | 3 |
| skiss | private | semver | tag v0.4.1 | v0.5.0 | `ci.yml` (`go`, `e2e`) | none | 1 | last |
| agenKic-hub | public | calver | `VERSION` 26.0.15.13 | v26.0.15.14 | `ci.yml` (5 jobs), `stream-launcher.yml` | `docs.yml` (mkdocs Pages) | 5 | last |

The "First tag" column is the output of `release --dry-run` in a local simulation. The simulation deleted the legacy files, ran `init` and committed the result in a copy of each clone. In all 15 copies, `init` and the full `check` exited 0. `actionlint` with shellcheck passed in 12 copies (see Blockers). A later commit changes the tag. Run `release --dry-run` again after the merge.

## Version scheme facts

- Every calver repo bumps by the source branch prefix today: `epic/*` major, `feature/*` minor, `task/*` and `bug/*` patch, `hotfix/*` a suffix letter. chrysaki also takes `feat/*` as minor. After the retrofit, the bump comes from the Conventional Commit type of each squash commit.
- Most calver repos have no tag. `release --dry-run` takes the baseline from the last `VERSION` file in git history.
- Stale or odd tags do not count: dots `v26.03.0.0`, agenKic-orKistrator `v26.03.1.0` (zero-padded), chrysaki-claude `v2.1.0` (semver, from before calver) and seeKi `v26.5.1.0n260424gf676446`. The calver baseline skips them.
- kinopy is semver already, with a PR-title bump. skiss and lekse are semver with a tag-push release. They need no scheme flag.
- usaki, kinopy, seeKi and trKip-planner have a `release` branch from the old flow. The retrofit leaves it. Delete it only with the owner's approval.

## Legacy files

The calver set is the same in most repos: `VERSION`, `.github/workflows/version-bump.yml`, `manual-version-bump.yml`, `version-validation.yml`, `release.yml`, `ste-lint.yml`, `issue-branch-handler.yml` and `.github/actions/sanitize-branch-name/`. The table lists the differences.

| Repo | Delete in addition to the set | Not present | Keep |
|:-----|:------------------------------|:------------|:-----|
| ralph-loop | none | none | none |
| private-sKills | none | none | none |
| chrysaki | none | none | none |
| chrysaki-claude | none | none | none |
| dots | none | `release.yml` | `shell-lint.yml` |
| usaki | `docker-publish.yml`, `publish-npm.yml`, `deploy-docs.yml`, `scripts/version-package.mjs`, `cliff.toml` | none | none |
| spin-ring | `docker-publish.yml`, `publish-npm.yml`, `deploy-docs.yml`, `scripts/version-package.mjs`, `cliff.toml` | none | `firmware.yml` |
| tetsudev | `docker-publish.yml`, `publish-npm.yml`, `deploy-docs.yml`, `scripts/version-package.mjs`, `cliff.toml` | none | `ci.yml` renamed to `ci-go.yml` |
| agenKic-orKistrator | none | `cliff.toml` | `ci.yml` renamed to `ci-go.yml` |
| agenKic-hub | none | `cliff.toml` | `ci.yml` renamed to `ci-hub.yml`, `docs.yml`, `stream-launcher.yml` |
| seeKi | `docker-publish.yml`, `publish-npm.yml`, `scripts/version-package.mjs`, `cliff.toml` | none | `ci.yml` renamed to `ci-rust.yml`, `e2e.yml`, `deploy-docs.yml` |
| trKip-planner | `deploy-docs.yml` | `cliff.toml` | `ci-bdd.yml`, `ci-e2e.yml`, `ci-lint.yml`, `ci-type-check.yml`, `ci-unit.yml` |
| kinopy | `docker-publish.yml`, `publish-npm.yml`, `deploy-docs.yml`, `cliff.toml` | none | `game-checks.yml`, `extend-dailies.yml` |
| skiss (semver) | `docker-publish.yml`, `deploy-docs.yml`, `cliff.toml` | `version-bump.yml`, `manual-version-bump.yml` | `ci.yml` renamed to `ci-go.yml` |
| lekse (semver) | `deploy-docs.yml`, `cliff.toml` | `version-bump.yml`, `manual-version-bump.yml` | `ci.yml` renamed to `ci-go.yml` |

skiss and lekse are semver repos. Their set is `VERSION`, `version-validation.yml`, `release.yml`, `ste-lint.yml`, `issue-branch-handler.yml` and the sanitize action. The kinopy repo has the full calver-style set, because its bump workflow writes `VERSION` too.

`cliff.toml` goes in every repo that has one. Each copy differs from the kTemplate seed, so `init` refuses it. Each copy has `tag_pattern = "v[0-9].*"`. The new seed carries the `tag_pattern` of the scheme.

## Publish and deploy modules

| Workflow | Repos | State | Module |
|:---------|:------|:------|:-------|
| `docker-publish.yml` | usaki, spin-ring, tetsudev, seeKi, kinopy, skiss | DEAD. No successful run in any repo, and no repo has a root `Dockerfile` | `publish.docker` stays off |
| `publish-npm.yml` | usaki, spin-ring, tetsudev, seeKi, kinopy | DEAD. No run | `publish.npm` stays off |
| `deploy-docs.yml`, visual-explainer form | usaki, spin-ring, tetsudev, kinopy, trKip-planner, skiss, lekse | DEAD. No Pages site. trKip-planner ran it, but its Pages site is off | `docs` stays off |
| `deploy-docs.yml`, seeKi form | seeKi | LIVE. It pushes a `docs` branch, and Pages serves it | Keep the repo file. `docs` stays off, because the module writes a `visual-explainer` branch |
| `docs.yml` (mkdocs) | agenKic-hub | LIVE. Pages from `gh-pages`, last run 2026-12-01 | Keep the repo file |
| Pages from a hand-pushed `docs` branch | agenKic-orKistrator | LIVE, with no workflow | No change |
| `release.yml`, release-branch flow | seeKi | LIVE. Releases up to v26.8.0.0 | `release` with `calver` replaces it |
| `release.yml`, release-branch flow | trKip-planner | One prerelease, v26.6.0.2, in 2026-04 | `release` with `calver` replaces it |
| `release.yml` | the other repos | DEAD. Never green | `release` replaces it |
| `extend-dailies.yml` | kinopy | LIVE. Monthly schedule, green on 2026-12-01 | Keep the repo file |

No package listing was possible: the gh token lacks `read:packages`. The run history above shows that no docker or npm workflow ever published.

## Tests: how the `checks` job reaches them

The `checks` job runs one command list on `ubuntu-latest`, with no `uses:` setup step. A job that needs more stays a repo workflow, renamed when it sits at `ci.yml`. Keep the job ids, so the check names stay the same.

| Repo | Tests today | Retrofit |
|:-----|:------------|:---------|
| ralph-loop, private-sKills, chrysaki, chrysaki-claude, usaki | none | `ci.run` stays empty. The `checks` job runs the PR title check, the branch check and `actionlint`. chrysaki has `npm run check` and chrysaki-claude has `npm run check-palette`, which CI never ran. Add them later, not in the retrofit |
| dots | `shell-lint.yml`: `bash -n` and `shellcheck` on 4 scripts | Keep `shell-lint.yml` as it is |
| spin-ring | `firmware.yml`: host tests, then `arduino-cli compile` with a cached core | Keep `firmware.yml`. It needs `setup-arduino-cli` and a cache |
| tetsudev | `ci.yml`: `build-test` (templ, Tailwind, gofmt, vet, `go test -race` under dbus and gnome-keyring), `secret-scan` (gitleaks), `desktop-build` (non-blocking) | Rename to `ci-go.yml`. It needs `sudo apt-get`, `setup-go` and `continue-on-error` |
| agenKic-orKistrator | `ci.yml` job `test`: Redis service, `setup-protoc`, `make generate`, `go vet`, `make test`, `make test-integration` | Rename to `ci-go.yml`. It needs a `services:` block |
| agenKic-hub | `ci.yml`: 5 jobs with Python 3.12 and Node 24, inline Python heredocs. `stream-launcher.yml`: a Python matrix on a path filter | Rename `ci.yml` to `ci-hub.yml`. Keep `stream-launcher.yml` |
| seeKi | `ci.yml`: `check`, `test`, `format` with the Rust toolchain. `e2e.yml`: manual, with a service and Playwright | Rename `ci.yml` to `ci-rust.yml`. Keep `e2e.yml` |
| trKip-planner | 5 workflows `ci-*.yml` with `setup-node` and Playwright | Keep all 5. None sits at `ci.yml` |
| kinopy | `game-checks.yml`: unit, build, devlog, the Firestore emulator with Java, Playwright e2e | Keep `game-checks.yml` |
| lekse | `ci.yml`: a Go matrix, a Node matrix with Playwright, a kilint job | Rename to `ci-go.yml` |
| skiss | `ci.yml`: `go` (web build, `scripts/checks.sh all` in Docker, perf tests) and `e2e` | Rename to `ci-go.yml`. See the note below |

skiss has `scripts/checks.sh`. With an empty `ci.run`, the `checks` job runs `bash scripts/checks.sh all`, and the `go` job in `ci-go.yml` runs it too. Pick one: remove that step from `ci-go.yml`, or set `ci.run` to a short command. The first choice loses the Docker volume cache of the `go` job.

## Required checks

| Repo | Rule | Action before the retrofit PR merges |
|:-----|:-----|:-------------------------------------|
| usaki | Ruleset `require-pr-main-release` requires `validate-version` on `main` and `release` | Replace `validate-version` with `checks / checks`. Add `ste-lint / ste-lint` if wanted. Without this change, every PR waits on a check that never reports |
| agenKic-hub, agenKic-orKistrator, chrysaki, chrysaki-claude, dots, ralph-loop, seeKi | No ruleset and no branch protection | None. Consider `checks / checks` after the retrofit |
| kinopy, skiss, private-sKills, spin-ring, tetsudev, lekse, trKip-planner | Private on the free plan. The rulesets API answers 403 or 404 | None possible |

## Branching and the issue branch handler

Each repo runs the old `issue-branch-handler.yml`, and it ran green in the last weeks. It makes the branch when an issue gets a type label. None of the 15 repos has the `start` label or the `BRANCH_BASE` variable.

- `standard` sets `branching: local`. The retrofit then deletes the old handler, and `ktemplate branch <issue> --push` makes the branch.
- `branching: legacy-action` keeps a server handler. The kTemplate handler starts only on the `start` label, so the label flow changes anyway.

The recommendation is `local`. The owner decides (see [Open questions](#open-questions)).

## PR title check

The `checks` job reads the PR title types from `hierarchy.json`. The `legacy` skin lists `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`, `hotfix` and `release`. It has no `epic` and no `task`.

- agenKic-orKistrator, seeKi and trKip-planner merge `epic:` titles. trKip-planner has 5 open epic PRs with an `epic:` title.
- trKip-planner also uses `task:` titles.

After the retrofit, these titles fail the check. Rename the open PRs before the next push, or ask the owner to add the types.

## Per-repo notes

### ralph-loop

Public, calver. Only the legacy set exists. No tests, no publish, no PRs. The cleanest calver case, so it is pilot A.

### kinopy

Private, semver 1.52.2, no tag. `version-bump.yml` bumps by PR title. Fix the `VERSION` readers first (see Blockers). The scheduled `extend-dailies.yml` stays. The deploy runs from a local npm script, not from CI. Actions do not start here until billing is fixed.

### private-sKills

Private, calver. Only the legacy set exists. No PRs. Actions do not start until billing is fixed. Rulesets answer 403.

### chrysaki

Public, calver. `package.json` says `26.0.1`, `VERSION` says `26.0.2.5`. Nothing publishes the package, so leave the field. Its handler copy is the newer variant with the "Branch off" line.

### chrysaki-claude

Public, calver. Stray tag `v2.1.0`. 2 open PRs. Its dependency comes from a GitHub URL, so a later `npm ci` in CI needs read access to that repo.

### dots

Public, calver. No `release.yml`. Releases up to `Release 26.03.0.0` exist from before. Keep `shell-lint.yml`. The tree holds two submodules. The `checks` job checks out without submodules, which is enough.

### usaki

Public, calver. Its `version-bump.yml` has failed on each run since 2026-10-26 with a 403 on push. The retrofit removes that failure. Change the ruleset first (see Required checks). The `BUMP_TOKEN` secret and the `release` branch stay until the owner removes them.

### spin-ring

Private, calver. Keep `firmware.yml`. It runs on each push to each branch. Actions do not start until billing is fixed.

### tetsudev

Private, calver. Rename `ci.yml` to `ci-go.yml`. Its `desktop-build` job stamps `git describe --tags --always`, which reads the new tags. Actions do not start until billing is fixed.

### lekse

Private, semver 0.0.0, no tag. Rename `ci.yml` to `ci-go.yml`. It has its own kilint job on `README.md` and `docs/`. Keep it, or drop it now that `ste-lint` runs. Actions do not start until billing is fixed.

### trKip-planner

Private, calver. Keep the 5 `ci-*.yml` workflows. Fix the PR title types (see PR title check). Actions do not start until billing is fixed.

### agenKic-orKistrator

Public, calver. Rename `ci.yml` to `ci-go.yml`. 11 open draft PRs. The title screen falls back to `dev` without `VERSION`. Read the version from the tag at build time if the label matters.

### seeKi

Public, calver, with a live release flow. Fix `build.rs` and `deploy-sg.sh` first. Keep `deploy-docs.yml` and `e2e.yml`. Rename `ci.yml` to `ci-rust.yml`. The first calver tag of the new flow continues from `VERSION` 26.8.1.1, above the last release v26.8.0.0.

### skiss

Private, semver, the only D8 case. `init` converts the v0 `hierarchy.json` to the v1 shape, and the result equals the `legacy` skin, so `init` keeps it. Fix `deploy/build.Dockerfile` first. Active work: 1 open PR. Actions do not start until billing is fixed.

### agenKic-hub

Public, calver, active work: 5 open PRs. Its `ste-lint.yml` runs kilint from its own tree. The other 14 repos fetch kilint from this repo. The new `ste-lint` module fetches kilint from `main` of this repo, so a PR that changes kilint lints with the old kilint. Keep `docs.yml` and `stream-launcher.yml`.

## Pilot order

1. **ralph-loop** (pilot A). Public, calver, legacy set only. It proves the calver path, `steLint=ci` and the first calver tag with the least risk.
2. **kinopy** (pilot B). The owner's first choice. It proves the semver path, a kept test workflow and a `VERSION` reader fix. It is private, so it waits for billing.
3. Wave 1: private-sKills, chrysaki, chrysaki-claude, dots, usaki. Small repos. usaki proves the ruleset change.
4. Wave 2: spin-ring, tetsudev, lekse, trKip-planner. Each keeps or renames test workflows. All four are private.
5. Wave 3: agenKic-orKistrator, seeKi. Renamed test workflows, live Pages, the live seeKi release flow and the seeKi `VERSION` readers.
6. Last: skiss, then agenKic-hub. Both have active work. skiss is the only D8 case, and the D8 conversion passed in the simulation.

The owner proposed kinopy first and skiss second. The kinopy repo is semver and has three `VERSION` readers. So it tests neither calver nor a plain retrofit, and ralph-loop goes first. The skiss repo moves to the end, because it has active work. The simulation already covered its D8 conversion.

## Open questions

1. **kTemplate tag.** `templateRef` must be a tag of the form `vX.Y.Z`, and kTemplate has no tag. The children need a tag that holds this PR, for example `v0.1.0`, before the pilot.
2. **Billing.** Private repo jobs do not start. The owner fixes billing before the private retrofits, or the private repos retrofit without green CI.
3. **Branching.** `local` (recommended) or `legacy-action` for the 15 repos.
4. **PR title types.** Add `epic` and `task` to the title types for repos that use them, or rename those PRs.
5. **Old outside state.** The `release` branches in usaki, kinopy, seeKi and trKip-planner, and the usaki `BUMP_TOKEN` secret. Delete them after the retrofit, or keep them.
