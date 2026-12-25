/* Flexi OSSD Challenge - game rules with no page access, so tests/ can check them */
(function (root, factory) {
	"use strict";

	const logic = factory();
	if (typeof module === "object" && module.exports) module.exports = logic;
	else root.FLEXI_LOGIC = logic;
})(typeof window === "undefined" ? globalThis : window, function () {
	"use strict";

	const QUESTIONS_PER_GRADE = 4;
	const LEADERBOARD_LIMIT = 25;

	/* Picking and shuffling */

	function shuffle(items, random = Math.random) {
		const result = items.slice();
		for (let index = result.length - 1; index > 0; index -= 1) {
			const other = Math.floor(random() * (index + 1));
			[result[index], result[other]] = [result[other], result[index]];
		}
		return result;
	}

	// One question per subject first, then any others. Questions the previous player saw go last.
	function pickQuestions(questions, count = QUESTIONS_PER_GRADE, recentIds = [], random = Math.random) {
		const shuffled = shuffle(questions, random);
		const ordered = [
			...shuffled.filter((question) => !recentIds.includes(question.id)),
			...shuffled.filter((question) => recentIds.includes(question.id))
		];
		const subjects = new Set();
		const firstOfSubject = ordered.filter((question) => {
			if (subjects.has(question.subject)) return false;
			subjects.add(question.subject);
			return true;
		});
		const others = ordered.filter((question) => !firstOfSubject.includes(question));
		return shuffle([...firstOfSubject, ...others].slice(0, count), random);
	}

	// Returns a copy with shuffled options, so the bank can list answers in any order.
	function prepareQuestion(question, random = Math.random) {
		if (question.type === "choice") {
			const order = shuffle(question.options.map((_, index) => index), random);
			return {
				...question,
				options: order.map((index) => question.options[index]),
				answer: order.indexOf(question.answer)
			};
		}

		if (question.type === "match") {
			const choices = shuffle(question.choices, random);
			const givesAwayAnswers = question.pairs.every((pair, index) => pair.answer === choices[index]);
			if (givesAwayAnswers) choices.push(choices.shift());
			return { ...question, choices };
		}

		return { ...question };
	}

	/* Answers and scoring */

	function normalizeText(value) {
		return String(value || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
	}

	function toNumber(value) {
		const text = normalizeText(value).replace(/,/g, "");
		return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
	}

	function isFillCorrect(question, value) {
		const answer = normalizeText(value);
		const isNumeric = question.inputMode === "numeric" || question.inputMode === "decimal";
		return question.answers.some((expected) => {
			if (normalizeText(expected) === answer) return true;
			return isNumeric && toNumber(answer) !== null && toNumber(answer) === toNumber(expected);
		});
	}

	// value: option index for choice, text for fill, list of texts for match.
	function evaluateAnswer(question, value) {
		if (question.type === "choice") {
			if (value === null) {
				return { answered: false, correct: false, message: "Pick one option before checking." };
			}
			return {
				answered: true,
				correct: value === question.answer,
				message: "Read the question once more and pick again."
			};
		}

		if (question.type === "fill") {
			if (!normalizeText(value)) {
				return { answered: false, correct: false, message: "Type an answer before checking." };
			}
			return {
				answered: true,
				correct: isFillCorrect(question, value),
				message: "Check your number or spelling."
			};
		}

		if (question.type === "match") {
			if (value.some((item) => !normalizeText(item))) {
				return { answered: false, correct: false, message: "Complete every match before checking." };
			}
			return {
				answered: true,
				correct: question.pairs.every((pair, index) => normalizeText(pair.answer) === normalizeText(value[index])),
				message: "Look at each pair again. At least one needs to change."
			};
		}

		return { answered: false, correct: false, message: "This question type is not ready yet." };
	}

	function answerLabel(question) {
		if (question.type === "choice") return question.options[question.answer];
		if (question.type === "fill") return question.answers[0];
		if (question.type === "match") {
			return question.pairs.map((pair) => `${pair.label}: ${pair.answer}`).join("; ");
		}
		return "See explanation";
	}

	// 3 points first try, 2 on the second, then 1, plus 1 from the third first-try answer in a row.
	function recordCorrect(run, question) {
		const attemptsBefore = run.currentAttempts;
		const firstTry = attemptsBefore === 0;
		const basePoints = Math.max(1, 3 - attemptsBefore);
		let streakBonus = 0;

		if (firstTry) {
			run.firstTry += 1;
			run.currentStreak += 1;
			run.bestStreak = Math.max(run.bestStreak, run.currentStreak);
			streakBonus = run.currentStreak >= 3 ? 1 : 0;
		} else {
			run.currentStreak = 0;
			run.missedQuestions.push({
				grade: run.currentGrade,
				questionId: question.id,
				subject: question.subject,
				prompt: question.prompt,
				answer: answerLabel(question),
				explanation: question.explanation,
				attempts: attemptsBefore + 1
			});
		}

		const points = basePoints + streakBonus;
		run.score += points;
		run.answerLog.push({
			grade: run.currentGrade,
			questionId: question.id,
			subject: question.subject,
			prompt: question.prompt,
			firstTry,
			attempts: attemptsBefore + 1,
			basePoints,
			streakBonus,
			points
		});
		return { firstTry, streakBonus, points };
	}

	function recordWrong(run) {
		run.currentAttempts += 1;
		run.wrongAttempts += 1;
		run.currentStreak = 0;
	}

	function isLogged(run, question) {
		return run.answerLog.some((item) => item.grade === run.currentGrade && item.questionId === question.id);
	}

	// Skipped prompts are logged separately: no points, no first-try credit, and the streak ends.
	function recordSkipped(run, question, attempts) {
		if (isLogged(run, question)) return;
		run.currentStreak = 0;
		run.answerLog.push({
			grade: run.currentGrade,
			questionId: question.id,
			subject: question.subject,
			prompt: question.prompt,
			firstTry: false,
			adminSkipped: true,
			attempts,
			basePoints: 0,
			streakBonus: 0,
			points: 0
		});
	}

	/* Leaderboard: runs only compete with the same track and starting grade */

	function modeName(mode) {
		return mode === "practice" ? "Normal Track" : "Fast Track";
	}

	function rowStartGrade(row) {
		// Rows saved before startGrade existed only have a label such as "Grades 3-12".
		return Number(row.startGrade) || Number((String(row.gradeLabel || "").match(/\d+/) || [0])[0]);
	}

	function groupKey(mode, startGrade) {
		return `${mode === "practice" ? "practice" : "challenge"}:${startGrade}`;
	}

	function rowGroup(row) {
		return groupKey(row.mode, rowStartGrade(row));
	}

	function groupLabel(key) {
		const [mode, grade] = key.split(":");
		return mode === "practice" ? `${modeName(mode)} - Grade ${grade}` : `${modeName(mode)} - from Grade ${grade}`;
	}

	function rankRows(rows) {
		return rows.slice().sort((a, b) => b.score - a.score || b.grades - a.grades || a.ms - b.ms);
	}

	function trimLeaderboard(rows) {
		const kept = {};
		return rankRows(rows).filter((row) => {
			const key = rowGroup(row);
			kept[key] = (kept[key] || 0) + 1;
			return kept[key] <= LEADERBOARD_LIMIT;
		});
	}

	function leaderboardGroups(rows) {
		return [...new Set(rows.map(rowGroup))].sort((a, b) => {
			const [modeA, gradeA] = a.split(":");
			const [modeB, gradeB] = b.split(":");
			return modeB.localeCompare(modeA) || Number(gradeA) - Number(gradeB);
		});
	}

	/* Saved question bank */

	function catalogBase(defaults) {
		return Object.fromEntries(defaults.map((grade) => [grade.id, JSON.stringify(grade)]));
	}

	// Grades nobody edited follow data.js. Edited grades are kept, and listed as stale
	// when data.js has changed since they were edited.
	function mergeCatalog(saved, savedBase, defaults) {
		const currentBase = catalogBase(defaults);
		const base = {};
		const stale = [];
		const catalog = saved.map((grade) => {
			const current = currentBase[grade.id];
			const text = JSON.stringify(grade);
			if (!current || text === current || text === savedBase[grade.id]) {
				base[grade.id] = current;
				return current ? JSON.parse(current) : grade;
			}
			base[grade.id] = savedBase[grade.id];
			if (savedBase[grade.id] !== current) stale.push(grade.id);
			return grade;
		});
		return { catalog, base, stale };
	}

	return {
		QUESTIONS_PER_GRADE,
		LEADERBOARD_LIMIT,
		shuffle,
		pickQuestions,
		prepareQuestion,
		evaluateAnswer,
		answerLabel,
		recordCorrect,
		recordWrong,
		recordSkipped,
		modeName,
		groupKey,
		rowGroup,
		groupLabel,
		rankRows,
		trimLeaderboard,
		leaderboardGroups,
		catalogBase,
		mergeCatalog
	};
});
