# Showdex, built for this client

Not the browser extension: a *standalone* build of
[Showdex](https://github.com/doshidak/showdex), which the project supports
precisely so a self-hosted client can carry it.

The extension cannot help us. Its manifest only matches
`play.pokemonshowdown.com`, `*.psim.us` and one other server, so it never runs
on our domain - and extensions do not exist on phones at all, which is where
half the point of a damage calculator is.

## Rebuilding

```
git clone --depth 1 --branch <tag> https://github.com/doshidak/showdex
cd showdex && corepack enable pnpm && pnpm install --frozen-lockfile
NODE_ENV=production BUILD_TARGET=standalone PROD_ANALYZE_BUNDLES=false \
  node --conditions=production ./scripts/build
```

`pnpm build:standalone` itself fails on Windows - its clean step passes a glob
to `rimraf`, which refuses it (`EINVAL`) - so the build script is run directly.
Copy `dist/standalone/*` here, minus `main.js.map`: it is 12MB of source map
that nothing here needs.

The default resource prefix is `/showdex`, which is why this directory is named
what it is. `client/index.html` loads `/showdex/main.js` on `window.load` (it
gives up if the client's own runtime is not ready when it loads) and pulls in
the two Google fonts it expects.

Version built: v1.4.1. v1.4.2 (looked at in December 2026) brings newer sets, mostly for Champions, a newer
official calculator, formats with any ability, and Megas told by their stone. Nothing in it touches our own
formats, which our own rules calculate.

## Patched after the build

A rebuild has to be followed by

```
node scripts/patch-showdex.js
```

It changes `main.js` in four places and stops if it does not find one of them:

- where it calculates, it asks `window.VelvetShowdex` (`client/js/velvet-showdex.js`) first, which answers
  for RP and the Fangames and leaves every other format to Showdex
- the Pokemon of a game's own OU are that game's
- its panel is drawn again when our files have arrived
- a set with a Mega Stone: Showdown's data says what a stone does in another way since this version was made,
  and no set of a generation with Megas arrived any more

RP's tables and the Bird type, which were once put into its calculator by hand, are gone: the server's own
simulator knows them. How that works: docs/calculators.md. Whether it is right: `scripts/check-calc-panel.js`.

## Licence

Showdex is AGPL-3.0. Its source is at the address above, and what we change in it is in this repository:
the script named here and the file it asks.
