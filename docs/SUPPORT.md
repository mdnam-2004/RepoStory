# Support matrix

| Pattern | Supported evidence and limits |
| --- | --- |
| .js, .jsx, .ts, .tsx | UTF-8, TypeScript parser, per-file syntactic diagnostics. Parse errors leave other files usable. |
| Named symbols | Functions, arrow/function variables, methods with identifier names, classes, variables, interfaces and aliases. JSX in a named uppercase function identifies a component. |
| ESM | Literal relative modules, index files, named imports, default imports, named exports, re-exports and import cycles. Type-only flags survive import and export. External package imports produce a boundary with unavailable implementation. |
| Aliases | Nearest tsconfig.json owns the file. JSONC baseUrl and exact/single-star paths are supported. Relative extends to accepted configs up to depth eight. Frontend and backend keep separate scopes. Configs never execute. |
| Calls | Direct identifier calls resolved by the TS checker to an internal function. A call in a function initializer can have a source location. Multiple matching callsites share a relation and retain all evidence. |
| React | Named function/arrow components with JSX, identifier JSX tags, simple named JSX event bindings. |
| Express | Const-bound app or Router with binding traced to an Express import, literal get/post/put/patch/delete, and named handler bindings. One-level literal app-to-router mounts can supply a path prefix. |
| fetch | Unshadowed identifier, literal URL, default GET or a literal method in a simple options object. |
| HTTP matching | Relative path and method produce inferred candidates. Multiple service matches are ambiguous. An unmounted router has router-local paths only. |
| Snapshot diff | File byte hashes, stable logical symbol keys and syntax fingerprints, relation keys and evidence multiplicity, one-hop related components. Both endpoint and reference data stay snapshot-scoped. |
| Stories and overlays | Author-supplied ordered steps targeting entities or relations, selectable evidence per step, notes, illustrative data and editable groups. Local writes use optimistic revisions. |
| Not implemented | Runtime events, CommonJS resolution, arbitrary method dispatch, full type checking of the input repo, complex router composition, dynamic URLs, external package types, project references, package exports maps and compiler plugins. |

### Interpreting a result

A source parse can succeed with unresolved references. Inspect counts and diagnostics in Overview. Purely external calls and dynamic target expressions can produce many unresolved entries. Files outside the supported language set are excluded from the semantic model. Configured includes/excludes and complex inheritance need review. HTTP query parameters do not establish service identity.

Matching uses file path and qualified declaration identity. Renames and ambiguous declaration moves may appear as additions/removals. Type-only filtering describes imports marked in source. It does not infer emitted import behavior for every compiler configuration. Scope labels and inferred annotations remain separate from author input.

The graph shows bounded neighborhoods (up to 18 nodes) and file views (up to 24 files). Search and the tree reach additional nodes. The alignment view uses bounded lookahead and displays up to 750 rows. The source inspector shows context around a location. A full-source side-by-side diff requires both local sources or reviewed fixture sources.
