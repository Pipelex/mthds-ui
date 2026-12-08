// ─── The spike's closed vocabularies ─────────────────────────────────────────
// Experimental flowchart branch only. The words of the pipe hints and of
// `file_formats`, held here so that the experimental style reads them without
// importing the static reader; `src/static-graph/spikeKeys.ts` declares the
// keys themselves and re-exports these lists.

/** The step stages, in the order a method's arc runs through them. */
export const PIPE_STAGES = [
  "intake",
  "research",
  "analysis",
  "judgment",
  "drafting",
  "delivery",
  "review",
  "support",
] as const;
export type PipeStage = (typeof PIPE_STAGES)[number];

export const PIPE_TASKS = [
  "extraction",
  "classification",
  "scoring",
  "comparison",
  "decision",
  "summarization",
  "writing",
  "translation",
  "transformation",
  "planning",
  "verification",
  "ranking",
  "calculation",
  "inspection",
] as const;
export type PipeTask = (typeof PIPE_TASKS)[number];

export const PIPE_FOCUSES = ["key", "standard", "minor"] as const;
export type PipeFocus = (typeof PIPE_FOCUSES)[number];

export const PIPE_STAKES = ["high"] as const;
export type PipeStakes = (typeof PIPE_STAKES)[number];

/** The file format tokens, each standing for its MIME types. */
export const FILE_FORMATS = [
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "csv",
  "txt",
  "md",
  "html",
  "png",
  "jpeg",
  "webp",
  "gif",
  "svg",
  "mp3",
  "wav",
  "m4a",
  "ogg",
] as const;
export type FileFormat = (typeof FILE_FORMATS)[number];
