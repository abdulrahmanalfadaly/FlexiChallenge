/* Run from the project folder with: node --test */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const LOGIC = require("../logic.js");

global.window = {};
require("../data.js");
const CATALOG = global.window.FLEXI_GRADE_CATALOG;
const QUESTIONS = CATALOG.flatMap((grade) => grade.questions);

const CHOICE = { id: "c", type: "choice", subject: "Math", prompt: "?", options: ["right", "a", "b"], answer: 0, explanation: "" };

function newRun() {
	return {
		currentGrade: 1, currentAttempts: 0, score: 0, firstTry: 0, currentStreak: 0, bestStreak: 0,
		wrongAttempts: 0, answerLog: [], missedQuestions: []
	};
}

test("the bank has 12 grades that each cover every subject", () => {
	assert.deepEqual(CATALOG.map((grade) => grade.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
	CATALOG.forEach((grade) => {
		assert.equal(grade.questions.length, 8, `Grade ${grade.id}`);
		assert.deepEqual([...new Set(grade.questions.map((question) => question.subject))].sort(), ["English", "Math", "Science"]);
	});
	assert.equal(new Set(QUESTIONS.map((question) => question.id)).size, QUESTIONS.length);
});

test("every question can be answered and has no duplicate options", () => {
	QUESTIONS.forEach((question) => {
		assert.ok(question.prompt && question.explanation, question.id);
		if (question.type === "choice") {
			assert.ok(question.options[question.answer], question.id);
			assert.equal(new Set(question.options).size, question.options.length, question.id);
		}
		if (question.type === "fill") {
			assert.ok(LOGIC.evaluateAnswer(question, question.answers[0]).correct, question.id);
		}
		if (question.type === "match") {
			assert.equal(new Set(question.choices).size, question.pairs.length, question.id);
			assert.ok(LOGIC.evaluateAnswer(question, question.pairs.map((pair) => pair.answer)).correct, question.id);
		}
	});
});

test("a run picks four questions covering every subject", () => {
	CATALOG.forEach((grade) => {
		for (let round = 0; round < 50; round += 1) {
			const picked = LOGIC.pickQuestions(grade.questions);
			assert.equal(new Set(picked).size, 4);
			assert.equal(new Set(picked.map((question) => question.subject)).size, 3);
		}
	});
});

test("the next player gets at most one repeated question per grade", () => {
	CATALOG.forEach((grade) => {
		for (let round = 0; round < 50; round += 1) {
			const first = LOGIC.pickQuestions(grade.questions).map((question) => question.id);
			const second = LOGIC.pickQuestions(grade.questions, 4, first).map((question) => question.id);
			assert.ok(second.filter((id) => first.includes(id)).length <= 1);
		}
	});
});

test("a grade with fewer than four questions uses them all", () => {
	assert.equal(LOGIC.pickQuestions([CHOICE]).length, 1);
});

test("shuffling keeps the right answer and spreads it over the positions", () => {
	const positions = [0, 0, 0];
	for (let round = 0; round < 3000; round += 1) {
		const prepared = LOGIC.prepareQuestion(CHOICE);
		assert.equal(prepared.options[prepared.answer], "right");
		positions[prepared.answer] += 1;
	}
	positions.forEach((count) => assert.ok(count > 800, positions.join()));
	assert.deepEqual(CHOICE.options, ["right", "a", "b"]);
});

test("match choices are never listed in the order of the answers", () => {
	QUESTIONS.filter((question) => question.type === "match").forEach((question) => {
		for (let round = 0; round < 50; round += 1) {
			const { choices } = LOGIC.prepareQuestion(question);
			assert.notDeepEqual(choices, question.pairs.map((pair) => pair.answer));
			assert.deepEqual(choices.slice().sort(), question.choices.slice().sort());
		}
	});
});

test("typed answers accept harmless differences only", () => {
	const number = { type: "fill", inputMode: "decimal", answers: ["0.75"] };
	[".75", "0.750", " 0.75. "].forEach((value) => assert.ok(LOGIC.evaluateAnswer(number, value).correct, value));
	["75", "0.7", "abc"].forEach((value) => assert.ok(!LOGIC.evaluateAnswer(number, value).correct, value));
	const word = { type: "fill", inputMode: "text", answers: ["star"] };
	assert.ok(LOGIC.evaluateAnswer(word, " STAR. ").correct);
	assert.equal(LOGIC.evaluateAnswer(word, "  ").answered, false);
	assert.equal(LOGIC.evaluateAnswer(CHOICE, null).answered, false);
});

test("points drop with each attempt and streaks add a bonus", () => {
	const points = [0, 1, 2, 5].map((attempts) => LOGIC.recordCorrect({ ...newRun(), currentAttempts: attempts }, CHOICE).points);
	assert.deepEqual(points, [3, 2, 1, 1]);

	const run = newRun();
	const streak = ["a", "b", "c", "d"].map((id) => LOGIC.recordCorrect(run, { ...CHOICE, id }).points);
	assert.deepEqual(streak, [3, 3, 4, 4]);
	assert.equal(run.score, 14);
	assert.equal(run.bestStreak, 4);
});

test("skipping scores nothing, ends the streak, and is logged once", () => {
	const run = newRun();
	LOGIC.recordCorrect(run, { ...CHOICE, id: "first" });
	LOGIC.recordSkipped(run, CHOICE, 0);
	LOGIC.recordSkipped(run, CHOICE, 0);
	assert.equal(run.score, 3);
	assert.equal(run.firstTry, 1);
	assert.equal(run.currentStreak, 0);
	assert.equal(run.answerLog.length, 2);
	assert.equal(run.missedQuestions.length, 0);
});

test("the leaderboard separates tracks and starting grades", () => {
	const rows = [
		{ mode: "challenge", startGrade: 1, score: 150, grades: 12, ms: 5 },
		{ mode: "challenge", gradeLabel: "Grades 10-12", score: 40, grades: 3, ms: 5 },
		{ mode: "practice", startGrade: 10, score: 14, grades: 1, ms: 5 }
	];
	assert.deepEqual(LOGIC.leaderboardGroups(rows), ["practice:10", "challenge:1", "challenge:10"]);
	assert.equal(LOGIC.groupLabel("practice:10"), "Normal Track - Grade 10");

	const crowd = Array.from({ length: 40 }, (_, score) => ({ mode: "practice", startGrade: 3, score, grades: 1, ms: 5 }));
	const kept = LOGIC.trimLeaderboard([...rows, ...crowd]);
	assert.equal(kept.length, 3 + LOGIC.LEADERBOARD_LIMIT);
	assert.equal(LOGIC.rankRows([{ score: 5, grades: 1, ms: 9 }, { score: 5, grades: 1, ms: 2 }])[0].ms, 2);
});

test("updated default questions reach grades that were not edited", () => {
	const grade = (id, title) => ({ id, title });
	const before = [grade(1, "old"), grade(2, "old")];
	const after = [grade(1, "new"), grade(2, "new")];
	const merged = LOGIC.mergeCatalog([grade(1, "old"), grade(2, "edited")], LOGIC.catalogBase(before), after);
	assert.deepEqual(merged.catalog.map((item) => item.title), ["new", "edited"]);
	assert.deepEqual(merged.stale, [2]);

	const same = LOGIC.mergeCatalog([grade(1, "edited"), grade(2, "old")], LOGIC.catalogBase(before), before);
	assert.deepEqual(same.stale, []);
	assert.equal(same.catalog[0].title, "edited");

	// Banks saved by earlier versions do not say which defaults they came from.
	assert.deepEqual(LOGIC.mergeCatalog([grade(1, "old")], {}, after).stale, [1]);
});
