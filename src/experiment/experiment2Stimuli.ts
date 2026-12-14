import type { Experiment2Stimulus, ScheduledStimulus, StimulusCondition } from './types';

type Triplet = {
  groupId: string;
  script: 'hiragana' | 'katakana';
  characterCount: number;
  moraCount: number;
  targetPosition: number;
  existing: [string, string, string];
  novel: [string, string, string];
  nonword: string;
};

// Experiment 2 candidate list. Change only these rows if the pilot revises a stimulus.
// A/B entries are [displayed text, first component, second component].
const TRIPLETS: Triplet[] = [
  { groupId: 'H01', script: 'hiragana', characterCount: 6, moraCount: 6, targetPosition: 2, existing: ['あおしんごう', 'あお', 'しんごう'], novel: ['あおばんごう', 'あお', 'ばんごう'], nonword: 'あたてんごう' },
  { groupId: 'H02', script: 'hiragana', characterCount: 6, moraCount: 6, targetPosition: 3, existing: ['せかいきろく', 'せかい', 'きろく'], novel: ['せかいてがみ', 'せかい', 'てがみ'], nonword: 'せろいかくき' },
  { groupId: 'H03', script: 'hiragana', characterCount: 7, moraCount: 7, targetPosition: 4, existing: ['けいたいでんわ', 'けいたい', 'でんわ'], novel: ['けいたいてんき', 'けいたい', 'てんき'], nonword: 'けいすいでんた' },
  { groupId: 'H04', script: 'hiragana', characterCount: 7, moraCount: 7, targetPosition: 3, existing: ['でんわばんごう', 'でんわ', 'ばんごう'], novel: ['でんわかんそう', 'でんわ', 'かんそう'], nonword: 'でんたわんごう' },
  { groupId: 'H05', script: 'hiragana', characterCount: 8, moraCount: 7, targetPosition: 3, existing: ['しゃかいもんだい', 'しゃかい', 'もんだい'], novel: ['しゃかいあんない', 'しゃかい', 'あんない'], nonword: 'しゃくいもんかい' },
  { groupId: 'H06', script: 'hiragana', characterCount: 8, moraCount: 8, targetPosition: 4, existing: ['ゆうびんばんごう', 'ゆうびん', 'ばんごう'], novel: ['ゆうびんしんごう', 'ゆうびん', 'しんごう'], nonword: 'ゆうごんばんよう' },
  { groupId: 'K01', script: 'katakana', characterCount: 6, moraCount: 6, targetPosition: 2, existing: ['ヘアスタイル', 'ヘア', 'スタイル'], novel: ['ヘアアルバム', 'ヘア', 'アルバム'], nonword: 'ヘトアイタル' },
  { groupId: 'K02', script: 'katakana', characterCount: 6, moraCount: 6, targetPosition: 3, existing: ['カレーライス', 'カレー', 'ライス'], novel: ['カレーナイフ', 'カレー', 'ナイフ'], nonword: 'カケーライレ' },
  { groupId: 'K03', script: 'katakana', characterCount: 7, moraCount: 7, targetPosition: 4, existing: ['デジタルカメラ', 'デジタル', 'カメラ'], novel: ['デジタルバナナ', 'デジタル', 'バナナ'], nonword: 'デタラルカジメ' },
  { groupId: 'K04', script: 'katakana', characterCount: 7, moraCount: 7, targetPosition: 4, existing: ['スピードアップ', 'スピード', 'アップ'], novel: ['スピードカップ', 'スピード', 'カップ'], nonword: 'スルードアッピ' },
  { groupId: 'K05', script: 'katakana', characterCount: 7, moraCount: 7, targetPosition: 3, existing: ['ゲームセンター', 'ゲーム', 'センター'], novel: ['ゲームナンバー', 'ゲーム', 'ナンバー'], nonword: 'ゲータケンセー' },
  { groupId: 'K06', script: 'katakana', characterCount: 8, moraCount: 8, targetPosition: 5, existing: ['クリスマスカード', 'クリスマス', 'カード'], novel: ['クリスマスノート', 'クリスマス', 'ノート'], nonword: 'クスカスマリード' },
];

