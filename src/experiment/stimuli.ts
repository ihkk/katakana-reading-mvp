import type { ExperimentMode, PracticeType, StimulusItem, StimulusScript } from './types';
export { EXPERIMENT2_STIMULI as MAIN_STIMULI } from './experiment2Stimuli';

// practice stimuli
export const PRACTICE_STIMULI: StimulusItem[] = [
  { id: 'p001', text: 'パソコン' },
  { id: 'p002', text: 'てれび' },
  { id: 'p003', text: 'ミヌラセポン' }, // Fixed nonword for practicing the 「分からない」 path.
];

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getBrowserLabel(): string {
  if (typeof navigator === 'undefined') return 'unknown';
  return navigator.userAgent;
}

export function getStimulusScript(text: string): StimulusScript {
  const hasHiragana = /[\u3041-\u3096]/.test(text);
  const hasKatakana = /[\u30a1-\u30fa\u30fd-\u30ff]/.test(text);

  if (hasHiragana && hasKatakana) return 'mixed';
  if (hasHiragana) return 'hiragana';
  if (hasKatakana) return 'katakana';
  return 'unknown';
}

export function getPracticeType(mode: ExperimentMode, trialIndex: number): PracticeType {
  void trialIndex;
  if (mode !== 'practice') return 'none';
  return 'normal';
}
