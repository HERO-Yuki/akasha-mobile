Pod::Spec.new do |s|
  s.name           = 'AkashaBookmark'
  s.version        = '1.0.0'
  s.summary        = 'Security-scoped bookmark helper for Akasha'
  s.description    = 'Saves and restores access to a folder picked in the Files app'
  s.license        = 'MIT'
  s.author         = 'Akasha'
  s.homepage       = 'https://example.invalid/akasha'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://example.invalid/akasha.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