const COMBINING_KANA = /[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]/;
const TYPES: Record<StimulusCondition, Experiment2Stimulus['stimulusType']> = {
  A: 'existing_compound', B: 'novel_compound', C: 'nonword',
};

export function splitMora(text: string): string[] {
  const morae: string[] = [];
  for (const character of text) {
    if (COMBINING_KANA.test(character) && morae.length > 0) {
      morae[morae.length - 1] += character;
    } else {
      morae.push(character);
    }
  }
  return morae;
}

function makeStimulus(row: Triplet, condition: StimulusCondition): Experiment2Stimulus {
  const parts = condition === 'A' ? row.existing : condition === 'B' ? row.novel : null;
  const text = parts?.[0] ?? row.nonword;
  const moraSequence = splitMora(text);
  const targetCharacterPosition = moraSequence.slice(0, row.targetPosition).join('').length;
  return {
    id: `${row.groupId}_${condition}`,
    groupId: row.groupId,
    condition,
    stimulusType: TYPES[condition],
    text,
    script: row.script,
    characterCount: row.characterCount,
    moraCount: row.moraCount,
    moraSequence,
    targetPosition: row.targetPosition,
    targetCharacterPosition,
    structuralBoundaryPositions: condition === 'C' ? [] : [row.targetPosition],
    boundaryType: condition === 'A' ? 'existing' : condition === 'B' ? 'hypothesized' : 'matched_only',
    targetParity: row.targetPosition % 2 === 0 ? 'even' : 'odd',
    component1: parts?.[1] ?? null,
    component2: parts?.[2] ?? null,
  };
}

export const EXPERIMENT2_STIMULI: Experiment2Stimulus[] = TRIPLETS.flatMap((row) =>
  (['A', 'B', 'C'] as const).map((condition) => makeStimulus(row, condition)));

export function validateExperiment2Stimuli(stimuli = EXPERIMENT2_STIMULI): void {
  if (stimuli.length !== 36 || new Set(stimuli.map((item) => item.id)).size !== 36) {
    throw new Error('Experiment 2 requires 36 unique stimuli');
  }
  for (const row of TRIPLETS) {
    const group = stimuli.filter((item) => item.groupId === row.groupId);
    if (group.length !== 3 || group.map((item) => item.condition).sort().join('') !== 'ABC') {
      throw new Error(`Invalid matched triplet: ${row.groupId}`);
    }
    for (const item of group) {
      if (item.text.length !== row.characterCount || item.moraSequence.length !== row.moraCount
        || item.targetPosition < 1 || item.targetPosition >= item.moraCount
        || item.script !== row.script || item.moraSequence.join('') !== item.text
        || item.targetCharacterPosition !== item.moraSequence.slice(0, item.targetPosition).join('').length
        || (item.condition === 'C' && (item.structuralBoundaryPositions.length !== 0 || item.component1 !== null || item.component2 !== null))
        || (item.condition !== 'C' && (item.component1 ?? '') + (item.component2 ?? '') !== item.text)) {
        throw new Error(`Invalid stimulus metadata: ${item.id}`);
      }
    }
    if (new Set(group.map((item) => item.moraSequence[0])).size !== 1) {
      throw new Error(`Initial mora differs in ${row.groupId}`);
    }
  }
}

validateExperiment2Stimuli();

const CONDITION_ORDERS: StimulusCondition[][] = [
  ['A', 'B', 'C'], ['A', 'C', 'B'], ['B', 'A', 'C'],
  ['B', 'C', 'A'], ['C', 'A', 'B'], ['C', 'B', 'A'],
];

