Pod::Spec.new do |s|
  s.name           = 'FlustVideo'
  s.version        = '0.1.0'
  s.summary        = 'The erase marker on iOS.'
  s.description    = 'The empty file that tells the next launch an erase of everything is not finished. The video journal itself is on Android only.'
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
