cask "l8editor" do
  arch arm: "aarch64", intel: "x64"

  version "1.7.0"
  sha256 arm:   "d523f1e652d82180a5382728ca43106bb9131d3377ddf84a5376d8c01797333c",
         intel: "fdf78f1ff9d7fc1ea6fa09d314170c76b90e1b4e8d0191051b8ad63a46db9509"

  url "https://github.com/Leon-Achteresch/l8editor/releases/download/v#{version}/l8editor_#{version}_#{arch}.dmg"
  name "l8editor"
  desc "Motion design and video editor"
  homepage "https://github.com/Leon-Achteresch/l8editor"

  livecheck do
    url :url
    strategy :github_latest
  end

  auto_updates true
  depends_on :macos

  app "l8editor.app"

  zap trash: [
    "~/Library/Caches/com.leon.l8editor",
    "~/Library/Preferences/com.leon.l8editor.plist",
    "~/Library/Saved Application State/com.leon.l8editor.savedState",
    "~/Library/WebKit/com.leon.l8editor",
  ]
end
