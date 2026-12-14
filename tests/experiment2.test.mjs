import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EXPERIMENT2_STIMULI, createExperiment2Order, splitMora,
} from '../src/experiment/experiment2Stimuli.ts';
import { buildPositionResults } from '../src/experiment/positionResults.ts';
import { createPausesCsvBlob, createPositionsCsvBlob, createResultsCsvBlob, createResultsJsonBlob } from '../src/experiment/results.ts';

const EXPECTED_TRIPLETS = [
  ['H01', 'あおしんごう', 'あおばんごう', 'あたてんごう'],
  ['H02', 'せかいきろく', 'せかいてがみ', 'せろいかくき'],
  ['H03', 'けいたいでんわ', 'けいたいてんき', 'けいすいでんた'],
  ['H04', 'でんわばんごう', 'でんわかんそう', 'でんたわんごう'],
  ['H05', 'しゃかいもんだい', 'しゃかいあんない', 'しゃくいもんかい'],
  ['H06', 'ゆうびんばんごう', 'ゆうびんしんごう', 'ゆうごんばんよう'],
  ['K01', 'ヘアスタイル', 'ヘアアルバム', 'ヘトアイタル'],
  ['K02', 'カレーライス', 'カレーナイフ', 'カケーライレ'],
  ['K03', 'デジタルカメラ', 'デジタルバナナ', 'デタラルカジメ'],
  ['K04', 'スピードアップ', 'スピードカップ', 'スルードアッピ'],
  ['K05', 'ゲームセンター', 'ゲームナンバー', 'ゲータケンセー'],
  ['K06', 'クリスマスカード', 'クリスマスノート', 'クスカスマリード'],
];

test('all 36 supplied stimuli and matched metadata are valid', () => {
  assert.deepEqual(EXPERIMENT2_STIMULI.map((item) => [item.id, item.text]),
    EXPECTED_TRIPLETS.flatMap(([group, a, b, c]) => [
      [`${group}_A`, a], [`${group}_B`, b], [`${group}_C`, c],
    ]));
  assert.equal(EXPERIMENT2_STIMULI.length, 36);
  assert.equal(new Set(EXPERIMENT2_STIMULI.map((item) => item.id)).size, 36);
  for (const condition of ['A', 'B', 'C']) {
    const items = EXPERIMENT2_STIMULI.filter((item) => item.condition === condition);
    assert.equal(items.length, 12);
    assert.equal(items.filter((item) => item.script === 'hiragana').length, 6);
    assert.equal(items.filter((item) => item.script === 'katakana').length, 6);
    assert.deepEqual([6, 7, 8].map((count) => items.filter((item) => item.moraCount === count).length), [4, 6, 2]);
    assert.equal(items.filter((item) => item.targetParity === 'odd').length, 6);
  }
  for (const groupId of new Set(EXPERIMENT2_STIMULI.map((item) => item.groupId))) {
    const group = EXPERIMENT2_STIMULI.filter((item) => item.groupId === groupId);
    assert.deepEqual(group.map((item) => item.condition).sort(), ['A', 'B', 'C']);
    assert.equal(new Set(group.map((item) => item.characterCount)).size, 1);
    assert.equal(new Set(group.map((item) => item.moraCount)).size, 1);
    assert.equal(new Set(group.map((item) => item.moraSequence[0])).size, 1);
    assert.equal(new Set(group.map((item) => item.targetPosition)).size, 1);
  }
  assert.deepEqual(splitMora('しゃかいもんだい'), ['しゃ', 'か', 'い', 'も', 'ん', 'だ', 'い']);
  for (const item of EXPERIMENT2_STIMULI.filter((stimulus) => stimulus.groupId === 'H05')) {
    assert.equal(item.characterCount, 8);
    assert.equal(item.moraCount, 7);
    assert.equal(item.targetCharacterPosition, 4);
  }
});

