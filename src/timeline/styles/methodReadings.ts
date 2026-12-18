/**
 * How a method reads, as the run timeline joins it to a snapshot.
 *
 * The flowchart's simple style reads a method through its meaning model
 * (`buildMethodMeaning`): each step's stage, task, focus and stakes, as the
 * method's default readings give them (MTHDS, "Default Readings", read by the
 * `mthds` package and carried on the spec as `readings`), whether it calls a
 * model, whether it lies on the subject's thread, the file it produces, and
 * how interesting each group is. A timeline style can draw the same, so a run
 * and its method read as one product. The model is keyed by the graph's node
 * ids and a snapshot by invocation paths; this module is the bridge.
 *
 * `methodReadingsOf` builds the readings once per method, as plain data: each
 * step's reading by its **site**, the standard's site path, the place in the
 * method a step stands at, which is an invocation path with every batch item
 * written `item` (`siteOfInvocation`), so every item of a batch reads as the
 * one branch the method declares. `readingAt` joins one
 * invocation to its reading by its path, never by `pipe_ref` alone, since one
 * pipe used at two sites can read differently at each: it writes the main
 * output at one and not at the other, it reads the subject at one and a
 * reference at the other, or a batch's own hints win over it at one. Only where
 * the readings name no site for the path does the join fall back to the pipe,
 * and then only to a pipe that reads alike at every site the method uses it.
 *
 * A host that holds no graph spec, because the person it serves may run the
 * method but not read it, hands the readings by pipe instead
 * (`methodReadingsByPipe`): each pipe's four words, and nothing told by place.
 *
 * The projections (`buildSimpleProgress`, `buildTimelineRows`) carry the
 * reading on each line and row and draw nothing from it: a style that draws
 * the meaning reads it there. `MethodReadings` is data, so another source of
 * readings can be handed to the projections in place of these two.
 */
import type { ChoiceOptionWords, GraphSpec, StepCategory } from "@graph/types";
import { isPluralMultiplicity, isStaticGraphSpec, PIPE_BATCH_TYPE } from "@graph/types";
import { pipeRefOf } from "@graph/stuffLookup";
import { siteOfRunPath } from "@graph/defaultReadings";
import { humanizeIdentifier, wordsInSentence } from "@graph/styles/humanize";
import { STEP_CATEGORY_BY_PIPE_TYPE, simpleValueTitle } from "@graph/styles/simpleStyle";
import {
  NO_READING,
  authorSpellings,
  batchReadsAsOneStep,
  buildMethodMeaning,
  containsIndexOf,
  ownEntry,
  stepKeysOfSite,
  speakingStep,
  spellAsAuthor,
  type ContainsIndex,
  type MeaningSource,
  type MethodMeaning,
} from "@graph/styles/simple/meaning";
import {
  PIPE_FOCUSES,
  PIPE_STAGES,
  PIPE_STAKES,
  PIPE_TASKS,
  inVocabulary,
  type FileFormat,
  type PipeFocus,
  type PipeStage,
  type PipeStakes,
  type PipeTask,
  type RoleWord,
} from "@graph/styles/simple/vocabularies";

export type {
  FileFormat,
  PipeFocus,
  PipeStage,
  PipeStakes,
  PipeTask,
  RoleWord,
} from "@graph/styles/simple/vocabularies";

/**
 * Where a reading comes from: `hint` where the method states it, `guess` and
 * the standard's rule id where a rule derives it (`stage.intake`), and `host`
 * where the host gave the word by pipe (`ReadingsByPipe`), which does not say
 * which of the two it was.
 */
export type ReadingSource = MeaningSource | { from: "host" };

/** One answer of a reading, with where it comes from. */
export interface SourcedReading<T> {
  value: T;
  source: ReadingSource;
}

/** What the flowchart makes of a group: how interesting it is, and whether it opens on a fresh graph. */
export interface GroupReading {
  /** The interest score, from what the group holds: a verdict, a decision, a key step, a file. */
  interest: number;
  /** Whether the flowchart draws it open on a fresh graph, stated by its focus or guessed from its interest. */
  open: SourcedReading<boolean>;
}

