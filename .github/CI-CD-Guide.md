# CI/CD Guide for kTemplate

## Overview

kTemplate uses trunk-based development. Every PR merges into `main` with a squash merge. A person releases with a semver tag `vX.Y.Z` on `main`. No merge changes a version, and no file holds the version. The tag is the only version record.

CI comes in modules. Each module is one thin caller in `.github/workflows/`. The caller calls a reusable workflow (`workflow_call`) in kTemplate. A module that is off has no file, so it starts no run and spends no runner minutes.

> **Status:** `.github/ci-templates/` is the one source of every caller. The `ktemplate` CLI renders the callers from `ktemplate.json`. `scripts/ci-modules.sh` stays for a repo with no manifest, and it writes the same bytes. `ktemplate branch` makes branches, and `scripts/issue-branch.sh` is gone. Where this guide and the [modular toggles spec](../docs/specs/todo/modular-toggles-spec.md) differ, the spec wins.

## Modules

| Module | Caller trigger | Reusable workflow | Default |
|---|---|---|---|
| `ci` | PR to `main`, push to `main` | `reusable-checks.yml` | on |
| `release` | Push of a tag `vX.Y.Z` or `vX.Y.Z-pre` | `reusable-release.yml` | on |
| `ste-lint` | PR opened, edited or updated | `reusable-ste-lint.yml` | off |
| `docker` | Push of a semver tag | `reusable-docker.yml` | off |
| `npm` | Push of a semver tag | `reusable-npm.yml` | off |
| `visual-explainer` | Push to `main` that changes `docs/visual-explainer/**`, or a manual run | `reusable-visual-explainer.yml` | off |
| `issue-branch-handler` | The `start` label on an issue (legacy) | none, a full workflow | off |

kTemplate itself runs `ci`, `release` and `ste-lint`.

### What each module does

