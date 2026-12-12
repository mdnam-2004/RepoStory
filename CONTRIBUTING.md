# Contributing

Run `npm ci --offline` and `npm start` with a supported Node.js version. Before submitting code, run lint, typecheck, test, build and test:e2e using the commands in the README.

For a new analyzer rule, add a small original source fixture with positive and negative cases. Write expected targets independently of analyzer output. Add scope or dynamic examples where appropriate. Emit exact evidence for every fact and leave unresolved bindings in the unresolved table. Document the supported syntax in docs/SUPPORT.md.

For a schema change, update the runtime codec, TypeScript model, bundle round-trip tests and the viewer's origin handling. Consider schema/adapter version changes and rerun `npm run demo`. Generated sample JSON should change only when the fixture or intentional analyzer behavior changes.

For UI changes, exercise both local and static providers. Keep source as text, keep provenance visible, test keyboard access and verify the correct snapshot remains selected. Include a synthetic fixture in bug reports. Remove private source, tokens and credentials.
