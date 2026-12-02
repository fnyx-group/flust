#!/usr/bin/env bash
# Builds the OpenSSL that SQLCipher runs on in the Android app, from the official source, as a
# Prefab package for Gradle (docs/decisions/0058-openssl-build.md). The versions and hashes are in
# scripts/openssl.sh. The package goes to .openssl/repository, which Git ignores, and is built once:
# when it is already there with the pinned hash, the script does nothing.
#
#   scripts/build-openssl.sh              builds the pinned package, and fails when its hash differs
#   scripts/build-openssl.sh --signature  checks the PGP signature of the pinned source, builds nothing
#   scripts/build-openssl.sh --record     checks the signature, builds, and prints the hashes to write
#                                         in scripts/openssl.sh, for a new version
#
# Needs curl, make, perl, tar, zip and the NDK of scripts/openssl.sh in ANDROID_HOME; gpg too for the
# signature. Exits with 1 when a hash or signature is not the pinned one, 2 when it cannot run.
set -euo pipefail
umask 022

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# CI runs shellcheck on each script alone, which does not follow it.
# shellcheck disable=SC1091
source "$root/scripts/openssl.sh"

cache=$root/.openssl
tarball=$cache/openssl-$OPENSSL_VERSION.tar.gz
release_url=https://github.com/openssl/openssl/releases/download/openssl-$OPENSSL_VERSION
keys_url=https://openssl-library.org/source/pubkeys.asc
package_version=$OPENSSL_VERSION-$OPENSSL_REVISION
package_dir=$cache/repository/org/fnyxgroup/thirdparty/openssl/$package_version
package=$package_dir/openssl-$package_version.aar
# Each ABI and OpenSSL's name for it.
targets=(armeabi-v7a:android-arm arm64-v8a:android-arm64 x86:android-x86 x86_64:android-x86_64)

cannot_run() {
  echo "$1" >&2
  exit 2
}

refuse() {
  echo "$1" >&2
  exit 1
}

sha256() {
  sha256sum <"$1" | cut -d ' ' -f 1
}

mode=build
case ${1:-} in
  '') ;;
  --signature) mode=signature ;;
  --record) mode=record ;;
  *) cannot_run "Usage: $0 [--signature|--record]" ;;
