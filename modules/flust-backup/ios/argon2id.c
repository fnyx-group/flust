#include "argon2id.h"

#include <argon2.h>
#include <string.h>

// A call through a volatile pointer, which the compiler cannot drop as a dead store, as the
// reference code does where the platform has no memset_s or explicit_bzero.
static void wipe(void *buffer, size_t length) {
  static void *(*const volatile clear)(void *, int, size_t) = memset;
  clear(buffer, 0, length);
}

int flust_argon2id(const uint8_t *password, size_t password_length, const uint8_t *salt,
                   size_t salt_length, const uint8_t *secret, size_t secret_length,
                   const uint8_t *associated, size_t associated_length, uint32_t memory_kib,
                   uint32_t passes, uint32_t lanes, uint32_t threads, uint8_t *out,
                   size_t out_length) {
  if (out == NULL) return 0;
  // The context holds lengths on 32 bits.
  if (password_length > UINT32_MAX || salt_length > UINT32_MAX || secret_length > UINT32_MAX ||
      associated_length > UINT32_MAX || out_length > UINT32_MAX) {
    wipe(out, out_length);
    return 0;
  }
  argon2_context context;
  memset(&context, 0, sizeof context);
  context.out = out;
  context.outlen = (uint32_t)out_length;
  // The reference code only reads these buffers, since the flags do not ask it to clear the
  // password or the secret: the caller clears them. An empty one may be a null pointer.
  context.pwd = (uint8_t *)password;
  context.pwdlen = (uint32_t)password_length;
  context.salt = (uint8_t *)salt;
  context.saltlen = (uint32_t)salt_length;
  context.secret = (uint8_t *)secret;
  context.secretlen = (uint32_t)secret_length;
  context.ad = (uint8_t *)associated;
  context.adlen = (uint32_t)associated_length;
  context.t_cost = passes;
  context.m_cost = memory_kib;
  context.lanes = lanes;
  context.threads = threads;
  // The version is set rather than left to the library's default, so that a later default never
  // changes the key of an existing backup.
  context.version = ARGON2_VERSION_13;
  // The library allocates the memory itself, and clears it before freeing it
  // (FLAG_clear_internal_memory).
  context.allocate_cbk = NULL;
  context.free_cbk = NULL;
  context.flags = ARGON2_DEFAULT_FLAGS;

  int derived = argon2_ctx(&context, Argon2_id) == ARGON2_OK;
  if (!derived) wipe(out, out_length);
  return derived;
}
