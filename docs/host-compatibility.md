# Browser context compatibility

Browser-generated messages use producer-owned source kinds: `dsh-browser:recovery`,
`dsh-browser:evidence-record`, `dsh-browser:fact-record`, `dsh-browser:task-memory`,
and `dsh-browser:state-change`. DSH format v4 rejects the old generic `plugin` kind.
Readers still accept legacy v3 browser sources so historical facts and evidence
remain usable. Existing message provenance and surface replacement semantics stay intact.

The pre-step listener logs context preparation failures and allows the Agent Loop
to continue. It does not roll back context edits already completed before a failure.
Cancellation, downstream pre-step failures, and the repeated-access-failure stop
condition still propagate.

## Regression checks

`npm test` covers the six context write paths, archive replay, legacy reads, and
context failure/cancellation behavior. `npm run test:host` uses real Chromium and
the repository's pinned DSH Agent Loop with deterministic model decisions.
It includes a local HTTP server that is stopped before `browser_refresh`, checks
the resulting error-page URL notice, and verifies that another step starts.

To test an installed DSH desktop host, build first and run with its Electron
executable in Node mode (Node 22.15+ is needed for `registerHooks`). Example on Windows:

```powershell
npm run build
$env:ELECTRON_RUN_AS_NODE = '1'
$env:DSH_TEST_HOST_ROOT = 'D:\DeepSeek Harness\resources\app.asar\dsh'
$env:DSH_TEST_V4_CODEC = '@deepseek-ai/dsh-session-format-v3-to-v4'
& 'D:\DeepSeek Harness\DeepSeek Harness.exe' --require ./scripts/host-module-loader.cjs --test test/browser-message-source.test.mjs | Out-Host
& 'D:\DeepSeek Harness\DeepSeek Harness.exe' --require ./scripts/host-module-loader.cjs scripts/smoke-host.mjs | Out-Host
Remove-Item Env:ELECTRON_RUN_AS_NODE, Env:DSH_TEST_HOST_ROOT, Env:DSH_TEST_V4_CODEC
```

Adjust the installation path to your host. The loader resolves all `@deepseek-ai/*`
imports from that installation, including imports made by the plugin. When
`DSH_TEST_V4_CODEC` is set, the source regression checks real v4 encoding and
rejection of legacy source shapes; the host smoke encodes every generated event.
These checks use isolated in-memory Sessions and local fixture pages. They do not
modify desktop conversations, call a paid model, or exercise desktop UI interactions.

After rebuilding a locally linked plugin, restart the host when no task is running
to load the new code in the desktop process.

## DSH 0.4.0-rc.2 desktop (2026-12-31)

Plugin `0.1.5` adds `0.4.0-rc.2` to all nine DSH peer ranges. The desktop
rejects `0.1.4` before loading the bundle. Update the GitHub pin and restart
DSH after active tasks finish. The new manifest passes the desktop check
without a version exemption.

DSH 0.4 creates agents through `ctx.agents.create({ sessionId, agentOptions })`.
The standalone host smoke uses the agent from the returned handle and keeps
`ctx.agentLoop.create` for earlier hosts. The plugin itself registers tools
on the host's existing agents.

Both message-source tests passed. The Chromium smoke exercised 18 deterministic
model requests, 15 browser operations and two images. It verified exact replay,
Session isolation, recovery after a failed refresh and v4 event encoding.

## DSH 0.3.0-rc.5 desktop (2026-12-26)

On `0.3.0-rc.5`, DSH rejected all nine DSH peer ranges in plugin `0.1.3`
before loading any browser code. Plugin `0.1.4` adds this exact prerelease to
each range. Update the pinned GitHub installation before restarting DSH.
No version exemption is needed.

With `DSH_TEST_HOST_ROOT` set, the smoke script now checks the selected
plugin's manifest with the desktop's `evaluatePluginCompatibility` before
importing the plugin. Both message-source tests and the Chromium Agent Loop
smoke passed on `0.3.0-rc.5`. The smoke covered 18 deterministic model
requests, 15 browser operations, two images, exact replay, session isolation,
recovery after a failed refresh, and v4 event encoding.

## DSH 0.3.0-rc.4 desktop (2026-12-20)

Plugin `0.1.3` adds `0.3.0-rc.4` to all nine DSH peer ranges. If the desktop
profile pins an older GitHub commit, update the plugin and restart DSH after
active tasks finish. A linked `web` profile and the desktop installation can
point to different versions.

The standalone checks now load the host's session data provider and session
store separately and select the native tool registry on DSH 0.3. They use
in-memory sessions and leave the running desktop's services unchanged.
Both message-source tests and the Chromium Agent Loop smoke passed on
`0.3.0-rc.4`. The smoke covered 18 deterministic model requests, 15 browser
operations, two images, exact replay, session isolation, recovery after a
failed refresh, and v4 event encoding.

## DSH 0.2.2-rc.5 desktop (2026-11-22)

Plugin version `0.1.2` adds `0.2.2-rc.5` to every DSH peer range.
For a GitHub installation pinned to an older commit, update the plugin first,
then restart DSH to load it.

Both message-source tests passed against the installed desktop packages. The
Chromium Agent Loop smoke completed 18 deterministic model requests and 15
browser operations. It verified two images, exact Session replay, isolation
between Sessions, continuation after a failed refresh, and v4 event encoding.

## DSH 0.2.2-rc.1 desktop (2026-11-05)

The manifest explicitly accepts `0.2.2-rc.1` for every DSH peer, alongside
`0.2.1-rc.2` and `0.1.2-alpha.2`. Other prereleases remain unadvertised.
The marketplace checks this manifest before activating the plugin; an installation
pinned to an older GitHub commit must be updated before restarting the host.

This host separates the native tool executor from the tool registry. Its desktop
composition already supplies that executor. The standalone smoke harness loads
`@deepseek-ai/dsh-tool-executor-native` when `tools.setExecutor` is available;
it does not change the executor selected by a running desktop.

The installed desktop packages passed the source regressions and real Chromium
Agent Loop smoke: 18 model requests, 15 browser operations, two images, exact
Session replay, Session isolation, failed-refresh continuation, and v4 encoding
of all generated events. Model decisions are deterministic; this is not a paid
provider or external-website reliability claim.

To exercise an installed plugin rather than the checkout, set `DSH_TEST_PLUGIN_ROOT`
to its package directory before running `scripts/smoke-host.mjs` with the loader
above. Leave it unset to test the checkout. Package metadata regression tests also
reject the original incompatible range and unverified future prereleases.
