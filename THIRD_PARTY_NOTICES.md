# Third-party notices

The MIT license covers original RepoStory code, fixtures and documentation. The two offline dependency archives retain their own licenses.

| Component | Version and source | Redistribution |
| --- | --- | --- |
| TypeScript | 6.0.3, Microsoft Corporation, [upstream](https://github.com/microsoft/TypeScript) | Apache License 2.0. The local archive contains the compiler JS and standard lib declaration files from the installed VS Code TypeScript distribution, their original copyright headers, an Apache license copy and minimal package metadata. It is a repackaged subset. |
| Playwright Core | 1.57.0, Microsoft Corporation, [upstream](https://github.com/microsoft/playwright) | Apache License 2.0. The installed driver is repackaged for offline tests with its LICENSE, NOTICE and ThirdPartyNotices.txt. No browser binary is redistributed. |

The lockfile records SHA-512 integrity for both local archives. Dependency reproduction commands and the release review are described in docs/VERIFICATION.md. Browser runtime and OS fonts come from the user's system. Icons, graph styling, fixture code and walkthroughs were created for this project.
