# Schindler Field (iOS)

Native SwiftUI client for field technicians. Requires Xcode 16+ (folder-synchronized groups) and iOS 17+.

## Generate project

```bash
brew install xcodegen   # once
cd ios/SchindlerField
xcodegen generate
open SchindlerField.xcodeproj
```

Sources under `SchindlerField/` and `SchindlerFieldTests/` use Xcode **synced folders** — add Swift files on disk; do not edit `.pbxproj` to register them.

## Smoke build

```bash
xcodebuild -project ios/SchindlerField/SchindlerField.xcodeproj \
  -scheme SchindlerField \
  -destination 'platform=iOS Simulator,name=iPhone 16' \
  -quiet build
```

Override API host in the Run scheme with env `API_BASE_URL` (defaults to `http://127.0.0.1:3000`). Debug Info.plist allows localhost ATS; Release does not.
