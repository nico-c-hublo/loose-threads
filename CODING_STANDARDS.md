# Coding standards

Run `pnpm test` before each commit. A rule that a tool can check belongs in that tool's configuration;
this file holds the others.

## Types

- Check data where it comes in. JSON, card files and the output of git or Rex start as `unknown` or plain
  text, and a small function turns each into a type. Past that function, trust the type.
- Describe a state as a union, one member per case, each with only what that case has:
  `{ ok: true; until: Date | null } | { ok: false; why: "outside" | "elsewhere" | "deleted" }`.
- `null` means there is none. `undefined` means not given: updating a card leaves alone a field that
  isn't given, and empties one that is given empty.
- A path as written on a card (`~/app`) and an absolute path are two types. `expand` and `shorten` go from
  one to the other, and are the only places where `as` may make one.

## Names

- The code is in English: names, files, comments, tests, documents. French is for the French table
  of `strings`, and for test data that needs accents.
- Call each concept by its name in `GLOSSARY.md`, and add there the ones it lacks.
- Spell names out: `card`, `theme`, `strings`. One letter is for the parameter of a one-line arrow
  function, and for `$`, the name Claude Code's mods give their engine.

## Structure

- Write functions, and a factory such as `openStore` for what keeps something between calls. `Line` is the
  one class.
- Give a function what it needs as parameters. An inner function that doesn't need all of its surroundings
  moves up to the module.
- Drawing reads the state and returns lines. Only the handling of keys, mouse and files changes it.
- Each fact has one home: the shape of a card, the statuses, the calls to git, the text of the interface.
  Look for that module before writing a second copy.

## Errors

- A `catch` handles an absence that is expected, and a comment names it:
  `catch { return null; } // not a repository`. When the same call can fail for other reasons, check the
  error's code and throw the rest again.
- Every other error reaches the person, in the panel's message or the mod's status line: a translated
  sentence says what failed, then comes the error's own message, as it is.
- What the panel, the CLI and the mod say is written in `strings`, one table per language. English is the
  reference, and gives the others their type.

## Comments

- A module opens with a comment that says what it is for.
- Other comments say why: a constraint, a trap, a choice that isn't obvious. Types say the rest, so there
  is no JSDoc.

## Tests

- The panel's tests are `test/*.spec.ts`, the mod's are `tests/*.test.tsx`: `claude plugin test` picks up
  every `*.test.ts` in the repository, and the panel's fail there.
- Test against real files and real git repositories, in a temporary folder. Only Claude Code, Rex
  and what the system opens and starts (`open`, `xdg-open`, `launchctl`, `systemctl`) are simulated.
- A test's name states the behaviour: "changing the status touches that line only".
- A change of behaviour comes with its test. A refactoring leaves what the tests check as it was.

## Commits

- The subject is a sentence in English that says what changes for the person using it: "Say when a card's
  folder is on another branch". The body says why.