/**
 * How one step of the method reads: what part it plays and how much it asks
 * for the eye. A batch read as one step reads as the standard reads it
 * (`asOneStep`), as the flowchart draws it.
 */
export interface StepReading {
  /** The part of the method's arc it belongs to; `null` for a group or a condition routing on no verdict. */
  stage: SourcedReading<PipeStage | null>;
  /** What kind of work it does; `null` when the pipe type already says it. */
  task: SourcedReading<PipeTask | null>;
  /** How much it asks for the eye. */
  focus: SourcedReading<PipeFocus>;
  /** `high` when the method says a mistake there costs much; never guessed. */
  stakes: SourcedReading<PipeStakes | null>;
  /**
   * What the flowchart calls its kind of step, from its pipe type: the icon it
   * shows when no task is known. `readingAt` reads it off the run's own pipe
   * type where the readings were given by pipe; `null` for a type this version
   * does not know.
   */
  category: StepCategory | null;
  /** Whether it calls an AI model, from its pipe type; `null` where the readings were given by pipe, which do not say. */
  callsModel: boolean | null;
  /**
   * Whether it lies on the subject's thread: it reads the subject input or a
   * value derived from it. `null` where the readings were given by pipe.
   */
  onThread: boolean | null;
  /** The file it produces, by format, when it produces one and the readings say so: those given by pipe do not. */
  fileOut: FileFormat | null;
  /** On a group, what the flowchart makes of it; `null` on a step, and on a group whose readings were given by pipe. */
  group: GroupReading | null;
  /**
   * On a condition routing on a verdict, the verdict option each outcome is
   * taken on, by outcome key, in its words and tone; empty on any other step.
   */
  answers: Readonly<Record<string, ChoiceOptionWords>>;
}

/** How one input of the method reads; listed only when the method's readings give its role. */
export interface InputReading {
  name: string;
  /** Its name inside a sentence, spelled as the method's author spells it (`nda` → "NDA", `job_offer` → "job offer"). */
  words: string;
  /** What part it plays in the job. */
  role: SourcedReading<RoleWord>;
  /** What the value is (`scan`, `prose`…), from the input's hints or its concept's. */
  intent: string | null;
  /** Whether it is a file. */
  isFile: boolean;
  /** The file formats it takes, when it is a file that states them. */
  fileFormats: FileFormat[] | null;
}

/** The method's result, as the flowchart's end shape names it. */
export interface OutputReading {
  /** The result's concept when the author defined it ("Bid summary"), else its name. */
  title: string;
  /** Its concept's plain name, when the title is the result's name and the concept says more. */
  subtitle: string | null;
  /** Whether the method returns a list of them. */
  isList: boolean;
  /** What the value is (`prose`, `photo`…), from its concept's hints. */
  intent: string | null;
  /** The file formats it comes in, when it is a file. */
  fileFormats: FileFormat[] | null;
}

/** A step's reading at its site, with the pipe the method runs there. */
export interface SiteReading {
  /** The `pipe_ref` the method runs at the site. */
  pipeRef: string;
  /** Its pipe type. */
  pipeType: string;
  /**
   * The step of the method the reading stands for, by its graph node id. One
   * step can stand at several sites, and they all name it: a batch read as
   * one step stands at its own site and at its branch's `…/item`. A site a
   * run's graph has no node at names its own site path instead, or its batch's
   * for the one step of a branch. A count of the method's steps counts each
   * `step` once.
   */
  step: string;
  reading: StepReading;
}

