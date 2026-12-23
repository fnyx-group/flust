# shellcheck shell=bash disable=SC2034
# The Maestro release that runs the flows of e2e/maestro, sourced by .github/actions/ios-e2e and by
# the installation of docs/development/setup.md#end-to-end-tests. Dependabot does not update it:
# change the version and the hash together, the hash taken from the release page, once the variables
# that scripts/e2e-android.sh and scripts/e2e-ios.sh set, and the hosts Maestro reports to, have been
# checked against the source of the new version.
MAESTRO_VERSION=2.12.1
MAESTRO_SHA256=54dbb0716425626604973cbb374c585ca30272375d9ce15177a1152765ddd9d7
MAESTRO_URL=https://github.com/mobile-dev-inc/maestro/releases/download/cli-$MAESTRO_VERSION/maestro.zip
