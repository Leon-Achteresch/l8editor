cask "l8editor" do
  arch arm: "aarch64", intel: "x64"

  version "1.5.0"
  sha256 arm:   "1c2435ab3d91728b62d95137d36c19369ef48b0c3e42c29967f9aa648043cd91",
         intel: "27ed56b5468344946f105d21d8ef1777fae3dddc963e08157236a8c58f598b6d"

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