/** How a method reads, as the timeline's projections join it to a snapshot. */
export interface MethodReadings {
  /** Each step's reading by its site path (`readingSite`), when the source names sites. */
  sites: Readonly<Record<string, SiteReading>>;
  /**
   * Each pipe's reading by `pipe_ref`, for a pipe that reads alike at every
   * site the method uses it: what the join falls back to where no site is
   * named. A pipe that reads differently at two sites has no entry.
   */
  pipes: Readonly<Record<string, StepReading>>;
  /** The method's inputs, in the order it lists them. */
  inputs: InputReading[];
  /** The input the method is about: the first one whose role is `subject`, or `null`. */
  subject: InputReading | null;
  /** What the method returns, or `null` when its graph names no result. */
  output: OutputReading | null;
}

/** Readings with nothing in them: every line and row reads `null`. */
export const NO_METHOD_READINGS: MethodReadings = Object.freeze({
  sites: Object.freeze({}),
  pipes: Object.freeze({}),
  inputs: [],
  subject: null,
  output: null,
});

/**
 * The segment a line's key writes every item of a batch as (`…/step_3/*`);
 * `readingSite` reads it, as it reads a run's `item_<n>`, as the site path's
 * `item`.
 */
export const SITE_ITEM_SEGMENT = "*";

/**
 * The site of an invocation path, as the standard maps a run's invocation onto
 * its site (`siteOfRunPath`, the readings join's): every item segment written
 * `item`, so `filings.review/step_3/item_2/step_1` and `…/item_5/step_1` are
 * one site, the first step of the batch's branch, and an outcome key encoded
 * as a site path encodes it. A line's key that writes an item as `*` reads the
 * same way.
 */
export function readingSite(path: string): string {
  return siteOfRunPath(
    path
      .split("/")
      .map((segment) => (segment === SITE_ITEM_SEGMENT ? "item" : segment))
      .join("/"),
  );
}

function toReading(
  meaning: MethodMeaning,
  contains: ContainsIndex,
  id: string,
): StepReading | null {
  const step = speakingStep(meaning, contains, id);
  if (!step?.read) return null;
  const group = meaning.groups[id];
  return {
    stage: step.stage,
    task: step.task,
    focus: step.focus,
    stakes: step.stakes,
    category: STEP_CATEGORY_BY_PIPE_TYPE[step.pipeType],
    callsModel: step.callsModel,
    onThread: step.onThread,
    // A writer the flowchart draws with the layout step that prints what it
    // wrote carries that file only to be drawn as the pair: the layout step
    // produces it, and only the layout step claims it here.
    fileOut: step.laidOutBy !== null ? null : step.fileOut,
    group: group ? { interest: group.interest, open: group.open } : null,
    answers: step.answers,
  };
}

/** Whether a reading leaves a key unread, its sites reading it differently. */
function partlyUnread(reading: StepReading): boolean {
  return [reading.stage, reading.task, reading.focus, reading.stakes].some(
    (answer) => answer.source.from === "guess" && answer.source.rule === NO_READING,
  );
}

function sameSource(a: ReadingSource, b: ReadingSource): boolean {
  if (a.from === "guess" && b.from === "guess") return a.rule === b.rule;
  return a.from === b.from;
}

function sameAnswer<T>(a: SourcedReading<T>, b: SourcedReading<T>): boolean {
  return a.value === b.value && sameSource(a.source, b.source);
}

/**
 * Whether two readings of one pipe say the same, each answer from the same
 * source. Its `answers` are its pipe's own, so they are not compared.
 */
export function readAlike(a: StepReading, b: StepReading): boolean {
  return (
    sameAnswer(a.stage, b.stage) &&
    sameAnswer(a.task, b.task) &&
    sameAnswer(a.focus, b.focus) &&
    sameAnswer(a.stakes, b.stakes) &&
    a.category === b.category &&
    a.callsModel === b.callsModel &&
    a.onThread === b.onThread &&
    a.fileOut === b.fileOut &&
    (a.group === null) === (b.group === null) &&
    (a.group === null ||
      (b.group !== null &&
        a.group.interest === b.group.interest &&
        sameAnswer(a.group.open, b.group.open)))
  );
}

/**
 * The node whose step a node's reading stands for: the outermost batch it is
 * folded into, as the one step of that batch's branch, or else itself.
 */
