# common-github
Common Github workflows and actions

**Warning** This repository is public since our public repositories need to access these common actions and workflows. No sensitive information should be committed to this repo.

The shared S3 backup workflow (`backup.yml`, and the `backup-daily.yml` that called it) has been removed.
Every repository is now backed up centrally by
[`narrative-security`'s `github-backup.yml`](https://github.com/narrative-io/narrative-security/blob/main/.github/workflows/github-backup.yml)
(sc-73208), so repositories no longer need a backup workflow of their own.

## Contents

- [`build-dependency-cache/`](build-dependency-cache/README.md): actions that keep CI's caches in S3 instead of
  GitHub's cache: `cache-sbt`, `setup-mise`, `cache-uv` and `cache-terraform`.
- [`ci-github-app-git/`](ci-github-app-git/README.md): lets git read narrative-io's private repositories, such as
  Terraform's git modules, with a token from the CI GitHub App.
- [`zizmor/`](zizmor/README.md): checks a repository's GitHub workflows and actions with zizmor, the same way in
  every repository.

## Releases

Consumers pin the actions and reusable workflows here to a full commit SHA with the version in a trailing comment:

```yaml
uses: narrative-io/common-github/build-dependency-cache/cache-sbt@<full-40-char-sha> # v1.2.0
uses: narrative-io/common-github/.github/workflows/<workflow>.yml@<full-40-char-sha> # v1.0.0
```

Tags exist so Dependabot maps each pinned SHA to a version and only bumps consumers when a new version is released (without tags it bumps on every commit to `main`).

Releases are managed by [release-please](https://github.com/googleapis/release-please) from [Conventional Commit](https://www.conventionalcommits.org/) messages:

- `feat:` → minor bump
- `fix:` → patch bump
- `feat!:` / `BREAKING CHANGE:` → major bump
- `docs:`, `chore:`, `ci:`, etc. → no release (docs-only changes never bump consumers)

On merge to `main`, release-please opens or updates a release PR. Merging that PR tags `vX.Y.Z`, publishes a GitHub Release, and updates the changelog. Dependabot then bumps consumers' SHA pins and rewrites the version comment to the new `# vX.Y.Z`. Only immutable `vX.Y.Z` tags are published — there is no floating major (`v1`) tag.
