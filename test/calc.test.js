'use strict';
/**
 * The damage calculators (docs/calculators.md): their files are what today's data makes of them, and what
 * comes out of them is what a battle does.
 *
 *   node test/calc.test.js
 *
 * A look at every ruleset; scripts/check-calc.js takes a long one.
 */
const { execFileSync } = require('child_process');
const path = require('path');

let failed = 0;
const ok = (what, fine, why = '') => { console.log(`${fine ? 'ok  ' : 'FAIL'} ${what}${fine ? '' : ` ${why}`}`); if (!fine) failed++; };

// Data that changed after the last build would leave the page on the old numbers.
try {
	execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'build-calc-engine.js'), '--check'], { stdio: 'pipe' });
	ok("the calculators' files are up to date", true);
} catch (error) { ok("the calculators' files are up to date", false, String(error.stderr)); }

const { check } = require('../scripts/check-calc.js');
const calculators = require('../scripts/check-calc/calculators.js');
const { RULESETS } = require('../scripts/calc-engine/rulesets.js');
const { dexOf } = require('../scripts/check-calc/battle.js');

// The sets for the Pokemon RP changed: the abilities, items and moves are that Pokemon's.
{
	const sets = require('../scripts/calc-engine/rp-sets.js').make();
	const dex = dexOf('rp');
	const all = Object.entries(sets).flatMap(([mon, list]) => list.map(set => [mon, set]));
	const wrong = all.filter(([mon, set]) => {
		const { abilities } = dex.species.get(mon);
		return !Object.values(abilities).includes(set.ability) || (set.item && !dex.items.get(set.item).exists) || !set.moves.every(move => dex.moves.get(move).exists) || new Set(set.moves).size !== set.moves.length;
	});
	ok(`${all.length} sets for the ${Object.keys(sets).length} Pokemon RP changed`, all.length > 200 && !wrong.length, JSON.stringify(wrong.slice(0, 2)));
	ok('Torterra has World Turtle', (sets.Torterra || []).length > 0 && sets.Torterra.every(set => set.ability === 'World Turtle'));
}
for (const [id, { name, gen }] of Object.entries(RULESETS)) {
	const calculator = calculators.page(id);
	// Every Pokemon in the menus, with the stats and types it has in a battle.
	const dex = dexOf(id);
	const off = Object.entries(calculator.calc.SPECIES[gen]).filter(([mon, row]) => {
		const species = dex.species.get(mon);
		return species.exists && (row.types.join() !== species.types.join() || row.bs.hp !== species.baseStats.hp || row.bs.sp !== species.baseStats.spe || row.bs.at !== species.baseStats.atk);
	});
	ok(`${name}: ${Object.keys(calculator.calc.SPECIES[gen]).length} Pokemon as they are`, !off.length, off.slice(0, 5).map(([mon]) => mon).join(', '));
	const { tally, wrong } = check(id, calculator, { size: 0.02, every: 24 });
	const of = Object.values(tally).reduce((n, t) => n + t.of, 0);
	// (Two-turn moves may differ by what happens between their turns.)
	ok(`${name}: ${of - wrong.length} of ${of} fights as in a battle`, of > 50 && wrong.length <= of * 0.01, JSON.stringify(wrong.slice(0, 2)).slice(0, 900));
}
process.exit(failed ? 1 : 0);
