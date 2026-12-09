# build-dependency-cache

Actions that keep CI's dependency and tool caches in S3 instead of GitHub's cache. Our self-hosted runners sit in a
private subnet: they reach GitHub's cache, which is Azure storage, and package registries through a NAT gateway that
bills every byte, and S3 in their own region through a gateway endpoint that's free. Moving sbt's caches to S3 removed
most of the NAT's traffic (SC-87124); mise's tools were most of what was left (SC-88184).

- [`cache-sbt`](cache-sbt/action.yml): sbt's dependency caches (coursier, ivy, the sbt launcher).
- [`setup-mise`](setup-mise/action.yml): `jdx/mise-action`, with mise and the tools it installs kept in S3.
- [`cache-uv`](cache-uv/action.yml): uv's cache, the packages a project's `uv sync` downloads.
- [`cache-terraform`](cache-terraform/action.yml): what nio's Terraform checks download, the providers and each
  folder's modules.
- [`s3_cache.py`](s3_cache.py): the archive logic all four share, and [`s3-cache.js`](s3-cache.js), which the
  JavaScript actions start it with. Callers never run either directly.

## Configure

The actions need the base S3 URL of the cache, `s3://<bucket>/<prefix>`, as their `url` input. It's kept out of this
public repository, in an organization variable:

1. In the organization's settings, under **Secrets and variables → Actions → Variables**, create the variable
   `COMMON_GITHUB_BUILD_DEPENDENCY_CACHE` with that URL.
2. Under **Repository access**, give it to every repository that uses these actions. A repository the variable isn't
   shared with gets an empty `url`, and each cache step fails, so no job runs without its cache unnoticed. Make sure
   it's a variable, not a secret: the steps read `vars`, and a secret of the same name leaves `url` empty.
3. Give the runners read and write on that prefix, and an expiry rule for it.

An action can't read the variable itself (its `action.yml` can't refer to `vars`), so every step passes it, as below.
The bucket, its expiry rule and the runners' access to it are in narrative-devtools (`var/shared/` and
`github-runner/terraform/iam.tf`).

## Use

Pin a released version by its full commit SHA, as for everything in this repository:

```yaml
- name: Restore the sbt dependency cache
  # Repository variable: "off" turns the cache off.
  if: vars.SBT_DEPENDENCY_CACHE != 'off'
  uses: narrative-io/common-github/build-dependency-cache/cache-sbt@<full-40-char-sha> # vX.Y.Z
  with:
    url: ${{ vars.COMMON_GITHUB_BUILD_DEPENDENCY_CACHE }}
    save: true # only in the job whose dependencies the archive should hold, such as sbt test

- name: Set up mise
  uses: narrative-io/common-github/build-dependency-cache/setup-mise@<full-40-char-sha> # vX.Y.Z
  with:
    url: ${{ vars.COMMON_GITHUB_BUILD_DEPENDENCY_CACHE }}
    version: 2026.11.10
    install_args: java asdf:mise-plugins/mise-sbt
    s3_cache: ${{ vars.MISE_TOOLS_CACHE != 'off' }}

- name: Restore the uv cache
  if: vars.UV_CACHE != 'off'
  uses: narrative-io/common-github/build-dependency-cache/cache-uv@<full-40-char-sha> # vX.Y.Z
  with:
    url: ${{ vars.COMMON_GITHUB_BUILD_DEPENDENCY_CACHE }}
    working_directory: my-project # the folder holding its uv.lock
    save: true # only in the job that syncs everything the project locks, such as its tests
```

A job that syncs several uv projects, such as one that runs a nio group's preflight, lists them in
`working_directories`, a line each, and names their archive with `scope`. Every project's uv cache is the same
folder, so one archive holds them all:

```yaml
- name: Restore the uv cache
  if: vars.UV_CACHE != 'off'
  uses: narrative-io/common-github/build-dependency-cache/cache-uv@<full-40-char-sha> # vX.Y.Z
  with:
    url: ${{ vars.COMMON_GITHUB_BUILD_DEPENDENCY_CACHE }}
    scope: control-plane # the folder its archive is kept under
    working_directories: ${{ steps.setup.outputs.uv-projects }} # a line per folder holding a uv.lock
    save: true
```

