# Security and local data

RepoStory is intended for a single user on loopback. It checks Host, Origin when present and a per-process session token. It serves allowlisted UI modules and the web directory. The analysis host reads accepted in-memory files. The importer does not install, import or execute the submitted repository.

## Input limits

| Input | Limit |
| --- | --- |
| ZIP compressed / actual expanded bytes | 25 MiB / 100 MiB |
| Entries / accepted code files | 5,000 / 1,000 |
| Individual accepted file | 1 MiB |
| Archive path | 512 characters and 32 components |
| Worker jobs / default timeout | 1 / 60 seconds |
| Input report | 10 MiB, checked before JSON.parse |
| Report entities / relations / evidence | 10,000 / 30,000 / 50,000 |
| Source excerpts | 2,000 and 5 MiB combined text |
| JSON nesting / individual string / traversal visits | 40 / 100,000 characters / 250,000 |

The importer accepts stored/deflated members, validates directory bounds, expanded sizes and CRC checksums, and checks normalized names and case collisions. Link/special-file modes, unsupported ZIP extensions, encrypted archives, ZIP64 and nested extraction are excluded. Dependencies, build output, dot-env files and common keys or credential paths are filtered. This is a filename policy with finite coverage. An ordinary source file or authored note can still contain a secret.

Reports reject unknown structural fields, unsupported versions, dangling references, invalid provenance and altered excerpt digests. The viewer renders source and README content as text. No external images, analytics, AI endpoints or repository-defined scripts are loaded by the application. The local store contains readable source and should be kept in a user-controlled directory.

## Reporting

Before public release, enable private vulnerability reporting on the selected repository. Report security issues privately to the repository maintainer through that channel once available. Include the version, observed behavior and a minimal non-sensitive input. Do not post personal source, real credentials or private project archives in public issues.
