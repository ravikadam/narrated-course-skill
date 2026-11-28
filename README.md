# Narrated course skill

A Claude skill for building a well-taught interactive course on any topic, then sharing it as a Claude artifact.

The course it produces has a welcome page, unit and lesson openers, natural-sounding narration with synced captions, worked examples, hands-on activities, quizzes, lesson wrap-ups and a finale.

**See an example:** [ARM on M2 Pro](https://claude.ai/artifact/FSCQqXYAzWvxzv7UtD45Le), a nine-lesson course built with this approach.

## Install

**Claude Code:** copy the `narrated-course` folder into `~/.claude/skills/`.

```bash
git clone https://github.com/ravikadam/narrated-course-skill
cp -R narrated-course-skill/narrated-course ~/.claude/skills/
```

**Claude.ai:** download this repo as a ZIP (green **Code** button → **Download ZIP**), zip just the `narrated-course` folder, and upload it under Settings → Capabilities → Skills.

## Use

Ask Claude something like:

> Build me a narrated course on how databases store data on disk, for someone who knows basic SQL.

Or point it at your own notes, docs or code and ask it to turn them into a course.

## Notes

- Narration is rendered locally with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), a free voice model. You'll need Python 3.12 and ffmpeg on the machine that renders the audio. `SKILL.md` has the setup.
- Without audio, the course still works, with transcripts in place of narration.
