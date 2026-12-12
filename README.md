# RepoStory

Explore a JavaScript or TypeScript repository by following relationships back to their source. Import a ZIP, select a route or call site, and inspect the code at that snapshot. Save a walkthrough for a teammate or compare a second ZIP to see which definitions changed.

[Tiếng Việt](README.vi.md) · [Supported patterns](docs/SUPPORT.md) · [Architecture and evidence](docs/ARCHITECTURE.md) · [Release checks](docs/VERIFICATION.md)

![The temperature fixture with a selected Express endpoint, source tree, graph and evidence inspector](docs/images/workspace.png)

Choose **English** or **Tiếng Việt** in the header. Vietnamese is selected on first use, and the browser remembers your choice.

## Run locally

Use Node.js 22.15 or newer and npm. Both application dependencies and the test driver are included in the checkout. From the directory containing `package.json`, run

```sh
npm ci --offline
npm start
```

Open **http://127.0.0.1:4317**. Stop the server with Ctrl+C. If PowerShell blocks npm scripts, use `npm.cmd` in place of `npm`. Select **Open project** to load a sample, open a report, or import a source ZIP. Local project data survives a server restart.

## Try one task end to end

1. Open **Temperature monitor**. Select the dashed relation between the POST request and endpoint. Inspect both source locations. The shared method and path make this an inferred match.
2. Open **Walkthroughs → Submit a valid reading**. Choose **Next** to focus each step and its code. The example input is labeled *Illustrative data*.
3. Open **Changes**. Compare the 70 °C baseline to the 75 °C revision. The two modified functions are `evaluateAlert` and `validateReading`. Choose the comment-only snapshot to see a file change with zero semantic changes.
4. In **Open project**, download `todo.zip` and import it as a new project. Search for `createTask`, inspect its call to `addTask`, and choose **Create walkthrough**. To compare versions of your own code, import another ZIP into the same destination project.
5. Use **Export** to preview JSON or Markdown. Source excerpts are opt-in. Reopen a JSON file to see the imported-report label. Local changes to sample and imported walkthroughs can be saved by exporting the report.

## What the application records

| Information | Meaning |
| --- | --- |
| From source | A declaration or resolved relationship with file, rule, offsets and snapshot |
| Inferred | A candidate connection with the supporting locations, reason and limitations |
| Author supplied | An ordered explanation, illustrative value, title, note or group |
| Observed run | Reserved for a future instrumented trace adapter |

The map supports folder and file views, focused neighborhoods, zoom, pan, search and a keyboard-accessible list. Use **Filters** for type-only and inferred edges. Press **/** to search. In a walkthrough, use the arrow keys for steps. Use the inspector divider or its arrow keys to resize the desktop inspector.

## Demo and verification

```sh
npm run demo
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run benchmark
```

`build` creates a static site in `dist/`. Serve the directory over HTTP. For example, with Python installed, run `python -m http.server 4320 --bind 127.0.0.1 --directory dist` and open http://127.0.0.1:4320. The static provider works under a subpath, opens generated samples and portable JSON, and makes no local API requests. ZIP import is available in the local Node application.

Browser tests use an installed Chrome or Edge on Windows. Elsewhere set `REPOSTORY_BROWSER` to a Chromium executable or install the driver's browser with `npx --no-install playwright-core install chromium` when network access is available. Browser binaries are separate from the source archive.

**Project status.** Local release candidate using the working name RepoStory. The analyzer uses the TypeScript 6.0.3 compiler and a constrained virtual host. The browser UI uses ES modules and interactive SVG. Runtime traces, GitHub URL import and AI explanations are on the [roadmap](docs/ROADMAP.md).

[Contributing](CONTRIBUTING.md) · [Security and data handling](SECURITY.md) · [Changes](CHANGELOG.md) · [License](LICENSE) · [Dependency notices](THIRD_PARTY_NOTICES.md)
