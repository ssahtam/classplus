import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_QUESTION_PACKS,
  FLAG_START_PERCENT,
  FLAG_PULL_STEP_PERCENT,
  RED_GOAL_PERCENT,
  BLUE_GOAL_PERCENT,
  createInitialGameState,
  resolveTeamAnswer,
  validateQuestionDraft,
  canJoinTeam,
  assignStudentToTeam,
  shuffleTeamsEvenly,
  StudentPlayer
} from './rules';

test('preloaded question bank has all 4 required packs with valid questions', () => {
  const titles = INITIAL_QUESTION_PACKS.map((p) => p.title);
  assert.deepEqual(titles, [
    'คิดเลขเร็วประถม',
    'สุภาษิตไทยคำพังเพย',
    'ภาษาอังกฤษรอบตัว',
    'วิทยาศาสตร์น่ารู้'
  ]);
  for (const pack of INITIAL_QUESTION_PACKS) {
    assert.ok(pack.questions.length >= 6, `Pack ${pack.title} should have at least 6 questions`);
    for (const q of pack.questions) {
      const validation = validateQuestionDraft(q);
      assert.equal(validation.valid, true);
    }
  }
});

test('correct answer pulls yellow center flag 15% toward answering team', () => {
  const pack = INITIAL_QUESTION_PACKS[0];
  let state = createInitialGameState(pack.id);
  state.phase = 'playing';

  assert.equal(state.flagPosition, FLAG_START_PERCENT);

  // Red team answers correctly -> flag moves -15% (from 50% to 35%)
  const q0 = pack.questions[0];
  state = resolveTeamAnswer(state, 'red', q0.correctIndex, q0, pack.questions.length, 1000);
  assert.equal(state.flagPosition, FLAG_START_PERCENT - FLAG_PULL_STEP_PERCENT);
  assert.equal(state.redTeam.pose, 'pulling');
  assert.equal(state.redTeam.correctCount, 1);

  // Blue team answers correctly -> flag moves +15% (from 35% back to 50%)
  const q1 = pack.questions[1];
  state = resolveTeamAnswer(state, 'blue', q1.correctIndex, q1, pack.questions.length, 2000);
  assert.equal(state.flagPosition, FLAG_START_PERCENT);
  assert.equal(state.blueTeam.pose, 'pulling');
  assert.equal(state.blueTeam.correctCount, 1);
});

test('wrong answer triggers dizzy pose with spiral eyes and does not pull flag', () => {
  const pack = INITIAL_QUESTION_PACKS[0];
  let state = createInitialGameState(pack.id);
  state.phase = 'playing';

  const q0 = pack.questions[0];
  const wrongChoice = (q0.correctIndex + 1) % 4;

  state = resolveTeamAnswer(state, 'blue', wrongChoice, q0, pack.questions.length, 1500);
  assert.equal(state.flagPosition, FLAG_START_PERCENT);
  assert.equal(state.blueTeam.pose, 'dizzy');
  assert.equal(state.blueTeam.wrongCount, 1);
  assert.equal(state.blueTeam.streak, 0);
});

test('pulling flag across goal line triggers victory state and dance pose', () => {
  const pack = INITIAL_QUESTION_PACKS[0];
  let state = createInitialGameState(pack.id);
  state.phase = 'playing';

  // 3 consecutive correct pulls by Red (50 -> 35 -> 20 -> 5 <= RED_GOAL_PERCENT)
  for (let i = 0; i < 3; i++) {
    const q = pack.questions[state.questionIndex];
    state = resolveTeamAnswer(state, 'red', q.correctIndex, q, pack.questions.length, 1000 + i * 500);
  }

  assert.equal(state.flagPosition, RED_GOAL_PERCENT);
  assert.equal(state.winner, 'red');
  assert.equal(state.phase, 'gameover');
  assert.equal(state.redTeam.pose, 'victory');
  assert.equal(state.blueTeam.pose, 'defeat');

  // Verify Blue victory path as well (50 -> 65 -> 80 -> 95 >= BLUE_GOAL_PERCENT)
  let blueState = createInitialGameState(pack.id);
  blueState.phase = 'playing';
  for (let i = 0; i < 3; i++) {
    const q = pack.questions[blueState.questionIndex];
    blueState = resolveTeamAnswer(blueState, 'blue', q.correctIndex, q, pack.questions.length, 2000 + i * 500);
  }
  assert.equal(blueState.flagPosition, BLUE_GOAL_PERCENT);
  assert.equal(blueState.winner, 'blue');
  assert.equal(blueState.phase, 'gameover');
  assert.equal(blueState.blueTeam.pose, 'victory');
});

