#include <jni.h>
#include <openssl/crypto.h>
#include <stdint.h>
#include <stdlib.h>

#include "argon2id.h"

// The VM may hand out its own copy of an array and free it without clearing it. The password and
// the key are copied into buffers of this file instead, which are cleared before they are freed.
static uint8_t *copy_in(JNIEnv *env, jbyteArray array, jsize length) {
  uint8_t *buffer = malloc(length > 0 ? (size_t)length : 1);
  if (buffer != NULL && length > 0) (*env)->GetByteArrayRegion(env, array, 0, length, (jbyte *)buffer);
  return buffer;
}

static void clear_and_free(uint8_t *buffer, jsize length) {
  if (buffer == NULL) return;
  OPENSSL_cleanse(buffer, length > 0 ? (size_t)length : 1);
  free(buffer);
}

// Argon2idNative.derive: fills `key` and returns true, or returns false and leaves it as it was.
JNIEXPORT jboolean JNICALL Java_org_fnyxgroup_flust_backup_Argon2idNative_derive(
    JNIEnv *env, jobject self, jbyteArray password, jbyteArray salt, jint memory_kib,
    jint passes, jint lanes, jbyteArray key) {
  (void)self;
  jsize password_length = (*env)->GetArrayLength(env, password);
  jsize salt_length = (*env)->GetArrayLength(env, salt);
  jsize key_length = (*env)->GetArrayLength(env, key);
  if (memory_kib <= 0 || passes <= 0 || lanes <= 0 || salt_length <= 0 || key_length <= 0) {
    return JNI_FALSE;
  }

  uint8_t *password_bytes = copy_in(env, password, password_length);
  uint8_t *salt_bytes = copy_in(env, salt, salt_length);
  uint8_t *key_bytes = malloc((size_t)key_length);
  int derived = 0;
  if (password_bytes != NULL && salt_bytes != NULL && key_bytes != NULL) {
    derived = flust_argon2id(password_bytes, (size_t)password_length, salt_bytes,
                             (size_t)salt_length, NULL, 0, NULL, 0, (uint32_t)memory_kib,
                             (uint32_t)passes, (uint32_t)lanes, 1, key_bytes, (size_t)key_length);
  }
  if (derived) (*env)->SetByteArrayRegion(env, key, 0, key_length, (const jbyte *)key_bytes);
  clear_and_free(password_bytes, password_length);
  clear_and_free(salt_bytes, salt_length);
  clear_and_free(key_bytes, key_length);
  return derived ? JNI_TRUE : JNI_FALSE;
}
