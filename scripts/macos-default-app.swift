import AppKit

guard CommandLine.arguments.count == 2 else { exit(2) }
let app = NSWorkspace.shared.urlForApplication(toOpen: URL(fileURLWithPath: CommandLine.arguments[1]))
print(app?.path ?? "")
