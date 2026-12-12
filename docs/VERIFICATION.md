# Release-candidate verification

## Acceptance evidence

| Gate | Reproduction | Result on the build machine |
| --- | --- | --- |
| Offline install and startup | Extract the source archive in a fresh directory. Run npm ci --offline with an empty npm cache and start the local app. | Both packages are available in vendor. Local and static browser flows exercise real servers. |
| Project lint | npm run lint | Syntax across implementation and test modules; project rules check for debugger, direct eval and raw HTML assignment. |
| TypeScript contracts | npm run typecheck | TypeScript 6.0.3 checks the model, report codec and semantic comparison. This is a scoped check; the entire browser and server codebase has not been converted to strict TypeScript. |
| Core and local API | npm test | 20 passing tests. Expected fixture routes and calls are specified independently of the generated reports. |
| Generated assets | npm run build | Four complete ZIPs, four validated reports and the static site. |
| Browser acceptance | npm run test:e2e | Chromium drives sample and ZIP providers, evidence selection, playback, story/annotation persistence, comparison and JSON round-trip. It also opens the static site under a subpath. |
| Data origin | Browser and codec tests | External reports receive an imported-unverified origin; markup remains literal; observed claims, invalid references and altered excerpts fail validation. |
| Worker lifecycle | API tests | Concurrent import rejected, cancel and forced timeout terminate the job, retries succeed or report failure, and bad source files preserve partial results. |
| Snapshot stability | Core tests | Comment, Unicode and CRLF/LF fixtures retain logical matches. A genuine body change is visible even with an unchanged call graph. |
| Public hosting and user research | Release checklist | Hosted CI, external deployment and five-person usability study are pending. |

## Independent projects

| Fixture | Parsed code files | Entities | Relations | Anchor assertions |
| --- | ---: | ---: | ---: | --- |
| Temperature monitor | 8 | 33 | 63 | GET/POST /api/readings, JSX binding, named handlers, static validation/storage calls, two inferred request candidates |
| Todo API | 2 | 12 | 19 | GET/POST /tasks, listTasks → findTasks and createTask → addTask |

The after fixture changes the threshold from 70 to 75 and adds a lower bound of −273.15 °C. The comparison reports two changed files, two modified functions and zero changed relations. The comment-only variant changes one file and zero logical entities or relations. A separate small test verifies added/removed symbols and changed callsite multiplicity.

The first independent fixture check found two analysis issues during development. Calls inside a local variable initializer needed to belong to their containing function. Nested helpers inside an exported component also needed to be excluded from module exports. Both cases now have independent regression assertions.

## Performance measurement

The measured path imports the in-memory ZIP, checks its actual expanded data, constructs compiler programs, extracts the graph, serializes the report and validates that report. Each generated module contains an exported function with 96 arithmetic statements. All but the first import and call the preceding module. Each sample has 100 lines per file.

Windows NT 10.0.26340 x64, AMD Ryzen 5 6600HS Creator Edition, 13.7 GiB reported RAM, Node.js 26.13.1. Five iterations in one process, no result cache. The compiler module loads before timing. ZIP generation, server I/O, worker startup and browser drawing are outside the timer.

| Fixture | Elapsed times, ms | Median | P95, nearest rank |
| --- | --- | ---: | ---: |
| 30 files / 3,000 lines | 121, 61, 46, 36, 45 | 46 ms | 121 ms |
| 300 files / 30,000 lines | 380, 299, 265, 303, 386 | 303 ms | 386 ms |

These timings describe the generated fixtures on this machine. With five samples, nearest-rank p95 is the slowest sample. Reproduce with `npm run benchmark`.

## Known limits and release decisions

- Dependency registry access was unavailable during implementation. npm lockfile integrity pins two offline tarballs. TypeScript is a reduced repack of the licensed compiler and its lib declarations. Playwright Core retains its distribution files and notices. Match installed versions with `npm ls --depth=0` and verify the recorded lockfile integrity using a clean offline install.
- Node HTTP, the TS Compiler API, native ES modules and SVG implement the application. The originally proposed pnpm/React/Vite/React Flow/ELK/ts-morph toolchain was not installed.
- No trace ingestion, GitHub URL import or AI explanation is offered in this release. The demo has four illustrative walkthroughs backed by actual fixture evidence.
- The app stores complete accepted text per analysis. Local snapshots can duplicate unchanged content. Report-only views can display excerpts, while full source comparison requires local or reviewed sources.
- The code view displays a bounded context and uses lightweight token highlighting. Dynamic expressions and complex framework patterns produce partial coverage. Refer to the support matrix for exact limits.
- Sample and imported-report edits are session-local until exported. Project edits persist in the local store. Opening a report alone does not verify its claims.
- ZIP import previews source, metadata and exclusion counts from the archive directory. The local worker checks actual bytes and reports parse results after submission. An optional full Git commit reference can be added under Overview with author-supplied provenance.
- The release has automated checks and a local browser inspection. A dependency security audit, public name selection, hosted CI and user study remain open.

![Before and after source comparison in the running interface](images/changes.png)
