import type { ExperimentMode, PracticeType, StimulusItem, StimulusScript } from './types';

// practice stimuli
export const PRACTICE_STIMULI: StimulusItem[] = [
  { id: 'p001', text: 'パソコン' },
  { id: 'p002', text: 'てれび' },
  { id: 'p003', text: 'ラジオ' },
];

// formal stimuli
export const MAIN_STIMULI: StimulusItem[] = [
  { id: 'w001', text: 'ラスト' },
  { id: 'w002', text: 'こもの' },
  { id: 'w003', text: 'フロア' },
  { id: 'w004', text: 'たから' },
  { id: 'w005', text: 'ガイドライン' },
  { id: 'w006', text: 'おおよろこび' },
  { id: 'w007', text: 'クリーニング' },
  { id: 'w008', text: 'おさななじみ' },
  { id: 'w009', text: 'スーパーマーケット' },
  { id: 'w010', text: 'のうりんぎょぎょう' },
  { id: 'w011', text: 'リハビリテーション' },
  { id: 'w012', text: 'にゅうしゅつりょく' },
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
