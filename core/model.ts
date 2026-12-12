export type Provenance = 'static' | 'inferred' | 'authored'
export type Origin = 'local-analysis' | 'reviewed-demo' | 'imported-unverified'
export type Resolution = 'resolved' | 'partial' | 'ambiguous' | 'unresolved'
export interface SourceFile { path: string; hash: string; bytes: number }
export interface Evidence { id: string; snapshotId: string; path: string; hash: string; start: number; end: number; line: number; column: number; endLine: number; rule: string }
export interface Entity { id: string; label: string; kind: string; path: string; semantic: string; provenance: 'static'; evidenceRefs: string[] }
export interface Relation { id: string; source: string; target: string; kind: string; typeOnly: boolean; provenance: 'static' | 'inferred'; evidenceRefs: string[]; reason: string; limitations: string; resolution: Resolution }
export interface Step { title: string; note: string; example: string; target: string; evidence: string; provenance: 'authored' }
export interface Story { id: string; analysisId: string; revision: number; title: string; goal: string; steps: Step[]; provenance: 'authored' }
export interface Overlay { target: string; label: string; note: string; group: string; revision: number; provenance: 'authored' }

export interface Excerpt { evidence: string; path: string; fileHash: string; snapshotId: string; start: number; end: number; line: number; text: string; excerptHash: string }
export interface Report {
  format: 'repostory'
  schemaVersion: '1.0'
  title: string
  version: string
  snapshotId: string
  analysisId: string
  files: SourceFile[]
  entities: Entity[]
  relations: Relation[]
  evidence: Evidence[]
  stories: Story[]
  overlays: Overlay[]
  sourceExcerpts: Excerpt[]
  sourceRevision?: {commitSha:string; provenance:'authored'} | null
  reportOrigin: Origin
  unresolvedReferences: {id:string; source:string; evidence:string; kind:string; spec:string; reason:string}[]
  diagnostics: {path:string; code:string; message:string; severity:string}[]
  coverage: {selected:number; parsed:number; errors:number; skipped:number}
  scopes: string[]
  description: string
}
