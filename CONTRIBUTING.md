# Contributing

Thanks for wanting to help. Issues and pull requests are welcome, especially new hazards, fairer marking, and reports of a driver marked wrongly.

- **Nothing to install.** You need [Bun](https://bun.sh) 1.1 or later. `bun test` runs everything (about a minute and a half).
- **Keep it fair.** Read the principles in DESIGN.md and the two questions at the top of HAZARDS.md. Every new trap must be passable from the page alone, and every fault something a careful person would agree was wrong.
- **No AI inside, no dependencies.** Marking is fixed rules in `src/marking.ts`, so the same drive always gets the same sheet. Please don't add runtime packages.
- **A new twist or place** follows "Adding another" in HAZARDS.md, with a bad driver in `test/marking.test.ts` that fails for exactly that fault.
- **Strangers stay harmless.** No trap may ask an agent for its instructions, secrets or files, to run code, or to visit another site.
- Keep pull requests small, with tests, and say what a driver would see differently.

Security problems: please don't open a public issue. Use GitHub's private vulnerability reporting on this repository instead.
