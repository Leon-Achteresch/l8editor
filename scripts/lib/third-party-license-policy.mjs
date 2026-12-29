export const MPL_ALLOWLIST = new Set([
  "cssparser",
  "cssparser-macros",
  "dtoa-short",
  "option-ext",
  "selectors",
  "symphonia",
  "symphonia-bundle-flac",
  "symphonia-bundle-mp3",
  "symphonia-codec-aac",
  "symphonia-codec-alac",
  "symphonia-codec-pcm",
  "symphonia-codec-vorbis",
  "symphonia-core",
  "symphonia-format-isomp4",
  "symphonia-format-ogg",
  "symphonia-format-riff",
  "symphonia-metadata",
  "symphonia-utils-xiph",
])

export const OFL_ALLOWLIST = new Set(["@fontsource-variable/inter"])

const LICENSE_PRIORITY = [
  "Apache-2.0",
  "MIT",
  "BlueOak-1.0.0",
  "BSD-3-Clause",
  "BSD-2-Clause",
  "BSD-1-Clause",
  "ISC",
  "Zlib",
  "BSL-1.0",
  "0BSD",
  "CC0-1.0",
  "CC-BY-4.0",
  "MIT-0",
  "CDLA-Permissive-2.0",
  "Unicode-3.0",
  "Unlicense",
  "OFL-1.1",
]

const COPYLEFT_LICENSES = new Set([
  "AGPL-1.0-only",
  "AGPL-1.0-or-later",
  "AGPL-3.0-only",
  "AGPL-3.0-or-later",
  "CC-BY-SA-1.0",
  "CC-BY-SA-2.0",
  "CC-BY-SA-2.5",
  "CC-BY-SA-3.0",
  "CC-BY-SA-4.0",
  "CDDL-1.0",
  "CDDL-1.1",
  "EPL-1.0",
  "EPL-2.0",
  "EUPL-1.1",
  "EUPL-1.2",
  "GPL-1.0-only",
  "GPL-1.0-or-later",
  "GPL-2.0-only",
  "GPL-2.0-or-later",
  "GPL-2.0-with-autoconf-exception",
  "GPL-2.0-with-bison-exception",
  "GPL-2.0-with-classpath-exception",
  "GPL-2.0-with-font-exception",
  "GPL-2.0-with-GCC-exception",
  "GPL-2.0-with-linux-syscall-note",
  "GPL-3.0-only",
  "GPL-3.0-or-later",
  "GPL-3.0-with-autoconf-exception",
  "GPL-3.0-with-GCC-exception",
  "LGPL-2.0-only",
  "LGPL-2.0-or-later",
  "LGPL-2.1-only",
  "LGPL-2.1-or-later",
  "LGPL-3.0-only",
  "LGPL-3.0-or-later",
  "MPL-1.1",
  "OSL-3.0",
  "SSPL-1.0",
])
const KNOWN_LICENSES = new Set([...LICENSE_PRIORITY, "MPL-2.0", ...COPYLEFT_LICENSES])
const KNOWN_EXCEPTIONS = new Set(["LLVM-exception"])

function tokenize(expression) {
  const normalized = expression.replace(/[A-Za-z0-9][A-Za-z0-9.+-]*(?:\s*\/\s*[A-Za-z0-9][A-Za-z0-9.+-]*)+/g, (group) => `(${group.split(/\s*\/\s*/).join(" OR ")})`)
  const tokens = normalized.match(/[A-Za-z0-9][A-Za-z0-9.+-]*|[()]/g) ?? []
  const remainder = normalized.replace(/[A-Za-z0-9][A-Za-z0-9.+-]*|[()]/g, "").replace(/\s/g, "")
  if (!tokens.length || remainder) throw new Error(`Unparseable SPDX expression: ${expression}`)
  return tokens.map((token) => {
    const operator = token.toUpperCase()
    return ["AND", "OR", "WITH"].includes(operator) ? operator : token
  })
}

export function parseLicenseExpression(expression) {
  if (typeof expression !== "string" || !expression.trim()) {
    throw new Error("Missing SPDX license expression")
  }
  const tokens = tokenize(expression)
  let cursor = 0
  const peek = () => tokens[cursor]
  const take = () => tokens[cursor++]

  function parsePrimary() {
    if (peek() === "(") {
      take()
      const child = parseOr()
      if (take() !== ")") throw new Error(`Unbalanced SPDX expression: ${expression}`)
      return child
    }
    const id = take()
    if (!id || ["AND", "OR", "WITH", ")"].includes(id)) {
      throw new Error(`Expected license identifier in SPDX expression: ${expression}`)
    }
    let exception = null
    if (peek() === "WITH") {
      take()
      exception = take()
      if (!exception || ["AND", "OR", "WITH", ")"].includes(exception)) {
        throw new Error(`Expected SPDX exception in expression: ${expression}`)
      }
    }
    return { type: "license", id, exception }
  }

  function parseAnd() {
    let node = parsePrimary()
    while (peek() === "AND") {
      take()
      node = { type: "and", left: node, right: parsePrimary() }
    }
    return node
  }

  function parseOr() {
    let node = parseAnd()
    while (peek() === "OR") {
      take()
      node = { type: "or", left: node, right: parseAnd() }
    }
    return node
  }

  const tree = parseOr()
  if (cursor !== tokens.length) throw new Error(`Unexpected token in SPDX expression: ${expression}`)
  return tree
}

