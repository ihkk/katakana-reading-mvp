import type { Experiment2Stimulus, PauseAnnotation, PositionResult, PauseReview } from './types';

export function buildPositionResults(
  stimulus: Experiment2Stimulus | null,
  recordingAssessment: PauseReview['recordingAssessment'],
  annotations: PauseAnnotation[],
): PositionResult[] {
  if (!stimulus) return [];
  const mapped = new Set(annotations
    .filter((item) => item.decision === 'confirmed' && item.pauseMoraPosition != null)
    .map((item) => item.pauseMoraPosition));
  const complete = recordingAssessment === 'complete'
    && annotations.every((item) => item.decision !== 'confirmed'
      || (item.pauseMoraPosition != null && item.readingError !== true));
  return Array.from({ length: stimulus.moraCount - 1 }, (_, index) => {
    const moraPosition = index + 1;
    return {
      moraPosition,
      isTargetPosition: moraPosition === stimulus.targetPosition,
      isStructuralBoundary: stimulus.structuralBoundaryPositions.includes(moraPosition),
      isEvenMora: moraPosition % 2 === 0,
      pauseStatus: mapped.has(moraPosition) ? 'present' as const
        : complete ? 'absent' as const : 'indeterminate' as const,
    };
  });
}