export function counterbalanceIndexForSubject(subjectId: string): number {
  const digits = subjectId.match(/(\d+)$/)?.[1];
  if (digits) return (Number(digits) - 1 + 6) % 6;
  let hash = 2166136261;
  for (const character of subjectId) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return (hash >>> 0) % 6;
}

function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function sharedComponent(left: Experiment2Stimulus, right: Experiment2Stimulus): boolean {
  const components = [left.component1, left.component2].filter(Boolean);
  return components.some((component) => component === right.component1 || component === right.component2);
}

function orderPenalty(block: ScheduledStimulus[], previous: ScheduledStimulus[]): number {
  let penalty = 0;
  const sequence = [...previous, ...block];
  for (let index = previous.length; index < sequence.length; index += 1) {
    if (index >= 1 && sharedComponent(sequence[index - 1], sequence[index])) penalty += 10;
    if (index >= 2 && sequence[index - 2].condition === sequence[index - 1].condition
      && sequence[index - 1].condition === sequence[index].condition) penalty += 5;
  }
  return penalty;
}

const MIN_INTERVENING_STIMULI = 5;

function shuffleBlock(block: ScheduledStimulus[], previous: ScheduledStimulus[], rng: () => number) {
  // Each group occurs once per block. With fewer than six test groups, use
  // the largest feasible gap. At most block.length - 1 groups can be blocked.
  const gap = Math.min(MIN_INTERVENING_STIMULI, block.length - 1);
  const remaining = [...block];
  const ordered: ScheduledStimulus[] = [];
  while (remaining.length) {
    // Groups already drawn in this block have been removed from remaining.
    const recent = previous.slice(Math.max(0, previous.length + ordered.length - gap));
    const eligible = remaining.filter((item) => !recent.some((prev) => prev.groupId === item.groupId));
    const next = eligible[Math.floor(rng() * eligible.length)];
    ordered.push(next);
    remaining.splice(remaining.indexOf(next), 1);
  }
  return ordered;
}

export function createExperiment2Order(subjectId: string, seed: number, testGroupIds?: string[]): {
  counterbalanceIndex: number;
  trials: ScheduledStimulus[];
} {
  const selectedGroups = testGroupIds ? new Set(testGroupIds) : null;
  if (selectedGroups && (selectedGroups.size === 0 || [...selectedGroups].some((groupId) =>
    !EXPERIMENT2_STIMULI.some((stimulus) => stimulus.groupId === groupId)))) {
    throw new Error('Unknown Experiment 2 test group');
  }
  const counterbalanceIndex = counterbalanceIndexForSubject(subjectId);
  const conditionOrder = CONDITION_ORDERS[counterbalanceIndex];
  const blocks: ScheduledStimulus[][] = [[], [], []];
  for (const stimulus of EXPERIMENT2_STIMULI) {
    if (selectedGroups && !selectedGroups.has(stimulus.groupId)) continue;
    const groupNumber = Number(stimulus.groupId.slice(1)) - 1;
    const conditionOffset = conditionOrder.indexOf(stimulus.condition);
    const blockIndex = (conditionOffset + groupNumber % 3) % 3 + 1;
    blocks[blockIndex - 1].push({ ...stimulus, blockIndex });
  }
  const rng = makeRng(seed);
  const trials: ScheduledStimulus[] = [];
  for (const block of blocks) {
    const previous = trials.slice(-MIN_INTERVENING_STIMULI);
    let best = shuffleBlock(block, previous, rng);
    let bestPenalty = orderPenalty(best, previous);
    for (let attempt = 0; attempt < 200 && bestPenalty > 0; attempt += 1) {
      const candidate = shuffleBlock(block, previous, rng);
      const penalty = orderPenalty(candidate, previous);
      if (penalty < bestPenalty) {
        best = candidate;
        bestPenalty = penalty;
      }
    }
    trials.push(...best);
  }
  return { counterbalanceIndex, trials };
}
