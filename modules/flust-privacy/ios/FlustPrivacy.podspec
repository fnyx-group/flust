Pod::Spec.new do |s|
  s.name           = 'FlustPrivacy'
  s.version        = '0.1.0'
  s.summary        = 'A clock that keeps running while the phone sleeps, the icon the home screen shows, and its action.'
  s.description    = 'A clock that keeps running while the phone sleeps and ignores the date and time settings, the alternate icon of the discreet mode, and the action of a long press on the icon.'
  s.license        = 'MPL-2.0'
  s.author         = 'flust'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Tests/ holds the XCTest unit tests, built only by the test spec, which the Podfile asks for when
  # FLUST_IOS_TESTS is set (plugins/with-ios-unit-tests.ts, docs/decisions/0063-ios-unit-tests.md).
  s.source_files = '**/*.swift'
  s.exclude_files = 'Tests/**/*'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }

  s.test_spec 'Tests' do |test_spec|
    test_spec.source_files = 'Tests/**/*.swift'
    # The bundle links ExpoModulesCore, in C++, whose -lc++ is given to apps only, not to a test
    # spec's target, as ExpoModulesCore.podspec says of its own tests.
    test_spec.pod_target_xcconfig = { 'OTHER_LDFLAGS' => '$(inherited) -lc++' }
  end
end
