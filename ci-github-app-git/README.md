# ci-github-app-git

Lets git read narrative-io's private repositories in the steps of a job that follow it, with a token from the CI
GitHub App (narrative-dev-bot), such as the git modules Terraform's `init` fetches from narrative-network-infra.

```yaml
- name: Let git read the repositories of the Terraform modules
  uses: narrative-io/common-github/ci-github-app-git@<full-40-char-sha> # vX.Y.Z
  with:
    client-id: ${{ vars.CI_GITHUB_APP_CLIENT_ID }}
    private-key: ${{ secrets.CI_GITHUB_APP_PRIVATE_KEY }}
    # Default: narrative-network-infra,narrative-security,narrative-marketplace-backend
    repositories: narrative-network-infra
```

- **The token:** `actions/create-github-app-token`, narrowed to `repositories` and to reading their contents. It
  expires within the hour, and that action's post step revokes it when the job ends.
- **git's config:** every `ssh://git@github.com/narrative-io/` and `git@github.com:narrative-io/` URL is rewritten to
  `https://github.com/narrative-io/`, which gets the token as an `Authorization` header, as `actions/checkout` gives
  its own. No URL holds the token, so neither git's errors nor a clone's `.git/config` show it.
- **Through the environment:** the config goes in `GIT_CONFIG_COUNT` and `GIT_CONFIG_KEY_n`/`GIT_CONFIG_VALUE_n`, in
  `$GITHUB_ENV`, never in a file. A self-hosted runner keeps its `~/.gitconfig` for the jobs it runs next, which would
  then hold the token. Entries already in `GIT_CONFIG_COUNT` are kept.
- **Before it:** the repository's `actions/checkout` with `persist-credentials: false`. Otherwise git, in the
  checkout, sends checkout's header too, for its own repository's token.
- **The repositories:** the App must be installed on each repository the token reads, and the repository whose
  workflow calls this must have the organization's `CI_GITHUB_APP_CLIENT_ID` variable and `CI_GITHUB_APP_PRIVATE_KEY`
  secret. narrative-marketplace-backend's `docs/common-guidelines/project-setup/ci.md`, "The CI GitHub App", says how.

nio's `lint-tf` checks, before it runs, that git can read each repository its folders' modules come from, through this
same config: narrative-devtools'
[internals.md](https://github.com/narrative-io/narrative-devtools/blob/main/nio-cli/internals.md#narrative-ios-git-modules-an-ssh-key-or-cis-token)
says how the two meet.

## What's trusted

Every step after this one, in a pull request's job too, can read the repositories the token names, until the job
ends: the code of the pull request runs in those steps. Anyone who can open a pull request in a narrative-io repository
can already read them. Name only the repositories the job fetches from, and call it in the job that needs it, just
before the steps that do.