- `ci` runs one job. It checks the PR title against the Conventional Commits types. It checks the PR branch name, in warn mode by default. It runs `actionlint` on `.github/workflows/`. Then it runs the repo check command. The default command is `bash scripts/checks.sh all` when that file exists.
- `release` checks that the tag is strict semver and that `main` holds the tag commit. It writes the notes with `git-cliff` from `cliff.toml` and makes the GitHub Release. A tag with a `-pre` part makes a prerelease.
- `ste-lint` lints the PR title, the PR body, each commit message and each changed Markdown file with kilint.
- `docker` builds the image and pushes the tags `X.Y.Z`, `X.Y` and `latest` to `ghcr.io`. A prerelease gets only its own tag.
- `npm` sets the package version from the tag at publish time and publishes to GitHub Packages. A prerelease goes to the `next` dist-tag.
- `visual-explainer` builds the gallery index and mirrors `docs/` to the `visual-explainer` branch for GitHub Pages.
- `issue-branch-handler` is the old server-side branch handler. See [Legacy issue branch handler](#legacy-issue-branch-handler).

## Turn modules on and off

`scripts/ci-modules.sh` writes and removes the callers. The files in `.github/workflows/` are the only state.

```bash
scripts/ci-modules.sh list                 # show each module, on or off
scripts/ci-modules.sh enable docker npm    # add the callers
scripts/ci-modules.sh disable ste-lint     # remove the caller
scripts/ci-modules.sh check                # fail if a caller drifts from its template
```

The caller templates live in `.github/ci-templates/`. After you edit a template, run `enable` again. The script rewrites the caller.

### Set up a repo made from the template

A new repo copies all of kTemplate, which includes the reusable library. Run `init` once. It removes every caller and the library copy, then installs the modules you name.

```bash
scripts/ci-modules.sh init ci release --ref v1
```

Each caller then calls `Kiriketsuki/kTemplate/.github/workflows/reusable-*.yml@v1`. Without `--ref`, the callers pin `main`. Pin a release tag when kTemplate has one, so a kTemplate change cannot break your CI.

Each caller grants its own token permissions, because a reusable workflow cannot raise them. Each caller also holds the trigger filters, because `workflow_call` has none.

### Version the library

kTemplate releases the library with the same tag flow. Set the repo variable `MOVE_MAJOR_TAG` to `true` on kTemplate. Then each release moves the major tag, for example `v1`, to the new release. Callers that pin `@v1` get each compatible release. A breaking change to a reusable workflow input needs a new major version.

## Branches

```
main              <- protected, the only long-lived branch
visual-explainer  <- GitHub Pages, written by CI only
feature/{n}-...   <- one feature, one PR
bug/{n}-...       <- one bug fix, from main
hotfix/{n}-...    <- one urgent fix, from main
task/{n}-...      <- a parallel task inside a feature, only for a worktree
epic/{n}-...      <- an optional integration branch
```

The `release` branch is gone. Every branch starts from `main` unless you name another base.

### Branch name guard

A pushed branch name must match `<type>/<issue>-<slug>`. The type is a hierarchy level id, a commit type or a branch type of the owner's git hook, for example `bugfix`. A `t3/`, `claude/`, `codex/` or `copilot/` prefix is never valid. These names also pass: `main`, `gh-pages`, `visual-explainer`, `dependabot/*` and `release/*`.

Two layers check the name. Both warn by default and do not block.

| Layer | Where | Tag | Switch to enforce |
|:------|:------|:----|:------------------|
| CI | the "Check the branch name" step of `reusable-checks.yml`, on PRs | `branch-guard[ci]` | the `branch-guard: enforce` input |
| Hook | the `branchref` block of `.githooks/pre-push`, with `hierarchy` and `harness` on | `branch-guard[hook]` | `KTEMPLATE_BRANCH_GUARD=enforce` in the push env |

The tag in each warning shows which layer caught the name. The hook passes a tag push and a branch deletion.

## Make an issue branch

`ktemplate branch` makes the branch on your machine. The name is `<level-id>/<issue>-<slug>`, cut to 100 bytes. The slug drops the type prefix of the issue title, for example `[Task]:`. Apart from that prefix, the rule equals the sKiss `BranchName` function, so sKiss claims, T3 worktrees and the CLI agree on each name.

```bash
node scripts/ktemplate.mjs branch 42                                  # read the title and type with gh
node scripts/ktemplate.mjs branch 42 --type feature --title "Add X"  # no network call
node scripts/ktemplate.mjs branch 42 --worktree ../wt-42 --push       # a worktree, then push
node scripts/ktemplate.mjs branch 42 --print                          # print the name only
```

A repo made from kTemplate runs the same command as `npx github:Kiriketsuki/kTemplate#<tag> branch 42`.

| Option | Effect |
|---|---|
| `--title`, `--type` | Skip the `gh` call. The type is `epic`, `feature`, `task`, `bug` or `hotfix` |
| `--base REF` | The start point. Default: hierarchy spec R8, else `main` |
| `--worktree DIR` | Make a git worktree instead of a switch |
| `--fetch` | Fetch the base branch first |
| `--push` | Push the branch and set the upstream |
| `--dry-run` | Print the git commands and make nothing |

Without `--title` and `--type`, the command reads the issue with `gh`. It maps the labels to a level id through `hierarchy.json`, so a skin label such as `story` maps to `feature`. The new branch tracks no upstream until you push it. A second run switches to the branch that exists.

## Release

1. Merge the PRs for the release into `main`.
2. Check out `main` and pull.
3. Run `scripts/release-tag.sh v1.4.0 --push`.
4. Wait for the `Release` run. It makes the GitHub Release.

`scripts/release-tag.sh --auto --push` asks `git-cliff` for the next version from the Conventional Commits. The script needs `git-cliff` on PATH for `--auto`. It runs `git-cliff --offline`, so it makes no GitHub API call.

The script refuses a tag in these cases:

- The tag is not strict semver, such as `v1.2` or the old `v26.0.1.4`.
- The work tree has changes, or HEAD is not on `main`.
- HEAD differs from `origin/main`.
- The tag exists, or it is not greater than the latest semver tag.

The first semver tag of kTemplate is `v0.1.0`. A person or an `Owner:` thread pushes the tag. A tag that the workflow token pushes starts no other workflow. The `docker` and `npm` modules need that tag push.

### Milestones

When an open milestone title starts with the tag, for example `v0.3.0 Codex parity`, the release takes that title. The `release` run then closes the milestone. A prerelease leaves the milestone open.

### Version scheme

Versions are semver. The old calendar scheme (`YY.Major.Minor.Patch`) is gone. These parts went with it:

- `version-bump.yml`, `version-validation.yml` and `manual-version-bump.yml`
- the `release` branch flow
- `scripts/version-package.mjs` and the `VERSION` file

`cliff.toml` reads only strict semver tags, so the old tags do not reach the notes.

## Migrate an older repo

An older repo made from kTemplate migrates when someone next works on it. Nobody migrates every repo at once.

1. Copy `scripts/ci-modules.sh`, `scripts/release-tag.sh`, `.github/ci-templates/` and `cliff.toml` from kTemplate.
2. Run `scripts/ci-modules.sh init ci release --ref <kTemplate tag>`, and name any other module the repo needs.
3. Remove `VERSION`, `scripts/version-package.mjs`, `version-bump.yml`, `version-validation.yml`, `manual-version-bump.yml`, `docker-publish.yml`, `publish-npm.yml` and `deploy-docs.yml`. `init` already replaces `release.yml`.
4. Push the first semver tag with `scripts/release-tag.sh`.

The legacy workflows get no fixes after 2027-03-01. This covers the calendar version workflows and the old copies of the branch handler.

## PR titles

The `ci` module checks each PR title. The form is `<type>[(scope)]: <description>`. The types come from the `commitTypes` list in `hierarchy.json`. Without that file, the types are `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`, `hotfix` and `release`. The list has no `saga` and no `epic` type.

An edit to the PR title starts the check again. An edit to the PR body only starts no runner.

## Legacy issue branch handler

The `issue-branch-handler` module makes the branch and a draft PR on the server when someone adds the `start` label. It is off by default, because `ktemplate branch` makes the branch in under 2 seconds and spends no runner minutes. Turn it on with `scripts/ci-modules.sh enable issue-branch-handler`.

The handler reads the parent issue link once and does not wait for it. Link the parent issue before you add `start`. The handler then picks the base in this order:

1. A `Branch off: <branch>` line in the issue body, when that branch exists on `origin`.
2. The `BRANCH_BASE` repo variable. When it is `main`, every branch starts from `main`.
3. The parent issue branch, for `feature` and `task`.
4. `main`.

The handler accepts the `Branch off` value in two forms. The inline form is `Branch off: <branch>` on its own line. The Issue Forms form is the `### Branch off` heading with the value on the next line. The handler reads `main`, `master`, `none`, `n/a`, `-` and `_No response_` as no override.

Set the base variable with this command:

```bash
gh variable set BRANCH_BASE --body main
```

## Labels

| Label | Color | Purpose |
|---|---|---|
| `epic` | `#3e4b9e` | A large work unit |
| `feature` | `#a2eeef` | A feature, the PR unit |
| `task` | `#0075ca` | A task inside a feature |
| `bug` | `#d73a4a` | A bug fix |
| `hotfix` | `#b60205` | An urgent fix |
| `start` | `#fbca04` | Starts the legacy handler for an issue |

The legacy handler also adds a PR label: `epic`, `addition`, `implementation`, `fix` or `hotfix`.

## Branch protection for main

- Require a PR before a merge, with one approval.
- Dismiss stale reviews.
- Require the status check `checks / checks`.
- Require linear history.
- Block force pushes and deletions.

The payloads in `scripts/rulesets/` hold the planned rulesets for kTemplate. The `main` ruleset requires `checks / checks` with no up-to-date rule, and it blocks deletion and force-push. The `v*` tag ruleset blocks deletion and update. The admin role can bypass both. The owner applies them by hand, as `scripts/rulesets/README.md` shows.

The `ci` callers also run on `merge_group`. There the job skips the PR title and branch steps and runs the check command only. GitHub refused a `merge_queue` ruleset rule for this personal repo (spec experiment E12), so this trigger waits for a repo that can use a queue.

## GitHub Pages

The `visual-explainer` module publishes `docs/visual-explainer/` to the `visual-explainer` branch.

1. The build step walks the subdirectories of `docs/visual-explainer/` and writes `docs/index.html`. The page groups the HTML files by subdirectory.
2. The deploy step mirrors `docs/` to the root of the `visual-explainer` branch and pushes it.

The gallery lists only `.html` files in subdirectories. Use these directories:

- `docs/visual-explainer/diagrams/`
- `docs/visual-explainer/slides/`
- `docs/visual-explainer/reviews/`
- `docs/visual-explainer/recaps/`
- `docs/visual-explainer/plans/`

To turn on GitHub Pages:

1. Open **Settings > Pages**.
2. Set **Source** to **Deploy from a branch**.
3. Set **Branch** to `visual-explainer` and the folder to `/`.
4. Push a change to `docs/visual-explainer/**` on `main`, or start the workflow by hand. The first run makes the branch.

## Checks for this repo

`bash scripts/checks.sh all` runs the tests in `test/ci/` and the node tests of the `ktemplate` CLI in `test/small/` and `test/medium/`. The `ci` module runs the same command. `test/small/branch.test.mjs` holds the branch name parity cases.

| Test | What it checks |
|---|---|
| `ci_modules_test.sh` | Each module mix adds only its callers, and `actionlint` passes on each mix |
| `flows_test.sh` | A feature PR, a bug PR and a tag release on scratch repos, and the helper time |
| `lint_test.sh` | `actionlint` on the workflows and templates, and `shellcheck` on the scripts |

The tests need `bash`, `git`, `node`, `jq`, `actionlint` and `shellcheck`. The `git-cliff` checks run only when `git-cliff` is on PATH. The runner image has no `git-cliff`, so CI skips them.

A repo made from the template has no library after `init`. There, `test/ci/run.sh` skips the library tests.
