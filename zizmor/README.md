# zizmor

An action that checks a repository's GitHub workflows and actions with [zizmor](https://docs.zizmor.sh), the same way
in every repository, so that its pin of `zizmorcore/zizmor-action` and its settings move in one place.

## Use

Each repository keeps a short workflow of its own, with its triggers, runner and permissions, and calls the action
after its checkout. Pin a released version by its full commit SHA; Dependabot bumps it.

```yaml
name: zizmor

on:
  pull_request:
  push:
    branches: [main]

permissions: {}

jobs:
  zizmor:
    name: zizmor
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
      # Only with advanced-security: "true", to upload the findings to the Security tab.
      # security-events: write
    steps:
      - uses: actions/checkout@<full-40-char-sha> # vX.Y.Z
        with:
          persist-credentials: false
      - uses: narrative-io/common-github/zizmor@<full-40-char-sha> # vX.Y.Z
        with:
          # The zizmor the repository's own checks run, as its mise.toml pins it.
          version: 1.33.1
```

- **Where findings go:** `advanced-security: "true"` uploads them to the Security tab, which needs code scanning: a
  public repository, or a private one with GitHub Advanced Security. The default, `"false"`, reports them as
  annotations on the lines they name, and zizmor's exit code fails the job.
- **The version:** the one the repository's own checks run, as its `mise.toml` pins it, so that a laptop and CI give the
  same answer. Bump both together.
- **Online audits:** they query GitHub with `token`, the job's `GITHUB_TOKEN` by default, which reads only public
  repositories and the job's own. A workflow that pins an action from another private repository passes a token that
  reads it, such as the CI GitHub App's, or turns the audits that list its tags off in `.github/zizmor.yml`.
- **Configuration:** zizmor reads `.github/zizmor.yml`, as it does on a laptop. A finding kept on purpose carries an
  inline `# zizmor: ignore[<rule>]`, with a comment that says why.
