import CoreGraphics
import Foundation

let minimumWidth = 600.0
guard CommandLine.arguments.count == 2, let pid = Int(CommandLine.arguments[1]) else { exit(2) }
let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
let visible = windows.contains { window in
  let bounds = window[kCGWindowBounds as String] as? [String: Double]
  return window[kCGWindowOwnerPID as String] as? Int == pid && (bounds?["Width"] ?? 0) >= minimumWidth
}
exit(visible ? 0 : 1)