function stepOf(meaning: MethodMeaning, contains: ContainsIndex, id: string): string {
  let step = id;
  let parent = contains.parentOf.get(step);
  while (parent !== undefined && batchReadsAsOneStep(meaning, contains, parent)) {
    step = parent;
    parent = contains.parentOf.get(step);
  }
  return step;
}

/**
 * How a method reads, from its graph spec, built once per method and handed to
 * every projection of its runs.
 *
 * Every step of the spec is read through the meaning model; a batch, and the
 * one step of a batch's branch, read as the flowchart draws them, the batch
 * read as one step (`speakingStep`). A static spec (`meta.mode` `"static"`)
 * names each step's site, its node ids being the standard's site paths; a
 * run's graph spec names the site of each node
 * whose invocation path it records (`GraphSpecNode.path`) or, for a binding
 * step, its sequence's site and result. Every site the run's graph has no node
 * at, such as a step the run did not reach, reads as the method's readings
 * declare it, and a pipe has a reading by pipe only where the readings read it
 * alike at every site (`readings.pipes`). The join is the meaning model's own
 * (`MethodMeaning.join`), built once. A spec carrying no readings
 * (`spec.readings`) gives none: every line and row reads `null`. The spec must be the method of the version
 * that ran, since an invocation path is stable only within one version.
 */
export function methodReadingsOf(spec: GraphSpec): MethodReadings {
  const meaning = buildMethodMeaning(spec);
  const sites: Record<string, SiteReading> = {};
  const pipes: Record<string, StepReading> = {};
  const ambiguous = new Set<string>();
  const contains = containsIndexOf(spec);
  const join = meaning.join;
  const isStatic = isStaticGraphSpec(spec);
  // A node of each pipe, whose reading lends a site the run did not reach
  // what the readings leave to the presentation.
  const templates = new Map<string, StepReading>();
  for (const node of spec.nodes) {
    const pipeRef = pipeRefOf(node);
    if (!pipeRef) continue;
    const reading = toReading(meaning, contains, node.id);
    if (!reading) continue;
    if (!templates.has(pipeRef)) templates.set(pipeRef, reading);
    // A static node stands at its own sites; a run's node at the one its
    // invocation path names, when the run names it.
    const named = isStatic || (typeof node.path === "string" && node.path !== "");
    const step = stepOf(meaning, contains, node.id);
    for (const site of named ? (join?.sitesOf(node.id) ?? []) : []) {
      sites[site] = { pipeRef, pipeType: node.pipe_type, step, reading };
    }
    // A reading some of whose keys the pipe's sites read differently is no
    // reading of the pipe, nor is one the method's readings give the pipe
    // nowhere alike (a `null` key of `readings.pipes`): a run that reached
    // only some of its sites must not lend the others what those read.
    const declared =
      join && Object.hasOwn(join.readings.pipes, pipeRef)
        ? join.readings.pipes[pipeRef]
        : undefined;
    const declaredAlike =
      declared !== undefined &&
      [declared.stage, declared.task, declared.focus, declared.stakes].every((key) => key !== null);
    if (partlyUnread(reading) || (join && !declaredAlike)) ambiguous.add(pipeRef);
    if (ambiguous.has(pipeRef)) {
      delete pipes[pipeRef];
      continue;
    }
    const known = Object.hasOwn(pipes, pipeRef) ? pipes[pipeRef] : undefined;
    if (known === undefined) pipes[pipeRef] = reading;
    else if (!readAlike(known, reading)) {
      ambiguous.add(pipeRef);
      delete pipes[pipeRef];
    }
  }
  // A site the run's graph has no node at yet, such as a step it has not
  // reached, reads as the method's readings declare it, over what a node of
  // the same pipe says of the presentation.
  if (join && !isStatic) {
    for (const [path, site] of Object.entries(join.readings.sites)) {
      if (Object.hasOwn(sites, path) || site.pipe === null) continue;
      const template = templates.get(site.pipe);
      if (!template) continue;
      // The one step of a batch's branch reads as the batch read as one step.
      const parent = site.parent !== null ? join.readings.sites[site.parent] : undefined;
      const asOne = site.path.endsWith("/item") ? parent?.asOneStep : undefined;
      sites[path] = {
        pipeRef: site.pipe,
        pipeType: site.pipeType,
        step: asOne && site.parent !== null ? site.parent : path,
        reading: {
          ...template,
          ...stepKeysOfSite(asOne ?? site),
          onThread: site.onThread,
        },
      };
    }
  }
  const spellings = authorSpellings(spec);
  const inputs: InputReading[] = meaning.inputs.flatMap((input) =>
    input.role
      ? [
          {
            name: input.name,
            words: wordsInSentence(spellAsAuthor(humanizeIdentifier(input.name), spellings)),
            role: input.role,
            intent: input.intent,
            isFile: meaning.values[input.digest]?.isFile ?? false,
            fileFormats: input.fileFormats,
          },
        ]
      : [],
  );
  return {
    sites,
    pipes,
    inputs,
    subject: inputs.find((input) => input.role.value === "subject") ?? null,
    output: outputOf(spec, meaning, spellings),
  };
}

