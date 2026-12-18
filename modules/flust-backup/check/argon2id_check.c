// Checks flust_argon2id against the Argon2id test vectors that OpenSSL's own tests use, those of
// RFC 9106 among them, and against the two keys of the backup format's vectors, then times the
// derivation of a backup key. Never shipped. Exits with 1 when a vector fails.
//
// Built by scripts/argon2-check.sh against the OpenSSL of Android, and run on a device, or with
// FLUST_ARGON2_REFERENCE by scripts/argon2-ios-check.sh against the reference code of iOS, and
// run on the machine that builds it (docs/decisions/0062-ios-argon2id.md).
#include <stdio.h>
#include <string.h>
#include <time.h>

#ifdef FLUST_ARGON2_REFERENCE
#include "../ios/argon2id.h"
#else
#include <openssl/thread.h>

#include "../android/src/main/cpp/argon2id.h"
#endif

// The parameters of a backup (docs/decisions/0054-encrypted-backup.md).
enum { BACKUP_MEMORY_KIB = 64 * 1024, BACKUP_PASSES = 3, BACKUP_LANES = 4, KEY_BYTES = 32 };

static void fill(uint8_t *buffer, size_t length, uint8_t value) { memset(buffer, value, length); }

static int check(const char *name, const uint8_t *password, size_t password_length,
                 const uint8_t *secret, size_t secret_length, const uint8_t *associated,
                 size_t associated_length, const uint8_t expected[KEY_BYTES]) {
  uint8_t salt[16];
  uint8_t key[KEY_BYTES];
  fill(salt, sizeof salt, 0x02);
  int derived = flust_argon2id(password, password_length, salt, sizeof salt, secret,
                               secret_length, associated, associated_length, 32, 3, 4, 1, key,
                               sizeof key);
  int passed = derived && memcmp(key, expected, sizeof key) == 0;
  printf("%s: %s\n", name, passed ? "ok" : "FAILED");
  return passed;
}

// A key of test/fixtures/backup-format.tsv, with the parameters of a backup. The passphrase is
// given as the native code derives it, normalized to NFC and encoded in UTF-8.
static int check_backup_key(const char *name, const char *passphrase, const uint8_t salt[16],
                            const uint8_t expected[KEY_BYTES]) {
  uint8_t key[KEY_BYTES];
  int derived = flust_argon2id((const uint8_t *)passphrase, strlen(passphrase), salt, 16, NULL, 0,
                               NULL, 0, BACKUP_MEMORY_KIB, BACKUP_PASSES, BACKUP_LANES, 1, key,
                               sizeof key);
  int passed = derived && memcmp(key, expected, sizeof key) == 0;
  printf("%s: %s\n", name, passed ? "ok" : "FAILED");
  return passed;
}

static int check_backup_keys(void) {
  static const uint8_t first[KEY_BYTES] = {
      0x85, 0x3b, 0x27, 0x2a, 0x44, 0xdb, 0x14, 0x21, 0xc0, 0x29, 0x62, 0x66, 0x9a, 0x55, 0xeb, 0x09,
      0x94, 0xf3, 0xca, 0xb3, 0x85, 0xed, 0x1c, 0x4c, 0x79, 0x25, 0x3e, 0xee, 0x19, 0xba, 0xb4, 0x9e};
  static const uint8_t second[KEY_BYTES] = {
      0x58, 0x54, 0x50, 0x3c, 0xd7, 0xe5, 0x2f, 0x76, 0x12, 0xbf, 0xed, 0x34, 0xa9, 0x00, 0xde, 0xfa,
      0xcf, 0x41, 0x0f, 0xce, 0xf6, 0x1e, 0x4b, 0x98, 0xce, 0x3b, 0x80, 0x1d, 0x21, 0x74, 0x31, 0x8e};
  uint8_t first_salt[16];
  uint8_t second_salt[16];
  for (size_t i = 0; i < sizeof first_salt; i++) {
    first_salt[i] = (uint8_t)i;
    second_salt[i] = (uint8_t)(0xff - i);
  }
  int passed = check_backup_key("Backup key of the format vectors",
                                "correct horse battery staple", first_salt, first);
  // "un éléphant rose à vélo", typed with combining accents in the vectors: its NFC bytes.
  passed = check_backup_key("Backup key of the format vectors, accents in NFC",
                            "un \xc3\xa9l\xc3\xa9phant rose \xc3\xa0 v\xc3\xa9lo", second_salt,
                            second) &&
           passed;
  return passed;
}

