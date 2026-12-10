# build-dependency-cache internals

How the actions build, key, restore and save their archives, and why they're built the way they are. The
[README](README.md) says what each action caches and how to use it.

Each action packs some folders into a `zstd`-compressed tar in S3, at `<url>/<repository>/<prefix>/<key>.tar.zst`. The
key is a hash of the files that decide what gets downloaded. A `latest` file next to the archives names the key that
`main` saved last.

## What each cache holds

Folders are under `HOME`.

- **sbt**: `.cache/coursier`, `.ivy2/cache`, `.sbt/boot` and `.sbt/1.0/zinc`.
  - Prefix: the `scope` input, if any.
  - Key: every `*.sbt` but `version.sbt`, and `*.scala` and `build.properties` under `project/`, and `mise.toml`.
    `version.sbt` holds only the version sbt-release writes on each release, which changes no dependency.
  - Saves when the job ends with every step passed, if `save: true`.
- **mise**: `.local/share/mise`, without `downloads/`.
  - Prefix: `mise-tools/<hash of the mise version, working_directory and install_args>`.
  - Key: every `mise.toml`, `.mise.toml`, `mise.lock` and `.tool-versions`.
  - Saves right after the install, after `mise prune --yes --tools`.
- **uv**: `.cache/uv` (or `UV_CACHE_DIR`), without `builds-v0/`.
  - Prefix: `uv-v2/<working_directory>`, or `uv-v2/<scope>`.
  - Key: the project's `uv.lock`, or each listed project's.
  - Saves when the job ends, as sbt does, if `save: true`.
- **Terraform**: `.cache/nio/terraform-checks` (or the same under `XDG_CACHE_HOME`). It leaves out each root's backend
  init, any state, and nio's `.tfrc` files.
  - Prefix: `terraform/<scope>`. The scope is optional when no folders are listed.
  - Key: every `.terraform.lock.hcl`, and the `source` and `version` lines of every `*.tf`, in each listed folder.
  - Saves when the job ends, as sbt does, if `save: true`.

## The key

- **It hashes what git has staged, not the file on disk.** Some jobs edit build files between restore and save, as
  `sbt-dependency-submission` does in `project/`. They still save under the key they restored.
- **Terraform's key only reads what init downloads.** Lock files decide the providers. A module call's `source` and
  `version` decide the module. Other changes to a `.tf` file keep the same key, so only a change to the downloads
  saves a new archive. The lines are matched, not parsed, so a few other `source` lines count too; they rarely change.
- **Terraform's modules are cached per folder.** Terraform has no shared module cache, so the archive holds each
  folder's data directory. nio names it after a hash of the folder's path, which is
  `/opt/actions-runner/_work/<repository>/<repository>` on every runner, so the names match between jobs.

## Restore and save

- **Restore** takes the archive for the exact key. If there's none, it takes the one `latest` names, and the tool
  downloads what changed since. If extraction fails halfway, the folders are deleted rather than left half-full.
- **Save** only runs on a push to `main`, and only for a key with no archive yet. `latest` moves after the upload.
  Archives expire with the bucket's lifecycle rule, and the next push to `main` saves the key again.
- **A runner downloads each archive once.** Runners take several jobs and keep the unpacked folders between them. A
  marker file under `~/.cache/sbt-dependency-cache/` records the key last restored or saved. If the marker already names
  the key, the restore skips S3. If it names the `latest` the restore falls back to, nothing is downloaded. A runner
  downloads again when the key changes and S3 has a newer archive, or after a failed extraction, which deletes every
  marker. This assumes one job at a time per runner.
- **uv and Terraform start from an empty folder before saving a new key.** Every uv project shares `~/.cache/uv`, and
  every repository's Terraform checks share `~/.cache/nio/terraform-checks`. On a runner that ran other projects, the
  folder holds their downloads too. So when a job's key has no archive yet, the job empties the folder first, and its
  archive holds only its own downloads. When the key is already saved, the job restores as usual.
- **Failures only warn, except a missing URL.** If S3 can't be reached or an archive is broken, the step logs a
  warning and the tool downloads what it needs. An empty `url`, or a JavaScript action that can't start Python, fails
  the step: otherwise every job would quietly run without its cache.
- **Each restore and save reports** the archive's compressed size, how long the transfer and the tar took, and the
  size on disk. The step's log breaks it down per folder. For mise, it lists the installed versions. Compare `main`'s
  saves over time to see whether an archive grows.

## Why three actions are JavaScript and `setup-mise` is composite

`cache-sbt`, `cache-uv` and `cache-terraform` are JavaScript actions only to get a post step. It saves when the job
ends, once the build, `uv sync` or `terraform init` has downloaded everything, as `actions/cache` does. Composite
actions have no post step, so every workflow would need a second step at the end to save.

A post step runs after the post steps of actions placed below it. `configure-aws-credentials` empties `AWS_REGION` and
`AWS_DEFAULT_REGION` in its post step, and the aws CLI would use that empty region. So the restore records its region,
and the save puts it back, or unsets the variables if the restore had none. The blanked credentials don't matter: the
CLI falls back to the runner's instance role, as the restore did.

`setup-mise` must be composite to call `jdx/mise-action`. It saves right after the install: mise's folder is complete
then, a job that fails later still saves it, and later steps can't add to it. Its save step's comment explains the
trade-off.

No action calls another one here. It could only do so with `uses: narrative-io/common-github/<path>@<commit>`, and a
commit can't name itself. Each runs `s3_cache.py` from the copy of this repository that the runner checked out for
the action.

## What's trusted

Some downloads are checked after a restore:

- `mise-action` checks the mise binary against mise's signed checksums.
- Terraform checks each provider against the folder's lock file. A provider that matches none of its checksums fails
  `terraform init`.

nio's checks set `TF_PLUGIN_CACHE_MAY_BREAK_DEPENDENCY_LOCK_FILE=true`. That changes nothing for a folder with a lock
file. A folder without one takes the cached provider unchecked, so its check can run offline.

Nothing checks the tools, the jars, the packages, the providers of a folder without a lock file, or the modules:
Terraform never checksums modules.

Only a push to `main` saves, but that's the actions' own rule, not a permission. Every job on the runners can write to
the prefix, pull requests included. So an archive is only as trusted as everything that runs on the runners. GitHub's
cache, by contrast, is scoped by branch.