/** The method's result in the words and the formats the flowchart's end shape gives it. */
function outputOf(
  spec: GraphSpec,
  meaning: MethodMeaning,
  spellings: ReadonlyMap<string, string>,
): OutputReading | null {
  const root = spec.nodes.find((node) => node.id === meaning.rootId);
  const item = root?.io.outputs[0];
  if (!item) return null;
  const { title, subtitle } = simpleValueTitle(spec, item, "output");
  const value = item.digest ? meaning.values[item.digest] : undefined;
  return {
    title: spellAsAuthor(title, spellings),
    subtitle: subtitle ?? null,
    isList: isPluralMultiplicity(item.multiplicity),
    intent: value?.intent ?? null,
    fileFormats: value?.fileFormats ?? null,
  };
}

// ─── Readings by pipe ────────────────────────────────────────────────────────

/**
 * What one pipe reads as, as a host that holds no graph spec gives it: the four
 * readings of a step, each the word the MTHDS standard gives it, or `null`
 * where it gives none, or where the pipe runs at several places that read
 * differently. The words are open strings: the host's source and this package
 * ship apart, so a word this version does not know reads as none.
 */
export interface PipeReadingWords {
  stage: string | null;
  task: string | null;
  focus: string | null;
  stakes: string | null;
}

/** A method's readings by pipe, keyed by `pipe_ref`; `null` for a pipe whose readings could not be told. */
export type ReadingsByPipe = Readonly<Record<string, PipeReadingWords | null>>;

const UNREAD: ReadingSource = { from: "guess", rule: NO_READING };

/** A word the host gave, or `otherwise` where it gave none this version knows. */
function wordOf<T extends string, U>(
  words: readonly T[],
  word: unknown,
  otherwise: U,
): SourcedReading<T | U> {
  return inVocabulary(words, word)
    ? { value: word, source: { from: "host" } }
    : { value: otherwise, source: UNREAD };
}

/**
 * How a method reads, from its readings by pipe alone: each pipe's words, at no
 * site, and none of what they cannot tell, left unknown rather than guessed:
 * whether a step calls a model, the subject's thread, the file it produces, what
 * a group holds, and the method's inputs and result. An unknown focus is the
 * plain one, as for a step the spec's readings leave unread. A pipe none of
 * whose words is known has no reading at all.
 */
export function methodReadingsByPipe(readingsByPipe: ReadingsByPipe): MethodReadings {
  const pipes = Object.entries(readingsByPipe).flatMap(([pipeRef, words]) => {
    const reading: StepReading = {
      stage: wordOf(PIPE_STAGES, words?.stage, null),
      task: wordOf(PIPE_TASKS, words?.task, null),
      focus: wordOf(PIPE_FOCUSES, words?.focus, "standard"),
      stakes: wordOf(PIPE_STAKES, words?.stakes, null),
      category: null,
      callsModel: null,
      onThread: null,
      fileOut: null,
      group: null,
      answers: {},
    };
    const known = [reading.stage, reading.task, reading.focus, reading.stakes].some(
      ({ source }) => source.from === "host",
    );
    return known ? [[pipeRef, reading] as const] : [];
  });
  return { ...NO_METHOD_READINGS, pipes: Object.fromEntries(pipes) };
}

