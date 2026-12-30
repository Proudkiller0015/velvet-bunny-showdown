# The damage calculators

There are two, and both answer for this server's own formats with the server's own code.

| | what it is | ours in it |
| --- | --- | --- |
| `/calc` (`client/calc.html`) | the official calculator's page | `client/js/velvet-calc.js` |
| the panel in a battle (`client/showdex`) | [Showdex](https://github.com/doshidak/showdex), built to be served | `client/js/velvet-showdex.js`, let in by `scripts/patch-showdex.js` |

## How it works

For the official games nothing is changed: their calculation, their tables, their numbers.

RP and the fan games are **rulesets**. Everything they have was once written here a second time, in the
calculator's terms, and what nobody wrote down was simply missing. Now the simulator itself is packed for the
browser, cut down to one attack. A ruleset's calculation is a battle in the page: two Pokemon come in, the
attack is made, the sixteen damage rolls are written down. The numbers go into the calculator's own result, so
its descriptions and knock-out chances work as ever.

| file | what | made by |
| --- | --- | --- |
| `client/calc/engine.js` | the simulator and the official data | `scripts/build-calc-engine.js` |
| `client/calc/<ruleset>.js` | a ruleset's mod and data | the same |
| `client/calc/gen8.js`, `gen7.js` ... | the older generations a ruleset is laid over | the same |
| `client/calc/rp-sets.js` | sets for the Pokemon RP changed, before Smogon's on the page and in the panel | the same (`scripts/calc-engine/rp-sets.js`) |
| `client/js/velvet-calc-rulesets.js` | which there are, and what the page shows for each | the same |
| `client/calc/official/` and `client/calc.html` | Showdown's calculator | `scripts/build-calc-page.js` |

The first three are fetched when a ruleset is picked, or a battle in one of its formats is opened, and never
before. They are files for a browser: the server and the bots never load them.

## After a change to data/velvet

```
npm run setup                          # the data goes where the server and the packer read it
node scripts/build-calc-engine.js      # packs it
node test/calc.test.js                 # fails if that was forgotten; a short look at every ruleset
```

`scripts/build-partner.js` packs it too. Commit what is written. `npm run build:calc` also fetches the
official calculator's newest page and files.

## Is it right?

- `scripts/check-calc.js` makes thousands of fights out of everything a ruleset has, plays each on the
  server sixteen times, once for each roll, and asks the calculator. They must agree on every roll of every hit.
- `scripts/check-calc-page.js` sets the page's own menus and buttons to such fights in a real browser.
- `scripts/check-calc-panel.js` begins a battle on a server of your own and asks the panel in it about such fights.

What neither can know differs, and is meant to: what a two-turn move changes between its turns (Protean
turning a Pokemon's type on the first), and what lasted only for the first turn.

## Another ruleset

Nothing to write. Every mod that a format in the server's Fangames section plays on is a ruleset, found by
`scripts/calc-engine/rulesets.js` in the list of formats. From there and from the data itself come

- what the player reads: what the names of its formats have in common ("Rebalanced")
- its generation, whose place it takes on the page, and the older ones it is laid over
- its level, if it isn't 100, and the rules that change a stat (Overflow Stat Mod)
- whether things that are not in that generation exist there (`Past`)
- its files: whatever the server's dex reads to load it (`scripts/calc-engine/reads.js`)
- its new weathers, terrains, screens, conditions, and the abilities that act on coming in

So: make the mod and its formats, then the three commands above, and `node scripts/check-calc.js gen9name
--size=0.3` for a long look. On the page it is in the list beside Fangames, in a battle the panel knows its
formats. Only a ruleset outside that section, or one with a name or a limit that no format says, needs a line
in `KNOWN` there. If its code can only be reached by something the packer cannot see (a file name put together
in the middle of a battle), the check says "Cannot find module" and names it.

## Licences

The simulator and the official calculator are MIT (`client/calc/LICENSE.txt`). Showdex is AGPL-3.0: its source
is on GitHub, and everything we change in it is `scripts/patch-showdex.js` and `client/showdex/README.md`.