test('question draft validation rejects empty fields and accepts valid questions', () => {
  assert.equal(
    validateQuestionDraft({
      question: '',
      choices: ['A', 'B', 'C', 'D'],
      correctIndex: 0
    }).valid,
    false
  );

  assert.equal(
    validateQuestionDraft({
      question: '1 + 1 = ?',
      choices: ['1', '2', '', '4'],
      correctIndex: 1
    }).valid,
    false
  );

  assert.equal(
    validateQuestionDraft({
      question: '1 + 1 = ?',
      choices: ['1', '2', '3', '4'],
      correctIndex: 1
    }).valid,
    true
  );
});

test('team names default to ทีมแดง and ทีมฟ้า when blank and accept custom names', () => {
  const defaultState = createInitialGameState('math-speed', '   ', '');
  assert.equal(defaultState.redTeam.name, 'ทีมแดง');
  assert.equal(defaultState.blueTeam.name, 'ทีมฟ้า');

  const customState = createInitialGameState('math-speed', 'แก๊งเอ ป.4/1', 'แก๊งบี ป.4/2');
  assert.equal(customState.redTeam.name, 'แก๊งเอ ป.4/1');
  assert.equal(customState.blueTeam.name, 'แก๊งบี ป.4/2');
});

test('students cannot join a full team and teacher can shuffle teams evenly', () => {
  const maxPerTeam = 2;
  let list: StudentPlayer[] = [];

  const r1 = assignStudentToTeam(list, 'น้องเอ', 'red', maxPerTeam);
  assert.equal(r1.ok, true);
  list = r1.players;

  const r2 = assignStudentToTeam(list, 'น้องซี', 'red', maxPerTeam);
  assert.equal(r2.ok, true);
  list = r2.players;

  // Red team now has 2/2 -> full!
  assert.equal(canJoinTeam(list, 'red', maxPerTeam), false);
  const r3 = assignStudentToTeam(list, 'น้องดี', 'red', maxPerTeam);
  assert.equal(r3.ok, false);

  // Joining Blue team succeeds
  const b1 = assignStudentToTeam(list, 'น้องดี', 'blue', maxPerTeam);
  assert.equal(b1.ok, true);
  list = b1.players;

  const b2 = assignStudentToTeam(list, 'น้องอี', 'blue', maxPerTeam);
  assert.equal(b2.ok, true);
  list = b2.players;

  // Shuffle teams evenly
  const shuffled = shuffleTeamsEvenly(list, maxPerTeam);
  assert.equal(shuffled.filter((p) => p.team === 'red').length, 2);
  assert.equal(shuffled.filter((p) => p.team === 'blue').length, 2);
});

test('assignStudentToTeam prevents duplicate student names on duplicate joins and handles team switching', () => {
  const maxPerTeam = 3;
  let list: StudentPlayer[] = [];

  const r1 = assignStudentToTeam(list, 'บ', 'red', maxPerTeam);
  assert.equal(r1.ok, true);
  list = r1.players;
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'บ');
  assert.equal(list[0].team, 'red');

  // Same student sends join team again (e.g. BroadcastChannel + SSE delivery)
  const r2 = assignStudentToTeam(list, 'บ', 'red', maxPerTeam);
  assert.equal(r2.ok, true);
  list = r2.players;
  assert.equal(list.length, 1, 'Duplicate student name must NOT create multiple records');

  // Same student switches to blue team
  const r3 = assignStudentToTeam(list, 'บ', 'blue', maxPerTeam);
  assert.equal(r3.ok, true);
  list = r3.players;
  assert.equal(list.length, 1, 'Switching teams must update the existing record without duplicating');
  assert.equal(list[0].team, 'blue');
});

