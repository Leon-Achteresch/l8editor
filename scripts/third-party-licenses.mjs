import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { dirname, join, relative, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import {
  assertMplAllowlist,
  assertOflAllowlist,
  MPL_ALLOWLIST,
  OFL_ALLOWLIST,
  selectLicense,
} from "./lib/third-party-license-policy.mjs"

const root = fileURLToPath(new URL("..", import.meta.url))
const tauriDir = join(root, "src-tauri")
const output = join(root, "src", "generated", "third-party-licenses.txt")
const BUNDLED_BUILD_PACKAGES = ["tailwindcss", "vite"]
const readLicense = (...path) => readFileSync(join(root, ...path), "utf8").replace(/\r\n?/g, "\n").trim()
const STANDARD_LICENSE_TEXTS = new Map([
  ["Apache-2.0", readLicense("LICENSE")],
  ["BSD-3-Clause", readLicense("docs", "third-party", "licenses", "BSD-3-Clause.txt")],
  ["MIT", readLicense("docs", "third-party", "licenses", "MIT.txt")],
  ["MPL-2.0", readLicense("docs", "third-party", "licenses", "MPL-2.0.txt")],
])
const licenseFile = /^(licen[cs]e|copying|copyright|notice|unlicense)([-._].*)?$/i
const noticeOnly = /^(copyright|notice)/i

function licenseTexts(dir) {
  let names
  try {
    names = readdirSync(dir)
  } catch {
    return []
  }
  const isFile = (path) => {
    try {
      return statSync(path).isFile()
    } catch {
      return false
    }
  }
  return names
    .filter((name) => licenseFile.test(name) && isFile(join(dir, name)))
    .sort()
    .map((name) => ({ name, text: readFileSync(join(dir, name), "utf8").replace(/\r\n?/g, "\n").trim() }))
    .filter(({ text }) => text)
}

function rustPackages() {
  execFileSync("cargo", ["fetch", "--locked"], { cwd: tauriDir, stdio: "inherit" })
  const metadata = JSON.parse(
    execFileSync("cargo", ["metadata", "--locked", "--format-version", "1"], {
      cwd: tauriDir,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    }),
  )
  const packages = new Map(metadata.packages.map((pkg) => [pkg.id, pkg]))
  const nodes = new Map(metadata.resolve.nodes.map((node) => [node.id, node]))
  const seen = new Set()
  const stack = [...metadata.workspace_members]
  while (stack.length > 0) {
    const id = stack.pop()
    if (seen.has(id)) continue
    seen.add(id)
    for (const dep of nodes.get(id)?.deps ?? []) {
      if (dep.dep_kinds.some((kind) => kind.kind === null)) stack.push(dep.pkg)
    }
  }
  return [...seen]
    .filter((id) => !metadata.workspace_members.includes(id))
    .map((id) => packages.get(id))
    .map((pkg) => {
      const dir = dirname(pkg.manifest_path)
      const texts = licenseTexts(dir)
      if (pkg.license_file) {
        const file = join(dir, pkg.license_file)
        if (existsSync(file)) texts.push({ name: "LICENSE", text: readFileSync(file, "utf8").replace(/\r\n?/g, "\n").trim() })
      }
      return {
        name: pkg.name,
        version: pkg.version,
        authors: pkg.authors ?? [],
        ecosystem: "Rust",
        license: pkg.license ?? "",
        source: pkg.source,
        repository: pkg.repository,
        texts,
      }
    })
}

function resolvePackage(name, from) {
  let dir = from
  while (true) {
    const candidate = join(dir, "node_modules", name, "package.json")
    if (existsSync(candidate)) return realpathSync(dirname(candidate))
    const parent = dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

function npmPackages() {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
  const result = new Map()
  const stack = [
    ...Object.keys(manifest.dependencies ?? {}).map((name) => ({ name, from: root, required: true, walk: true })),
    ...BUNDLED_BUILD_PACKAGES.map((name) => ({ name, from: root, required: true, walk: false })),
  ]
  while (stack.length > 0) {
    const { name, from, required, walk } = stack.pop()
    const dir = resolvePackage(name, from)
    if (!dir) {
      if (required) throw new Error(`npm package ${name} is not installed; run bun install`)
      continue
    }
    if (result.has(dir)) continue
    if (!dir.split(sep).includes("node_modules") && relative(root, dir) && !relative(root, dir).startsWith("..")) {
      continue
    }
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
    const repository = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url
    const authors = Array.isArray(pkg.author)
      ? pkg.author.map((author) => typeof author === "string" ? author : author.name).filter(Boolean)
      : [typeof pkg.author === "string" ? pkg.author : pkg.author?.name].filter(Boolean)
    result.set(dir, {
      name: pkg.name,
      version: pkg.version,
      authors,
      ecosystem: "npm",
      license: typeof pkg.license === "string" ? pkg.license : pkg.license?.type ?? "",
      source: `npm:${pkg.name}@${pkg.version}`,
      repository: repository?.replace(/^git\+/, "").replace(/\.git$/, "") ?? null,
      texts: licenseTexts(dir),
    })
    if (!walk) continue
    const optional = new Set([...Object.keys(pkg.optionalDependencies ?? {}), ...Object.keys(pkg.peerDependencies ?? {})])
    for (const dependency of Object.keys({
      ...pkg.dependencies,
      ...pkg.optionalDependencies,
      ...pkg.peerDependencies,
    })) {
      stack.push({ name: dependency, from: dir, required: !optional.has(dependency), walk: true })
    }
  }
  return [...result.values()]
}

function packageSource(pkg) {
  if (pkg.repository) {
    let repository = pkg.repository.trim()
    if (repository.startsWith("git@github.com:")) {
      repository = `https://github.com/${repository.slice("git@github.com:".length)}`
    } else if (repository.startsWith("github:")) {
      repository = `https://github.com/${repository.slice("github:".length)}`
    } else if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
      repository = `https://github.com/${repository}`
    }
    return repository
      .replace(/^git\+/, "")
      .replace(/^git:\/\//, "https://")
      .replace(/^http:\/\/github\.com\//, "https://github.com/")
      .replace(/\.git$/, "")
  }
  if (pkg.ecosystem === "Rust") return `https://crates.io/crates/${pkg.name}/${pkg.version}`
  return `https://www.npmjs.com/package/${pkg.name}/v/${pkg.version}`
}

function preparePackages(packages) {
  assertMplAllowlist(packages.filter((pkg) => pkg.ecosystem === "Rust"), MPL_ALLOWLIST)
  assertOflAllowlist(packages.filter((pkg) => pkg.ecosystem === "npm"), OFL_ALLOWLIST)
  return packages.map((pkg) => {
    let selectedLicense
    try {
      selectedLicense = selectLicense(pkg.license, pkg)
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      throw new Error(`${pkg.ecosystem} package ${pkg.name}@${pkg.version}: ${detail}`)
    }
    const standardText = STANDARD_LICENSE_TEXTS.get(selectedLicense)
    const complete = pkg.texts.some(({ name }) => !noticeOnly.test(name))
    const texts = [...new Set([...pkg.texts.map(({ text }) => text), ...(complete || !standardText ? [] : [standardText])])]
    if (texts.length === 0) throw new Error(`${selectedLicense} license text is missing for ${pkg.name}`)
    return { ...pkg, selectedLicense, texts }
  })
}

function render(packages) {
  const groups = new Map()
  for (const pkg of packages) {
    const key = `${pkg.selectedLicense}\u0000${pkg.texts.join("\n\n-----\n\n")}`
    const group = groups.get(key) ?? { license: pkg.selectedLicense, text: pkg.texts, members: [] }
    group.members.push(pkg)
    groups.set(key, group)
  }
  const sorted = [...groups.values()].sort((left, right) => {
    const licenseOrder = left.license.localeCompare(right.license)
    if (licenseOrder) return licenseOrder
    const countOrder = left.members.length - right.members.length
    return countOrder || left.text.join("\n").localeCompare(right.text.join("\n"))
  })
  const sections = sorted.map((group) => {
    const members = group.members
      .sort((left, right) => left.name.localeCompare(right.name) || left.version.localeCompare(right.version))
      .map((pkg) => {
        const authors = `\nAuthors: ${pkg.authors?.length ? pkg.authors.join(", ") : `The ${pkg.name} contributors`}`
        const exact = pkg.ecosystem === "Rust" && pkg.source?.startsWith("registry+") ? `https://crates.io/crates/${pkg.name}/${pkg.version}` : null
        const repository = exact && pkg.repository ? `\nRepository: ${packageSource(pkg)}` : ""
        return `${pkg.name} ${pkg.version} (${pkg.ecosystem})${authors}\nSource: ${exact ?? packageSource(pkg)}${repository}`
      })
    const text = group.text.join("\n\n-----\n\n")
    const heading = group.license === "OFL-1.1" ? "Fonts (OFL-1.1)" : `Selected license: ${group.license}`
    const fontNote = group.license === "OFL-1.1" ? ["Font files are distributed from the named npm package unchanged.", ""] : []
    return [`${"=".repeat(80)}`, heading, "", ...fontNote, ...members, "", text].join("\n")
  })
  const engineNotice = readFileSync(join(root, "src-tauri", "engine", "NOTICE"), "utf8").replace(/\r\n?/g, "\n").trim()
  const engineAttribution = readFileSync(join(root, "docs", "third-party", "engine-attribution.md"), "utf8").replace(/\r\n?/g, "\n").trim()
  const header = [
    "l8editor – Third-party software notices",
    "",
    "l8editor is licensed under Apache-2.0. This report lists the resolved runtime Rust and npm",
    `dependencies (${packages.length} packages), the selected license for each package, and available license texts.`,
    "For SPDX expressions joined by OR, the selected permissive option is shown.",
    "OFL-1.1 is included only for the allowlisted Inter font package, with its complete license text.",
    "",
    "Bundled engine assets and fonts are covered by the EffectCraft notices below.",
  ].join("\n")
  return `${header}\n\n${sections.join("\n\n")}\n\n${"=".repeat(80)}\nEffectCraft engine NOTICE\n\n${engineNotice}\n\n${"=".repeat(80)}\nEffectCraft asset attribution\n\n${engineAttribution}\n`
}

export function generateThirdPartyLicenses() {
  const packages = preparePackages([...rustPackages(), ...npmPackages()])
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, render(packages))
  return { output, packageCount: packages.length }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = generateThirdPartyLicenses()
  console.log(`Wrote ${result.packageCount} third-party packages to ${relative(root, result.output)}`)
}
