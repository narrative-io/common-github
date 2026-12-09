# build-dependency-cache

Actions that keep CI's caches in S3 rather than in GitHub's cache.

The caches keep CI working when a registry, GitHub or GitHub's cache is down or rate-limits us: the runners restore
from S3, in their own region. They first moved to S3 to cut the NAT gateway's bill (SC-87124, SC-88184). The runners
now reach the internet through an internet gateway, which doesn't bill by the byte, so the caches no longer save
money.

| Action                                            | What it caches                                                                    |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| [`cache-sbt`](cache-sbt/action.yml)               | sbt's dependencies: coursier, ivy and the sbt launcher                            |
| [`setup-mise`](setup-mise/action.yml)             | mise and the tools it installs; it runs `jdx/mise-action`                         |
| [`cache-uv`](cache-uv/action.yml)                 | uv's cache: the packages `uv sync` downloads                                      |
| [`cache-terraform`](cache-terraform/action.yml)   | what nio's Terraform checks download: providers, and each folder's modules        |

All four use [`s3_cache.py`](s3_cache.py), started by [`s3-cache.js`](s3-cache.js) in the JavaScript actions. Callers
never run either directly.

## Configure

Every action takes the cache's base S3 URL, `s3://<bucket>/<prefix>`, as its `url` input. The URL lives in an
organization variable, not in this public repository:

1. In the organization's settings, under **Secrets and variables → Actions → Variables**, create the variable
   `COMMON_GITHUB_BUILD_DEPENDENCY_CACHE` with that URL.
2. Under **Repository access**, share it with every repository that uses these actions. Without it, `url` is empty and
   the cache step fails, so a job never runs without its cache unnoticed. It must be a variable, not a secret: the
   steps read `vars`.
3. Give the runners read and write access to the prefix, and an expiry rule for it.

An `action.yml` can't read `vars`, so each step passes the URL itself, as below. The bucket, its expiry rule and the
runners' access are in narrative-devtools (`var/shared/` and `github-runner/terraform/iam.tf`).

## Use

Pin a released version by its full commit SHA. Each cache has a repository variable that turns it off when set to
`off`.

### sbt

```yaml
- name: Restore the sbt dependency cache
  if: vars.SBT_DEPENDENCY_CACHE != 'off'
  uses: narrative-io/common-github/build-dependency-cache/cache-sbt@<full-40-char-sha> # vX.Y.Z
  with:
    url: ${{ vars.COMMON_GITHUB_BUILD_DEPENDENCY_CACHE }}
    save: true # only in the job that downloads every dependency, such as sbt test
```

### mise

```yaml
- name: Set up mise
  uses: narrative-io/common-github/build-dependency-cache/setup-mise@<full-40-char-sha> # vX.Y.Z
  with:
    url: ${{ vars.COMMON_GITHUB_BUILD_DEPENDENCY_CACHE }}
    version: 2026.11.10
    install_args: java asdf:mise-plugins/mise-sbt
    s3_cache: ${{ vars.MISE_TOOLS_CACHE != 'off' }}
```

### uv

For one project:

```yaml
- name: Restore the uv cache
  if: vars.UV_CACHE != 'off'
  uses: narrative-io/common-github/build-dependency-cache/cache-uv@<full-40-char-sha> # vX.Y.Z
  with:
    url: ${{ vars.COMMON_GITHUB_BUILD_DEPENDENCY_CACHE }}
    working_directory: my-project # the folder with the uv.lock
    save: true # only in the job that syncs everything, such as the tests
```

For several projects, such as a nio group's preflight, list them in `working_directories`, one per line, and name the
archive with `scope`. All projects share one uv cache folder, so one archive holds them all:

```yaml
- name: Restore the uv cache
  if: vars.UV_CACHE != 'off'
  uses: narrative-io/common-github/build-dependency-cache/cache-uv@<full-40-char-sha> # vX.Y.Z
  with:
    url: ${{ vars.COMMON_GITHUB_BUILD_DEPENDENCY_CACHE }}
    scope: control-plane # the folder the archive is kept under
    working_directories: ${{ steps.setup.outputs.uv-projects }} # one folder with a uv.lock per line
    save: true
```

### Terraform

Put the step after mise's setup and before nio. Only the job that inits every folder saves.

A job that runs one nio group's checks lists that group's folders with `nio <group> list-tf-folders`, and names the
archive with `scope`. The list includes the local modules the folders call, since they decide what init downloads too.
A repository whose jobs all init the same folders can leave out both: the key then covers every folder.

```yaml
- name: List the Terraform folders the group inits
  id: tf
  run: |
    {
      echo "folders<<EOF"
      nio "$GROUP" list-tf-folders --quick --own
      echo EOF
    } >> "$GITHUB_OUTPUT"
- name: Restore the Terraform cache
  if: vars.TERRAFORM_CACHE != 'off' && steps.tf.outputs.folders != ''
  uses: narrative-io/common-github/build-dependency-cache/cache-terraform@<full-40-char-sha> # vX.Y.Z
  with:
    url: ${{ vars.COMMON_GITHUB_BUILD_DEPENDENCY_CACHE }}
    working_directories: ${{ steps.tf.outputs.folders }}
    scope: quick-control-plane # the folder the archive is kept under
    save: true # only in the job that runs lint-tf over every listed folder
```

## How it works

Each action packs some folders into a compressed archive in S3, keyed on the files that decide what gets downloaded.
[internals.md](internals.md) says what each archive holds, how it's keyed, restored and saved, and what's trusted.

## Test

The folder is a uv project, set up with mise. Its `mise.toml` pins Python 3.11, the oldest a runner has. The
repository's `mise.toml` pins uv and node. From the folder:

```sh
uv run pytest                        # s3_cache.py
node --test tests/s3-cache.test.js   # s3-cache.js, which the JavaScript actions run
uv run ruff check . && uv run ruff format --check . && uv run ty check
```

`s3_cache.py` keeps its decisions in pure functions, tested with plain values. It takes S3, tar, git and the clock as
parameters, so restores and saves are tested against an in-memory S3 and a throwaway `HOME`. It needs only the
standard library, so the actions run it with the runner's own `python3`. One test packs and unpacks with the real tar
and zstd; it skips where tar isn't GNU tar, as on macOS. The `build-dependency-cache` workflow runs all of it on every
pull request that changes this folder.
