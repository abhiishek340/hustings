import type {
  EvidenceDraft,
  Intake,
  OutcomeHypothesis,
  Scenario,
  TaskKind,
  TaskOutput,
} from '@hustings/core';

type Ids = Record<string, unknown>;
export interface Example {
  id: string;
  title: string;
  question: string;
  createdAt: string;
  depth: 'quick' | 'standard' | 'deep';
  councilId: string;
  advisorIds: string[];
  intake: Intake;
  /** Fictional source documents. Excerpts are really matched against this text. */
  documents: Record<string, string>;
  research: { findings: EvidenceDraft[]; unanswered: string[]; searchNotes: string };
  /** Keyed by task id: `analysis:<advisor>`, `debate:D1:r1:<advisor>`, `disagreement`, `red-team`, `verify`, `synthesis`. */
  outputs: { [taskId: string]: TaskOutput<TaskKind> | Ids };
  /** Reviews are keyed by the reviewed advisor; the builder converts them to blind labels. */
  peerReviews: Record<
    string,
    Record<string, { scores: number[]; strongestPoint: string; biggestGap: string }>
  >;
  followups?: { advisorId: string; question: string; output: TaskOutput<'followup'> }[];
  scenarios: Scenario[];
  outcome?: OutcomeHypothesis;
}
