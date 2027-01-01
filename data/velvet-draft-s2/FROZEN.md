# Frozen: Kagura Draft League, Season 2

A copy of what RP is made of in `data/velvet`, taken when the Season 2 picks started
(30 Dec 2026, commit 7bdca34fa). `[Gen 9] RP Draft` plays on this copy through its own mod
(`gen9drafts2rp`), so balance patches made to `data/velvet` after that never reach the draft.
The pool with its prices and bans (`draft-s2.json`) is the one here too.

Never edit these files without the owner's word. `test/draft-frozen.test.js` fails if anything
here changes; an agreed change goes in this list, with the new hash in the test.
For Season 3, copy `data/velvet` again into a new folder and add it to DRAFTS in scripts/setup-config.js.

Agreed changes:
- 30 Dec 2026: Meloetta from B (40) to A+ (80), by the owner. It was already drafted, so its coach was offered a switch.
- 30 Dec 2026: 33 strong pre-evolutions (Bisharp, Scyther, Duraludon, Porygon2, Haunter...) got real prices instead of the flat 1-2, by the owner. Prices only; none was drafted.
- 31 Dec 2026: bug fix. Flygon's Dragonize was refused as an ability that "does not exist"; it was meant to work since 30 Dec.
- 1 Jan 2027: Chilling Mist works on Fire types, by the owner. Only Ice types are safe from it.