test('triplets stay spaced across block boundaries for all six counterbalance orders and short tests', () => {
  const groups = [...new Set(EXPERIMENT2_STIMULI.map((item) => item.groupId))];
  for (let subject = 1; subject <= 6; subject += 1) {
    for (let seed = 0; seed < 100; seed += 1) {
      for (const count of [1, 2, 5, 6, 7, 12]) {
        const selected = count === 12 ? undefined : groups.slice(0, count);
        const { trials } = createExperiment2Order(`S${subject}`, seed, selected);
        assert.equal(new Set(trials.map((item) => item.id)).size, count * 3);
        const lastIndex = new Map();
        for (const [index, { groupId }] of trials.entries()) {
          if (lastIndex.has(groupId)) {
            const intervening = index - lastIndex.get(groupId) - 1;
            assert.ok(intervening >= Math.min(5, count - 1),
              `S${subject}, seed ${seed}, ${count} groups, ${groupId} at trial ${index + 1}`);
          }
          lastIndex.set(groupId, index);
        }
      }
    }
  }
});

test('many seeds preserve the block constraints and adjacency goals', () => {
  for (let seed = 0; seed < 100; seed += 1) {
    const { trials } = createExperiment2Order('S001', seed);
    for (let index = 2; index < trials.length; index += 1) {
      assert.ok(!(trials[index].condition === trials[index - 1].condition
        && trials[index - 1].condition === trials[index - 2].condition), `seed ${seed}, trial ${index + 1}`);
    }
    for (const blockIndex of [1, 2, 3]) {
      const block = trials.filter((item) => item.blockIndex === blockIndex);
      for (let index = 2; index < block.length; index += 1) {
        assert.ok(!(block[index].condition === block[index - 1].condition
          && block[index - 1].condition === block[index - 2].condition), `seed ${seed}, block ${blockIndex}`);
      }
    }
  }
});

test('blocks are balanced, unique and counterbalanced across six sequential IDs', () => {
  const orders = new Set();
  for (let subject = 1; subject <= 6; subject += 1) {
    const id = `S${String(subject).padStart(3, '0')}`;
    const { trials } = createExperiment2Order(id, 12345);
    assert.equal(trials.length, 36);
    assert.equal(new Set(trials.map((item) => item.id)).size, 36);
    assert.deepEqual(createExperiment2Order(id, 12345).trials.map((item) => item.id), trials.map((item) => item.id));
    for (const blockIndex of [1, 2, 3]) {
      const block = trials.filter((item) => item.blockIndex === blockIndex);
      assert.equal(block.length, 12);
      for (const condition of ['A', 'B', 'C']) {
        const category = block.filter((item) => item.condition === condition);
        assert.equal(category.length, 4);
        assert.equal(category.filter((item) => item.script === 'hiragana').length, 2);
        assert.equal(category.filter((item) => item.script === 'katakana').length, 2);
      }
      for (let index = 2; index < block.length; index += 1) {
        assert.ok(!(block[index].condition === block[index - 1].condition
          && block[index - 1].condition === block[index - 2].condition));
      }
    }
    for (const groupId of new Set(trials.map((item) => item.groupId))) {
      assert.equal(new Set(trials.filter((item) => item.groupId === groupId).map((item) => item.blockIndex)).size, 3);
    }
    orders.add(trials.filter((item) => item.groupId === 'H01')
      .sort((a, b) => a.blockIndex - b.blockIndex).map((item) => item.condition).join(''));
  }
  assert.equal(orders.size, 6);
});

test('H01 and H02 test run keeps six unique trials without changing the full stimulus list', () => {
  const { trials } = createExperiment2Order('TEST001', 12345, ['H01', 'H02']);
  assert.equal(EXPERIMENT2_STIMULI.length, 36);
  assert.equal(trials.length, 6);
  assert.equal(new Set(trials.map((item) => item.id)).size, 6);
  assert.deepEqual([...new Set(trials.map((item) => item.groupId))].sort(), ['H01', 'H02']);
  for (const blockIndex of [1, 2, 3]) {
    assert.equal(trials.filter((item) => item.blockIndex === blockIndex).length, 2);
  }
  assert.throws(() => createExperiment2Order('TEST001', 12345, ['H99']));
});

