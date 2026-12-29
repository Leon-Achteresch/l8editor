import { describe, expect, it } from "vitest"

import { assertMplAllowlist, assertOflAllowlist, completeLicenseTexts, selectLicense } from "./third-party-license-policy.mjs"

describe("third-party SPDX policy", () => {
  it("elects an approved permissive option before copyleft options", () => {
    expect(
      selectLicense("MIT OR Apache-2.0 OR LGPL-2.1-or-later", {
        ecosystem: "Rust",
        name: "r-efi",
      }),
    ).toBe("Apache-2.0")
    expect(
      selectLicense("MIT OR Apache-2.0", { ecosystem: "npm", name: "example" }),
    ).toBe("Apache-2.0")
    expect(selectLicense("MIT OR Apache-2.0 OR BSD-1-Clause", { ecosystem: "Rust", name: "fiat-crypto" })).toBe("Apache-2.0")
    expect(selectLicense("BlueOak-1.0.0", { ecosystem: "npm", name: "isexe" })).toBe("BlueOak-1.0.0")
    expect(selectLicense("CC-BY-4.0", { ecosystem: "npm", name: "caniuse-lite" })).toBe("CC-BY-4.0")
    expect(
      selectLicense("MIT OR GPL-3.0-only", { ecosystem: "Rust", name: "example" }),
    ).toBe("MIT")
    expect(() => selectLicense("GPL-3.0-only", { ecosystem: "Rust", name: "example" })).toThrow(/Copyleft/)
  })

  it("requires every AND term to be approved", () => {
    expect(
      selectLicense("Apache-2.0 AND MIT", { ecosystem: "Rust", name: "example" }),
    ).toBe("Apache-2.0 AND MIT")
    expect(() =>
      selectLicense("MIT AND LGPL-2.1-or-later", { ecosystem: "Rust", name: "example" }),
    ).toThrow(/Copyleft/)
  })

  it("binds legacy slash alternatives tighter than AND", () => {
    expect(selectLicense("MIT/Apache-2.0", { ecosystem: "Rust", name: "example" })).toBe("Apache-2.0")
    expect(() => selectLicense("MIT/Apache-2.0 AND GPL-3.0-only", { ecosystem: "Rust", name: "example" })).toThrow(/Copyleft/)
  })

  it("names why every option failed", () => {
    expect(() => selectLicense("GPL-3.0-only OR AGPL-3.0-only", { ecosystem: "Rust", name: "example" })).toThrow(/example: .*GPL-3\.0-only/)
  })

  it("rejects unknown identifiers and exceptions even inside an OR expression", () => {
    expect(() => selectLicense("MIT OR LicenseRef-Vendor", { name: "example" })).toThrow(/Unknown SPDX license/)
    expect(() => selectLicense("Apache-2.0 WITH Other-exception", { name: "example" })).toThrow(/Unknown SPDX exception/)
  })

  it("allows MPL only for the named unmodified registry crates", () => {
    const packageMetadata = {
      ecosystem: "Rust",
      name: "symphonia-core",
      source: "registry+https://github.com/rust-lang/crates.io-index",
      repository: "https://github.com/pdeljanov/Symphonia",
      license: "MPL-2.0",
    }
    expect(selectLicense(packageMetadata.license, packageMetadata)).toBe("MPL-2.0")
    expect(() => selectLicense("MPL-2.0", { ...packageMetadata, name: "unlisted-crate" })).toThrow(/not approved/)
    expect(() => selectLicense("MPL-2.0", { ...packageMetadata, source: "git+https://example.test/repo" })).toThrow(/registry/)
    expect(() => selectLicense("MPL-2.0", { ...packageMetadata, repository: null })).toThrow(/repository URL/)
  })

  it("rejects both unlisted MPL packages and stale allowlist entries", () => {
    const symphonia = {
      ecosystem: "Rust",
      name: "symphonia-core",
      source: "registry+https://github.com/rust-lang/crates.io-index",
      repository: "https://github.com/pdeljanov/Symphonia",
      license: "MPL-2.0",
    }
    expect(() => assertMplAllowlist([symphonia], new Set())).toThrow(/not approved/)
    expect(() => assertMplAllowlist([symphonia], new Set(["symphonia-core", "stale-entry"]))).toThrow(/Stale/)
  })

  it("allows OFL only for the named npm font package with its license text", () => {
    const font = {
      ecosystem: "npm",
      name: "@fontsource-variable/inter",
      license: "OFL-1.1",
      texts: ["Copyright and OFL text"],
    }
    expect(selectLicense(font.license, font)).toBe("OFL-1.1")
    expect(() => selectLicense("OFL-1.1", { ...font, name: "another-font" })).toThrow(/not approved/)
    expect(() => selectLicense(font.license, { ...font, texts: [] })).toThrow(/text is missing/)
    expect(() => assertOflAllowlist([{ ...font, name: "another-font" }], new Set(["another-font"]))).toThrow(/not approved/)
    expect(() => assertOflAllowlist([font], new Set(["@fontsource-variable/inter", "stale-font"]))).toThrow(/Stale/)
  })

  it("adds the standard text when a package ships no license file of its own", () => {
    const standard = new Map([["Apache-2.0", "Apache text"]])
    const license = { name: "LICENSE-APACHE", text: "Own text" }
    const notice = { name: "COPYRIGHT.txt", text: "Copyright Example" }
    expect(completeLicenseTexts("example", [license, notice], "Apache-2.0", standard)).toEqual(["Own text", "Copyright Example"])
    expect(completeLicenseTexts("example", [notice], "Apache-2.0", standard)).toEqual(["Copyright Example", "Apache text"])
    expect(completeLicenseTexts("example", [], "Apache-2.0", standard)).toEqual(["Apache text"])
    expect(() => completeLicenseTexts("example", [notice], "ISC", standard)).toThrow(/ISC license text is missing for example/)
  })
})