static double milliseconds_since(const struct timespec *start) {
  struct timespec now;
  clock_gettime(CLOCK_MONOTONIC, &now);
  return (double)(now.tv_sec - start->tv_sec) * 1000.0 +
         (double)(now.tv_nsec - start->tv_nsec) / 1e6;
}

static int time_backup_key(uint32_t threads, int runs) {
  uint8_t password[] = "correct horse battery staple";
  uint8_t salt[16];
  uint8_t key[KEY_BYTES];
  fill(salt, sizeof salt, 0x02);
  printf("Backup key, 64 MiB, 3 passes, 4 lanes, %u thread%s:", threads, threads > 1 ? "s" : "");
  for (int run = 0; run < runs; run++) {
    struct timespec start;
    clock_gettime(CLOCK_MONOTONIC, &start);
    if (!flust_argon2id(password, sizeof password - 1, salt, sizeof salt, NULL, 0, NULL, 0,
                        BACKUP_MEMORY_KIB, BACKUP_PASSES, BACKUP_LANES, threads, key,
                        sizeof key)) {
      printf(" failed\n");
      return 0;
    }
    printf(" %.0f ms", milliseconds_since(&start));
    fflush(stdout);
  }
  printf("\n");
  return 1;
}

int main(void) {
  // test/recipes/30-test_evp_data/evpkdf_argon2.txt of OpenSSL 3.5.10. The first is the Argon2id
  // vector of RFC 9106, section 5.3.
  static const uint8_t rfc[KEY_BYTES] = {
      0x0d, 0x64, 0x0d, 0xf5, 0x8d, 0x78, 0x76, 0x6c, 0x08, 0xc0, 0x37, 0xa3, 0x4a, 0x8b, 0x53, 0xc9,
      0xd0, 0x1e, 0xf0, 0x45, 0x2d, 0x75, 0xb6, 0x5e, 0xb5, 0x25, 0x20, 0xe9, 0x6b, 0x01, 0xe6, 0x59};
  static const uint8_t no_password[KEY_BYTES] = {
      0x0a, 0x34, 0xf1, 0xab, 0xde, 0x67, 0x08, 0x6c, 0x82, 0xe7, 0x85, 0xea, 0xf1, 0x7c, 0x68, 0x38,
      0x22, 0x59, 0xa2, 0x64, 0xf4, 0xe6, 0x1b, 0x91, 0xcd, 0x27, 0x63, 0xcb, 0x75, 0xac, 0x18, 0x9a};
  uint8_t password[32];
  uint8_t secret[8];
  uint8_t associated[12];
  fill(password, sizeof password, 0x01);
  fill(secret, sizeof secret, 0x03);
  fill(associated, sizeof associated, 0x04);

  int passed = check("RFC 9106, Argon2id", password, sizeof password, secret, sizeof secret,
                     associated, sizeof associated, rfc);
  passed = check("Argon2id without a password", NULL, 0, NULL, 0, NULL, 0, no_password) && passed;
  passed = check_backup_keys() && passed;
  if (!passed) return 1;

  if (!time_backup_key(1, 5)) return 1;
#ifdef FLUST_ARGON2_REFERENCE
  printf("Threads: the reference code is built without them\n");
#else
  // Only to compare: the app derives with one thread unless this measure says otherwise.
  if (OSSL_set_max_threads(NULL, BACKUP_LANES) == 1) {
    if (!time_backup_key(BACKUP_LANES, 5)) return 1;
  } else {
    printf("Threads: not available in this OpenSSL\n");
  }
#endif
  return 0;
}
