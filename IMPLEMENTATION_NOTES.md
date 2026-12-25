# Flexi OSSD Challenge - Notes

A static quiz game for the Flexi Academy expo booth. It runs on one device, with kids
playing one after another. There is no build step: open `index.html`, or serve the folder.
The live camera needs `localhost` or HTTPS; uploading a photo or skipping it always works.

## Files

- `index.html`: the page shell.
- `data.js`: the question bank.
- `logic.js`: the rules, with no page access. Picking, shuffling, answers, scoring, leaderboard groups, and merging saved questions.
- `art.js`: artwork drawn in code. The logo butterfly, the line lettering, and the flying butterflies.
- `script.js`: screens and game flow.
- `styles.css`: all styles, including print and reduced motion.
- `tests/game.test.js`: automated tests. Run `node --test` in the project folder.

## Look and feel

Everything comes from the logo: one rounded line, sky blue, and orange.

- Each question draws part of the grade's butterfly. The last one finishes it, and it joins the player's flock.
- The grade `color` in `data.js` is the colour of its butterfly.
- `ART.lineText()` writes in the style of the logo. It only knows the letters listed in `art.js`, so use it for fixed titles and numbers, never for names or questions.
- Changing screens closes and opens two wings like a book.
- With reduced motion turned on in the system, nothing moves and no butterflies fly.
- No fonts or libraries are downloaded, so it works offline.

## Questions

Each of the 12 grades has 8 questions: 3 math, 3 science, 2 English. A player gets 4 of them
per grade, at least one from each subject. The next player gets different ones where possible.
Options and match choices are shuffled for every run.

Types are `choice`, `fill`, and `match`. In `data.js`, `choice()` takes the correct answer first.

## Tracks and scoring

- Fast Track (`challenge`): every grade from the starting grade to Grade 12.
- Normal Track (`practice`): the starting grade only. Preselected for every new player.
- 3 points on the first try, 2 on the second, then 1.
- 1 bonus point from the third first-try answer in a row.
- Skipped questions score 0, end the streak, and are counted separately.

The leaderboard keeps the best 25 runs for each track and starting grade.

## Saved on the device

Everything is in localStorage under `flexi:v2:*`:

- `leaderboard`: finished runs.
- `run`: the current run, for refresh and Resume. It expires after 12 hours. Photos are never stored.
- `catalog`: the question bank once it has been edited in Settings, with the defaults each grade was edited from. Grades that were not edited follow `data.js`. For edited grades, Settings offers the newer questions.

## Certificate

It can be printed with a selfie, an uploaded photo, or no photo. The stamp is set by
`CERTIFICATE_STAMP_IMAGE` near the top of `script.js`. It prints on one A4 landscape page.
