---
name: narrated-course
description: Build a shareable, well-taught interactive course as a Claude artifact, with a welcome, unit and lesson openers, natural neural-voice narration with synced captions, worked examples, hands-on activities, quizzes, wrap-ups and a finale. Use when someone wants to turn material (notes, docs, code, an existing rough course) into a polished online course, tutorial series, training module or onboarding walkthrough, or says an existing course feels abrupt, unstructured or has a robotic voice.
---

# Narrated course builder

Turns source material into a course that feels taught, not dumped: a clear arc, a warm human-sounding voice, and a steady lesson rhythm. Output is a static site (`index.html` + `js/` + `audio/`) published as a Claude artifact.

Reference implementation built with this method: an ARM assembly course with simulator labs (its `site/js/app.js` shows a complex custom lab plugin).

## What makes a course feel well taught

Fix these first; they are what learners notice:

1. **An arc, not a list.** Welcome (who it's for, what you'll build, how lessons work, how to start) → units with one-line blurbs → lessons → a finale that looks back and points forward.
2. **Every lesson opens and closes.** Opening = recap of last lesson + why this one matters + "by the end you'll be able to…" (3 objectives). Close = 3 takeaways + spoken summary + a one-line teaser for the next lesson.
3. **The same six-step rhythm every lesson:** Recap → Listen (narrated walkthrough) → Try (worked example: predict, then reveal steps) → Do (hands-on activity) → Check (2–3 questions with explanations) → Wrap up.
4. **Concrete before abstract.** Each walkthrough chapter starts with a picture or a tiny example, then names the concept.
5. **A capstone** the lessons build toward, named in the welcome and mentioned along the way.

## Workflow

### 1. Intake
Read all the material. Confirm audience, prerequisite level, the single outcome, and the capstone. If converting an existing course, keep its exercises and graders; restructure around them.

### 2. Write `course.json`
Copy `template/course.example.json` and follow its schema exactly. Per lesson: `id` (ASCII, used in the URL hash), `unit`, `title`, `short`, `minutes`, `recap`, `objectives[3]`, `opening`, `scenes[3–5]` each `{title, note, lines[3–5], text}`, `glossary`, optional `reading`, `example {question, steps[[title, trace, explanation]]}`, optional `lab`, `quiz [[question, options, correctIndex, why]]`, `takeaways[3]`, `outro`, `next`.

`lines` are the 3–5 short on-screen items revealed in step with the narration: code lines, a trace, a mini-diagram in text. Keep each under ~45 characters.

### 3. Write narration that sounds human
Robotic tone comes from the script as much as the voice. Rules:
- Write for the ear. Contractions, short sentences, second person, present tense. 80–110 words per scene, 60–90 per opening/outro.
- Signpost: "Here's the plan." "Now look at the next line." "So, to recap…"
- One idea per scene. Open with a picture ("Think of a register as the CPU's desk"), then the term.
- Ask, then pause: put `...` as its own sentence where the learner should think. The voice inserts a 1.4 s pause there; captions skip it.
- Never read code character by character. Say what it does; let `lines` show the syntax.
- Openings recap the previous lesson by name; outros tease the next one concretely.
- Warmth, not gush: one encouragement per lesson end is enough.
- Write real names in the text (UART, x30, objdump). Add a `pronounce` rule (regex → spoken form) for anything the voice would mangle: acronyms spelled out ("A B I"), registers ("x 30"), tools ("obj dump"). Captions show the text; the voice gets the rule's output.

### 4. Render the voice (Kokoro, local, free)
Kokoro-82M sounds far more natural than browser speech synthesis. Needs Python 3.12 (not 3.13+) and ffmpeg.

```bash
uv venv -p 3.12 .tts && VIRTUAL_ENV=.tts uv pip install kokoro soundfile "misaki[en]" phonemizer-fork pip
.tts/bin/python scripts/tts.py course.json site/
```

Copy `template/` to `site/` first. The script writes `site/js/course.js`, `site/audio/*.mp3` (48 kbps mono, about 0.36 MB per minute) and `site/js/audio-timings.js` (sentence-level timings that drive captions and line reveals). Use `--only id1,id2` to re-render changed tracks. If it prints `UNPRONOUNCED`, add `pronounce` rules for those words and re-render those tracks. Voices: `af_heart` (default, warm), `af_bella`, `am_michael`, `bm_george`; `speed` 0.9–1.0.

### 5. Activities (labs)
`template/js/labs.js` has `checklist` and `answer` kinds. For a subject-specific activity (simulator, code runner, form-based model), add a kind with `mount(el, lab, record, api)` and call `api.pass()` on success. Keep graders deterministic and test edge cases (empty input, off-by-one). Lessons without a `lab` simply skip the Do step.

### 6. Check locally
Serve it with `python3 -m http.server -d site`, then: play a narration (captions advance, lines reveal, chapters jump), pass a lab and quiz (lesson gets ✓ in the rail), check phone width (375 px, no sideways scroll) and dark mode.

### 7. Publish as an artifact
Publish `site/index.html` with the Artifact tool and pass every other file in `files`: `{"js/app.js": "site/js/app.js", …, "audio/welcome.mp3": "site/audio/welcome.mp3", …}`. Each file must be under 15 MB, and one publish can send up to 64 MB / 255 files; publish again to the same URL to add more. Audio only plays after a click, which the play buttons handle. Progress is saved per viewer in localStorage. The artifact starts private; the owner shares the link.

## Quality checklist
- [ ] Welcome says who it's for, what they'll build, how lessons work, and how to start
- [ ] Each lesson opening recaps the previous lesson; each outro teases the next
- [ ] Every lesson has objectives, a worked example, a check, and 3 takeaways
- [ ] Narration has thinking pauses (`...`) at real prediction moments
- [ ] No `UNPRONOUNCED` words left; listened to at least one full track
- [ ] Finale reflects completion state and gives concrete next steps
- [ ] Works at 375 px wide and in dark mode
