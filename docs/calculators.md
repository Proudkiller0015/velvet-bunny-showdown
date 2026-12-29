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
| `client/js/velvet-calc-rulesets.js` | which there are, and what the page shows for each | the same |
| `client/calc/official/` and `client/calc.html` | Showdown's calculator | `scripts/build-calc-page.js` |

The first two are fetched when a ruleset is picked, or a battle in one of its formats is opened, and never
before. They are files for a browser: the server and the bots never load them.

## After a change to data/velvet

```
npm run setup          # the data goes where the server and the packer read it
npm run build:calc     # packs it (and fetches the official calculator's newest)
npm run test:calc      # asks both sides
```

`node scripts/build-calc-engine.js` alone is enough for new data. Commit what it writes.

## Is it right?

- `scripts/check-calc.js` makes thousands of fights out of everything a ruleset has, plays each on the
  server sixteen times, once for each roll, and asks the calculator. They must agree on every roll of every hit.
- `scripts/check-calc-page.js` sets the page's own menus and buttons to such fights in a real browser.

What neither can know differs, and is meant to: what a two-turn move changes between its turns (Protean
turning a Pokemon's type on the first), and what lasted only for the first turn.

## Another ruleset

A line in `scripts/calc-engine/rulesets.js`:

```js
name: { name: 'What the player reads', mod: 'the mod its formats play on', get formats() { return playing('the mod'); } },
```

`files` names what its code requires by a name it puts together. The formats, new weathers, terrains, Fields,
screens and abilities that act on coming in are read from the data by the build. Then `npm run build:calc`
and `node scripts/check-calc.js name`. A mod that inherits an older generation needs `gen` too: its tables
take that generation's place in the page.

## Licences

The simulator and the official calculator are MIT (`client/calc/LICENSE.txt`). Showdex is AGPL-3.0: its source
is on GitHub, and everything we change in it is `scripts/patch-showdex.js` and `client/showdex/README.md`.
