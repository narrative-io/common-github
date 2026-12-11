# Changelog

## [2.0.0](https://github.com/narrative-io/common-github/compare/v1.6.0...v2.0.0) (2026-12-11)


### ⚠ BREAKING CHANGES

* build-dependency-cache/* and ci-github-app-git are no longer in common-github; use narrative-io/narrative-devtools/github-actions/build-dependency-cache/* and github-actions/ci-github-app-git.

### Features

* remove build-dependency-cache and ci-github-app-git, which moved to narrative-devtools (SC-93227) ([#37](https://github.com/narrative-io/common-github/issues/37)) ([1e92808](https://github.com/narrative-io/common-github/commit/1e928081ace11839afbe8712d22fd5c228dba927))

## [1.6.0](https://github.com/narrative-io/common-github/compare/v1.5.1...v1.6.0) (2026-12-11)


### Features

* **zizmor:** a zizmor action every repository runs, so that its pin and settings move in one place (SC-93227) ([#36](https://github.com/narrative-io/common-github/issues/36)) ([4d909b1](https://github.com/narrative-io/common-github/commit/4d909b1aee2df38af44df0886eca6314453b7a16))

## [1.5.1](https://github.com/narrative-io/common-github/compare/v1.5.0...v1.5.1) (2026-12-10)


### Bug Fixes

* **build-dependency-cache:** leave version.sbt out of the sbt cache key, so a release saves no new archive (SC-88508) ([#34](https://github.com/narrative-io/common-github/issues/34)) ([757feec](https://github.com/narrative-io/common-github/commit/757feeca8ff61c5834c6a65b09c49459776cafcf))

## [1.5.0](https://github.com/narrative-io/common-github/compare/v1.4.0...v1.5.0) (2026-12-10)


### Features

* **ci-github-app-git:** let git read narrative-io's private repositories with a CI GitHub App token (SC-92669) ([#31](https://github.com/narrative-io/common-github/issues/31)) ([2ec71f7](https://github.com/narrative-io/common-github/commit/2ec71f733680420430f88ee62e0c41a881b19847))

## [1.4.0](https://github.com/narrative-io/common-github/compare/v1.3.0...v1.4.0) (2026-12-09)


### Features

* **build-dependency-cache:** cache nio's Terraform providers and modules in S3 (SC-90874) ([#30](https://github.com/narrative-io/common-github/issues/30)) ([3152048](https://github.com/narrative-io/common-github/commit/31520489ebe5f7cd6061382b9560568852676c45))

## [1.3.0](https://github.com/narrative-io/common-github/compare/v1.2.3...v1.3.0) (2026-12-08)


### Features

* **build-dependency-cache:** cache-uv caches a list of uv projects in one archive under a scope (SC-92274) ([#27](https://github.com/narrative-io/common-github/issues/27)) ([c47d62a](https://github.com/narrative-io/common-github/commit/c47d62a335b11a1da7c37c835255ddd5c9ffe226))

## [1.2.3](https://github.com/narrative-io/common-github/compare/v1.2.2...v1.2.3) (2026-12-08)


### Bug Fixes

* **build-dependency-cache:** save each uv project's own packages, not the runner's whole uv cache (SC-92179) ([#26](https://github.com/narrative-io/common-github/issues/26)) ([c860f21](https://github.com/narrative-io/common-github/commit/c860f211ef135afceae8c0fb973664d81ed3860f))

## [1.2.2](https://github.com/narrative-io/common-github/compare/v1.2.1...v1.2.2) (2026-11-24)


### Bug Fixes

* **build-dependency-cache:** unset an empty region the restore ran without (SC-88184) ([#24](https://github.com/narrative-io/common-github/issues/24)) ([86abe13](https://github.com/narrative-io/common-github/commit/86abe1388443309ebf1eabd567c8c1a76a636f3e))

## [1.2.1](https://github.com/narrative-io/common-github/compare/v1.2.0...v1.2.1) (2026-11-24)


### Bug Fixes

* **build-dependency-cache:** save with the region the restore ran with (SC-88184) ([#22](https://github.com/narrative-io/common-github/issues/22)) ([602f352](https://github.com/narrative-io/common-github/commit/602f352f8bd94aae9c593b9d37f97aa74ad53224))

## [1.2.0](https://github.com/narrative-io/common-github/compare/v1.1.1...v1.2.0) (2026-11-24)


### Features

* **build-dependency-cache:** share the S3 cache actions for sbt, mise and uv (SC-88184) ([#20](https://github.com/narrative-io/common-github/issues/20)) ([20c4303](https://github.com/narrative-io/common-github/commit/20c430331669fec9260a967fb2de0a3546c7fe99))

## [1.1.1](https://github.com/narrative-io/common-github/compare/v1.1.0...v1.1.1) (2026-08-18)


### Bug Fixes

* [SC-66825] release the hardened backup workflow ([7bb34b9](https://github.com/narrative-io/common-github/commit/7bb34b9afed14654cb6123bedc551b5c436f17ad))

## [1.1.0](https://github.com/narrative-io/common-github/compare/v1.0.0...v1.1.0) (2026-07-17)


### Features

* add release-please automation and document the release process ([#5](https://github.com/narrative-io/common-github/issues/5)) ([142f92c](https://github.com/narrative-io/common-github/commit/142f92c4defa15152fe374ca96e78768afc55129))
