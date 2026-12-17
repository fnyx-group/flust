Pod::Spec.new do |s|
  s.name           = 'FlustBackup'
  s.version        = '0.1.0'
  s.summary        = 'The save and open dialogs of the backup and the readable export on iOS.'
  s.description    = 'Saves a file where the person chooses with the system dialog, reads it back and compares it, and reads a file the person chooses to restore.'
  s.license        = 'MPL-2.0'
  s.author         = 'flust'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
