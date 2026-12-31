cask "l8editor" do
  arch arm: "aarch64", intel: "x64"

  version "1.8.0"
  sha256 arm:   "02fe9af7f52ca243dea8f60eba9b02d7c6370892d4952ddddf60c76aa55ab99b",
         intel: "6a2b99d70e169061bb6a975559b4446fd2f4fc91a3e7c2c9db23ad95d11847c4"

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
