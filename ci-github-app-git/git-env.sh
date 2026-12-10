#!/usr/bin/env bash
# Appends to $GITHUB_ENV the git config, as GIT_CONFIG_COUNT and GIT_CONFIG_KEY_n/VALUE_n, that has git fetch every
# narrative-io URL over HTTPS with $TOKEN: SSH URLs are rewritten to HTTPS, and HTTPS ones get the token as a header,
# as actions/checkout gives its own, so that no URL git prints holds it. Entries already in GIT_CONFIG_COUNT are kept.
#
# It stays in bash, not in nio, so that common-github doesn't depend on nio: a job that needs narrative-io's
# repositories shouldn't have to install nio first. Revisit this if either holds:
# - Something other than Terraform's modules needs CI GitHub App tokens. nio could then mint them, in place of
#   actions/create-github-app-token, and set git up as this script does.
# - nio generates the GitHub workflows from its DAG. Every job then runs nio anyway.
set -euo pipefail

: "${TOKEN:?the token git reads the narrative-io repositories with}"
: "${GITHUB_ENV:?the file the environment of the next steps goes to}"

header="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$TOKEN" | base64 | tr -d '\n')"
# The runner masks the token in the logs, but not its base64.
echo "::add-mask::${header#AUTHORIZATION: basic }"

entries=(
  "url.https://github.com/narrative-io/.insteadOf" "ssh://git@github.com/narrative-io/"
  "url.https://github.com/narrative-io/.insteadOf" "git@github.com:narrative-io/"
  "http.https://github.com/narrative-io/.extraheader" "$header"
)
count=${GIT_CONFIG_COUNT:-0}
{
  for ((i = 0; i < ${#entries[@]}; i += 2)); do
    echo "GIT_CONFIG_KEY_${count}=${entries[i]}"
    echo "GIT_CONFIG_VALUE_${count}=${entries[i + 1]}"
    count=$((count + 1))
  done
  echo "GIT_CONFIG_COUNT=${count}"
} >> "$GITHUB_ENV"
