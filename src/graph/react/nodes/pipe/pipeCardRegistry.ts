import type { ComponentType } from "react";
import type { NodePipeType } from "./pipeCardTypes";
import type { PipeCardBaseProps } from "./PipeCardBase";
import { PipeCardBase } from "./PipeCardBase";
import { PipeSpeechGenCard, PipeTranscribeCard } from "./PipeAudioCards";

/**
 * Registry mapping pipe type → card component, the binding step included.
 *
 * Most types use PipeCardBase. A type with a card of its own wraps it, composing
 * PipeCardBase with extra sections, as the audio steps' cards do
 * (`PipeAudioCards.tsx`), and is registered here.
 */
const PIPE_CARD_REGISTRY: Record<NodePipeType, ComponentType<PipeCardBaseProps>> = {
  PipeLLM: PipeCardBase,
  PipeExtract: PipeCardBase,
  PipeCompose: PipeCardBase,
  PipeImgGen: PipeCardBase,
  PipeSearch: PipeCardBase,
  PipeFunc: PipeCardBase,
  PipeStructure: PipeCardBase,
  PipeJudge: PipeCardBase,
  PipeDocGen: PipeCardBase,
  PipeTranscribe: PipeTranscribeCard,
  PipeSpeechGen: PipeSpeechGenCard,
  PipeSignature: PipeCardBase,
  PipeSequence: PipeCardBase,
  PipeParallel: PipeCardBase,
  PipeCondition: PipeCardBase,
  PipeBatch: PipeCardBase,
  BindingStep: PipeCardBase,
};

export function getPipeCardComponent(pipeType: NodePipeType): ComponentType<PipeCardBaseProps> {
  return PIPE_CARD_REGISTRY[pipeType];
}
