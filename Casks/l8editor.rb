cask "l8editor" do
  arch arm: "aarch64", intel: "x64"

  version "1.6.0"
  sha256 arm:   "baa695e2b393890a2cb5a9342a3314bfa7f90b2710c8e3eda9088c2a4864039a",
         intel: "f13957bf5042dc61bc925215e146e9eb4856f5edb90a4cb93733519631699684"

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