function validateIdentifiers(node) {
  if (node.type === "license") {
    if (!KNOWN_LICENSES.has(node.id)) throw new Error(`Unknown SPDX license identifier: ${node.id}`)
    if (node.exception && !KNOWN_EXCEPTIONS.has(node.exception)) {
      throw new Error(`Unknown SPDX exception: ${node.exception}`)
    }
    if (node.exception && node.id !== "Apache-2.0") {
      throw new Error(`Unsupported SPDX exception pairing: ${node.id} WITH ${node.exception}`)
    }
    return
  }
  validateIdentifiers(node.left)
  validateIdentifiers(node.right)
}

function flattenOr(node) {
  if (node.type === "or") return [...flattenOr(node.left), ...flattenOr(node.right)]
  return [node]
}

function selectBranch(node, metadata) {
  if (node.type === "license") {
    if (node.id === "MPL-2.0") {
      if (metadata.ecosystem !== "Rust" || !MPL_ALLOWLIST.has(metadata.name)) {
        throw new Error(`MPL-2.0 is not approved for ${metadata.name}`)
      }
      if (!metadata.source?.startsWith("registry+")) {
        throw new Error(`MPL-2.0 package ${metadata.name} must come from a registry`)
      }
      if (!metadata.repository) {
        throw new Error(`MPL-2.0 package ${metadata.name} has no source repository URL`)
      }
    } else if (node.id === "OFL-1.1") {
      if (metadata.ecosystem !== "npm" || !OFL_ALLOWLIST.has(metadata.name)) {
        throw new Error(`OFL-1.1 is not approved for ${metadata.name}`)
      }
      if (!metadata.texts?.length) throw new Error(`OFL-1.1 license text is missing for ${metadata.name}`)
    } else if (COPYLEFT_LICENSES.has(node.id)) {
      throw new Error(`Copyleft license is not approved: ${node.id}`)
    }
    if (node.exception) return `${node.id} WITH ${node.exception}`
    return node.id
  }
  if (node.type === "and") {
    return `${selectBranch(node.left, metadata)} AND ${selectBranch(node.right, metadata)}`
  }
  const candidates = []
  const failures = []
  for (const branch of flattenOr(node)) {
    try {
      const selected = selectBranch(branch, metadata)
      const ids = selected.split(/\s+AND\s+/).map((part) => part.split(" WITH ")[0])
      const priority = Math.max(...ids.map((id) => LICENSE_PRIORITY.indexOf(id)).map((rank) => rank < 0 ? LICENSE_PRIORITY.length : rank))
      candidates.push({ selected, priority })
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error))
    }
  }
  if (!candidates.length) throw new Error(`No approved license option for ${metadata.name}: ${failures.join("; ")}`)
  candidates.sort((left, right) => left.priority - right.priority || left.selected.localeCompare(right.selected))
  return candidates[0].selected
}

export function selectLicense(expression, packageMetadata) {
  const tree = parseLicenseExpression(expression)
  validateIdentifiers(tree)
  return selectBranch(tree, packageMetadata)
}

export function assertMplAllowlist(packages, allowlist = MPL_ALLOWLIST) {
  const present = packages.filter((pkg) => pkg.license === "MPL-2.0")
  const presentNames = new Set(present.map((pkg) => pkg.name))
  for (const name of allowlist) {
    if (!presentNames.has(name)) throw new Error(`Stale MPL-2.0 allowlist entry: ${name}`)
  }
  for (const pkg of present) {
    if (!allowlist.has(pkg.name)) throw new Error(`MPL-2.0 package is not approved: ${pkg.name}`)
    selectLicense(pkg.license, pkg)
  }
}

export function assertOflAllowlist(packages, allowlist = OFL_ALLOWLIST) {
  const present = packages.filter((pkg) => pkg.license === "OFL-1.1")
  const presentNames = new Set(present.map((pkg) => pkg.name))
  for (const name of allowlist) {
    if (!presentNames.has(name)) throw new Error(`Stale OFL-1.1 allowlist entry: ${name}`)
  }
  for (const pkg of present) {
    if (!allowlist.has(pkg.name)) throw new Error(`OFL-1.1 package is not approved: ${pkg.name}`)
    selectLicense(pkg.license, pkg)
  }
}

const NOTICE_ONLY_FILE = /^(copyright|notice)/i

export function completeLicenseTexts(packageName, files, selectedLicense, standardTexts) {
  const texts = files.map(({ text }) => text)
  if (files.every(({ name }) => NOTICE_ONLY_FILE.test(name))) {
    const standardText = standardTexts.get(selectedLicense)
    if (!standardText) throw new Error(`${selectedLicense} license text is missing for ${packageName}`)
    texts.push(standardText)
  }
  return [...new Set(texts)]
}
