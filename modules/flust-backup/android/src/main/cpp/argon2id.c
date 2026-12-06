#include "argon2id.h"

#include <openssl/core_names.h>
#include <openssl/crypto.h>
#include <openssl/kdf.h>
#include <openssl/params.h>

int flust_argon2id(const uint8_t *password, size_t password_length, const uint8_t *salt,
                   size_t salt_length, const uint8_t *secret, size_t secret_length,
                   const uint8_t *associated, size_t associated_length, uint32_t memory_kib,
                   uint32_t passes, uint32_t lanes, uint32_t threads, uint8_t *out,
                   size_t out_length) {
  // The version is set rather than left to OpenSSL's default, so that a later default never
  // changes the key of an existing backup.
  uint32_t version = 0x13;
  OSSL_PARAM params[10];
  OSSL_PARAM *param = params;
  // An empty octet string still needs a pointer.
  static const uint8_t empty[1] = {0};
  *param++ = OSSL_PARAM_construct_octet_string(
      OSSL_KDF_PARAM_PASSWORD, (void *)(password_length > 0 ? password : empty), password_length);
  *param++ = OSSL_PARAM_construct_octet_string(OSSL_KDF_PARAM_SALT, (void *)salt, salt_length);
  if (secret_length > 0) {
    *param++ = OSSL_PARAM_construct_octet_string(OSSL_KDF_PARAM_SECRET, (void *)secret,
                                                 secret_length);
  }
  if (associated_length > 0) {
    *param++ = OSSL_PARAM_construct_octet_string(OSSL_KDF_PARAM_ARGON2_AD, (void *)associated,
                                                 associated_length);
  }
  *param++ = OSSL_PARAM_construct_uint32(OSSL_KDF_PARAM_ITER, &passes);
  *param++ = OSSL_PARAM_construct_uint32(OSSL_KDF_PARAM_ARGON2_MEMCOST, &memory_kib);
  *param++ = OSSL_PARAM_construct_uint32(OSSL_KDF_PARAM_ARGON2_LANES, &lanes);
  *param++ = OSSL_PARAM_construct_uint32(OSSL_KDF_PARAM_THREADS, &threads);
  *param++ = OSSL_PARAM_construct_uint32(OSSL_KDF_PARAM_ARGON2_VERSION, &version);
  *param = OSSL_PARAM_construct_end();

  int derived = 0;
  EVP_KDF *kdf = EVP_KDF_fetch(NULL, "ARGON2ID", NULL);
  EVP_KDF_CTX *context = kdf != NULL ? EVP_KDF_CTX_new(kdf) : NULL;
  if (context != NULL) derived = EVP_KDF_derive(context, out, out_length, params) == 1;
  // Freeing the context clears the copies of the password and the secret that OpenSSL kept.
  EVP_KDF_CTX_free(context);
  EVP_KDF_free(kdf);
  if (!derived) OPENSSL_cleanse(out, out_length);
  return derived;
}
