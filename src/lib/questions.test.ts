import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  canHaveQuestions,
  cleanText,
  firstName,
  openMine,
  questionProblem,
  readQuestions,
  sortQuestions,
  type TripQuestion,
} from './questions.ts';

const U = '3f2b6a9e-1c4d-4e5f-8a7b-9c0d1e2f3a4b';
const V = '4f2b6a9e-1c4d-4e5f-8a7b-9c0d1e2f3a4b';

test('text is one paragraph without invisible characters', () => {
  assert.equal(cleanText('  How far\n\nahead\u200b to   book?\u202e ', 500), 'How far ahead to book?');
  assert.equal(cleanText('a'.repeat(600), 500).length, 500);
});

test('questions need words, a sane length, and no links', () => {
  assert.equal(questionProblem('  '), 'Write a question first.');
  assert.equal(questionProblem('Is the ferry worth it?'), null);
  assert.match(questionProblem('a'.repeat(501)) ?? '', /under 500/);
  for (const spam of ['visit https://x.y', 'go to www.deals', 'cheap at bestdeals.com today']) {
    assert.equal(questionProblem(spam), 'Questions can’t contain links.');
  }
  // A full stop between words isn't a link.
  assert.equal(questionProblem('We loved it.Would you go back?'), null);
});

test('only account trips and built-in examples can take questions', () => {
  assert.ok(canHaveQuestions(U));
  assert.ok(canHaveQuestions('t-croatia-justin'));
  assert.ok(!canHaveQuestions('croatia-split-hvar'));
  assert.ok(!canHaveQuestions("t-x'; drop table"));
});

test('server rows are checked field by field', () => {
  const s = readQuestions({
    open: true,
    answerer: 'yes',
    questions: [
      { id: U, body: 'Ferry?', answer: 'Book a week ahead.', answered_at: '2026-12-02T00:00:00Z', created_at: '2026-12-01T00:00:00Z', asker: 'Bea', mine: true },
      { id: 'not-a-uuid', body: 'x', created_at: '2026-12-01T00:00:00Z' },
      { id: V, body: 42, created_at: '2026-12-01T00:00:00Z' },
      null,
    ],
  });
  assert.equal(s.open, true);
  assert.equal(s.answerer, false);
  assert.equal(s.questions.length, 1);
  assert.equal(s.questions[0].answer, 'Book a week ahead.');
  assert.deepEqual(readQuestions(null), { open: false, answerer: false, questions: [] });
});

const q = (id: string, created: string, answer?: string, mine = false): TripQuestion => ({
  id,
  body: id,
  createdAt: created,
  answer,
  answeredAt: answer ? created : undefined,
  asker: 'A',
  mine,
});

test('visitors see answered questions first; the traveler sees waiting ones first, oldest first', () => {
  const qs = [q('new-open', '2026-12-05'), q('old-open', '2026-12-01'), q('answered', '2026-12-03', 'yes')];
  assert.deepEqual(sortQuestions(qs, false).map((x) => x.id), ['answered', 'new-open', 'old-open']);
  assert.deepEqual(sortQuestions(qs, true).map((x) => x.id), ['old-open', 'new-open', 'answered']);
});

test('counts your own questions still waiting', () => {
  assert.equal(openMine([q('a', '1', undefined, true), q('b', '1', 'x', true), q('c', '1')]), 1);
});

test('first names', () => {
  assert.equal(firstName(' Maya Lopez '), 'Maya');
  assert.equal(firstName(''), 'the traveler');
});
