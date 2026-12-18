Pod::Spec.new do |s|
  s.name           = 'FlustBackup'
  s.version        = '0.1.0'
  s.summary        = 'The encrypted backup, and the save and open dialogs of the backup and the readable export, on iOS.'
  s.description    = 'Seals and opens backup files with AES-256-GCM from CryptoKit, under a key derived with Argon2id from the reference code copied into argon2/. Saves a file where the person chooses with the system dialog, reads it back and compares it, and reads a file the person chooses to restore.'
  s.license        = 'MPL-2.0'
  s.author         = 'flust'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # The Swift of the module, and the Argon2id of the backup in C: flust's function and the
  # reference code copied unchanged into argon2/ (docs/decisions/0062-ios-argon2id.md). Only
  # flust's header is public, so Swift sees flust_argon2id and nothing of the library, whose
  # headers stay inside the pod. The library runs on one thread, and blake2.h includes <argon2.h>
  # from include/.
  s.source_files = '**/*.swift', 'argon2id.{c,h}', 'argon2/include/argon2.h', 'argon2/src/**/*.{c,h}'
  s.public_header_files = 'argon2id.h'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'GCC_PREPROCESSOR_DEFINITIONS' => '$(inherited) ARGON2_NO_THREADS=1',
    'HEADER_SEARCH_PATHS' => '$(inherited) "${PODS_TARGET_SRCROOT}/argon2/include"'
  }
end
