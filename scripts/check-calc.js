'use strict';
/**
 * Do our damage calculators agree with the server they are calculators for?
 *
 *   node scripts/check-calc.js                       a quick look at every ruleset
 *   node scripts/check-calc.js fangames --size=2     one of them (official, rp, fangames, gen6infinity ...), more fights of each kind
 *   ... --only=Fields,weathers   --seed=7   --part=1/4 (to run four side by side)   --show=20   --json=out.json
 *
 * A calculator's worst failure is a number that looks entirely reasonable and is wrong. So both sides are
 * asked the same question. The server fights it out, sixteen times, once for each damage roll
 * (check-calc/battle.js); the calculator, the very files a browser gets, answers with its sixteen
 * (check-calc/calculators.js). They must be the same, roll for roll, for every hit. What is asked about is
 * in check-calc/cases.js: everything a ruleset has.
 *
 * The page in a real browser, with its menus and buttons, is scripts/check-calc-page.js.
 */
const fs = require('fs');
const path = require('path');
const server = require('./check-calc/battle.js');
const calculators = require('./check-calc/calculators.js');
const cases = require('./check-calc/cases.js');

const VELVET = path.join(__dirname, '..', 'data', 'velvet');
const args = process.argv.slice(2);
const option = (name, or) => ((args.find(a => a.startsWith(`--${name}=`)) || '').split('=').slice(1).join('=')) || or;
const asked = args.filter(a => !a.startsWith('--'));
const [part, parts] = option('part', '1/1').split('/').map(Number);
const show = Number(option('show', 8));

global.window = {};
require('../client/js/velvet-calc-rulesets.js');
const WEATHERS = ['sunnyday', 'raindance', 'sandstorm', 'hail', 'snowscape', 'desolateland', 'primordialsea', 'deltastream'];
const TERRAINS = ['electricterrain', 'grassyterrain', 'mistyterrain', 'psychicterrain'];
const { FIELDS } = require(path.join(VELVET, 'partner-fields.js'));

/** What a ruleset's battlefield can be like. */
function infoOf(ruleset) {
	const said = window.VELVET_RULESETS.find(r => r.id === ruleset) || { gen: 9, past: true, weathers: [], terrains: [], sides: [], places: [] };
	const { gen, level, past } = said;
	const ids = list => list.map(([id]) => id);
	return {
		gen, level, past,
		weathers: [...new Set([...WEATHERS.filter(id => gen > 8 || id !== 'snowscape'), ...ids(said.weathers)])], newWeathers: ids(said.weathers), terrains: [...TERRAINS, ...ids(said.terrains)], newTerrains: ids(said.terrains),
		sides: ids(said.sides), places: ids(said.places), FIELDS,
	};
}

/** `more`: how many fights, when it isn't the command line that says so; `every`: only each so many of them. */
function check(ruleset, calculator, more = {}) {
	const all = cases.make(ruleset, server.dexOf(ruleset), infoOf(ruleset), { seed: Number(option('seed', 1)), size: Number(option('size', 0.25)), ...more, only: option('only') && option('only').split(',') })
		.filter((_, i) => (more.every ? i % more.every === 0 : i % parts === part - 1));
	const tally = {};
	const wrong = [];
	const skipped = {};
	for (const c of all) {
		const t = tally[c.about] = tally[c.about] || { same: 0, of: 0, hit: 0 };
		// The official calculator's own list is what it answers for.
		if (ruleset === 'official' && !calculator.knows(c)) { skipped['not in the official calculator'] = (skipped['not in the official calculator'] || 0) + 1; continue; }
		let want;
		try { want = server.ask(ruleset, c); } catch (error) { want = { skip: `the battle: ${error.message}` }; }
		if (want.skip) { skipped[want.skip] = (skipped[want.skip] || 0) + 1; continue; }
		t.of++;
		if (want.hits.length) t.hit++;
		let got;
		try { got = calculator.ask(c, server.arrival(ruleset, c)); } catch (error) { got = { error: error.message }; }
		const same = !got.error && (want.hits.length === got.hits.length || (want.out && got.hits.length > want.hits.length)) &&
			want.hits.every((hit, i) => hit.every((damage, r) => damage === null || damage === got.hits[i][r]));
		if (same) t.same++; else wrong.push({ ...c, want: want.hits, got: got.error || got.hits, words: got.words });
	}
	return { tally, wrong, skipped };
}

const line = hits => (typeof hits === 'string' ? hits : hits.length ? hits.map(hit => `${hit[0]}-${hit[15]}`).join(' + ') : 'nothing');
if (require.main === module) {
	const results = {};
	for (const ruleset of asked.length ? asked : ['official', ...window.VELVET_RULESETS.map(r => r.id)]) {
		const started = Date.now();
		const { tally, wrong, skipped } = results[ruleset] = check(ruleset, option('old') ? calculators.older(path.join(__dirname, '..', 'client', 'calc', 'official', 'calc'), ...option('old').split(',')) : calculators.page(ruleset));
		const sum = key => Object.values(tally).reduce((n, t) => n + t[key], 0);
		console.log(`\n${ruleset}: ${sum('same')} of ${sum('of')} agree, roll for roll (${sum('hit')} do damage; ${Math.round((Date.now() - started) / 1000)}s)`);
		for (const [about, t] of Object.entries(tally)) console.log(`  ${about.padEnd(11)} ${t.same}/${t.of}`);
		for (const [why, n] of Object.entries(skipped)) console.log(`  not asked: ${n} (${why.slice(0, 120)})`);
		for (const c of wrong.slice(0, show)) {
			const { about, name, want, got, words, ...rest } = c;
			console.log(`  DIFF ${about} ${name}: server ${line(want)}, calculator ${line(got)}\n       ${JSON.stringify(rest)}`);
		}
		if (wrong.length) process.exitCode = 1;
	}
	if (option('json')) fs.writeFileSync(option('json'), JSON.stringify(results));
}
module.exports = { check, infoOf };