A job that runs nio's Terraform checks, `lint-tf` among them, restores what their inits download, after mise's setup
and before nio. Only the job that inits every folder of its scope saves. A job that runs one nio group's checks lists
the folders they init, and the local modules those call, as `list-tf-folders` prints them, in `working_directories`,
and names their archive with `scope`, as for uv. A repository whose jobs all init the same folders leaves both out,
and its archive is keyed on every folder:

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
    scope: quick-control-plane # the folder its archive is kept under
    save: true # only in the job that runs lint-tf over every folder listed
```

## How an archive works

Each call archives one kind of cache, as `zstd`-compressed tar, at `<url>/<repository>/<prefix>/<key>.tar.zst`, with a
`latest` file beside it naming the key `main` saved last.

|                                    | sbt (`cache-sbt`)                                                             | mise (`setup-mise`)                                                         | uv (`cache-uv`)                                       | Terraform (`cache-terraform`)                                                                                                |
| ---------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Folders, under `HOME`              | `.cache/coursier`, `.ivy2/cache`, `.sbt/boot`, `.sbt/1.0/zinc`                | `.local/share/mise`, without `downloads/`                                   | `.cache/uv` (or `UV_CACHE_DIR`), without `builds-v0/` | `.cache/nio/terraform-checks` (or under `XDG_CACHE_HOME`), without each root's backend init, a state, or nio's `.tfrc` files |
| Prefix                             | the optional `scope` input                                                    | `mise-tools/<hash of the mise version, working_directory and install_args>` | `uv-v2/<working_directory>`, or `uv-v2/<scope>`       | `terraform/<scope>`, the scope being optional without a list                                                                 |
| Key: a hash of these tracked files | every `*.sbt`; `*.scala` and `build.properties` under `project/`; `mise.toml` | every `mise.toml`, `.mise.toml`, `mise.lock` and `.tool-versions`           | the `uv.lock` of the project, or of each listed       | every `.terraform.lock.hcl`, whole, and the `source` and `version` lines of every `*.tf`, of each listed folder              |
| Saves                              | from its post step, when the job ends with every step passed, if `save: true` | right after `mise-action` installs, after `mise prune --yes --tools`        | from its post step, as `cache-sbt`, if `save: true`   | from its post step, as `cache-sbt`, if `save: true`                                                                          |

- **The key** hashes each key file's object ID in git's index, not the file on disk, so a job that edits build files
  between restore and save, as `sbt-dependency-submission` does in `project/`, still saves under the key it restored.
- **Terraform's key reads only what init downloads by.** A lock file decides the providers, and a module call's
  `source` and `version` its module; the rest of a `.tf` file, and a `.tf` file without either, leave the key as it
  is, so that only a change to what init fetches saves a new archive. With a list, only the listed folders' own files
  count: `list-tf-folders` lists each local module a folder calls, wherever it is, since its own module calls decide
  what the folder's init downloads too. The lines are matched, not parsed, so a
  provider requirement's and the odd resource's `source` count too: they change as rarely. Terraform keeps no shared
  module cache, so the archive holds each folder's data directory, which nio names after a hash of the folder's
  absolute path. That path is `/opt/actions-runner/_work/<repository>/<repository>` on every runner, so the folders
  match from one job to the next.
- **Restore** takes the archive for the exact key, else the one `latest` names, and the tool fetches whatever changed
  since. A half-extracted archive is deleted, folders and all, rather than left looking complete.
- **A runner downloads an archive once.** Runners take several jobs before they're replaced, and keep the unpacked
  folders between them; the archive itself is deleted with the job's temporary folder. A marker per archive location,
  under `~/.cache/sbt-dependency-cache/`, names the key the runner last restored or saved there. A restore whose key the
  marker names asks nothing of S3, and one that falls back to the `latest` the marker names downloads nothing. A runner
  downloads again when the key changes and S3 has a newer archive, and after a failed extraction, which deletes every
  marker. The markers assume a runner's `HOME` serves one job at a time, as one runner per instance does.
- **A uv or Terraform job that saves a new key starts from an empty folder.** Every project's uv cache is the same
  `~/.cache/uv`, and every repository's Terraform checks share `~/.cache/nio/terraform-checks`, so on a runner that
  has run other projects, the folder holds their packages, providers or modules too, and the archive would take them
  in.
  When the job's key has no archive yet, which is when its save will pack one, the job deletes the folder and the uv
  markers first, so its archive holds only what it restores and what its own `uv sync` or `terraform init` downloads;
  the other kinds' markers stay, as their folders do. When the key is already saved, the job restores as any other.
- **Save** only acts on a push to `main`, and only for a key that has no archive yet; `latest` moves only after the
  upload. Archives expire with the bucket's lifecycle rule, and the next push to `main` saves the key again.
- **Failures only warn, except a missing URL.** A restore or save that fails, because S3 can't be reached or an archive
  is broken, logs a warning and the job carries on; the tool then downloads what it needs. An empty `url`, or a
  JavaScript action that can't start Python, fails the step instead, since every job would otherwise quietly run
  without its cache.
- **Each restore and save reports** a notice with the archive's compressed size and how long the transfer and the tar
  took, then what the folders hold on disk. The step's log breaks it down per folder in a collapsed group and, for
  mise, lists the installed versions. Compare `main`'s saves over time to see whether an archive grows.

### Why `cache-sbt`, `cache-uv` and `cache-terraform` are JavaScript and `setup-mise` is composite

`cache-sbt`, `cache-uv` and `cache-terraform` are JavaScript actions only to get a post step, which saves when the job
ends, after the build, `uv sync` or `terraform init` has fetched everything, as `actions/cache` does. Composite actions
can't have one, and without it every workflow would need a second step, placed last, to save. Their scripts only start
`s3_cache.py`, through `s3-cache.js`.

The save then runs after the post steps of any action placed below the cache step. `configure-aws-credentials` sets
`AWS_REGION` and `AWS_DEFAULT_REGION` to empty strings in its post step, and the aws CLI takes an empty region as the
region, so the restore keeps the region it ran with in the step's state, and the save takes it back, or unsets the
variables when the restore ran without a region (a job that configures credentials only after the cache step). The credentials
that post step blanks don't matter: the CLI skips them and uses the runner's instance role, as the restore did.

`setup-mise` has to be composite to call `jdx/mise-action`, and saves right after the install instead: mise's folder is
complete then, a job that fails later still saves it, and later steps can't add to it. Saving at the end would let the
job's real work start a few seconds sooner on the pushes that save; its save step's comment explains the trade-off.

None calls a sibling action: an action here can only reach another one with
`uses: narrative-io/common-github/<path>@<commit>`, and a commit can't name itself. They run `s3_cache.py` from the
checkout of this repository the runner made for the action.

### What's trusted

`mise-action` checks the restored mise binary against mise's signed checksums before running it, and Terraform checks
a restored provider against the folder's lock file, when the lock file lists it: a provider that matches none of its
checksums fails `terraform init`. nio's checks init with `TF_PLUGIN_CACHE_MAY_BREAK_DEPENDENCY_LOCK_FILE=true`, which
changes nothing there, but lets a folder without a lock file take the cached provider unchecked rather than download
it, so that its check runs offline. Nothing checks the tools, the jars, the packages, the providers of a folder
without a lock file, or the modules, which Terraform never checksums. Only a push to `main` saves, but that's the
actions' own check, not a permission: every job on the runner fleet can write the prefix, so an archive is only as
trusted as everything that runs on the runners, pull requests included. GitHub's cache, by contrast, is scoped by
branch.

## Test

The folder is a uv project, set up with mise: its `mise.toml` pins Python 3.11, the oldest a runner has, and the
repository's pins uv and node. From the folder:

```sh
uv run pytest                        # s3_cache.py
node --test tests/s3-cache.test.js   # s3-cache.js, which cache-sbt and cache-uv run
uv run ruff check . && uv run ruff format --check . && uv run ty check
```

`s3_cache.py` keeps what it decides in pure functions, which the tests check with plain values, and takes S3, tar, git
and the clock as parameters, so its restores and saves are tested against an S3 kept in memory and a throwaway `HOME`.
The actions still run it with the runner's own `python3`: it needs nothing beyond the standard library. One test packs
and unpacks with the real tar and zstd, and skips where tar isn't GNU tar, as on macOS. The `build-dependency-cache`
workflow runs all of it on every pull request that changes this folder.