esac
[[ $# -le 1 ]] || cannot_run "Usage: $0 [--signature|--record]"

if [[ $mode == build ]]; then
  [[ -n $OPENSSL_PACKAGE_SHA256 ]] || cannot_run "scripts/openssl.sh pins no package hash: run $0 --record."
  if [[ -f $package && $(sha256 "$package") == "$OPENSSL_PACKAGE_SHA256" ]]; then
    echo "OpenSSL $OPENSSL_VERSION is already built."
    exit 0
  fi
fi

required=(curl sha256sum)
[[ $mode == build ]] || required+=(gpg)
[[ $mode == signature ]] || required+=(make perl tar zip)
for tool in "${required[@]}"; do
  command -v "$tool" >/dev/null || cannot_run "$tool not found."
done
if [[ $mode != signature ]]; then
  ndk=${ANDROID_HOME:-}/ndk/$OPENSSL_NDK
  toolchain=$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin
  [[ -x $toolchain/llvm-readelf ]] ||
    cannot_run "NDK $OPENSSL_NDK for Linux not found in ANDROID_HOME: install it with sdkmanager 'ndk;$OPENSSL_NDK'."
fi

work=$(mktemp -d "${TMPDIR:-/tmp}/flust-openssl.XXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir -p "$cache"

download() {
  curl -fsSL --retry 3 -o "$2" "$1" || cannot_run "Cannot download $1"
}

# A tarball whose hash is not the pinned one is never kept, nor unpacked.
if [[ ! -f $tarball || $(sha256 "$tarball") != "$OPENSSL_SOURCE_SHA256" ]]; then
  download "$release_url/openssl-$OPENSSL_VERSION.tar.gz" "$work/source.tar.gz"
  actual=$(sha256 "$work/source.tar.gz")
  [[ $actual == "$OPENSSL_SOURCE_SHA256" ]] ||
    refuse "The source of OpenSSL $OPENSSL_VERSION has the SHA-256 $actual, not $OPENSSL_SOURCE_SHA256."
  mv "$work/source.tar.gz" "$tarball"
fi

# The keyring holds only what OpenSSL publishes, and the signature must come from the pinned primary
# key: another key of the file, retired or added, is refused.
check_signature() {
  local home=$work/gnupg status signers
  mkdir -m 700 "$home"
  download "$release_url/openssl-$OPENSSL_VERSION.tar.gz.asc" "$work/source.asc"
  download "$keys_url" "$work/pubkeys.asc"
  gpg --homedir "$home" --batch --quiet --import "$work/pubkeys.asc" 2>/dev/null ||
    cannot_run "Cannot read the keys of $keys_url"
  status=$(gpg --homedir "$home" --batch --status-fd 1 --verify "$work/source.asc" "$tarball" 2>/dev/null) ||
    refuse "The signature of OpenSSL $OPENSSL_VERSION does not match its source."
  signers=$(awk '$2 == "VALIDSIG" { print $NF }' <<<"$status")
  [[ $signers == "$OPENSSL_SIGNER" ]] ||
    refuse "OpenSSL $OPENSSL_VERSION is signed by ${signers:-no valid key}, not by $OPENSSL_SIGNER."
  echo "OpenSSL $OPENSSL_VERSION is signed by $OPENSSL_SIGNER."
}

[[ $mode == build ]] || check_signature
[[ $mode != signature ]] || exit 0

# Nothing of the caller's environment reaches the build. The paths compiled into the library are
# fixed and do not exist, so that no configuration file or module is ever loaded from them.
build_abi() {
  local abi=$1 target=$2 source=$work/$1
  mkdir "$source"
  tar -xzf "$tarball" -C "$source" --strip-components=1
  (
    cd "$source"
    run() {
      env -i PATH="$toolchain:/usr/bin:/bin" HOME="$work" LC_ALL=C TZ=UTC ANDROID_NDK_ROOT="$ndk" \
        SOURCE_DATE_EPOCH="$OPENSSL_SOURCE_DATE_EPOCH" "$@"
    }
    run ./Configure "$target" -D__ANDROID_API__=24 shared no-tests no-apps no-docs \
      --prefix=/nonexistent/openssl --openssldir=/nonexistent/openssl --libdir=lib \
      -fstack-protector-strong -D_FORTIFY_SOURCE=2 \
      -Wl,-z,max-page-size=16384 -Wl,-z,common-page-size=16384 -Wl,--build-id=sha1
    run make -j"$(nproc)" SHLIB_EXT=.so build_generated
    run make -j"$(nproc)" SHLIB_EXT=.so libcrypto.so
  ) >"$work/$abi.log" 2>&1 || {
    tail -n 30 "$work/$abi.log" >&2
    cannot_run "OpenSSL $OPENSSL_VERSION does not build for $abi."
  }
}

build_id() {
  "$toolchain/llvm-readelf" --notes --wide "$1" | sed -nE 's/^ *Build ID: ([0-9a-f]+)$/\1/p'
}

stage=$work/stage
mkdir -p "$stage/META-INF" "$stage/prefab/modules/crypto"
recorded_ids=''
for pair in "${targets[@]}"; do
  abi=${pair%%:*}
  echo "Building OpenSSL $OPENSSL_VERSION for $abi..."
  build_abi "$abi" "${pair##*:}"
  grep -aqF "OpenSSL $OPENSSL_VERSION " "$work/$abi/libcrypto.so" ||
    refuse "The library built for $abi is not OpenSSL $OPENSSL_VERSION."
  # configuration.h depends on the ABI, so each one has its own headers.
  folder=$stage/prefab/modules/crypto/libs/android.$abi
  mkdir -p "$folder/include/openssl"
  cp "$work/$abi/libcrypto.so" "$folder/"
  cp "$work/$abi"/include/openssl/*.h "$folder/include/openssl/"
  printf '{"abi":"%s","api":24,"ndk":%s,"stl":"none"}' "$abi" "${OPENSSL_NDK%%.*}" >"$folder/abi.json"
  variable=OPENSSL_BUILD_ID_$(tr 'a-z-' 'A-Z_' <<<"$abi")
  recorded_ids+="$variable=$(build_id "$folder/libcrypto.so")"$'\n'
done
cp "$work/arm64-v8a/LICENSE.txt" "$stage/META-INF/LICENSE.txt"
printf '{}' >"$stage/prefab/modules/crypto/module.json"
printf '{"name":"openssl","schema_version":1,"dependencies":[],"version":"%s"}' \
  "$OPENSSL_VERSION" >"$stage/prefab/prefab.json"
printf '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="org.fnyxgroup.thirdparty.openssl"><uses-sdk android:minSdkVersion="24"/></manifest>\n' \
  >"$stage/AndroidManifest.xml"

# The same files in the same order, with the same dates and permissions, and not compressed: the
# archive depends on nothing else.
find "$stage" -type f -exec chmod 644 {} + -exec touch -d "@$OPENSSL_SOURCE_DATE_EPOCH" {} +
(cd "$stage" && find . -type f -printf '%P\n' | LC_ALL=C sort | TZ=UTC zip -q -X -D -0 "$work/package.aar" -@)

actual=$(sha256 "$work/package.aar")
if [[ $mode == record ]]; then
  echo
  echo "Write these in scripts/openssl.sh, then run $0:"
  echo "OPENSSL_PACKAGE_SHA256=$actual"
  printf '%s' "$recorded_ids"
  exit 0
fi
[[ $actual == "$OPENSSL_PACKAGE_SHA256" ]] ||
  refuse "The package built from OpenSSL $OPENSSL_VERSION has the SHA-256 $actual, not $OPENSSL_PACKAGE_SHA256."

mkdir -p "$package_dir"
cat >"$package_dir/openssl-$package_version.pom" <<POM
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>org.fnyxgroup.thirdparty</groupId>
  <artifactId>openssl</artifactId>
  <version>$package_version</version>
  <packaging>aar</packaging>
</project>
POM
mv "$work/package.aar" "$package"
echo "OpenSSL $OPENSSL_VERSION is built: $package"
