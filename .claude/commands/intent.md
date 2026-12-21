---
description: Interview me about a roadmap item or an idea file, then write its intent
argument-hint: <roadmap item number and title, or a path under docs/ideas/>
---

Use the interview-me skill to interview me about: $ARGUMENTS

If that is a roadmap item, it is in ./docs/todo/roadmap.md. If it is a path, it
is that file.

Before the first question, read the item or file, any idea file for it in
./docs/ideas/ (and the other files in its folder), and the code it touches, so
you don't ask me what the repo already answers.

Ask one question at a time, in plain terms: explain any coined word, and lay
options out one per line with your recommendation first. Stop when you are ~95%
sure what I want.

Then write the intent to ./docs/intent/ from
./docs/intent/INTENT_TEMPLATE.md. Check every claim about today's behaviour
against the code. List what is still open as questions for me; do not guess them.
