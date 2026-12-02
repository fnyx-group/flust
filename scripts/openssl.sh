# shellcheck shell=bash
# shellcheck disable=SC2034
# The OpenSSL that SQLCipher runs on in the Android app, built from source by
# scripts/build-openssl.sh (docs/decisions/0058-openssl-build.md). Sourced by the scripts, and read
# line by line by plugins/android-openssl.gradle and licenses/native.json: one NAME=value per line,
# without quotes. Dependabot does not update it: docs/development/release.md#openssl says how.
OPENSSL_VERSION=3.5.10
# Raised when the package changes and the OpenSSL version does not.
OPENSSL_REVISION=1
OPENSSL_SOURCE_SHA256=809c73022dfbda5dc7c6c6908cb838d59cbbace61c02f4e6b5cbf0b3c456ca03
# The primary key of https://openssl-library.org/source/, not its signing subkey, which expires.
OPENSSL_SIGNER=B146647E45A7B33947AB226B2A2C87D161692D40
# The release date of the version, written into the library in place of the time of the build.
OPENSSL_SOURCE_DATE_EPOCH=1796083200
# The NDK React Native sets: the same compiler gives the same bytes.
OPENSSL_NDK=27.1.12297006
OPENSSL_PACKAGE_SHA256=1a1bca50d8ee54d28c97ec6969147b5632d7a4db5d4704090c697670af17802d
OPENSSL_BUILD_ID_ARMEABI_V7A=bb2ed08e199cc0e396f1362ad9562ffbd401305b
OPENSSL_BUILD_ID_ARM64_V8A=7a3bdde2ba2e0f38c53481ab692f146db98fb1ff
OPENSSL_BUILD_ID_X86=68bfbc7ed1b0e6e750e3ac2548c0543074e8d356
OPENSSL_BUILD_ID_X86_64=bc9092750c955d4a512a8eca6fff80f24bbbc5ec
# Version 3.5 gets fixes until 8 April 2030. From this date, the weekly check fails until the next
# version is chosen.
OPENSSL_REPLACE_BY=2029-04-01
