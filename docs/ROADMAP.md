# Roadmap and release checklist

## Local v0.1 release candidate

- [x] Analyze ZIPs from two independent source projects using one pipeline.
- [x] Inspect snapshot-bound evidence, compare two ZIPs, edit walkthroughs and export reports.
- [x] Provide source fixtures, deterministic sample generation, local tests and a static demo build.
- [x] Provide offline dependencies, English/Vietnamese setup, support matrix, security notes and CI.
- [ ] Select the public repository/package/domain name. RepoStory is a working name already used elsewhere.
- [ ] Review dependency provenance and licenses for the intended release, choose the maintainer and enable private vulnerability reporting.
- [ ] Create the authorized remote, run CI on its target OS/Node versions, review the release artifacts and tag the approved revision.
- [ ] If desired, deploy only the generated static assets. Verify the hosted sample and report-import flow.
- [ ] Run the proposed usability study with five readers using an unfamiliar project.

## Later releases

v0.2 covers allowlisted GitHub public import pinned to commit SHA, a standalone HTML report and optional evidence-constrained AI explanation. v0.3 starts with ingesting identified traces from instrumented applications. Embedded, FPGA and further language adapters need their own evidence contracts and fixtures.
