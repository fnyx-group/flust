#ifndef FLUST_ARGON2ID_H
#define FLUST_ARGON2ID_H

#include <stddef.h>
#include <stdint.h>

// Argon2id version 1.3 (RFC 9106), from the reference code of the Password Hashing Competition
// copied into argon2/ (docs/decisions/0062-ios-argon2id.md). The same function as Android's, in
// modules/flust-backup/android/src/main/cpp/argon2id.h, which a test keeps identical.
//
// The secret and the associated data are only there for the test vectors of the RFC: the backup
// passes neither. The code is built with ARGON2_NO_THREADS, so the derivation runs on the calling
// thread whatever `threads` says, which must still be at least 1. Fills `out` and returns 1, or
// returns 0 and leaves `out` cleared.
int flust_argon2id(const uint8_t *password, size_t password_length, const uint8_t *salt,
                   size_t salt_length, const uint8_t *secret, size_t secret_length,
                   const uint8_t *associated, size_t associated_length, uint32_t memory_kib,
                   uint32_t passes, uint32_t lanes, uint32_t threads, uint8_t *out,
                   size_t out_length);

#endif