/** Whether readings say how any step of the method reads. */
export function readsAnyStep(readings: MethodReadings | undefined): boolean {
  if (!readings) return false;
  return Object.keys(readings.sites).length > 0 || Object.keys(readings.pipes).length > 0;
}

/**
 * The readings a timeline draws from, of the two ways a host can give them. The
 * graph spec's win whole, since they say more and by place, and are never mixed
 * with the others: the readings by pipe are read only where the spec gives no
 * step a reading, because there is none, it carries no default readings or the
 * meaning model cannot read it. What such a spec says of the method's result is
 * kept beside them. `undefined` when neither says anything.
 */
export function timelineReadings(
  graphSpec: GraphSpec | undefined,
  readingsByPipe: ReadingsByPipe | undefined,
): MethodReadings | undefined {
  let bySpec: MethodReadings | undefined;
  if (graphSpec) {
    try {
      bySpec = methodReadingsOf(graphSpec);
    } catch {
      // The timeline draws a run whatever the spec beside it.
    }
  }
  if (readsAnyStep(bySpec) || !readingsByPipe) return bySpec;
  const byPipe = methodReadingsByPipe(readingsByPipe);
  if (!readsAnyStep(byPipe)) return bySpec;
  return bySpec ? { ...bySpec, pipes: byPipe.pipes } : byPipe;
}

// ─── The join to an invocation ───────────────────────────────────────────────

/** What `readingAt` joins: an invocation, or a step the run has not reached, by the path it will have. */
export interface ReadingTarget {
  /** Its invocation path, or a line's key that writes a batch's items as `*`. */
  path: string;
  /**
   * The pipe that runs there, or `null` when it cannot be told: a batching
   * step the run has not reached, whose batch the method's registry does not
   * name. Then only the reading at its site is taken, never one by pipe.
   */
  pipe_ref: string | null;
  /** Its pipe type, an open string. */
  pipe_type: string;
}

function isBatchType(pipeType: string): boolean {
  return pipeType === PIPE_BATCH_TYPE;
}

/**
 * Whether a target runs the pipe the readings place at a site: the same pipe,
 * or two batches, which a run names after its own synthetic batch pipe.
 */
export function standsAt(
  site: SiteReading,
  target: Pick<ReadingTarget, "pipe_ref" | "pipe_type">,
): boolean {
  return (
    site.pipeRef === target.pipe_ref ||
    (isBatchType(site.pipeType) && isBatchType(target.pipe_type))
  );
}

/**
 * The reading of an invocation, joined by its path: the reading at its site,
 * when the method runs the same pipe there (`standsAt`); else the reading of its
 * pipe, when the pipe reads alike wherever the method uses it; else `null`, never a guess
 * between two sites. A target whose pipe cannot be told reads at its site
 * alone. A reading given by pipe does not say the kind of step, which the
 * target's own pipe type does.
 */
export function readingAt(
  readings: MethodReadings | undefined,
  target: ReadingTarget,
): StepReading | null {
  if (!readings) return null;
  const site = readingSite(target.path);
  const atSite = Object.hasOwn(readings.sites, site) ? readings.sites[site] : undefined;
  if (atSite && standsAt(atSite, target)) return atSite.reading;
  const pipeRef = target.pipe_ref;
  if (pipeRef === null || !Object.hasOwn(readings.pipes, pipeRef)) return null;
  const ofPipe = readings.pipes[pipeRef];
  if (ofPipe.category !== null) return ofPipe;
  return { ...ofPipe, category: ownEntry(STEP_CATEGORY_BY_PIPE_TYPE, target.pipe_type) ?? null };
}
