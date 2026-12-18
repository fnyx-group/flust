# shellcheck shell=bash
# shellcheck disable=SC2034
# The reference Argon2id that the iOS backup compiles in, copied unchanged into
# modules/flust-backup/ios/argon2 by scripts/update-argon2.sh, the SHA-256 of each file pinned in
# modules/flust-backup/ios/argon2.sha256 (docs/decisions/0062-ios-argon2id.md). Sourced by the
# scripts, and read line by line by the tests and licenses/ios.json: one NAME=value per line.
# Dependabot does not follow it: docs/development/release.md#argon2id-on-ios says how to update.
ARGON2_REPOSITORY=P-H-C/phc-winner-argon2
ARGON2_COMMIT=f57e61e19229e23c4445b85494dbf7c07de721cb
# The files copied, by their path in the repository. Left out: opt.c and blamka-round-opt.h, for
# x86 vector instructions only, and the tools, tests and benchmarks.
ARGON2_FILES="LICENSE include/argon2.h src/argon2.c src/core.c src/core.h src/encoding.c src/encoding.h src/ref.c src/thread.c src/thread.h src/blake2/blake2-impl.h src/blake2/blake2.h src/blake2/blake2b.c src/blake2/blamka-round-ref.h"
# The GitHub security advisories and OSV vulnerabilities already read, by id, separated by spaces,
# which the weekly check no longer fails on. Each one is recorded in 0062 with what was decided.
ARGON2_READ_ADVISORIES=""
