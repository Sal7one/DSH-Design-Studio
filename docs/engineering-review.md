# Design Studio engineering review

The review started from plugin commit `ae30a86` and targets DeepSeek Harness
[`dsh-v0.4.0-alpha.3`](https://github.com/deepseek-ai/deepseek-harness/tree/dsh-v0.4.0-alpha.3).
The package keeps the existing 0.3 range and admits the specific 0.4 alpha
tested here. A newer prerelease needs its own compatibility check.

## What changed

| Area | Failure or cost | Verification |
| --- | --- | --- |
| Workspace | Concurrent create, stamp and delete operations could overwrite the shared registry. A tool and a web request could both create the same design. | `tests/workspace.test.mjs` mixes both entry points across 24 designs, races two creators, and orders a freeze before an edit. |
| Catalog and preview | Every polling tab traversed every file. Loading a preview also read the registry once per concurrent asset request. | The workspace fixture has 1,005 files in a second design. Summary polling enters zero design directories. `tests/core.test.mjs` shares 64 concurrent reads and checks that an intervening write starts a new batch. |
| Storage | A damaged snapshot could trigger deletion before restore detected missing data. Repeated asset scans and restores processed unchanged files. | `tests/host.test.mjs` corrupts a tree and a blob, removes a blob, checks that live files survive, and counts file reads and writes. In the 200-asset fixture the next scan reads zero unchanged assets and one changed asset. Undoing one CSS edit rewrites one design file. |
| Client | Unmounted pages and older responses could replace current state. Compose referenced undefined variables. | `tests/view-state.test.mjs` and `tests/client.test.mjs` cover conversation changes, deferred responses, prompt rejection, hidden polling and Compose rendering. |
| Device integrations | Another design could change the active Appium session. A QaLens connection could change mid-operation. Concurrent source searches repeated the same traversal. | The Appium, QaLens, hot reload and adapter suites exercise ownership, reconnects, cancellation, split stream frames, scan limits and shared scans with local fixtures. |

The packaged plugin passed the live web-profile smoke test on DSH
`0.3.0-rc.5` and `0.4.0-alpha.3` with Node `24.24.0`. The client was also
mounted under React Strict Mode with simulated session and Compose services.

While a design agent is running, other designs can be edited independently.
An attempted freeze or deletion of that same design must wait for the agent
to finish. Shutdown aborts pending activations and releases late arrivals.

## Reproduce the checks

Run `npm run check` and `npm test` with Node 22 or 24. The check script
verifies the committed bundle and walks the core, host and client modules.
Run `npm run build:client` after editing the client sources.

The optional integration test uses an installed DSH CLI. Use Node 24.22.3 or
later in the 24.x line for this alpha. From the repository root, one way to
run it with a separate harness installation is

```sh
runtime=$(mktemp -d)
npm install --prefix "$runtime" --ignore-scripts --no-audit --no-fund @deepseek-ai/dsh@0.4.0-alpha.3
npm run smoke:dsh -- "$runtime/node_modules/@deepseek-ai/dsh/lib/bin.js"
```

The test initializes a temporary web profile, links this package, and boots a
loopback server on an ephemeral port. It authenticates locally, checks client
registration and preview HTML, creates a design, restores both versions of its
pages, freezes and thaws it, checks ZIP creation, and deletes the fixture. It
removes the temporary profile and workspace on exit. The separate CLI
installation remains in the directory printed by `echo "$runtime"`.

The test needs no account or model calls. It does not exercise a real model,
the Electron shell, a physical Android device, Gradle or native window capture.

## Boundaries for a future standalone app

- `lib/core/scaffold.js` produces the initial file map. `design-files.js`
  enumerates opaque directory handles and returns sorted summaries. Neither
  needs Cordis, an agent, a browser or a DSH filesystem. The core tests run
  both with an in-memory directory adapter.
- `lib/core/catalog.js` takes JSON read and write functions. The queue in
  `lib/core/queue.js` orders operations by key and releases idle keys. Profile
  documents use file keys and design edits use slug keys. The command adapter
  in `lib/host/design-commands.js` applies one policy to both entry points.
- `lib/index.js` still owns DSH services, project resolution, the HTTP route
  and tool registration. The current web client uses `lib/client/src/api.js`
  for JSON calls and `runtime.js` for conversation access. A standalone host
  will need to provide project selection, local storage, preview isolation and
  an optional chat adapter. The package still launches as a DSH plugin.

## Remaining limits

The queues serialize work inside one plugin instance. Separate processes
editing the same profile need a shared writer or transactional storage.
Registry updates still rewrite the corresponding JSON document. The summary
endpoint scales with the number of designs, and full reconciliation still
walks the file trees every minute while visible.

Restore verifies the tree and required blobs before writing. A later I/O
failure can leave part of a multi-file restore applied. Keep the history
directory and retry from the saved pre-restore state. The native DSH
filesystem can guard individual writes by version. The legacy subprocess
fallback has fewer guarantees for concurrent external editors.
