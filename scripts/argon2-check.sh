#!/usr/bin/env bash
# Checks the Argon2id of the backup on an Android phone or emulator, without the app: builds
# modules/flust-backup/check/argon2id_check.c with the NDK of scripts/openssl.sh, against the
# libcrypto.so of the OpenSSL package that scripts/build-openssl.sh made, pushes both to
# /data/local/tmp, then runs the test vectors and times the derivation of a backup key
# (docs/decisions/0054-encrypted-backup.md). The folder on the device is removed at the end.
#
# Usage: scripts/argon2-check.sh
# With more than one device, ANDROID_SERIAL names the one to use. Needs ANDROID_HOME, with the NDK
# of scripts/openssl.sh installed, and unzip.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
# shellcheck source=scripts/openssl.sh
source "$root/scripts/openssl.sh"

fail() {
  echo "$1" >&2
  exit 1
}

[[ -n ${ANDROID_HOME:-} ]] || fail "ANDROID_HOME is not set."
adb=$ANDROID_HOME/platform-tools/adb
ndk=$ANDROID_HOME/ndk/$OPENSSL_NDK
[[ -d $ndk ]] || fail "The NDK $OPENSSL_NDK is not installed in $ANDROID_HOME/ndk."
version=$OPENSSL_VERSION-$OPENSSL_REVISION
package=$root/.openssl/repository/org/fnyxgroup/thirdparty/openssl/$version/openssl-$version.aar
[[ -f $package ]] || fail "OpenSSL $version is not built: run scripts/build-openssl.sh."
actual=$(sha256sum "$package" | cut -d' ' -f1)
[[ $actual == "$OPENSSL_PACKAGE_SHA256" ]] ||
  fail "$package is not the package of scripts/openssl.sh: run scripts/build-openssl.sh."

if [[ -z ${ANDROID_SERIAL:-} ]]; then
  mapfile -t devices < <("$adb" devices | awk 'NR > 1 && $2 == "device" { print $1 }')
  [[ ${#devices[@]} -eq 1 ]] || fail "Connect one device, or set ANDROID_SERIAL."
  export ANDROID_SERIAL=${devices[0]}
fi

abi=$("$adb" shell getprop ro.product.cpu.abi | tr -d '\r')
case $abi in
  arm64-v8a) target=aarch64-linux-android24 ;;
  armeabi-v7a) target=armv7a-linux-androideabi24 ;;
  x86_64) target=x86_64-linux-android24 ;;
  x86) target=i686-linux-android24 ;;
  *) fail "Unknown ABI: $abi." ;;
esac
model=$("$adb" shell getprop ro.product.model | tr -d '\r')
release=$("$adb" shell getprop ro.build.version.release | tr -d '\r')
echo "Device: $model, Android $release, $abi"

work=$(mktemp -d)
remote=/data/local/tmp/flust-argon2
cleanup() {
  rm -rf "$work"
  "$adb" shell rm -rf "$remote" >/dev/null 2>&1 || true
}
trap cleanup EXIT

prefab=prefab/modules/crypto/libs/android.$abi
unzip -q "$package" "$prefab/*" -d "$work"
"$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin/clang" --target="$target" -O2 -Wall -Wextra \
  -Werror -I"$work/$prefab/include" -o "$work/argon2id_check" \
  "$root/modules/flust-backup/check/argon2id_check.c" \
  "$root/modules/flust-backup/android/src/main/cpp/argon2id.c" \
  -L"$work/$prefab" -lcrypto

"$adb" shell mkdir -p "$remote"
"$adb" push -q "$work/argon2id_check" "$work/$prefab/libcrypto.so" "$remote/"
"$adb" shell "cd $remote && LD_LIBRARY_PATH=. ./argon2id_check"
