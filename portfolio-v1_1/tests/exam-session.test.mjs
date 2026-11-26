import assert from "node:assert/strict";
import test from "node:test";
import { createPracticeRound } from "../js/exam-session.mjs";

test("a round includes each bank entry once and leaves the source order alone", () => {
  const first = { prompt: "A", answer: "1" };
  const second = { prompt: "B", answer: "2" };
  const bank = { questions: [first, second], templates: [() => ({ prompt: "C", answer: "3" })] };
  const round = createPracticeRound(bank, () => 0);

  assert.deepEqual(round.map(question => question.prompt), ["B", "C", "A"]);
  assert.deepEqual(bank.questions, [first, second]);
});

test("each new round generates its own paired prompt and answer", () => {
  const bank = {
    questions: [],
    templates: [integer => {
      const value = integer(2, 8);
      return { prompt: String(value), answer: String(value * 2) };
    }],
  };

  assert.deepEqual(createPracticeRound(bank, () => 0), [{ prompt: "2", answer: "4" }]);
  assert.deepEqual(createPracticeRound(bank, () => 0.99), [{ prompt: "8", answer: "16" }]);
});
