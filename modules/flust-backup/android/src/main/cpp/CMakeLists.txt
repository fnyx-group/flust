cmake_minimum_required(VERSION 3.22.1)
project(flustargon2id C)

# Argon2id from the OpenSSL that flust ships for SQLCipher, found through the prefab package of
# scripts/build-openssl.sh (docs/decisions/0054-encrypted-backup.md).
find_package(openssl REQUIRED CONFIG)

add_library(flustargon2id SHARED argon2id.c argon2id_jni.c)
target_compile_options(flustargon2id PRIVATE -Wall -Wextra -Werror)
# Google Play requires 64-bit libraries aligned for 16 KB pages.
target_link_options(flustargon2id PRIVATE "-Wl,-z,max-page-size=16384")
target_link_libraries(flustargon2id openssl::crypto)
