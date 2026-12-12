# Architecture and data contracts

## Modules and data flow

| Stage | Owner | Output |
| --- | --- | --- |
| Upload and job control | server/main.mjs | Project-scoped job, progress, cancellation and timeout |
| Archive import | core/archive.mjs | Validated in-memory normalized entries and file exclusions |
| Scope and resolver | core/virtual.mjs | Compiler programs with snapshot-only host reads |
| Fact extraction and framework rules | core/analyzer.mjs | Entities, relations, unresolved records, diagnostics and evidence |
| Persistence | server/storage.mjs | Per-project immutable snapshot data and revisioned authored data |
| Report boundary | core/portable.mjs | Closed versioned schema, reference and quota validation, optional excerpts and Markdown |
| Comparison | core/compare.mjs | File, entity and relation deltas, one-hop related components and story review flags |
| Viewer | web/provider.mjs, web/map.mjs, web/app.mjs | Local, reviewed-demo and imported-report providers; SVG and equivalent list |
| Public demo | scripts/demo.mjs, scripts/build.mjs | ZIPs and reports regenerated from fixtures; static distribution |

Node starts a worker thread with a memory limit for the ZIP and compiler job. The API retains one active import and terminates its worker on cancel, timeout or completion. Phase counters are emitted by importer and analyzer loops. Ready results are committed via temporary-file rename; the project manifest is updated after the snapshot files have been written. Reimporting an identical snapshot reuses the analysis and preserves its authored edits.

## Stack decisions

The implementation targets an offline developer checkout. It uses npm with a lockfile, native browser ES modules, a read-only text renderer, a bounded SVG layout, Node HTTP and the TypeScript 6.0.3 Compiler API. The validation module is shared by the worker, UI report worker, demo generator and tests. React and Express are subjects of analysis in the fixture. The application itself uses no React Flow, ELK, CodeMirror, ts-morph or Zod. This removes the need for a registry or bundler during setup. Core modules do not import UI code.

## Evidence contract

The snapshot ID hashes a sorted manifest of accepted relative paths, original UTF-8 byte digests and sizes. The analysis ID also incorporates compiler, adapter and schema version. Layout, timestamps, playback and selection stay outside those identities. The qualified logical ID of a declaration contains its location in the declaration hierarchy. Cross-snapshot use requires the analysis context. A source edit can preserve its logical ID.

Offsets are UTF-16 code units, zero-based and end-exclusive. Lines and columns are one-based. An evidence row includes path, snapshot, whole-file SHA-256, offsets and extraction rule. Relations own a nonempty list of evidence IDs. Repeated callsites collapse into one relation without dropping individual locations. A missing binding is an unresolved record with a source entity and evidence. The inferred fetch-to-route relation links evidence from both sides and can also include the mount.

## Portable bundle 1.0

The root format is `repostory`. The JSON document carries schemaVersion, analysis and snapshot identities, files, entities, relations, evidence, unresolvedReferences, diagnostics, coverage, scopes, stories, overlays and sourceExcerpts. Sources and server paths are absent. Author metadata can itself contain sensitive text. Review the preview and authored notes before distribution.

An excerpt stores its evidence ID, path, snapshot, full-file digest, UTF-16 range, starting line, text and excerpt digest. Only included excerpt bytes can be checked against the excerpt digest. That check does not authenticate the full file or the claimed graph. Viewer origin is set by the provider. External bundles cannot acquire local/reviewed status through a JSON field. Runtime fields or observed graph provenance fail schema validation.

File changes compare SHA-256 values. Symbol changes compare normalized syntax fingerprints. Relations compare stable endpoint/kind/type-only keys, resolution, provenance and evidence multiplicity. One-hop related items carry the relation that led to inclusion. A missing target or changed source file marks an old walkthrough for review; this conservative rule can flag purely textual edits. The baseline walkthrough continues to open its own source.

## Local API

Obtain a session using GET /api/session with the X-RepoStory-Client workspace header. Data routes require the returned X-RepoStory-Token. The browser uses same-origin requests.

| Method and route | Purpose |
| --- | --- |
| GET / POST /api/projects | List or create projects |
| PATCH / DELETE /api/projects/:id | Revision-checked display name/default snapshot, or delete all project data |
| POST /api/projects/:id/imports | Submit ZIP bytes. Optional retryOf links a retry to an earlier job. |
| GET / DELETE /api/jobs/:id | Read phase and counters, or request cancellation |
| GET /api/projects/:id/snapshots/:analysis | Read analysis and authored revision |
| GET /api/projects/:id/snapshots/:analysis/sources | Read the selected snapshot's accepted text by relative path |
| PUT /api/projects/:id/snapshots/:analysis/authored | Compare-and-swap story/overlay collection |

Comparison and export operate over already loaded snapshots. The provider forces the appropriate mode for reviewed samples and imported reports. The static site uses the same UI with a relative asset base and never probes localhost.

## Storage

`.repostory/<project UUID>/` contains the project manifest and a directory per analysis. Source content and manifest hashes are stored together per snapshot. Source bytes shared by different snapshots can be duplicated on disk. Deletion removes the project tree. Temporary ZIP bytes remain in memory. `REPOSTORY_DATA`, `PORT` and `REPOSTORY_TIMEOUT_MS` are optional local configuration. The timeout defaults to 60,000 ms and only accepts a value from 1 through 60,000.
