import assert from "node:assert/strict"
import { readFile, readdir, access } from "node:fs/promises"
import { spawnSync } from "node:child_process"
import test from "node:test"
import { satisfies } from "semver"

const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"))
const readme = await readFile(new URL("../README.md", import.meta.url), "utf8")
const patch = await readFile(new URL("../cordis.patch.yml", import.meta.url), "utf8")
const expectedPackageDocumentation = ["AGENTS.md", "CONTRIBUTING.md", "LICENSE", "README.md", "SECURITY.md", "assets/benchmark/judge-prompt.md", "docs/evaluation.md", "docs/evidence.md", "docs/host-compatibility.md", "docs/reliability.md"]
const expectedRepositoryDocumentation = expectedPackageDocumentation

async function findDocumentation(directory, prefix = "") {
  const found = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (["node_modules", ".git", "output"].includes(entry.name)) continue
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      found.push(...await findDocumentation(new URL(`${entry.name}/`, directory), relative))
    } else if (entry.name.endsWith(".md") || entry.name === "LICENSE") {
      found.push(relative)
    }
  }
  return found
}

test("repository keeps standard documentation and the published reliability guide", async () => {
  const documentation = await findDocumentation(new URL("../", import.meta.url))
  assert.deepEqual(documentation.sort(), expectedRepositoryDocumentation)
})

test("package is a self-contained DSH web bundle", () => {
  assert.equal(packageJson.dsh.bundle.patch, "./cordis.patch.yml")
  assert.deepEqual(packageJson.dsh.marketplace, {
    profiles: ["web"],
    requiresBuildApproval: false,
    requiresRestart: true,
    manualSteps: false,
  })
  assert.equal(packageJson.scripts.prepack, "npm run build")
  assert.match(patch, new RegExp(`name: ['\"]?${packageJson.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}['\"]?`))
})

test("package dependencies never point at a local Harness checkout", () => {
  for (const field of ["dependencies", "peerDependencies", "devDependencies"]) {
    for (const [name, specifier] of Object.entries(packageJson[field] ?? {})) {
      assert.doesNotMatch(specifier, /^(?:file:|link:|workspace:)/, `${field}.${name}`)
    }
  }
})

test("GitHub installs ship every exported entry without a prepare hook", async () => {
  assert.equal(packageJson.scripts.prepare, undefined)
  const tracked = spawnSync("git", ["ls-files", "lib"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  })
  assert.equal(tracked.status, 0, tracked.stderr)
  for (const entry of [packageJson.main, packageJson.types,
    packageJson.exports["./diagnostics"].default,
    packageJson.exports["./diagnostics"].types]) {
    const relative = entry.replace(/^\.\//, "")
    assert.ok(tracked.stdout.split(/\r?\n/).includes(relative), `${relative} must be tracked`)
    await access(new URL(`../${relative}`, import.meta.url))
  }
})

test("DSH peers support verified desktop versions and reject untested releases", async () => {
  const lock = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url), "utf8"))
  assert.equal(lock.version, packageJson.version)
  assert.equal(lock.packages[""].version, packageJson.version)
  assert.deepEqual(lock.packages[""].peerDependencies, packageJson.peerDependencies)
  const dshPeers = [
    "@deepseek-ai/dsh-attachment",
    "@deepseek-ai/dsh-session",
    "@deepseek-ai/dsh-system-prompt",
    "@deepseek-ai/dsh-tools",
    "@deepseek-ai/dsh-user-approval",
    "@deepseek-ai/dsh-agent",
    "@deepseek-ai/dsh-llm",
    "@deepseek-ai/dsh-compaction",
    "@deepseek-ai/dsh-token-meter",
  ]
  const supported = ["0.1.2-alpha.2", "0.2.1-rc.2", "0.2.2-rc.1", "0.2.2-rc.5", "0.3.0-rc.4", "0.3.0-rc.5", "0.4.0-rc.2"]
  const unverified = ["0.1.1-rc.2", "0.2.2-rc.2", "0.2.2-rc.6", "0.3.0-rc.3", "0.3.0-rc.6", "0.3.0", "0.4.0-rc.1", "0.4.0-rc.3", "0.4.0"]
  assert.deepEqual(Object.keys(packageJson.peerDependencies).filter(name => name.startsWith("@deepseek-ai/dsh-")).sort(), dshPeers.sort())
  for (const name of dshPeers) {
    const range = packageJson.peerDependencies[name]
    for (const version of supported) assert.ok(satisfies(version, range), `${name} must support ${version}`)
    for (const version of unverified) assert.ok(!satisfies(version, range, { includePrerelease: true }), `${name} must not advertise ${version}`)
  }
})

test("installation docs use the published DSH launcher instead of a Harness checkout", () => {
  assert.match(readme, /npx @deepseek-ai\/dsh@0\.1\.2-alpha\.2 plugin --profile web add/)
  assert.match(readme, /npx @deepseek-ai\/dsh@0\.1\.2-alpha\.2 web/)
  assert.match(readme, /尚未发布到 npm/)
  assert.match(readme, /npm install --global pnpm/)
  assert.doesNotMatch(readme, /(?:Set-Location|cd)\s+[^\r\n]*deepseek-harness/i)
  assert.doesNotMatch(readme, /(?:file|link|workspace):[^\r\n]*deepseek-harness/i)
})

test("npm package never contains the local Harness checkout", () => {
  const command = process.platform === "win32" ? process.env.ComSpec ?? "cmd.exe" : "npm"
  const args = process.platform === "win32"
    ? ["/d", "/s", "/c", "npm pack --dry-run --json --ignore-scripts"]
    : ["pack", "--dry-run", "--json", "--ignore-scripts"]
  const packed = spawnSync(command, args, {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  })
  assert.ifError(packed.error)
  assert.equal(packed.status, 0, packed.stderr)
  const [{ files }] = JSON.parse(packed.stdout)
  const paths = files.map(file => file.path)
  assert.ok(paths.includes("lib/index.js"))
  assert.ok(paths.includes("cordis.patch.yml"))
  assert.ok(paths.includes("package.json"))
  const documentation = paths
    .filter(path => path.endsWith(".md") || path === "LICENSE")
    .sort()
  assert.deepEqual(documentation, expectedPackageDocumentation)
  assert.equal(paths.some(path => path.startsWith("deepseek-harness/")), false)
  assert.equal(paths.some(path => path.startsWith("node_modules/")), false)
})
