/* Flexi OSSD Challenge - screens and game flow. The rules live in logic.js, the questions in data.js. */
(function () {
	"use strict";

	const LOGIC = window.FLEXI_LOGIC;
	const ART = window.FLEXI_ART;
	const app = document.getElementById("app");
	const liveRegion = document.getElementById("live");
	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	const DEFAULT_GRADE_CATALOG = normalizeCatalog(Array.isArray(window.FLEXI_GRADE_CATALOG) ? window.FLEXI_GRADE_CATALOG : []);

	// Certificate stamp image placeholder:
	// Put your stamp image in the img folder, then set this to something like "img/ossd_stamp.webp".
	// Leave it blank to show the built-in certificate-only placeholder stamp.
	const CERTIFICATE_STAMP_IMAGE = "img/ossd_stamp.webp";

	const STORAGE_KEYS = {
		leaderboard: "flexi:v2:leaderboard",
		catalog: "flexi:v2:catalog",
		run: "flexi:v2:run"
	};

	// What is kept so a run survives a refresh or a trip to the home page. Photos are never stored.
	const SAVED_RUN_FIELDS = [
		"playerName", "mode", "startGrade", "currentGrade", "currentQuestion", "currentAttempts",
		"phase", "startedAt", "finishedAt", "score", "firstTry", "currentStreak", "bestStreak",
		"wrongAttempts", "answerLog", "missedQuestions", "completedGrades", "runPlan", "answerDraft",
		"feedback", "gradeComplete", "leaderboardEntryId"
	];
	const SAVED_RUN_MAX_AGE = 12 * 60 * 60 * 1000;

	// Default version each saved grade was edited from, and edited grades that data.js has since changed.
	let catalogBase = {};
	let staleGrades = [];
	let GRADE_CATALOG = readCatalog();

	// Questions the previous player saw, so the next one gets different ones where possible.
	let recentQuestionIds = {};

	const MASCOTS = {
		teaching: "img/flexi_teaching.webp",
		thinking: "img/flexi_thinking.webp",
		happy: "img/flexi_happy.webp",
		waving: "img/flexi_sad.webp",
		clap: "img/flexi_clap.webp"
	};

	function freshState() {
		return {
			route: "home",
			playerName: "",
			mode: "practice",
			startGrade: 1,
			currentGrade: 1,
			currentQuestion: 0,
			currentAttempts: 0,
			phase: "question",
			startedAt: 0,
			finishedAt: 0,
			score: 0,
			firstTry: 0,
			currentStreak: 0,
			bestStreak: 0,
			wrongAttempts: 0,
			answerLog: [],
			missedQuestions: [],
			completedGrades: [],
			runPlan: {},
			answerDraft: null,
			selfieDataUrl: null,
			photoSkipped: false,
			stampAnimateOnRender: false,
			cameraStatus: "idle",
			cameraError: "",
			feedback: null,
			gradeComplete: null,
			leaderboardEntryId: null,
			leaderboardGroup: "",
			settingsGradeId: 1,
			settingsQuestionId: "",
			settingsCategory: "all",
			settingsMessage: "",
			settingsImportText: "",
			settingsDirty: { question: false, grade: false },
			settingsDraft: null,
			settingsGradeDraft: null
		};
	}

	let state = freshState();
	let timerId = null;
	let cameraStream = null;
	let cameraRequestId = 0;
	let routeTransitionTimer = null;
	let routeTransitionCleanupTimer = null;
	let isRouteTransitioning = false;

	// What the previous render showed, so only the change is animated.
	let shownQuestion = "";
	let shownHatch = { grade: 0, progress: 0 };
	let shownTrail = 0;

	// Matching questions: the item waiting for its partner, and the thread being dragged.
	let matchPick = null;
	let matchDrag = null;

	// Young players double-tap, so the next button ignores the first moment after a right answer.
	let answeredAt = 0;
	const DOUBLE_TAP_MS = 400;
	let renderedRoute = "";

	app.addEventListener("submit", handleSubmit);
	app.addEventListener("click", handleClick);
	app.addEventListener("change", handleChange);
	app.addEventListener("input", handleInput);
	app.addEventListener("keydown", handleKeydown);
	app.addEventListener("pointerdown", startMatchDrag);
	window.addEventListener("pointermove", moveMatchDrag);
	window.addEventListener("pointerup", endMatchDrag);
	window.addEventListener("pointercancel", cancelMatchDrag);
	window.addEventListener("resize", syncMatchBoard);
	window.addEventListener("pointermove", (event) => {
		// The big butterfly on the home and reward screens leans towards the pointer.
		app.style.setProperty("--lean", ((event.clientX / window.innerWidth) * 2 - 1).toFixed(2));
	});
	window.addEventListener("hashchange", syncRoute);
	window.addEventListener("load", syncRoute);
	window.addEventListener("pagehide", saveRun);
	window.addEventListener("beforeunload", (event) => {
		if (hasUnsavedSettings()) event.preventDefault();
	});

	function handleSubmit(event) {
		const form = event.target.closest("form");
		if (!form) return;
		event.preventDefault();

		if (form.dataset.form === "start") {
			const data = new FormData(form);
			const name = String(data.get("name") || "").trim();
			const startGrade = Number(data.get("startGrade"));
			const mode = String(data.get("mode") || "challenge");

			if (!name || !gradeById(startGrade)) return;
			startRun({ name, startGrade, mode });
			return;
		}

		if (form.dataset.form === "answer") {
			checkAnswer(form);
			return;
		}

		if (form.dataset.form === "settings-grade") {
			saveSettingsGrade(form);
			return;
		}

		if (form.dataset.form === "settings-question") {
			saveSettingsQuestion(form);
			return;
		}

		if (form.dataset.form === "settings-import") {
			importSettingsCatalog(form);
		}
	}

	function handleChange(event) {
		const target = event.target;
		if (!(target instanceof HTMLElement)) return;

		if (target.matches("[data-photo-upload]")) {
			uploadCertificatePhoto(target);
			return;
		}

		if (target.matches("[data-settings-grade-select]")) {
			selectSettingsGrade(Number(target.value));
			return;
		}

		if (target.matches("[data-leaderboard-group-select]")) {
			state.leaderboardGroup = target.value;
			render();
			return;
		}

		if (target.matches("[data-settings-category-select]")) {
			if (!confirmDiscardSettings()) return;
			state.settingsCategory = String(target.value || "all");
			state.settingsQuestionId = firstSettingsQuestionId();
			state.settingsMessage = "";
			render();
			return;
		}

		if (target.matches("[data-settings-type-select]")) {
			changeSettingsQuestionType(target.form, String(target.value || "choice"));
		}
	}

	function handleInput(event) {
		const form = event.target.closest("form");
		if (!form) return;
		if (form.dataset.form === "settings-question") state.settingsDirty.question = true;
		if (form.dataset.form === "settings-grade") state.settingsDirty.grade = true;
		if (event.target.name === "options") refreshCorrectOptions(form);
		if (form.dataset.form === "start") updateSetup(form);
	}

	// Focus moves to the next button after an answer, so a held Enter key must not press it too.
	function handleKeydown(event) {
		if (event.key === "Enter" && event.repeat && !event.target.matches("textarea")) {
			event.preventDefault();
			return;
		}
		// Number keys pick an answer.
		if (/^[1-9]$/.test(event.key) && !event.target.matches("input[type='text'], textarea, select")) {
			const option = app.querySelector(`.answer-wing:nth-child(${event.key}) input:enabled`);
			if (option) {
				option.checked = true;
				option.focus();
			}
		}
	}

	function handleClick(event) {
		const matchItem = event.target.closest(".match-item");
		if (matchItem) {
			pickMatchItem(matchItem);
			return;
		}

		const actionTarget = event.target.closest("[data-action]");
		if (!actionTarget) {
			// Tapping the open sky releases butterflies.
			if (state.route === "home" || state.route === "reward") {
				ART.burst(event.clientX, event.clientY, gradeColors(), 8);
			}
			return;
		}

		switch (actionTarget.dataset.action) {
			case "leaderboard":
				navigate("leaderboard");
				break;
			case "start-setup":
				if (!confirmDiscardSettings()) break;
				stopClock();
				resetSessionForRoute("setup");
				break;
			case "resume-run":
				if (restoreRun()) navigate("game");
				else render();
				break;
			case "settings":
				navigate("settings");
				break;
			case "settings-select-question":
				selectSettingsQuestion(String(actionTarget.dataset.questionId || ""));
				break;
			case "home":
			case "quit-run":
				if (!confirmDiscardSettings()) break;
				stopClock();
				resetSessionForRoute("home");
				break;
			case "continue":
				continueAfterCorrect();
				break;
			case "advance-grade":
				advanceFromGradeComplete();
				break;
			case "admin-pass-grade":
				adminPassGrade();
				break;
			case "skip-question":
				skipQuestion();
				break;
			case "settings-add-question":
				addSettingsQuestion();
				break;
			case "settings-duplicate-question":
				duplicateSettingsQuestion();
				break;
			case "settings-delete-question":
				deleteSettingsQuestion();
				break;
			case "settings-move-question":
				moveSettingsQuestion(actionTarget.dataset.direction);
				break;
			case "settings-use-defaults":
				useNewDefaultQuestions();
				break;
			case "settings-reset-catalog":
				resetSettingsCatalog();
				break;
			case "settings-export-catalog":
				exportSettingsCatalog();
				break;
			case "restart-run":
				startRun({
					name: state.playerName,
					startGrade: state.startGrade,
					mode: state.mode
				});
				break;
			case "view-certificate":
				navigate("certificate");
				break;
			case "back-reward":
				stopCertificateCamera();
				navigate("reward");
				break;
			case "capture-selfie":
				captureSelfie();
				break;
			case "retake-selfie":
				retakeSelfie();
				break;
			case "retry-camera":
				stopCertificateCamera();
				render();
				break;
			case "choose-photo":
				document.getElementById("photo-upload").click();
				break;
			case "skip-photo":
				skipCertificatePhoto();
				break;
			case "print-certificate":
				if (!certificateReady()) break;
				window.print();
				break;
			case "clear-leaderboard":
				if (window.confirm("Clear all leaderboard entries?")) {
					localStorage.removeItem(STORAGE_KEYS.leaderboard);
					render();
				}
				break;
		}
	}

	function startRun(setup) {
		state = {
			...freshState(),
			playerName: setup.name,
			mode: setup.mode,
			startGrade: setup.startGrade,
			currentGrade: setup.startGrade,
			runPlan: buildRunPlan(setup),
			startedAt: Date.now()
		};
		startClock();
		navigate("game");
	}

	function buildRunPlan(setup) {
		const plan = {};
		GRADE_CATALOG
			.filter((grade) => setup.mode === "practice" ? grade.id === setup.startGrade : grade.id >= setup.startGrade)
			.forEach((grade) => {
				const picked = LOGIC.pickQuestions(grade.questions, LOGIC.QUESTIONS_PER_GRADE, recentQuestionIds[grade.id]);
				recentQuestionIds[grade.id] = picked.map((question) => question.id);
				plan[grade.id] = picked.map((question) => LOGIC.prepareQuestion(question));
			});
		return plan;
	}

	function saveRun() {
		if (!state.startedAt) return;
		const run = Object.fromEntries(SAVED_RUN_FIELDS.map((field) => [field, state[field]]));
		writeStorage(STORAGE_KEYS.run, { savedAt: Date.now(), run });
	}

	function readSavedRun() {
		try {
			const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.run) || "null");
			if (!saved || Date.now() - saved.savedAt > SAVED_RUN_MAX_AGE) return null;
			const { runPlan, currentGrade, currentQuestion } = saved.run;
			return gradeById(currentGrade) && runPlan[currentGrade][currentQuestion] ? saved : null;
		} catch {
			return null;
		}
	}

	function restoreRun() {
		const saved = readSavedRun();
		if (!saved) return false;
		state = { ...freshState(), ...saved.run };
		if (!state.finishedAt) {
			// Time away from the game does not count.
			state.startedAt = Date.now() - (saved.savedAt - saved.run.startedAt);
			startClock();
		}
		return true;
	}

	// An unfinished run can be resumed from the home page. A finished one is done.
	function leaveRun() {
		if (state.finishedAt) localStorage.removeItem(STORAGE_KEYS.run);
		else saveRun();
	}

	function checkAnswer(form) {
		if (state.finishedAt || state.phase !== "question") return;
		if (state.feedback && state.feedback.correct) return;

		const question = currentQuestion();
		// Re-rendering replaces the form, so keep what the student entered for the next attempt.
		state.answerDraft = readAnswer(question, form);
		const result = LOGIC.evaluateAnswer(question, state.answerDraft);

		if (!result.answered) {
			state.feedback = {
				correct: false,
				title: "Answer needed",
				body: result.message,
				points: 0
			};
		} else if (result.correct) {
			const answer = form.querySelector(".answer-wing:has(:checked), .answer-input, .match-board").getBoundingClientRect();
			ART.burst(answer.left + answer.width / 2, answer.top + answer.height / 2, [currentGrade().color, "#ffc93c"]);
			handleCorrectAnswer(question);
		} else {
			handleWrongAnswer(result.message);
		}

		render();
	}

	function handleCorrectAnswer(question) {
		const { firstTry, streakBonus, points } = LOGIC.recordCorrect(state, question);
		answeredAt = performance.now();
		state.feedback = {
			correct: true,
			title: firstTry ? "First try!" : "Correct!",
			body: streakBonus ? `${question.explanation} Streak bonus added.` : question.explanation,
			points
		};
	}

	function handleWrongAnswer(message) {
		LOGIC.recordWrong(state);
		state.feedback = {
			correct: false,
			title: state.currentAttempts === 1 ? "Try again" : "Think it through",
			body: message || "That answer is not right yet.",
			points: 0
		};
	}

	function continueAfterCorrect() {
		if (!state.feedback || !state.feedback.correct || performance.now() - answeredAt < DOUBLE_TAP_MS) return;

		if (state.currentQuestion < currentQuestions().length - 1) {
			state.currentQuestion += 1;
			state.currentAttempts = 0;
			state.answerDraft = null;
			state.feedback = null;
			render();
			return;
		}

		completeGrade(state.currentGrade);
	}

	function adminPassGrade() {
		if (!state.startedAt || state.finishedAt || state.phase === "gradeComplete") return;

		currentQuestions().slice(state.currentQuestion).forEach((question, index) => {
			LOGIC.recordSkipped(state, question, index === 0 ? state.currentAttempts : 0);
		});

		state.currentAttempts = 0;
		state.answerDraft = null;
		state.feedback = null;
		completeGrade(state.currentGrade);
	}

	function skipQuestion() {
		if (!state.startedAt || state.finishedAt || state.phase !== "question") return;
		if (state.feedback && state.feedback.correct) return;

		LOGIC.recordSkipped(state, currentQuestion(), state.currentAttempts);
		state.currentAttempts = 0;
		state.answerDraft = null;
		state.feedback = null;

		if (state.currentQuestion < currentQuestions().length - 1) {
			state.currentQuestion += 1;
			render();
			return;
		}

		completeGrade(state.currentGrade);
	}

	function completeGrade(gradeId) {
		if (!state.completedGrades.includes(gradeId)) {
			state.completedGrades.push(gradeId);
		}

		const finishedRun = state.mode === "practice" || isFinalGrade(gradeId);
		if (finishedRun) {
			state.gradeComplete = null;
			state.feedback = null;
			finishRun();
			return;
		}

		state.phase = "gradeComplete";
		state.gradeComplete = { gradeId };
		state.feedback = null;
		render();
	}

	function advanceFromGradeComplete() {
		if (!state.gradeComplete) return;

		const gradeId = state.gradeComplete.gradeId;
		state.currentGrade = nextGradeIdInRun(gradeId) || gradeId;
		state.currentQuestion = 0;
		state.currentAttempts = 0;
		state.answerDraft = null;
		state.phase = "question";
		state.gradeComplete = null;
		state.feedback = null;
		render();
	}

	function finishRun() {
		if (!state.finishedAt) {
			state.finishedAt = Date.now();
			stopClock();
			const entry = buildLeaderboardEntry();
			state.leaderboardEntryId = entry.id;
			writeStorage(STORAGE_KEYS.leaderboard, LOGIC.trimLeaderboard([entry, ...readLeaderboard()]));
		}
		navigate("reward");
	}

	function resetSessionForRoute(route) {
		const previousRoute = renderedRoute || state.route || getRoute();
		leaveRun();
		state = freshState();
		state.route = previousRoute;
		navigate(route);
	}

	function readAnswer(question, form) {
		if (question.type === "choice") {
			const selected = form.querySelector("input[name='choice']:checked");
			return selected ? Number(selected.value) : null;
		}
		if (question.type === "fill") return form.elements.answer.value;
		if (question.type === "match") {
			return question.pairs.map((_, index) => form.elements[`match-${index}`].value);
		}
		return null;
	}

	function syncRoute() {
		const nextRoute = getRoute();
		const previousRoute = renderedRoute || state.route;

		if (previousRoute === "settings" && nextRoute !== "settings" && !confirmDiscardSettings()) {
			window.location.hash = "settings";
			return;
		}

		if (isRunRoute(nextRoute)) {
			if (!state.startedAt && !restoreRun()) {
				navigate("home");
				return;
			}
			// Replace the history entry, so Back still leads out of the game.
			if (state.finishedAt && nextRoute === "game") {
				window.location.replace("#reward");
				return;
			}
			if (!state.finishedAt && nextRoute !== "game") {
				window.location.replace("#game");
				return;
			}
		}

		if (isRouteTransitioning) {
			state.route = nextRoute;
			return;
		}

		if (nextRoute === renderedRoute && nextRoute === state.route) return;

		if (nextRoute === "home" && previousRoute !== "home") {
			leaveRun();
			stopClock();
			state = freshState();
		}
		state.route = nextRoute;

		if (shouldUseRouteTransition(previousRoute, nextRoute)) {
			beginRouteTransition();
			return;
		}

		render();
	}

	function isRunRoute(route) {
		return route === "game" || route === "reward" || route === "certificate";
	}

	function render() {
		if (isRouteTransitioning) return;

		if (!GRADE_CATALOG.length) {
			app.innerHTML = renderFatalError();
			return;
		}

		const screens = {
			home: renderHome,
			setup: renderSetup,
			settings: renderSettings,
			game: renderGame,
			reward: renderReward,
			certificate: renderCertificate,
			leaderboard: renderLeaderboard
		};
		const route = state.route;
		const focusSelector = describeFocus();

		if (route !== "certificate") stopCertificateCamera();
		app.innerHTML = screens[route]();
		if (route === "certificate") startCertificateCamera();
		finishRender(route, focusSelector);
		if (isRunRoute(route)) saveRun();
	}

	function finishRender(routeName, focusSelector) {
		const isFirstRender = !renderedRoute;
		const isNewScreen = renderedRoute !== routeName;
		renderedRoute = routeName;
		document.body.dataset.route = routeName;
		if (isNewScreen) app.querySelector(".screen").classList.add("entering");
		updateFlock(routeName, isNewScreen);
		if (routeName === "game") {
			matchPick = null;
			syncMatchBoard();
		}
		if (routeName === "reward" && isNewScreen) countUpPoints();
		if (!isFirstRender) restoreFocus(routeName, isNewScreen, focusSelector);
		announceChange(routeName);
	}

	function gradeColors() {
		return GRADE_CATALOG.map((grade) => grade.color);
	}

	function hatchedColors() {
		return state.completedGrades.map((id) => gradeById(id)).filter(Boolean).map((grade) => grade.color);
	}

	// The butterflies in the sky: decoration on the menus, the player's own collection in a game.
	function updateFlock(routeName, isNewScreen) {
		const colors = gradeColors();
		const white = { line: "#ffffff" };
		if (routeName === "home") ART.setFlock(colors.slice(0, 10), white);
		else if (routeName === "leaderboard") ART.setFlock(colors.slice(0, 5), white);
		else if (routeName === "setup") ART.setFlock(colors.slice(0, 4), { edges: true });
		else if (routeName === "game") ART.setFlock(hatchedColors(), { edges: true });
		else if (routeName === "reward") {
			ART.setFlock(hatchedColors(), white);
			if (isNewScreen) ART.burst(window.innerWidth / 2, window.innerHeight * 0.35, hatchedColors(), 28);
		} else ART.setFlock([]);
	}

	function countUpPoints() {
		const target = app.querySelector("[data-count-points]");
		if (!target || reducedMotion.matches || !state.score) return;
		const startedAt = performance.now();
		const step = (now) => {
			if (!target.isConnected) return;
			const part = Math.min(1, (now - startedAt) / 1100);
			target.innerHTML = ART.lineText(Math.round(state.score * (1 - (1 - part) ** 3)));
			if (part < 1) requestAnimationFrame(step);
		};
		requestAnimationFrame(step);
	}

	// Every render replaces the page, so remember which control had the focus.
	function describeFocus() {
		const element = document.activeElement;
		if (!element || !app.contains(element)) return "";
		if (element.id) return `#${CSS.escape(element.id)}`;
		if (element.name) return `[name="${CSS.escape(element.name)}"]`;
		const attributes = ["data-action", "data-question-id", "data-direction", "data-settings-grade-select", "data-settings-category-select", "data-leaderboard-group-select"];
		return attributes
			.filter((name) => element.hasAttribute(name))
			.map((name) => `[${name}="${CSS.escape(element.getAttribute(name))}"]`)
			.join("");
	}

	function restoreFocus(routeName, isNewScreen, focusSelector) {
		let target = null;
		if (routeName === "game") target = gameFocusTarget();
		else if (isNewScreen) target = app.querySelector(routeName === "setup" ? "[name='name']" : "h1");
		else if (focusSelector) {
			target = app.querySelector(focusSelector) || app.querySelector(".selfie-actions button");
			if (target) target.focus({ preventScroll: true });
			return;
		}
		if (!target) return;
		if (/^H\d$/.test(target.tagName)) target.tabIndex = -1;
		target.focus();
	}

	function gameFocusTarget() {
		if (state.phase === "gradeComplete") return app.querySelector("[data-action='advance-grade']");
		if (state.feedback && state.feedback.correct) return app.querySelector("[data-action='continue']");
		const input = app.querySelector(".answer-input");
		if (input) return input;
		if (!state.feedback) return app.querySelector(".question-text");
		return app.querySelector("[name='choice']:checked, .match-left:not([data-linked])")
			|| app.querySelector("[name='choice'], .match-left");
	}

	// Screen readers hear the change itself instead of the whole page.
	function announceChange(routeName) {
		let message = "";
		if (routeName === "game" && state.phase === "gradeComplete") message = `Grade ${state.currentGrade} complete.`;
		else if (routeName === "game" && state.feedback) message = `${state.feedback.title} ${state.feedback.body}`;
		else if (routeName === "settings") message = state.settingsMessage;
		else if (routeName === "certificate") message = certificateCameraMessage();
		announce(message);
	}

	function announce(message) {
		liveRegion.textContent = "";
		if (message) window.setTimeout(() => { liveRegion.textContent = message; }, 50);
	}

	function renderHome() {
		const saved = readSavedRun();
		const unfinished = saved && !saved.run.finishedAt ? saved.run : null;
		return `
			<section class="screen home-screen">
				<div class="logo-tab"><img src="img/logo.webp" alt="Flexi Academy" /></div>
				<div class="home-wings">${ART.butterfly({ color: "#ffffff" })}</div>
				<div class="home-center">
					<h1>${ART.lineText("Flexi Challenge")}</h1>
					<p>Every right answer helps a butterfly grow its wings.</p>
					<button class="btn primary huge" type="button" data-action="start-setup">Start</button>
					${unfinished ? `
						<button class="btn on-blue" type="button" data-action="resume-run">Resume ${escapeHtml(unfinished.playerName)}, Grade ${unfinished.currentGrade}</button>
					` : ""}
				</div>
				<img class="flexi home-flexi" src="${MASCOTS.waving}" alt="Flexi the robot waving" />
				<nav class="home-links" aria-label="More">
					<button class="btn on-blue" type="button" data-action="leaderboard">Leaderboard</button>
					<button class="btn on-blue" type="button" data-action="settings">Settings</button>
				</nav>
			</section>
		`;
	}

	function renderSetup() {
		return `
			<section class="screen setup-screen">
				<form class="setup-form" data-form="start" autocomplete="off">
					<div class="setup-guide">
						<div class="speech" data-setup-speech>Hi, I'm Flexi! What's your name?</div>
						<img class="flexi" src="${MASCOTS.waving}" alt="Flexi the robot waving" />
					</div>

					<div class="setup-steps">
						<h1>${ART.lineText("Ready to fly?")}</h1>

						<label class="name-field">
							<span>Your name</span>
							<input name="name" type="text" value="${escapeAttr(state.playerName)}" maxlength="40" required />
						</label>

						<fieldset class="grade-picker">
							<legend>Your grade</legend>
							<div class="grade-tiles">
								${GRADE_CATALOG.map((grade) => `
									<label class="grade-tile" style="--grade: ${grade.color}" title="${escapeAttr(grade.title)}">
										<input type="radio" name="startGrade" value="${grade.id}" required />
										${ART.butterfly({ color: grade.color })}
										${ART.lineText(grade.id)}
									</label>
								`).join("")}
							</div>
						</fieldset>

						<fieldset class="track-picker">
							<legend>Your flight</legend>
							<label class="track-option">
								<input type="radio" name="mode" value="practice" ${state.mode === "practice" ? "checked" : ""} />
								<strong>Normal Track</strong>
								<span data-track-info="practice">Just your grade</span>
							</label>
							<label class="track-option">
								<input type="radio" name="mode" value="challenge" ${state.mode === "challenge" ? "checked" : ""} />
								<strong>Fast Track</strong>
								<span data-track-info="challenge">Your grade up to Grade 12</span>
							</label>
						</fieldset>

						<div class="actions">
							<button class="btn primary big" type="submit">Take off</button>
							<button class="btn ghost" type="button" data-action="home">Back</button>
						</div>
					</div>
				</form>
			</section>
		`;
	}

	// Flexi reacts while the form is being filled in.
	function updateSetup(form) {
		const data = new FormData(form);
		const name = String(data.get("name") || "").trim();
		const grade = gradeById(data.get("startGrade"));
		const speech = form.querySelector("[data-setup-speech]");
		if (!name) speech.textContent = "Hi, I'm Flexi! What's your name?";
		else if (!grade) speech.textContent = `Nice to meet you, ${name}! Which grade are you in?`;
		else speech.textContent = `Grade ${grade.id} it is, ${name}! Ready for take off?`;

		if (!grade) return;
		const countQuestions = (grades) => grades.reduce((total, item) => total + Math.min(LOGIC.QUESTIONS_PER_GRADE, item.questions.length), 0);
		const fastGrades = GRADE_CATALOG.filter((item) => item.id >= grade.id);
		form.querySelector("[data-track-info='practice']").textContent = `Grade ${grade.id}, ${countQuestions([grade])} questions`;
		form.querySelector("[data-track-info='challenge']").textContent = `Grade ${grade.id} to ${fastGrades[fastGrades.length - 1].id}, ${countQuestions(fastGrades)} questions`;
	}

	function renderSettings() {
		ensureSettingsSelection();
		const grade = selectedSettingsGrade();
		const question = selectedSettingsQuestion(grade);
		const categories = settingsCategories(grade);
		const filteredQuestions = filteredSettingsQuestions(grade);

		return `
			<section class="screen settings-screen">
				<header class="settings-header">
					<div class="brand-row">
						<img class="logo" src="img/logo.webp" alt="Flexi Academy" />
						<div>
							<p class="brand-kicker">Flexi Academy</p>
							<p class="brand-title">Question Settings</p>
						</div>
					</div>
					<div class="settings-header-actions">
						<button class="btn primary" type="button" data-action="start-setup">Start</button>
						<button class="btn ghost" type="button" data-action="home">Home</button>
					</div>
				</header>
				<div class="settings-shell">
					<aside class="settings-sidebar">
						<section class="settings-card">
							<h1>Question Bank</h1>
							<p>Each player gets ${LOGIC.QUESTIONS_PER_GRADE} random questions per grade, with the options shuffled.</p>
							<div class="settings-stats">
								<div><strong>${GRADE_CATALOG.length}</strong><span>grades</span></div>
								<div><strong>${totalCatalogQuestions()}</strong><span>questions</span></div>
								<div><strong>${settingsCategoryCount()}</strong><span>categories</span></div>
							</div>
							<label class="field">
								<span>Grade</span>
								<select data-settings-grade-select>
									${GRADE_CATALOG.map((item) => `<option value="${item.id}" ${item.id === grade.id ? "selected" : ""}>Grade ${item.id} - ${escapeHtml(item.title)}</option>`).join("")}
								</select>
							</label>
							<label class="field">
								<span>Category</span>
								<select data-settings-category-select>
									<option value="all" ${state.settingsCategory === "all" ? "selected" : ""}>All categories</option>
									${categories.map((category) => `<option value="${escapeAttr(category)}" ${state.settingsCategory === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}
								</select>
							</label>
							<button class="btn primary full-width" type="button" data-action="settings-add-question">Add Question</button>
						</section>

						<section class="settings-card question-index">
							<h2>Questions</h2>
							<div class="settings-question-list">
								${filteredQuestions.length ? filteredQuestions.map((item, index) => `
									<button class="settings-question-button ${question && item.id === question.id ? "selected" : ""}" type="button" data-action="settings-select-question" data-question-id="${escapeAttr(item.id)}">
										<span>${index + 1}</span>
										<strong>${escapeHtml(item.prompt || "Untitled question")}</strong>
										<small>${escapeHtml(item.subject || "General")} - ${escapeHtml(typeLabel(item.type))}</small>
									</button>
								`).join("") : `<div class="empty-state">No questions in this category.</div>`}
							</div>
						</section>

						<section class="settings-card settings-tools">
							<h2>Tools</h2>
							<div class="settings-tool-actions">
								<button class="btn ghost" type="button" data-action="settings-export-catalog">Export JSON</button>
								<button class="btn ghost" type="button" data-action="settings-reset-catalog">Reset Defaults</button>
							</div>
							<form data-form="settings-import">
								<label class="field">
									<span>Import / export JSON</span>
									<textarea id="catalog-json" name="catalogJson" rows="7" spellcheck="false" placeholder="Paste a saved question bank JSON here.">${escapeHtml(state.settingsImportText)}</textarea>
								</label>
								<button class="btn primary full-width" type="submit">Import JSON</button>
							</form>
						</section>
					</aside>

					<main class="settings-main">
						${state.settingsMessage ? `<div class="settings-message">${escapeHtml(state.settingsMessage)}</div>` : ""}
						${staleGrades.length ? `
							<div class="settings-message settings-stale">
								<span>${escapeHtml(staleGradesMessage())}</span>
								<button class="btn primary" type="button" data-action="settings-use-defaults">Use New Questions</button>
							</div>
						` : ""}
						${renderSettingsGradeForm(grade)}
						${question ? renderSettingsQuestionForm(grade, question) : renderSettingsEmptyEditor()}
					</main>
				</div>
			</section>
		`;
	}

	function staleGradesMessage() {
		return `This device has edited questions for Grade ${staleGrades.join(", ")}, so the newer built-in questions are not used there.`;
	}

	function renderSettingsGradeForm(grade) {
		const values = state.settingsGradeDraft || grade;
		return `
			<form class="settings-card settings-grade-form" data-form="settings-grade">
				<div class="settings-section-heading">
					<div>
						<span class="subject-chip">Grade ${grade.id}</span>
						<h2>Grade Settings</h2>
					</div>
					<button class="btn primary" type="submit">Save Grade</button>
				</div>
				<div class="settings-grid three">
					<label class="field">
						<span>Grade title</span>
						<input name="title" type="text" value="${escapeAttr(values.title)}" required />
					</label>
					<label class="field">
						<span>Grade color</span>
						<input name="color" type="color" value="${escapeAttr(normalizeHexColor(values.color, "#008ca8"))}" />
					</label>
					<label class="field">
						<span>Question count</span>
						<input type="text" value="${grade.questions.length}" readonly />
					</label>
				</div>
				<label class="field">
					<span>Grade focus</span>
					<textarea name="focus" rows="2" required>${escapeHtml(values.focus)}</textarea>
				</label>
			</form>
		`;
	}

	function renderSettingsQuestionForm(grade, question) {
		const index = grade.questions.findIndex((item) => item.id === question.id);
		const values = state.settingsDraft || question;
		return `
			<form class="settings-card question-editor" data-form="settings-question">
				<input type="hidden" name="originalId" value="${escapeAttr(question.id)}" />
				<div class="settings-section-heading">
					<div>
						<span class="subject-chip">${escapeHtml(question.subject || "General")}</span>
						<h2>Question Editor</h2>
					</div>
					<div class="settings-editor-actions">
						<button class="btn ghost" type="button" data-action="settings-move-question" data-direction="up" ${index <= 0 ? "disabled" : ""}>Move Up</button>
						<button class="btn ghost" type="button" data-action="settings-move-question" data-direction="down" ${index >= grade.questions.length - 1 ? "disabled" : ""}>Move Down</button>
						<button class="btn ghost" type="button" data-action="settings-duplicate-question">Duplicate</button>
						<button class="btn accent" type="button" data-action="settings-delete-question">Delete</button>
						<button class="btn primary" type="submit">Save Question</button>
					</div>
				</div>
				<div class="settings-grid three">
					<label class="field">
						<span>Question ID</span>
						<input name="id" type="text" value="${escapeAttr(values.id)}" required />
					</label>
					<label class="field">
						<span>Category / subject</span>
						<input name="subject" type="text" value="${escapeAttr(values.subject || "General")}" list="settings-categories" required />
						<datalist id="settings-categories">
							${settingsCategories(grade).map((category) => `<option value="${escapeAttr(category)}"></option>`).join("")}
						</datalist>
					</label>
					<label class="field">
						<span>Question type</span>
						<select name="type" data-settings-type-select>
							<option value="choice" ${values.type === "choice" ? "selected" : ""}>Multiple choice</option>
							<option value="fill" ${values.type === "fill" ? "selected" : ""}>Fill in the blank</option>
							<option value="match" ${values.type === "match" ? "selected" : ""}>Matching</option>
						</select>
					</label>
				</div>
				<label class="field">
					<span>Prompt</span>
					<textarea name="prompt" rows="3" required>${escapeHtml(values.prompt)}</textarea>
				</label>
				${renderSettingsTypeFields(values)}
				<label class="field">
					<span>Explanation shown after correct answer</span>
					<textarea name="explanation" rows="3" required>${escapeHtml(values.explanation)}</textarea>
				</label>
			</form>
		`;
	}

	function renderSettingsTypeFields(question) {
		if (question.type === "fill") {
			return `
				<div class="settings-grid two">
					<label class="field">
						<span>Accepted answers, one per line</span>
						<textarea name="answers" rows="5" required>${escapeHtml((question.answers || []).join("\n"))}</textarea>
					</label>
					<label class="field">
						<span>Input mode</span>
						<select name="inputMode">
							<option value="text" ${question.inputMode === "text" ? "selected" : ""}>Text</option>
							<option value="numeric" ${question.inputMode === "numeric" ? "selected" : ""}>Number</option>
							<option value="decimal" ${question.inputMode === "decimal" ? "selected" : ""}>Decimal</option>
						</select>
					</label>
				</div>
			`;
		}

		if (question.type === "match") {
			return `
				<div class="settings-grid two">
					<label class="field">
						<span>Pairs, one per line as prompt = answer</span>
						<textarea name="pairs" rows="7" required>${escapeHtml((question.pairs || []).map((pair) => `${pair.label} = ${pair.answer}`).join("\n"))}</textarea>
					</label>
					<label class="field">
						<span>Dropdown choices, one per line</span>
						<textarea name="choices" rows="7" required>${escapeHtml((question.choices || []).join("\n"))}</textarea>
					</label>
				</div>
			`;
		}

		const options = Array.isArray(question.options) && question.options.length ? question.options : ["Option A", "Option B"];
		return `
			<div class="settings-grid two">
				<label class="field">
					<span>Answer options, one per line</span>
					<textarea name="options" rows="7" required>${escapeHtml(options.join("\n"))}</textarea>
				</label>
				<label class="field">
					<span>Correct option</span>
					<select name="answer">
						${renderCorrectOptions(options, Number(question.answer))}
					</select>
				</label>
			</div>
		`;
	}

	function renderCorrectOptions(options, answer) {
		return options.map((option, index) => `<option value="${index}" ${index === answer ? "selected" : ""}>${index + 1}. ${escapeHtml(option)}</option>`).join("");
	}

	// Keeps the "Correct option" list in step while the options are being typed.
	function refreshCorrectOptions(form) {
		const select = form.elements.answer;
		select.innerHTML = renderCorrectOptions(parseLines(form.elements.options.value), Number(select.value));
	}

	function hasUnsavedSettings() {
		return state.settingsDirty.question || state.settingsDirty.grade;
	}

	// Copies unsaved edits out of the page before it is rendered again.
	function captureSettingsDrafts() {
		const questionForm = app.querySelector("[data-form='settings-question']");
		if (questionForm && state.settingsDirty.question) {
			state.settingsDraft = readQuestionForm(questionForm, state.settingsDraft || selectedSettingsQuestion());
		}
		const gradeForm = app.querySelector("[data-form='settings-grade']");
		if (gradeForm && state.settingsDirty.grade) {
			state.settingsGradeDraft = Object.fromEntries(new FormData(gradeForm));
		}
	}

	function clearQuestionDraft() {
		state.settingsDraft = null;
		state.settingsDirty.question = false;
	}

	function clearSettingsDrafts() {
		clearQuestionDraft();
		state.settingsGradeDraft = null;
		state.settingsDirty.grade = false;
	}

	function confirmDiscardSettings() {
		if (!hasUnsavedSettings()) return true;
		captureSettingsDrafts();
		if (!window.confirm("You have unsaved changes. Discard them?")) {
			render();
			return false;
		}
		clearSettingsDrafts();
		return true;
	}

	// Only the current type's fields are in the form. The others stay as they were in base.
	function readQuestionForm(form, base) {
		const data = new FormData(form);
		const text = (name) => String(data.get(name) || "");
		const draft = {
			...base,
			id: text("id"),
			type: supportedEditorType(text("type")),
			subject: text("subject"),
			prompt: text("prompt"),
			explanation: text("explanation")
		};
		if (data.has("answers")) {
			draft.answers = parseLines(text("answers"));
			draft.inputMode = text("inputMode");
		}
		if (data.has("pairs")) {
			draft.pairs = parsePairs(text("pairs"));
			draft.choices = parseLines(text("choices"));
		}
		if (data.has("options")) {
			draft.options = parseLines(text("options"));
			draft.answer = Number(data.get("answer"));
		}
		return draft;
	}

	function renderSettingsEmptyEditor() {
		return `
			<section class="settings-card">
				<div class="empty-state">Select a question, or add a new one.</div>
			</section>
		`;
	}

	function ensureSettingsSelection() {
		if (!GRADE_CATALOG.length) return;
		const grade = gradeById(state.settingsGradeId) || GRADE_CATALOG[0];
		state.settingsGradeId = grade.id;
		if (!settingsCategories(grade).includes(state.settingsCategory) && state.settingsCategory !== "all") {
			state.settingsCategory = "all";
		}
		const question = selectedSettingsQuestion(grade);
		state.settingsQuestionId = question ? question.id : "";
	}

	function selectedSettingsGrade() {
		return gradeById(state.settingsGradeId) || GRADE_CATALOG[0];
	}

	function selectedSettingsQuestion(grade = selectedSettingsGrade()) {
		if (!grade) return null;
		const filtered = filteredSettingsQuestions(grade);
		return filtered.find((item) => item.id === state.settingsQuestionId) || filtered[0] || grade.questions[0] || null;
	}

	function firstSettingsQuestionId() {
		const grade = selectedSettingsGrade();
		const question = selectedSettingsQuestion(grade);
		return question ? question.id : "";
	}

	function filteredSettingsQuestions(grade) {
		if (!grade) return [];
		if (state.settingsCategory === "all") return grade.questions;
		return grade.questions.filter((question) => question.subject === state.settingsCategory);
	}

	function settingsCategories(grade = selectedSettingsGrade()) {
		if (!grade) return [];
		return [...new Set(grade.questions.map((question) => question.subject || "General"))].sort((a, b) => a.localeCompare(b));
	}

	function settingsCategoryCount() {
		return new Set(GRADE_CATALOG.flatMap((grade) => grade.questions.map((question) => question.subject || "General"))).size;
	}

	function selectSettingsGrade(gradeId) {
		const grade = gradeById(gradeId);
		if (!grade || !confirmDiscardSettings()) return;
		state.settingsGradeId = grade.id;
		state.settingsCategory = "all";
		state.settingsQuestionId = grade.questions[0] ? grade.questions[0].id : "";
		state.settingsMessage = "";
		render();
	}

	function selectSettingsQuestion(questionId) {
		if (!confirmDiscardSettings()) return;
		state.settingsQuestionId = questionId;
		state.settingsMessage = "";
		render();
	}

	function saveSettingsGrade(form) {
		const grade = selectedSettingsGrade();
		if (!grade) return;
		captureSettingsDrafts();
		const data = new FormData(form);
		grade.title = String(data.get("title") || "").trim() || `Grade ${grade.id}`;
		grade.focus = String(data.get("focus") || "").trim() || "Custom question set";
		grade.color = normalizeHexColor(String(data.get("color") || ""), grade.color);
		state.settingsGradeDraft = null;
		state.settingsDirty.grade = false;
		persistCatalog();
		state.settingsMessage = `Grade ${grade.id} saved.`;
		render();
	}

	function saveSettingsQuestion(form) {
		const grade = selectedSettingsGrade();
		const question = selectedSettingsQuestion(grade);
		if (!grade || !question) return;

		captureSettingsDrafts();
		const data = new FormData(form);
		const originalId = String(data.get("originalId") || question.id);
		const requestedId = slugify(String(data.get("id") || originalId)) || originalId;
		const id = uniqueQuestionId(grade, requestedId, originalId);
		const type = supportedEditorType(String(data.get("type") || question.type));

		question.id = id;
		question.type = type;
		question.subject = String(data.get("subject") || "").trim() || "General";
		question.prompt = String(data.get("prompt") || "").trim() || "Untitled question";
		question.explanation = String(data.get("explanation") || "").trim() || "Review the question details.";

		if (type === "fill") {
			question.answers = parseLines(String(data.get("answers") || "")).length ? parseLines(String(data.get("answers") || "")) : ["answer"];
			question.inputMode = ["text", "numeric", "decimal"].includes(String(data.get("inputMode"))) ? String(data.get("inputMode")) : "text";
			delete question.options;
			delete question.answer;
			delete question.pairs;
			delete question.choices;
		} else if (type === "match") {
			question.pairs = parsePairs(String(data.get("pairs") || ""));
			if (!question.pairs.length) {
				question.pairs = [{ label: "Item", answer: "Match" }];
			}
			const choices = parseLines(String(data.get("choices") || ""));
			question.choices = uniqueStrings([...choices, ...question.pairs.map((pair) => pair.answer)]);
			delete question.options;
			delete question.answer;
			delete question.answers;
			delete question.inputMode;
		} else {
			question.options = parseLines(String(data.get("options") || ""));
			if (question.options.length < 2) {
				question.options = ["Option A", "Option B"];
			}
			question.answer = clampNumber(Number(data.get("answer")), 0, question.options.length - 1);
			delete question.answers;
			delete question.inputMode;
			delete question.pairs;
			delete question.choices;
		}

		state.settingsQuestionId = id;
		if (state.settingsCategory !== "all" && state.settingsCategory !== question.subject) {
			state.settingsCategory = question.subject;
		}
		clearQuestionDraft();
		persistCatalog();
		state.settingsMessage = "Question saved.";
		render();
	}

	// Nothing is stored until Save Question, and switching back brings the old answers back.
	function changeSettingsQuestionType(form, type) {
		const previous = state.settingsDraft || selectedSettingsQuestion();
		const edited = readQuestionForm(form, previous);
		state.settingsDirty.question = true;
		state.settingsDraft = { ...convertQuestionType({ ...edited, type: previous.type }, type), ...edited, type };
		state.settingsMessage = `Type changed to ${typeLabel(type)}. Press Save Question to keep it.`;
		render();
	}

	function addSettingsQuestion() {
		const grade = selectedSettingsGrade();
		if (!grade || !confirmDiscardSettings()) return;
		const question = defaultQuestion(grade.id);
		question.id = uniqueQuestionId(grade, question.id);
		grade.questions.push(question);
		state.settingsCategory = "all";
		state.settingsQuestionId = question.id;
		persistCatalog();
		state.settingsMessage = "New question added.";
		render();
	}

	function duplicateSettingsQuestion() {
		const grade = selectedSettingsGrade();
		const question = selectedSettingsQuestion(grade);
		if (!grade || !question || !confirmDiscardSettings()) return;
		const copy = deepClone(question);
		copy.id = uniqueQuestionId(grade, `${question.id}-copy`);
		copy.prompt = `${question.prompt} copy`;
		const index = grade.questions.findIndex((item) => item.id === question.id);
		grade.questions.splice(index + 1, 0, copy);
		state.settingsQuestionId = copy.id;
		persistCatalog();
		state.settingsMessage = "Question duplicated.";
		render();
	}

	function deleteSettingsQuestion() {
		const grade = selectedSettingsGrade();
		const question = selectedSettingsQuestion(grade);
		if (!grade || !question) return;
		if (grade.questions.length <= 1) {
			state.settingsMessage = "Each grade needs at least one question.";
			render();
			return;
		}
		if (!window.confirm("Delete this question?")) return;
		captureSettingsDrafts();
		clearQuestionDraft();
		const index = grade.questions.findIndex((item) => item.id === question.id);
		grade.questions.splice(index, 1);
		state.settingsQuestionId = (grade.questions[index] || grade.questions[index - 1] || grade.questions[0]).id;
		persistCatalog();
		state.settingsMessage = "Question deleted.";
		render();
	}

	function moveSettingsQuestion(direction) {
		const grade = selectedSettingsGrade();
		const question = selectedSettingsQuestion(grade);
		if (!grade || !question) return;
		const index = grade.questions.findIndex((item) => item.id === question.id);
		const nextIndex = direction === "up" ? index - 1 : index + 1;
		if (nextIndex < 0 || nextIndex >= grade.questions.length) return;
		captureSettingsDrafts();
		const [moved] = grade.questions.splice(index, 1);
		grade.questions.splice(nextIndex, 0, moved);
		persistCatalog();
		state.settingsMessage = "Question moved.";
		render();
	}

	function resetSettingsCatalog() {
		if (!window.confirm("Reset all questions back to the default bank?")) return;
		clearSettingsDrafts();
		GRADE_CATALOG = deepClone(DEFAULT_GRADE_CATALOG);
		catalogBase = LOGIC.catalogBase(DEFAULT_GRADE_CATALOG);
		staleGrades = [];
		localStorage.removeItem(STORAGE_KEYS.catalog);
		state.settingsGradeId = GRADE_CATALOG[0] ? GRADE_CATALOG[0].id : 1;
		state.settingsCategory = "all";
		state.settingsQuestionId = firstSettingsQuestionId();
		state.settingsMessage = "Default question bank restored.";
		render();
	}

	function useNewDefaultQuestions() {
		if (!window.confirm(`Replace the edited questions in Grade ${staleGrades.join(", ")} with the new built-in ones?`)) return;
		clearSettingsDrafts();
		const latestBase = LOGIC.catalogBase(DEFAULT_GRADE_CATALOG);
		GRADE_CATALOG = GRADE_CATALOG.map((grade) => {
			if (!staleGrades.includes(grade.id)) return grade;
			catalogBase[grade.id] = latestBase[grade.id];
			return JSON.parse(latestBase[grade.id]);
		});
		staleGrades = [];
		persistCatalog();
		state.settingsCategory = "all";
		state.settingsQuestionId = firstSettingsQuestionId();
		state.settingsMessage = "New built-in questions are in use.";
		render();
	}

	function exportSettingsCatalog() {
		captureSettingsDrafts();
		state.settingsImportText = JSON.stringify(GRADE_CATALOG, null, 2);
		state.settingsMessage = "Export ready. Copy the text from the box.";
		render();
		document.getElementById("catalog-json").select();
	}

	function importSettingsCatalog(form) {
		const text = String(new FormData(form).get("catalogJson") || "");
		if (!confirmDiscardSettings()) return;
		state.settingsImportText = text;
		try {
			const imported = normalizeCatalog(JSON.parse(text));
			if (!imported.length) throw new Error("Empty catalog.");
			GRADE_CATALOG = imported;
			catalogBase = LOGIC.catalogBase(DEFAULT_GRADE_CATALOG);
			staleGrades = [];
			persistCatalog();
			state.settingsGradeId = GRADE_CATALOG[0].id;
			state.settingsCategory = "all";
			state.settingsQuestionId = firstSettingsQuestionId();
			state.settingsImportText = "";
			state.settingsMessage = "Question bank imported.";
		} catch {
			state.settingsMessage = "Import failed. Paste valid exported JSON.";
		}
		render();
	}

	function renderGame() {
		const grade = currentGrade();
		const isComplete = state.phase === "gradeComplete";
		const question = `${state.startedAt}-${grade.id}-${state.currentQuestion}-${state.phase}`;
		const isNew = question !== shownQuestion;
		shownQuestion = question;

		return `
			<section class="screen game-screen" style="--grade: ${grade.color}">
				${renderTopbar()}
				${renderTrail()}
				<div class="game-layout">
					<div class="question-stage ${isNew ? "is-new" : ""}">
						${isComplete ? renderGradeCompletePanel(grade) : renderQuestionPanel(grade)}
					</div>
					${renderHatchery(grade)}
				</div>
			</section>
		`;
	}

	function renderTopbar() {
		return `
			<header class="topbar">
				<img class="topbar-logo" src="img/logo.webp" alt="Flexi Academy" />
				<div class="topbar-player">
					<strong>${escapeHtml(state.playerName)}</strong>
					<span>${LOGIC.modeName(state.mode)}, <span data-timer>${formatDuration(elapsedMs())}</span></span>
				</div>
				<div class="topbar-score" data-score="${state.score}">
					${ART.lineText(state.score)}<span>points</span>
				</div>
				<div class="topbar-actions">
					<button class="btn quiet" type="button" data-action="skip-question" ${state.phase === "gradeComplete" || state.feedback && state.feedback.correct ? "disabled" : ""}>Skip question</button>
					<button class="btn quiet" type="button" data-action="admin-pass-grade" ${state.phase === "gradeComplete" ? "disabled" : ""}>Skip grade</button>
					<button class="btn quiet" type="button" data-action="quit-run">Exit</button>
				</div>
			</header>
		`;
	}

	// The flight path: one stop per question on the Normal Track, one per grade on the Fast Track.
	function renderTrail() {
		const isPractice = state.mode === "practice";
		const grades = runGrades();
		const stops = isPractice
			? currentQuestions().map((_, index) => ({ label: index + 1, done: index < answeredCount(), color: currentGrade().color }))
			: grades.map((grade) => ({ label: grade.id, done: state.completedGrades.includes(grade.id), color: grade.color }));
		const reached = isPractice
			? hatchProgress() * stops.length
			: grades.findIndex((grade) => grade.id === state.currentGrade) + hatchProgress() * 0.8;
		const position = Math.min(stops.length - 0.5, reached + 0.5) / stops.length;
		const from = shownTrail || position;
		shownTrail = position;

		const height = (x) => 50 + 26 * Math.sin(x * Math.PI * 3);
		const line = Array.from({ length: 81 }, (_, index) => `${index ? "L" : "M"}${(index * 1.25).toFixed(2)} ${height(index / 80).toFixed(2)}`).join("");
		const path = (className, style = "") => `<svg class="${className}" style="${style}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${line}" /></svg>`;
		const place = (x) => `left:${(x * 100).toFixed(2)}%;top:${height(x).toFixed(2)}%`;

		return `
			<div class="trail" role="img" aria-label="${answeredCount()} of ${totalQuestionsInRun()} questions completed">
				${path("trail-line")}
				${path("trail-line is-flown", `--from:${(100 - from * 100).toFixed(2)}%;--to:${(100 - position * 100).toFixed(2)}%`)}
				${stops.map((stop, index) => `
					<span class="trail-stop ${stop.done ? "is-done" : ""}" style="${place((index + 0.5) / stops.length)};--stop:${stop.color}">${stop.label}</span>
				`).join("")}
				<span class="trail-flyer" style="--from-x:${(from * 100).toFixed(2)}%;--from-y:${height(from).toFixed(2)}%;--to-x:${(position * 100).toFixed(2)}%;--to-y:${height(position).toFixed(2)}%">
					${ART.butterfly({ color: currentGrade().color })}
				</span>
			</div>
		`;
	}

	// Every question draws more of this grade's butterfly. The last one brings it to life.
	function renderHatchery(grade) {
		const flexi = mascotForState();
		const progress = hatchProgress();
		const from = shownHatch.grade === grade.id ? shownHatch.progress : 0;
		shownHatch = { grade: grade.id, progress };
		return `
			<aside class="hatchery">
				<div class="hatch">
					${ART.butterfly({ className: "ghost" })}
					${ART.butterfly({ color: grade.color, progress, from: Math.min(from, progress) })}
				</div>
				<div class="hatch-guide">
					<img class="flexi is-${flexi.mood}" src="${flexi.src}" alt="Flexi the robot" />
					<div class="speech">${escapeHtml(flexi.speech)}</div>
				</div>
			</aside>
		`;
	}

	function renderQuestionPanel(grade) {
		const question = currentQuestion();
		return `
			<h1 class="stage-title">${ART.lineText(`Grade ${grade.id}`)}</h1>
			<p class="stage-meta">${escapeHtml(question.subject)}, question ${state.currentQuestion + 1} of ${currentQuestions().length}</p>
			<h2 class="question-text">${escapeHtml(question.prompt)}</h2>
			${renderAnswerArea(question)}
		`;
	}

	function renderGradeCompletePanel(grade) {
		const stats = gradeStats(grade.id);
		const nextGrade = nextGradeIdInRun(grade.id);
		return `
			<h1 class="stage-title is-large">${ART.lineText(`Grade ${grade.id} complete!`)}</h1>
			<p class="stage-note">You hatched the ${escapeHtml(grade.title)} butterfly. ${gradeCompleteMessage(stats)}</p>
			<dl class="numbers">
				<div><dt>points</dt><dd>${ART.lineText(stats.points)}</dd></div>
				<div><dt>first try</dt><dd>${ART.lineText(stats.firstTry)}</dd></div>
				${stats.skipped ? `<div><dt>skipped</dt><dd>${ART.lineText(stats.skipped)}</dd></div>` : ""}
			</dl>
			<button class="btn primary big" type="button" data-action="advance-grade">Fly to Grade ${nextGrade}</button>
		`;
	}

	function renderAnswerArea(question) {
		const isSolved = Boolean(state.feedback && state.feedback.correct);
		return `
			<form class="answer-form ${isSolved ? "is-solved" : ""} ${state.feedback && !isSolved ? "is-wrong" : ""}" data-form="answer">
				${renderQuestionInput(question, isSolved)}
				${state.feedback ? renderFeedback() : ""}
				${isSolved
					? `<button class="btn primary big" type="button" data-action="continue">${continueLabel()}</button>`
					: `<button class="btn primary big" type="submit">Check answer</button>`
				}
			</form>
		`;
	}

	function renderQuestionInput(question, isSolved) {
		const draft = state.answerDraft;
		const disabled = isSolved ? "disabled" : "";

		if (question.type === "choice") {
			return `
				<div class="answer-wings" data-count="${question.options.length}">
					${question.options.map((option, index) => `
						<label class="answer-wing">
							<input type="radio" name="choice" value="${index}" ${draft === index ? "checked" : ""} ${disabled} />
							<span>${escapeHtml(option)}</span>
						</label>
					`).join("")}
				</div>
			`;
		}

		if (question.type === "fill") {
			const inputMode = question.inputMode === "numeric" || question.inputMode === "decimal" ? "decimal" : "text";
			return `
				<label class="write-field">
					<span>Your answer</span>
					<input class="answer-input" name="answer" type="text" inputmode="${inputMode}" autocomplete="off" value="${escapeAttr(draft || "")}" ${disabled} />
				</label>
			`;
		}

		if (question.type === "match") {
			return `
				<p class="match-hint">Drag a thread between the pairs, or tap one and then the other.</p>
				<div class="match-board">
					<svg class="match-threads" aria-hidden="true"></svg>
					<div class="match-side">
						${question.pairs.map((pair, index) => `
							<button class="match-item match-left" type="button" data-index="${index}" data-label="${escapeAttr(pair.label)}" ${disabled}>${escapeHtml(pair.label)}</button>
							<input type="hidden" name="match-${index}" value="${escapeAttr(draft ? draft[index] : "")}" />
						`).join("")}
					</div>
					<div class="match-side">
						${question.choices.map((choiceText) => `
							<button class="match-item match-right" type="button" data-value="${escapeAttr(choiceText)}" ${disabled}>${escapeHtml(choiceText)}</button>
						`).join("")}
					</div>
				</div>
			`;
		}

		return `<div class="empty-state">Question renderer missing.</div>`;
	}

	/* Matching board. The hidden inputs hold the answer, the threads only show it. */

	function pickMatchItem(item) {
		const isLeft = item.classList.contains("match-left");
		if (matchPick && matchPick !== item && matchPick.classList.contains("match-left") !== isLeft) {
			connectMatch(isLeft ? item : matchPick, isLeft ? matchPick : item);
			return;
		}
		matchPick = matchPick === item ? null : item;
		syncMatchBoard();
	}

	function connectMatch(left, right) {
		const form = left.form;
		const inputs = [...form.querySelectorAll("input[name^='match-']")];
		const choiceCount = form.querySelectorAll(".match-right").length;
		inputs.forEach((input) => {
			// Each choice belongs to one item, unless there are fewer choices than items.
			if (choiceCount >= inputs.length && input.value === right.dataset.value) input.value = "";
		});
		inputs[left.dataset.index].value = right.dataset.value;
		matchPick = null;
		syncMatchBoard();
		const next = form.querySelector(".match-left:not([data-linked])") || form.querySelector("[type='submit']");
		next.focus({ preventScroll: true });
	}

	function syncMatchBoard() {
		const board = app.querySelector(".match-board");
		if (!board) return;
		const rights = [...board.querySelectorAll(".match-right")];
		rights.forEach((right) => right.removeAttribute("data-linked"));
		let threads = "";

		board.querySelectorAll(".match-left").forEach((left) => {
			const index = Number(left.dataset.index);
			const value = left.form.elements[`match-${index}`].value;
			const right = rights.find((item) => item.dataset.value === value);
			left.toggleAttribute("data-linked", Boolean(right));
			left.setAttribute("aria-label", right ? `${left.dataset.label}, matched with ${value}` : left.dataset.label);
			if (!right) return;
			right.toggleAttribute("data-linked", true);
			[left, right].forEach((item) => item.style.setProperty("--thread", `var(--thread-${index % 5})`));
			threads += matchThread(matchEnd(left), matchEnd(right), `var(--thread-${index % 5})`);
		});

		board.querySelectorAll(".match-item").forEach((item) => item.setAttribute("aria-pressed", String(item === matchPick)));
		if (matchDrag && matchDrag.moved) {
			const box = board.getBoundingClientRect();
			threads += matchThread(matchEnd(matchDrag.item), { x: matchDrag.x - box.left, y: matchDrag.y - box.top }, "var(--orange)");
		}
		board.querySelector(".match-threads").innerHTML = threads;
	}

	// Offsets ignore the entrance animation, so threads land where the items will settle.
	function matchEnd(item) {
		return {
			x: item.offsetLeft + (item.classList.contains("match-left") ? item.offsetWidth : 0),
			y: item.offsetTop + item.offsetHeight / 2
		};
	}

	function matchThread(from, to, color) {
		const bend = (to.x - from.x) / 2;
		return `<path d="M${from.x} ${from.y}C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}" style="stroke: ${color}" />`;
	}

	function startMatchDrag(event) {
		const item = event.target.closest(".match-item:enabled");
		if (item) matchDrag = { item, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false };
	}

	function moveMatchDrag(event) {
		if (!matchDrag) return;
		matchDrag.x = event.clientX;
		matchDrag.y = event.clientY;
		if (!matchDrag.moved && Math.hypot(event.clientX - matchDrag.startX, event.clientY - matchDrag.startY) < 10) return;
		matchDrag.moved = true;
		syncMatchBoard();
	}

	function endMatchDrag(event) {
		if (!matchDrag) return;
		const { item, moved } = matchDrag;
		matchDrag = null;
		if (!moved || !item.isConnected) return;
		const under = document.elementFromPoint(event.clientX, event.clientY);
		const target = under && under.closest(".match-item");
		if (target && target.classList.contains("match-left") !== item.classList.contains("match-left")) {
			matchPick = item;
			pickMatchItem(target);
			return;
		}
		syncMatchBoard();
	}

	function cancelMatchDrag() {
		matchDrag = null;
		syncMatchBoard();
	}

	function renderFeedback() {
		const feedback = state.feedback;
		return `
			<div class="feedback ${feedback.correct ? "correct" : "wrong"}">
				${feedback.points ? `<span class="feedback-points">${ART.lineText(`+${feedback.points}`)}</span>` : ""}
				<p><strong>${escapeHtml(feedback.title)}</strong> ${escapeHtml(feedback.body)}</p>
			</div>
		`;
	}

	function renderReward() {
		const summary = runSummary();
		const colors = hatchedColors();
		return `
			<section class="screen reward-screen">
				<div class="reward-hero">
					<div class="home-wings">${ART.butterfly({ color: colors[colors.length - 1] })}</div>
					<div class="reward-center">
						<p class="reward-name">${escapeHtml(state.playerName)}</p>
						<h1>${ART.lineText(`${summary.gradeLabel} complete!`)}</h1>
						${renderCollection()}
						<dl class="numbers">
							<div class="is-main"><dt>points</dt><dd data-count-points data-score="${state.score}">${ART.lineText(state.score)}</dd></div>
							<div><dt>first try</dt><dd>${ART.lineText(state.firstTry)}</dd></div>
							<div><dt>time</dt><dd>${ART.lineText(formatDuration(elapsedMs()))}</dd></div>
						</dl>
						<div class="actions">
							<button class="btn primary big" type="button" data-action="view-certificate">Get my certificate</button>
							<button class="btn white big" type="button" data-action="start-setup">Next Player</button>
						</div>
						<div class="actions">
							<button class="btn on-blue" type="button" data-action="restart-run">Play Again</button>
							<button class="btn on-blue" type="button" data-action="leaderboard">Leaderboard</button>
							<button class="btn on-blue" type="button" data-action="home">Home</button>
						</div>
					</div>
					<img class="flexi home-flexi" src="${MASCOTS.clap}" alt="Flexi the robot cheering" />
				</div>
				${renderReviewSection()}
			</section>
		`;
	}

	// The butterflies hatched in this run.
	function renderCollection() {
		const colors = hatchedColors();
		if (colors.length < 2) return "";
		return `<div class="collection" role="img" aria-label="${colors.length} butterflies hatched">${colors.map((color) => ART.butterfly({ color })).join("")}</div>`;
	}

	function renderReviewSection() {
		const skipped = totalAdminSkipped();
		if (!state.missedQuestions.length) {
			return skipped ? `<p class="review-note">${skipped} skipped for zero points.</p>` : "";
		}

		return `
			<section class="review">
				<header>
					<img src="${MASCOTS.teaching}" alt="" />
					<div>
						<h2>Worth another look</h2>
						${skipped ? `<p>${skipped} skipped for zero points.</p>` : ""}
					</div>
				</header>
				<div class="review-list">
					${state.missedQuestions.map((item) => `
						<article class="review-item">
							<p>Grade ${item.grade}, ${escapeHtml(item.subject)}</p>
							<h3>${escapeHtml(item.prompt)}</h3>
							<p><strong>${escapeHtml(item.answer)}</strong></p>
							<p>${escapeHtml(item.explanation)}</p>
						</article>
					`).join("")}
				</div>
			</section>
		`;
	}

	function renderCertificate() {
		const summary = runSummary();
		const colors = hatchedColors();
		const hasSelfie = Boolean(state.selfieDataUrl);
		const isReady = certificateReady();
		const stampShouldAnimate = state.stampAnimateOnRender;
		state.stampAnimateOnRender = false;
		return `
			<section class="screen certificate-screen">
				<div class="certificate-sheet">
					<img class="certificate-logo" src="img/logo.webp" alt="Flexi Academy" />
					${isReady ? `<div class="certificate-stamp ${stampShouldAnimate ? "stamp-animate" : ""}">${renderCertificateStamp()}</div>` : ""}
					<div class="winged-photo">
						${ART.butterfly({ color: colors[colors.length - 1] })}
						${state.photoSkipped ? "" : `
							<div class="certificate-selfie ${hasSelfie ? "captured" : ""}">
								${hasSelfie
									? `<img src="${state.selfieDataUrl}" alt="${escapeAttr(state.playerName)} selfie" />`
									: `<video id="camera-preview" autoplay playsinline muted></video>`
								}
							</div>
						`}
					</div>
					<p class="certificate-kicker">Certificate of Achievement</p>
					<h1>${escapeHtml(state.playerName)}</h1>
					<p class="certificate-copy">has completed ${escapeHtml(summary.gradeLabel)} with ${state.score} points in ${formatDuration(elapsedMs())}.</p>
					${renderCollection()}
					<dl class="certificate-meta">
						<div><dt>first try</dt><dd>${state.firstTry}</dd></div>
						<div><dt>best streak</dt><dd>${state.bestStreak}</dd></div>
						<div><dt>date</dt><dd>${todayLabel()}</dd></div>
					</dl>
					<p class="certificate-footer">Flexi Academy, OSSD Challenge</p>
					<img class="certificate-flexi" src="${MASCOTS.clap}" alt="" />
				</div>
				<div class="certificate-tools no-print">
					<p id="camera-status" class="camera-status ${state.cameraError ? "error" : ""}">${escapeHtml(certificateCameraMessage())}</p>
					<canvas id="photo-canvas" hidden></canvas>
					<input id="photo-upload" type="file" accept="image/*" data-photo-upload hidden />
					<div class="actions selfie-actions">
						${isReady ? `<button class="btn primary big" type="button" data-action="print-certificate">Print</button>` : ""}
						${renderPhotoActions()}
					</div>
					<div class="actions">
						<button class="btn quiet" type="button" data-action="start-setup">Next Player</button>
						<button class="btn quiet" type="button" data-action="back-reward">Back</button>
					</div>
				</div>
			</section>
		`;
	}

	function certificateReady() {
		return Boolean(state.selfieDataUrl) || state.photoSkipped;
	}

	function renderPhotoActions() {
		if (certificateReady()) {
			return `<button class="btn ghost" type="button" data-action="retake-selfie">${state.photoSkipped ? "Add Photo" : "Change Photo"}</button>`;
		}

		let cameraButton = `<button class="btn primary" type="button" data-action="capture-selfie">Capture Selfie</button>`;
		if (state.cameraStatus === "blocked") {
			cameraButton = `<button class="btn primary" type="button" data-action="retry-camera">Try Camera Again</button>`;
		} else if (state.cameraStatus === "unavailable") {
			cameraButton = "";
		}

		return `
			${cameraButton}
			<button class="btn ghost" type="button" data-action="choose-photo">Upload Photo</button>
			<button class="btn ghost" type="button" data-action="skip-photo">Continue Without Photo</button>
		`;
	}

	function renderCertificateStamp() {
		const stampImage = CERTIFICATE_STAMP_IMAGE.trim();
		if (stampImage) {
			return `<img class="certificate-stamp-image" src="${escapeAttr(stampImage)}" alt="Certificate stamp" />`;
		}

		return `
			<div class="certificate-stamp-placeholder">
				<strong>OSSD</strong>
				<span>stamp image placeholder</span>
			</div>
		`;
	}

	function startCertificateCamera() {
		if (certificateReady()) {
			stopCertificateCamera();
			return;
		}

		const video = document.getElementById("camera-preview");
		if (!video) return;

		if (cameraStream) {
			video.srcObject = cameraStream;
			return;
		}

		// A request is already pending, or it failed and is waiting for an explicit retry.
		if (state.cameraStatus !== "idle") return;

		if (typeof navigator === "undefined" || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
			showCameraProblem("unavailable", "The camera is not available here. Upload a photo or continue without one.");
			return;
		}

		cameraRequestId += 1;
		const requestId = cameraRequestId;
		state.cameraStatus = "starting";
		state.cameraError = "";
		setCameraStatus("Starting camera. Allow permission if prompted.");

		navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false })
			.then((stream) => {
				if (requestId !== cameraRequestId) {
					// The student left the certificate before the camera finished starting.
					stream.getTracks().forEach((track) => track.stop());
					return;
				}
				cameraStream = stream;
				state.cameraStatus = "ready";
				state.cameraError = "";
				const currentVideo = document.getElementById("camera-preview");
				if (currentVideo) {
					currentVideo.srcObject = stream;
					currentVideo.play().catch(() => {});
				}
				setCameraStatus("Camera ready. Capture a selfie to unlock printing.");
			})
			.catch(() => {
				if (requestId !== cameraRequestId) return;
				showCameraProblem("blocked", "The camera could not start. Allow access and try again, upload a photo, or continue without one.");
			});
	}

	function showCameraProblem(status, message) {
		state.cameraStatus = status;
		state.cameraError = message;
		render();
	}

	function stopCertificateCamera() {
		// Changing the id makes any camera request still in progress discard its stream.
		cameraRequestId += 1;
		state.cameraStatus = "idle";
		state.cameraError = "";
		if (!cameraStream) return;
		cameraStream.getTracks().forEach((track) => track.stop());
		cameraStream = null;
	}

	function captureSelfie() {
		const video = document.getElementById("camera-preview");
		const canvas = document.getElementById("photo-canvas");

		if (!video || !canvas) return;
		if (!video.videoWidth || !video.videoHeight) {
			state.cameraError = "Camera is still starting. Try again in a moment.";
			setCameraStatus(state.cameraError, true);
			return;
		}

		canvas.width = video.videoWidth;
		canvas.height = video.videoHeight;
		const ctx = canvas.getContext("2d");
		ctx.translate(canvas.width, 0);
		ctx.scale(-1, 1);
		ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

		useCertificatePhoto(canvas.toDataURL("image/jpeg", 0.9));
	}

	function useCertificatePhoto(dataUrl) {
		stopCertificateCamera();
		state.selfieDataUrl = dataUrl;
		state.photoSkipped = false;
		state.stampAnimateOnRender = true;
		render();
	}

	function uploadCertificatePhoto(input) {
		const file = input.files && input.files[0];
		input.value = "";
		if (!file) return;

		const run = state;
		const isCurrent = () => state === run && state.route === "certificate" && !certificateReady();
		const url = URL.createObjectURL(file);
		const image = new Image();
		image.onload = () => {
			URL.revokeObjectURL(url);
			if (!isCurrent()) return;
			const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
			const canvas = document.createElement("canvas");
			canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
			canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
			const ctx = canvas.getContext("2d");
			ctx.fillStyle = "#fff";
			ctx.fillRect(0, 0, canvas.width, canvas.height);
			ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
			useCertificatePhoto(canvas.toDataURL("image/jpeg", 0.9));
		};
		image.onerror = () => {
			URL.revokeObjectURL(url);
			if (!isCurrent()) return;
			state.cameraError = "That file could not be opened. Choose a JPG or PNG photo.";
			setCameraStatus(state.cameraError, true);
		};
		image.src = url;
	}

	function skipCertificatePhoto() {
		stopCertificateCamera();
		state.photoSkipped = true;
		state.stampAnimateOnRender = true;
		render();
	}

	function retakeSelfie() {
		stopCertificateCamera();
		state.selfieDataUrl = null;
		state.photoSkipped = false;
		state.stampAnimateOnRender = false;
		render();
	}

	function setCameraStatus(message, isError = false) {
		const status = document.getElementById("camera-status");
		if (!status) return;
		status.textContent = message;
		status.classList.toggle("error", isError);
		announce(message);
	}

	function certificateCameraMessage() {
		if (state.cameraError) return state.cameraError;
		if (state.photoSkipped) return "No photo added. Printing is unlocked.";
		if (state.selfieDataUrl) return "Photo added. Printing is unlocked.";
		if (state.cameraStatus === "starting") return "Starting camera. Allow permission if prompted.";
		if (state.cameraStatus === "ready") return "Camera ready. Capture a selfie to unlock printing.";
		return "Add a photo or continue without one to unlock printing.";
	}

	function renderLeaderboard() {
		const rows = readLeaderboard();
		const groups = LOGIC.leaderboardGroups(rows);
		const group = selectedLeaderboardGroup(rows, groups);
		const groupRows = rows.filter((row) => LOGIC.rowGroup(row) === group);
		return `
			<section class="screen leaderboard-screen">
				<div class="leaderboard-panel">
					<h1>${ART.lineText("Leaderboard")}</h1>
					${groupRows.length ? `
						${renderPodium(groupRows.slice(0, 3))}
						<label class="field leaderboard-filter">
							<span>Track and starting grade</span>
							<select data-leaderboard-group-select>
								${groups.map((key) => `<option value="${escapeAttr(key)}" ${key === group ? "selected" : ""}>${escapeHtml(LOGIC.groupLabel(key))}</option>`).join("")}
							</select>
						</label>
						${groupRows.length > 3 ? `
							<ol class="leaderboard-list" start="4">
								${groupRows.slice(3).map((row, index) => renderLeaderRow(row, index + 3)).join("")}
							</ol>
						` : ""}
					` : `<div class="empty-state">No completed runs yet.</div>`}
					<div class="actions">
						${state.finishedAt ? `<button class="btn primary" type="button" data-action="back-reward">Back to my score</button>` : ""}
						<button class="btn ${state.finishedAt ? "ghost" : "primary"}" type="button" data-action="home">Home</button>
						<button class="btn quiet" type="button" data-action="clear-leaderboard" ${rows.length ? "" : "disabled"}>Clear All</button>
					</div>
				</div>
			</section>
		`;
	}

	function renderPodium(rows) {
		const colors = ["#ffc93c", "#00a7d1", "#f55a2c"];
		return `
			<ol class="podium">
				${rows.map((row, index) => `
					<li class="podium-place place-${index + 1} ${row.id === state.leaderboardEntryId ? "is-current" : ""}">
						${ART.butterfly({ color: colors[index] })}
						<strong>${escapeHtml(row.name)}</strong>
						<span>${row.score} points</span>
						<span>${formatDuration(row.ms || 0)}</span>
						<div class="podium-step">${ART.lineText(index + 1)}</div>
					</li>
				`).join("")}
			</ol>
		`;
	}

	// Opens on the group of the run just played, or else the most recent run.
	function selectedLeaderboardGroup(rows, groups) {
		if (groups.includes(state.leaderboardGroup)) return state.leaderboardGroup;
		const own = LOGIC.groupKey(state.mode, state.startGrade);
		if (state.finishedAt && groups.includes(own)) return own;
		const latest = rows.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
		return latest ? LOGIC.rowGroup(latest) : "";
	}

	function renderLeaderRow(row, index) {
		return `
			<li class="leader-row ${row.id === state.leaderboardEntryId ? "is-current" : ""}">
				<div class="rank">${index + 1}</div>
				<div class="leader-main">
					<strong>${escapeHtml(row.name)}</strong>
					<span>${escapeHtml(row.gradeLabel || "Grades")}</span>
				</div>
				<div class="leader-meta">${row.score} pts - ${row.firstTry || 0} first try${row.adminSkipped ? ` - ${row.adminSkipped} skipped` : ""} - ${formatDuration(row.ms || 0)}</div>
			</li>
		`;
	}

	function renderFatalError() {
		return `
			<section class="screen leaderboard-screen">
				<div class="leaderboard-panel">
					<h1>Content failed to load</h1>
					<p class="empty-state">The grade catalog was not found. Check that data.js loads before script.js.</p>
				</div>
			</section>
		`;
	}

	function currentGrade() {
		return gradeById(state.currentGrade) || GRADE_CATALOG[0];
	}

	function currentQuestions() {
		return state.runPlan[state.currentGrade];
	}

	function currentQuestion() {
		return currentQuestions()[state.currentQuestion];
	}

	function gradeById(id) {
		return GRADE_CATALOG.find((grade) => grade.id === Number(id));
	}

	function totalQuestionsInRun() {
		return Object.values(state.runPlan).reduce((total, questions) => total + questions.length, 0);
	}

	function runGrades() {
		return GRADE_CATALOG.filter((grade) => state.runPlan[grade.id]);
	}

	function nextGradeIdInRun(gradeId) {
		const nextGrade = runGrades().find((grade) => grade.id > gradeId);
		return nextGrade ? nextGrade.id : null;
	}

	function isFinalGrade(gradeId) {
		return !nextGradeIdInRun(gradeId);
	}

	function totalCatalogQuestions() {
		return GRADE_CATALOG.reduce((total, grade) => total + grade.questions.length, 0);
	}

	function answeredCount() {
		return state.answerLog.length;
	}

	function totalAdminSkipped() {
		return state.answerLog.filter((item) => item.adminSkipped).length;
	}

	// Share of the current grade's butterfly that is drawn, from 0 to 1.
	function hatchProgress() {
		if (state.phase === "gradeComplete") return 1;
		const solved = state.feedback && state.feedback.correct ? 1 : 0;
		return (state.currentQuestion + solved) / currentQuestions().length;
	}

	function continueLabel() {
		if (state.currentQuestion < currentQuestions().length - 1) return "Next question";
		return "Finish the butterfly";
	}

	function mascotForState() {
		if (state.phase === "gradeComplete") {
			return { src: MASCOTS.clap, mood: "happy", speech: "It's alive! Ready for the next one?" };
		}
		if (state.feedback && state.feedback.correct) {
			return {
				src: MASCOTS.happy,
				mood: "happy",
				speech: state.currentStreak >= 3 ? `${state.currentStreak} in a row! You're flying!` : "Yes! Look at those wings grow!"
			};
		}
		if (state.feedback) {
			return {
				src: MASCOTS.thinking,
				mood: "thinking",
				speech: state.currentAttempts > 1 ? "Take your time and read the clues." : state.currentAttempts ? "So close! Try once more." : "Pick an answer first."
			};
		}
		return { src: MASCOTS.waving, mood: "calm", speech: state.currentQuestion ? "Keep going, the wings are growing!" : "Answer to draw your butterfly!" };
	}

	function gradeStats(gradeId) {
		const logs = state.answerLog.filter((item) => item.grade === gradeId);
		return {
			points: logs.reduce((total, item) => total + item.points, 0),
			firstTry: logs.filter((item) => item.firstTry).length,
			missed: logs.filter((item) => !item.firstTry && !item.adminSkipped).length,
			skipped: logs.filter((item) => item.adminSkipped).length
		};
	}

	function gradeCompleteMessage(stats) {
		if (stats.missed === 0 && stats.skipped) return `${stats.skipped} skipped for zero points.`;
		if (stats.missed === 0) return "No misses at all!";
		if (stats.missed === 1) return "One question is saved for another look at the end.";
		return `${stats.missed} questions are saved for another look at the end.`;
	}

	function runSummary() {
		const skipped = totalAdminSkipped();
		const grades = state.completedGrades.slice().sort((a, b) => a - b);
		const gradeLabel = grades.length === 1 ? `Grade ${grades[0]}` : `Grades ${grades[0]}-${grades[grades.length - 1]}`;
		return {
			title: `${gradeLabel} complete`,
			gradeLabel,
			message: `${state.playerName} scored ${state.score} points across ${answeredCount()} prompts${skipped ? ` (${skipped} skipped)` : ""}.`
		};
	}

	function buildLeaderboardEntry() {
		const summary = runSummary();
		return {
			id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
			name: state.playerName,
			mode: state.mode,
			startGrade: state.startGrade,
			gradeLabel: summary.gradeLabel,
			score: state.score,
			grades: state.completedGrades.length,
			firstTry: state.firstTry,
			bestStreak: state.bestStreak,
			reviewItems: state.missedQuestions.length,
			adminSkipped: totalAdminSkipped(),
			ms: elapsedMs(),
			date: new Date().toISOString()
		};
	}

	function readCatalog() {
		let saved = null;
		try {
			saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.catalog) || "null");
		} catch {
			// Unreadable data is treated as no saved bank.
		}
		// Banks saved by earlier versions are a plain list with no record of the defaults.
		const savedGrades = normalizeCatalog(Array.isArray(saved) ? saved : saved && saved.catalog);
		if (!savedGrades.length) {
			catalogBase = LOGIC.catalogBase(DEFAULT_GRADE_CATALOG);
			return deepClone(DEFAULT_GRADE_CATALOG);
		}
		const merged = LOGIC.mergeCatalog(savedGrades, saved.base || {}, DEFAULT_GRADE_CATALOG);
		catalogBase = merged.base;
		staleGrades = merged.stale;
		return merged.catalog;
	}

	function persistCatalog() {
		writeStorage(STORAGE_KEYS.catalog, { catalog: GRADE_CATALOG, base: catalogBase });
	}

	// Storage can be full or blocked. The game still works then, it just does not remember.
	function writeStorage(key, value) {
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch (error) {
			console.warn("Could not save on this device.", error);
		}
	}

	function normalizeCatalog(catalog) {
		if (!Array.isArray(catalog)) return [];
		return catalog
			.map((grade, index) => normalizeGrade(grade, index + 1))
			.filter(Boolean)
			.sort((a, b) => a.id - b.id);
	}

	function normalizeGrade(grade, fallbackId) {
		if (!grade || typeof grade !== "object") return null;
		const id = Number(grade.id) || fallbackId;
		const questions = Array.isArray(grade.questions)
			? grade.questions.map((question, index) => normalizeQuestion(question, id, index + 1)).filter(Boolean)
			: [];
		if (!questions.length) questions.push(defaultQuestion(id));
		return {
			id,
			title: String(grade.title || `Grade ${id}`),
			focus: String(grade.focus || "Custom question set"),
			color: normalizeHexColor(grade.color, "#008ca8"),
			questions
		};
	}

	function normalizeQuestion(question, gradeId, index) {
		if (!question || typeof question !== "object") return defaultQuestion(gradeId, index);
		const type = supportedEditorType(question.type);
		const base = {
			id: String(question.id || `g${gradeId}-q${index}`),
			type,
			subject: String(question.subject || "General"),
			prompt: String(question.prompt || "Untitled question"),
			explanation: String(question.explanation || "Review the question details.")
		};

		if (type === "fill") {
			return {
				...base,
				answers: Array.isArray(question.answers) && question.answers.length ? question.answers.map(String) : ["answer"],
				inputMode: ["text", "numeric", "decimal"].includes(question.inputMode) ? question.inputMode : "text"
			};
		}

		if (type === "match") {
			const pairs = Array.isArray(question.pairs)
				? question.pairs
					.filter((pair) => pair && typeof pair === "object")
					.map((pair) => ({ label: String(pair.label || "Item"), answer: String(pair.answer || "Match") }))
				: [{ label: "Item", answer: "Match" }];
			const choices = Array.isArray(question.choices) ? question.choices.map(String) : [];
			return {
				...base,
				pairs: pairs.length ? pairs : [{ label: "Item", answer: "Match" }],
				choices: uniqueStrings([...choices, ...pairs.map((pair) => pair.answer)])
			};
		}

		const options = Array.isArray(question.options) && question.options.length >= 2 ? question.options.map(String) : ["Option A", "Option B"];
		return {
			...base,
			options,
			answer: clampNumber(Number(question.answer), 0, options.length - 1)
		};
	}

	function defaultQuestion(gradeId, index) {
		const stamp = Date.now().toString(36).slice(-5);
		return {
			id: `g${gradeId}-q${index || stamp}`,
			type: "choice",
			subject: "General",
			prompt: "New question prompt",
			options: ["Option A", "Option B", "Option C", "Option D"],
			answer: 0,
			explanation: "Explain why the correct answer is right."
		};
	}

	function convertQuestionType(question, type) {
		const base = {
			id: question.id,
			type,
			subject: question.subject || "General",
			prompt: question.prompt || "Untitled question",
			explanation: question.explanation || "Review the question details."
		};
		if (type === "fill") {
			return {
				...base,
				answers: [LOGIC.answerLabel(question)],
				inputMode: "text"
			};
		}
		if (type === "match") {
			return {
				...base,
				pairs: [{ label: "Item", answer: LOGIC.answerLabel(question) }],
				choices: [LOGIC.answerLabel(question)]
			};
		}
		return {
			...base,
			options: ["Option A", "Option B", "Option C", "Option D"],
			answer: 0
		};
	}

	function supportedEditorType(type) {
		return ["choice", "fill", "match"].includes(type) ? type : "choice";
	}

	function typeLabel(type) {
		if (type === "fill") return "Fill in the blank";
		if (type === "match") return "Matching";
		return "Multiple choice";
	}

	function parseLines(value) {
		return String(value || "")
			.split(/\r?\n/)
			.map((item) => item.trim())
			.filter(Boolean);
	}

	function parsePairs(value) {
		return parseLines(value)
			.map((line) => {
				const separator = line.includes("=") ? "=" : line.includes("|") ? "|" : "";
				if (!separator) return null;
				const [label, ...answerParts] = line.split(separator);
				const answer = answerParts.join(separator).trim();
				if (!label.trim() || !answer) return null;
				return { label: label.trim(), answer };
			})
			.filter(Boolean);
	}

	function uniqueStrings(items) {
		return [...new Set(items.map((item) => String(item || "").trim()).filter(Boolean))];
	}

	function uniqueQuestionId(grade, requestedId, currentId = "") {
		const base = slugify(requestedId) || `g${grade.id}-q`;
		let candidate = base;
		let index = 2;
		while (grade.questions.some((question) => question.id === candidate && question.id !== currentId)) {
			candidate = `${base}-${index}`;
			index += 1;
		}
		return candidate;
	}

	function slugify(value) {
		return String(value || "")
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "");
	}

	function clampNumber(value, min, max) {
		if (!Number.isFinite(value)) return min;
		return Math.min(max, Math.max(min, Math.round(value)));
	}

	function normalizeHexColor(value, fallback) {
		const color = String(value || "").trim();
		return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
	}

	function deepClone(value) {
		return JSON.parse(JSON.stringify(value));
	}

	function readLeaderboard() {
		try {
			const rows = JSON.parse(localStorage.getItem(STORAGE_KEYS.leaderboard) || "[]");
			return LOGIC.rankRows(rows.filter((row) => row && row.name));
		} catch {
			return [];
		}
	}

	function startClock() {
		stopClock();
		timerId = window.setInterval(updateTimerDisplay, 1000);
	}

	function stopClock() {
		if (timerId) {
			window.clearInterval(timerId);
			timerId = null;
		}
	}

	function updateTimerDisplay() {
		const timer = app.querySelector("[data-timer]");
		if (timer) timer.textContent = formatDuration(elapsedMs());
	}

	function elapsedMs() {
		if (!state.startedAt) return 0;
		const end = state.finishedAt || Date.now();
		return Math.max(0, end - state.startedAt);
	}

	function formatDuration(ms) {
		const totalSeconds = Math.floor(ms / 1000);
		const minutes = Math.floor(totalSeconds / 60);
		const seconds = totalSeconds % 60;
		return `${minutes}:${String(seconds).padStart(2, "0")}`;
	}

	function todayLabel() {
		return new Date().toLocaleDateString("en-US", {
			year: "numeric",
			month: "long",
			day: "numeric"
		});
	}

	function getRoute() {
		const route = window.location.hash.replace(/^#\/?/, "") || "home";
		if (route === "results") return "reward";
		return ["home", "setup", "settings", "game", "reward", "certificate", "leaderboard"].includes(route) ? route : "home";
	}

	function navigate(route) {
		const previousRoute = renderedRoute || state.route || getRoute();
		const shouldTransition = shouldUseRouteTransition(previousRoute, route);

		state.route = route;
		if (shouldTransition) beginRouteTransition();
		if (getRoute() !== route) window.location.hash = route;
		if (!shouldTransition) render();
	}

	function shouldUseRouteTransition(previousRoute, nextRoute) {
		return !reducedMotion.matches
			&& previousRoute
			&& previousRoute !== nextRoute
			&& previousRoute !== "settings"
			&& nextRoute !== "settings"
			&& app.innerHTML.trim().length > 0;
	}

	function beginRouteTransition() {
		const overlay = ensureRouteTransition();
		isRouteTransitioning = true;
		window.clearTimeout(routeTransitionTimer);
		window.clearTimeout(routeTransitionCleanupTimer);

		overlay.classList.remove("closing", "opening");
		void overlay.offsetWidth;
		overlay.classList.add("closing");

		routeTransitionTimer = window.setTimeout(() => {
			isRouteTransitioning = false;
			render();
			overlay.classList.replace("closing", "opening");
			routeTransitionCleanupTimer = window.setTimeout(() => overlay.classList.remove("opening"), 460);
		}, 660);
	}

	function ensureRouteTransition() {
		let overlay = document.getElementById("route-transition");
		if (overlay) return overlay;

		overlay = document.createElement("div");
		overlay.id = "route-transition";
		overlay.className = "route-transition";
		overlay.setAttribute("aria-hidden", "true");
		overlay.innerHTML = `
			<div class="cover cover-left"></div>
			<div class="cover cover-right"></div>
			${ART.butterfly({ color: "#ffffff" })}
		`;
		document.body.appendChild(overlay);
		return overlay;
	}

	function escapeHtml(value) {
		return String(value)
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#039;");
	}

	function escapeAttr(value) {
		return escapeHtml(value);
	}
})();
