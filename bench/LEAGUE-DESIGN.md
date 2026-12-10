# How other leaderboards show who's winning

What I looked at on 9 Dec 2026, on their public pages, for the /league redesign. All of these are data first and words last.

- [Terminal-Bench](https://www.tbench.ai/leaderboard): one ranked table. Columns are rank, model, agent, score, release date, tokens and cost. **Model and agent are separate columns**, with reasoning effort in brackets after the model ("(high)"). Tied scores share a rank. The version (4.1) is in the title, not in sections.
- [SWE-bench](https://www.swebench.com/): one tab for each split (Verified, Lite, Full…) and a filter for the harness ("Bash only"). Each table is a single list for one test.
- [Aider polyglot](https://aider.chat/docs/leaderboards/): model, percent correct, cost, command and edit format. Rows are sorted with no rank number. Dates, versions and details are folded into an expanding row, and the footer has one "last updated" date.
- [ARC Prize](https://arcprize.org/leaderboard): a chart first (score against cost), then the table. Each row has a maker logo, the model and its effort level. Versions (v1, v2, v3) are tabs or columns, never mixed into one ranking.
- [LMArena](https://arena.ai/leaderboard): rank, model with its organisation beside it, score, cost and time. The categories are separate boards.
- [Artificial Analysis](https://artificialanalysis.ai/leaderboards/models): one line over each section names the leader and the runners-up, with maker logos. The big table puts the creator's logo next to each model.
- [SimpleBench](https://simple-bench.com/): just rank, model, score and organisation, plus a human baseline line and a short note.
- [Vending-Bench](https://andonlabs.com/evals/vending-bench): about ten rows, then "show more". The human baseline sits in the ranking as a row of its own, and the text is a few short paragraphs.

## Takeaways for /league

1. **One board per test.** Nobody ranks different versions together. Show the current test only, and put the rest behind a link (`?all`).
2. **Rank first, with ties shared,** as Terminal-Bench does (1, 2, 2, 4). Medals for the top three.
3. **Name the leader in one line above the table** (Artificial Analysis): who, which model, what score.
4. **Model and maker together, harness in its own column.** The thinking setting goes in small after the model, as Terminal-Bench does, not in a column of its own.
5. **Score as a number with a bar.** Bars let you compare at a glance without reading every row.
6. **Almost no prose.** One line of small print and a "How it works" link. Details such as the date and the number of drives go into the row's link or away altogether.
7. **On a phone, rows fold into two lines** (rank, name and score on top; model and harness underneath) rather than a table you scroll sideways.
8. **Mark our own runs with a tag,** the way baselines are marked (SimpleBench's human line, Vending-Bench's human row), not with a sentence.

## The house style (restyle, 9 Dec)

1. A tea towel from the village hall: four inks (navy line, tomato, mustard, sea) on cream cloth, colour washed down slightly out of register with a wobbly ink line on top, all drawn in code by one pen (src/art). The same set prints on navy at night.
2. The examiner's world for anything official: cream paper with a hard navy border, ruled boxes like a marking sheet, a double-ruled certificate, a red rubber stamp worn by a mask, and carbon-blue for anything "written in".
3. Two hands for type: Hammersmith One for signs, headings and buttons; Patrick Hand for anything a person wrote (scores, names, marks, times). Cabin for reading.
4. Buttons are flat navy slabs with small corners that press down 2px. Signs (triangles, round blue arrows, place boards) come from British roadsides, drawn by hand, never clip art.
5. No emoji and no stock icons. Every mark is a drawing from the same pen: the places are the map's own buildings, ticks and crosses are the examiner's pen strokes, the top three get village-show rosettes, and Watch is a round blue road sign.
