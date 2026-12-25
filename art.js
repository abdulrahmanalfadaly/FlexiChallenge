/* Flexi OSSD Challenge - artwork drawn in code: the logo butterfly, the line lettering, and the flock */
(function () {
	"use strict";

	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

	/* The butterfly from the Flexi Academy logo. x = 0 is the body, so scaling x flaps the wings. */

	const UPPER = "M0 166C-28 96 -95 44 -211 48C-150 118 -80 190 0 238";
	// The lower wing ends on the upper wing's line. LOWER_CLOSE follows that line back to the body.
	const LOWER = "C-60 274 -120 300 -169 311C-169 262 -120 236 -79 214L-54.1 201";
	const LOWER_CLOSE = "C-36.6 214.5 -18.6 226.9 0 238Z";
	const WING_LINE = UPPER + LOWER;
	const WING_FILL = `${UPPER}Z M0 238${LOWER}${LOWER_CLOSE}`;
	const ANTENNAE = "M-70 30C-36 42 -12 66 0 93C12 66 36 42 70 30";

	// How much of one stroke is drawn when the whole butterfly is drawn up to "progress".
	function strokePart(progress, start, length) {
		return Math.min(1, Math.max(0, (progress - start) / length)).toFixed(3);
	}

	function wing(side, progress, from) {
		const start = side === "left" ? 0 : 0.42;
		const style = `--to:${strokePart(progress, start, 0.42)};--from:${strokePart(from, start, 0.42)}`;
		return `
			<g class="wing wing-${side}">
				<g ${side === "right" ? "transform=\"scale(-1 1)\"" : ""}>
					<path class="wing-fill" d="${WING_FILL}" />
					<path class="fly-line" pathLength="1" d="${WING_LINE}" style="${style}" />
				</g>
			</g>
		`;
	}

	// progress and from (0 to 1) say how much of the line is drawn now and was drawn before.
	function butterfly({ color = "#00a7d1", className = "", progress = 1, from = progress } = {}) {
		const antennae = `--to:${strokePart(progress, 0.84, 0.16)};--from:${strokePart(from, 0.84, 0.16)}`;
		return `
			<svg class="fly ${className} ${progress >= 1 ? "is-whole" : ""}" viewBox="-226 14 452 312" style="--wing:${color}" aria-hidden="true" focusable="false">
				${wing("left", progress, from)}
				${wing("right", progress, from)}
				<path class="fly-line antennae" pathLength="1" d="${ANTENNAE}" style="${antennae}" />
			</svg>
		`;
	}

	/* Lettering made of single rounded strokes, like the wordmark in the logo.
	   Each glyph is [width, path]. Capitals are 100 high, small letters 60. */

	const BOWL = "M60 70A30 30 0 1 1 0 70A30 30 0 1 1 60 70";
	const GLYPHS = {
		a: [60, `${BOWL}M60 40V100`],
		b: [60, `M0 0V100${BOWL}`],
		c: [52, "M52 49A30 30 0 1 0 52 91"],
		d: [60, `${BOWL}M60 0V100`],
		e: [58, "M14 84L54 52A30 30 0 1 0 56 85"],
		f: [34, "M36 0A22 22 0 0 0 14 22V100M0 42H34"],
		g: [60, `${BOWL}M60 40V102A28 28 0 0 1 8 116`],
		h: [60, "M0 0V100M0 70A30 30 0 0 1 60 70V100"],
		i: [0, "M0 42V100M0 14v.1"],
		k: [46, "M0 0V100M42 42L0 76M16 64L46 100"],
		l: [0, "M0 0V100"],
		m: [88, "M0 100V62A22 22 0 0 1 44 62V100M44 62A22 22 0 0 1 88 62V100"],
		n: [60, "M0 100V70A30 30 0 0 1 60 70V100"],
		o: [60, BOWL],
		p: [60, `M0 40V130${BOWL}`],
		r: [28, "M0 100V70A30 30 0 0 1 28 40"],
		s: [46, "M44 52C38 36 4 36 4 55C4 74 46 66 46 84C46 104 6 104 0 88"],
		t: [34, "M14 14V78A22 22 0 0 0 36 100M0 42H34"],
		u: [60, "M0 40V70A30 30 0 0 0 60 70V40"],
		v: [56, "M0 40C14 50 24 74 28 100C32 74 42 50 56 40"],
		w: [96, "M0 40C10 52 20 76 24 100C28 76 36 56 48 48C60 56 68 76 72 100C76 76 86 52 96 40"],
		x: [56, "M0 40A28 30 0 0 1 28 70A28 30 0 0 1 0 100M56 40A28 30 0 0 0 28 70A28 30 0 0 0 56 100"],
		y: [60, "M0 40V70A30 30 0 0 0 60 70M60 40V130"],
		z: [48, "M0 42H48L0 98H48"],
		A: [60, "M0 100V30A30 30 0 0 1 60 30V100M0 56H60"],
		C: [70, "M70 14A42 50 0 1 0 70 86"],
		F: [44, "M46 0H24A24 24 0 0 0 0 24V100M0 54H42"],
		G: [70, "M70 14A42 50 0 1 0 70 86V56H46"],
		L: [46, "M0 0V76A24 24 0 0 0 24 100H46"],
		R: [58, "M0 100V24A24 24 0 0 1 24 0H32A27 27 0 0 1 32 54H0M30 54L58 100"],
		0: [60, "M30 0A30 30 0 0 1 60 30V70A30 30 0 0 1 0 70V30A30 30 0 0 1 30 0"],
		1: [22, "M0 18L22 0V100"],
		2: [58, "M2 26A28 28 0 1 1 52 42L0 100H58"],
		3: [56, "M4 14A26 26 0 1 1 28 50A26 26 0 1 1 2 84"],
		4: [60, "M44 100V0L0 70H60"],
		5: [56, "M52 0H10L6 44C16 36 56 34 56 68C56 104 10 108 0 84"],
		6: [60, "M46 2C20 18 0 44 0 70A30 30 0 1 0 30 40C16 40 4 50 1 62"],
		7: [56, "M0 0H56L18 100"],
		8: [54, "M27 46A23 23 0 1 1 27 0A23 23 0 1 1 27 46A27 27 0 1 1 27 100A27 27 0 1 1 27 46"],
		9: [60, "M14 98C40 82 60 56 60 30A30 30 0 1 0 30 60C44 60 56 50 59 38"],
		"-": [30, "M0 58H30"],
		"+": [44, "M0 60H44M22 38V82"],
		":": [0, "M0 52v.1M0 92v.1"],
		".": [0, "M0 98v.1"],
		"!": [0, "M0 0V68M0 98v.1"],
		"?": [48, "M0 24A24 24 0 1 1 28 48V68M28 98v.1"]
	};
	const GLYPH_GAP = 25;

	// Only for fixed wording and numbers. Names and questions can hold any character, so they use the text font.
	function lineText(text) {
		let index = 0;
		const words = String(text).split(" ").map((word) => {
			let x = 0;
			const strokes = [...word].map((letter) => {
				const [width, path] = GLYPHS[letter];
				const stroke = `<path pathLength="1" transform="translate(${x} 0)" d="${path}" style="--i:${index}" />`;
				x += width + GLYPH_GAP;
				index += 1;
				return stroke;
			}).join("");
			return `<svg viewBox="-9 -9 ${x - GLYPH_GAP + 18} 148" focusable="false">${strokes}</svg>`;
		}).join("");
		return `<span class="line-text"><span class="sr-only">${text}</span><span class="line-words" aria-hidden="true">${words}</span></span>`;
	}

	/* The flock: small butterflies on a canvas that outlives every screen */

	const wingLine = new Path2D(WING_LINE);
	const wingFill = new Path2D(WING_FILL);
	const antennae = new Path2D(ANTENNAE);
	const canvas = document.getElementById("sky");
	const context = canvas.getContext("2d");
	const pointer = { x: -999, y: -999 };
	const MAX_VISITORS = 40;
	let flock = [];
	let lineColor = "#009fc7";
	let staysAtEdges = false;
	let lastFrame = 0;
	let frameId = 0;

	function random(min, max) {
		return min + Math.random() * (max - min);
	}

	function resizeSky() {
		const ratio = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = window.innerWidth * ratio;
		canvas.height = window.innerHeight * ratio;
		context.setTransform(ratio, 0, 0, ratio, 0, 0);
	}

	function newFly(color, x, y) {
		return {
			color, x, y,
			angle: random(0, Math.PI * 2),
			speed: random(28, 60),
			size: random(0.07, 0.13),
			phase: random(0, 6),
			life: Infinity
		};
	}

	// One resident butterfly per colour. Those already flying stay where they are.
	function setFlock(colors, options = {}) {
		lineColor = options.line || "#009fc7";
		staysAtEdges = Boolean(options.edges);
		if (reducedMotion.matches) return;
		const residents = flock.filter((fly) => fly.life === Infinity).slice(0, colors.length);
		const visitors = flock.filter((fly) => fly.life !== Infinity);
		flock = [
			...colors.map((color, index) => {
				if (residents[index]) return Object.assign(residents[index], { color });
				return newFly(color, Math.random() < 0.5 ? -30 : window.innerWidth + 30, random(0, window.innerHeight));
			}),
			...visitors
		];
		start();
	}

	// Butterflies that fly out from a point and leave.
	function burst(x, y, colors, count = 10) {
		if (reducedMotion.matches || !colors.length) return;
		// Fast tapping replaces the oldest visitors instead of filling the sky.
		const visitors = flock.filter((fly) => fly.life !== Infinity).slice(-MAX_VISITORS + count);
		flock = [...flock.filter((fly) => fly.life === Infinity), ...visitors];
		for (let index = 0; index < count; index += 1) {
			flock.push(Object.assign(newFly(colors[index % colors.length], x, y), {
				angle: (index / count) * Math.PI * 2 + random(-0.2, 0.2),
				speed: random(190, 420),
				size: random(0.08, 0.17),
				life: random(0.8, 1.4)
			}));
		}
		start();
	}

	function start() {
		if (frameId || !flock.length) return;
		lastFrame = performance.now();
		frameId = requestAnimationFrame(drawFrame);
	}

	function drawFrame(now) {
		const elapsed = (now - lastFrame) / 1000;
		const seconds = Math.min(0.05, elapsed);
		lastFrame = now;
		context.clearRect(0, 0, window.innerWidth, window.innerHeight);
		flock.forEach((fly) => {
			fly.life -= elapsed;
		});
		flock = flock.filter((fly) => fly.life > 0);
		flock.forEach((fly) => {
			moveFly(fly, seconds);
			drawFly(fly);
		});
		frameId = flock.length ? requestAnimationFrame(drawFrame) : 0;
	}

	function moveFly(fly, seconds) {
		const isVisitor = fly.life !== Infinity;
		fly.phase += seconds * (isVisitor ? 22 : 11);
		fly.angle += random(-2.4, 2.4) * seconds;
		let speed = fly.speed;

		if (!isVisitor) {
			const fromPointer = Math.hypot(fly.x - pointer.x, fly.y - pointer.y);
			if (fromPointer < 130) {
				turnTowards(fly, Math.atan2(fly.y - pointer.y, fly.x - pointer.x), 9 * seconds);
				speed *= 4;
			} else {
				const home = homePoint(fly);
				if (home) turnTowards(fly, Math.atan2(home.y - fly.y, home.x - fly.x), 1.8 * seconds);
			}
		}

		fly.x += Math.cos(fly.angle) * speed * seconds;
		fly.y += Math.sin(fly.angle) * speed * seconds + Math.sin(fly.phase / 3) * 0.3;
	}

	// Where a resident should head when it strays: back on screen, or to the sides during a game.
	function homePoint(fly) {
		const width = window.innerWidth;
		const height = window.innerHeight;
		const margin = staysAtEdges ? 40 : 160;
		if (staysAtEdges && fly.x > margin * 1.5 && fly.x < width - margin * 1.5) {
			return { x: fly.x < width / 2 ? 0 : width, y: fly.y };
		}
		if (fly.x < margin / 2 || fly.x > width - margin / 2 || fly.y < margin || fly.y > height - margin) {
			return { x: staysAtEdges ? fly.x : width / 2, y: height / 2 };
		}
		return null;
	}

	function turnTowards(fly, angle, amount) {
		const difference = Math.atan2(Math.sin(angle - fly.angle), Math.cos(angle - fly.angle));
		fly.angle += Math.max(-amount, Math.min(amount, difference));
	}

	function drawFly(fly) {
		const flap = 0.3 + 0.7 * Math.abs(Math.sin(fly.phase));
		context.save();
		context.globalAlpha = Math.min(1, fly.life * 2);
		context.translate(fly.x, fly.y);
		context.rotate(fly.angle + Math.PI / 2);
		context.scale(fly.size, fly.size);
		context.translate(0, -180);
		context.lineWidth = 17;
		context.lineCap = "round";
		context.lineJoin = "round";
		[1, -1].forEach((side) => {
			context.save();
			context.scale(side * flap, 1);
			context.fillStyle = fly.color;
			context.fill(wingFill);
			context.strokeStyle = lineColor;
			context.stroke(wingLine);
			context.restore();
		});
		context.strokeStyle = "#f55a2c";
		context.stroke(antennae);
		context.restore();
	}

	window.addEventListener("resize", resizeSky);
	window.addEventListener("pointermove", (event) => {
		pointer.x = event.clientX;
		pointer.y = event.clientY;
	});
	// A finger that has left the screen should stop scaring them away.
	window.addEventListener("pointerup", (event) => {
		if (event.pointerType !== "mouse") pointer.x = -999;
	});
	resizeSky();

	window.FLEXI_ART = { butterfly, lineText, setFlock, burst };
})();