test('nonword target position is never marked as a structural boundary', () => {
  const nonword = EXPERIMENT2_STIMULI.find((item) => item.id === 'H04_C');
  assert.ok(nonword);
  const annotation = {
    startS: 1, endS: 1.3, durationMs: 300, source: 'energy', decision: 'confirmed',
    reason: 'hesitation', note: '', pauseMoraPosition: 3, readingError: null, selfRepair: null,
  };
  const positions = buildPositionResults(nonword, 'complete', [annotation]);
  assert.equal(positions.length, 6);
  assert.deepEqual(positions[2], {
    moraPosition: 3, isTargetPosition: true, isStructuralBoundary: false,
    isEvenMora: false, pauseStatus: 'present',
  });
  assert.equal(positions[0].pauseStatus, 'absent');
  assert.equal(buildPositionResults(nonword, 'uncertain', [annotation])[0].pauseStatus, 'indeterminate');
  assert.equal(buildPositionResults(nonword, 'analysis_failed', [])[2].pauseStatus, 'indeterminate');
  assert.equal(buildPositionResults(nonword, 'complete', [{ ...annotation, readingError: true }])[0].pauseStatus, 'indeterminate');
});

test('trial, pause and position exports keep nonword target distinct from structural boundary', async () => {
  const stimulus = EXPERIMENT2_STIMULI.find((item) => item.id === 'H04_C');
  assert.ok(stimulus);
  const annotation = {
    startS: 1, endS: 1.3, durationMs: 300, source: 'manual', decision: 'confirmed',
    reason: 'intentional', note: 'reported by participant', pauseMoraPosition: 3,
    readingError: false, selfRepair: false,
  };
  const positions = buildPositionResults(stimulus, 'complete', [annotation]);
  const trial = {
    mode: 'main', practiceType: 'none', trialIndex: 1, stimulusId: stimulus.id,
    stimulusText: stimulus.text, stimulusScript: stimulus.script, length: stimulus.characterCount,
    stimulusMetadata: stimulus, blockIndex: 2, priorExposure: 'no', meaningKnowledge: 'unknown',
    rtKeyMs: 1200, meaningRtMs: null, audioFile: 'trial_001_reading.webm',
    meaningAudioFile: null,
    responses: {
      familiarity: 1, confidence: 1, listeningFreq: 1, speakingFreq: 1,
      paperReadingFreq: 1, handwritingFreq: 1, screenReadingFreq: 1, digitalInputFreq: 1,
    },
    pauseReview: {
      status: 'reviewed', analysis: null, annotations: [annotation], error: null,
      confirmedAtIso: '2026-01-01T00:00:00Z', recordingAssessment: 'complete', positions,
    },
  };
  const meta = { subjectId: 'S001', randomSeed: 42 };
  const json = JSON.parse(await createResultsJsonBlob(meta, null, [], [trial]).text());
  assert.equal(json.mainTrials[0].stimulusMetadata.boundaryType, 'matched_only');
  assert.deepEqual(json.mainTrials[0].stimulusMetadata.structuralBoundaryPositions, []);
  assert.equal(json.mainTrials[0].meaningAudioFile, null);
  const trialCsv = await createResultsCsvBlob(meta, [], [trial]).text();
  assert.match(trialCsv, /"H04_C"/);
  assert.match(trialCsv, /"unknown"/);
  const pauseCsv = await createPausesCsvBlob(meta, [trial]).text();
  assert.match(pauseCsv, /"manual","3","true","false","false"/);
  const positionCsv = await createPositionsCsvBlob(meta, [trial]).text();
  assert.match(positionCsv, /"3","true","false","false","present"/);
  assert.equal(positionCsv.trim().split('\n').length, 7);
});
