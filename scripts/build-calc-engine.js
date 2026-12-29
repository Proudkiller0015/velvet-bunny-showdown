'use strict';
/**
 * The calculator's engine: Showdown's own simulator, cut down to what one attack needs, for the browser.
 *
 *   npm run setup && node scripts/build-calc-engine.js
 *
 * Run it after every change to data/velvet. The damage calculators (client/calc.html and the Showdex panel)
 * come with Showdown's calculator, which knows the official mechanics by heart and nothing of ours: every
 * ability, item, move, type, weather and Field of this server's would have to be written a second time, in
 * its terms, and kept the same. So for our rulesets the attack is made by the code the server itself makes
 * it with: the files in node_modules/pokemon-showdown/dist, packed.
 *
 * Out come client/calc/engine.js (the simulator, the official data and scripts/calc-engine/engine.js, which
 * asks it) and one file for each ruleset (its mod and the data/velvet files that takes). A page fetches the
 * engine and a ruleset's file when that ruleset is wanted, not before.
 *
 * A new ruleset is a mod on the server and a line in calc-engine/rulesets.js. See docs/calculators.md.
 */

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'node_modules', 'pokemon-showdown', 'dist');
const OUT = path.join(ROOT, 'client', 'calc');
const HERE = path.join(__dirname, 'calc-engine');
const { RULESETS } = require(path.join(HERE, 'rulesets.js'));

const read = file => fs.readFileSync(path.join(DIST, file), 'utf8').replace(/^\/\/# sourceMappingURL=.*$/m, '');
const data = (file, table) => require(path.join(DIST, 'data', file))[table];
const table = (name, value) => `exports.${name} = ${JSON.stringify(value)};`;
const pick = (from, keys) => Object.fromEntries(keys.filter(k => k in from).map(k => [k, from[k]]));

/** What a battle asks of a Pokemon. */
const SPECIES = ['num', 'name', 'baseSpecies', 'forme', 'baseForme', 'types', 'gender', 'genderRatio', 'maxHP', 'baseStats', 'abilities', 'weightkg', 'prevo', 'evos', 'nfe', 'otherFormes', 'cosmeticFormes', 'isCosmeticForme',
	'formeOrder', 'requiredItem', 'requiredItems', 'requiredAbility', 'requiredMove', 'requiredTeraType', 'forceTeraType', 'battleOnly', 'changesFrom', 'canGigantamax', 'cannotDynamax', 'gen', 'tags', 'game', 'isNonstandard', 'inherit'];
const thin = pokedex => Object.fromEntries(Object.entries(pokedex).map(([id, row]) => [id, pick(row, SPECIES)]));

const cosmetic = () => {
	const pokedex = data('pokedex', 'Pokedex');
	const formes = new Set(Object.values(pokedex).flatMap(row => row.cosmeticFormes || []).map(name => name.toLowerCase().replace(/[^a-z0-9]/g, '')));
	return Object.fromEntries(Object.entries(data('aliases', 'Aliases')).filter(([id]) => formes.has(id) || (pokedex[id] && pokedex[id].isCosmeticForme)));
};

/** Files that are not packed as they are: what of them only a server, a team builder or a reader needs is left out. */
const INSTEAD = {
	'data/pokedex.js': () => table('Pokedex', thin(data('pokedex', 'Pokedex'))),
	'data/formats-data.js': () => table('FormatsData', Object.fromEntries(Object.entries(data('formats-data', 'FormatsData')).map(([id, row]) => [id, pick(row, ['isNonstandard', 'tier', 'natDexTier', 'gen'])]))),
	'data/learnsets.js': () => "exports.Learnsets = {}; for (const id in require('./pokedex').Pokedex) exports.Learnsets[id] = { learnset: {} };",
	// Of the other names only those of the formes that are no entry of their own ("burmysandy").
	'data/aliases.js': () => table('Aliases', cosmetic()) + 'exports.CompoundWordNames = [];',
	'data/rulesets.js': () => 'exports.Rulesets = {};',
	'data/pokemongo.js': () => 'exports.PokemonGoData = {};',
	'config/formats.js': () => 'exports.Formats = [];',
	'config/custom-formats.js': () => 'exports.Formats = [];',
	...Object.fromEntries([['pokedex', 'Pokedex'], ['moves', 'Moves'], ['abilities', 'Abilities'], ['items', 'Items'], ['default', 'Default']].map(([file, name]) => [`data/text/${file}.js`, () => `exports.${name}Text = {};`])),
};
/** The simulator and the official data. */
const ENGINE = [
	...['battle', 'battle-actions', 'battle-queue', 'dex', 'dex-abilities', 'dex-conditions', 'dex-data', 'dex-formats', 'dex-items', 'dex-moves', 'dex-species', 'field', 'pokemon', 'prng', 'side', 'state', 'teams'].map(name => `sim/${name}.js`),
	'lib/utils.js',
	...['pokedex', 'formats-data', 'learnsets', 'aliases', 'rulesets', 'pokemongo', 'abilities', 'conditions', 'items', 'moves', 'natures', 'scripts', 'tags', 'typechart'].map(name => `data/${name}.js`),
	...['pokedex', 'moves', 'abilities', 'items', 'default'].map(name => `data/text/${name}.js`),
	'config/formats.js', 'config/custom-formats.js',
];

/** Everything a file requires by name, and what that requires. */
function reach(from, found = new Set()) {
	for (const file of from) {
		if (found.has(file) || ENGINE.includes(file)) continue;
		found.add(file);
		if (file.endsWith('.json')) continue;
		const wanted = [...read(file).matchAll(/require\(['"](\.[^'"]+)['"]\)/g)].map(m => path.posix.join(path.posix.dirname(file), m[1]))
			.flatMap(name => [name, `${name}.js`, `${name}/index.js`].filter(f => /\.(js|json)$/.test(f) && fs.existsSync(path.join(DIST, f))).slice(0, 1));
		reach(wanted, found);
	}
	return found;
}

/** Descriptions are the client's to show; nothing in a battle reads them. */
const undescribed = code => code.replace(/^(\s*)(?:desc|shortDesc):\s*(?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"),?$/gm, '');

const pack = files => files.map(file => {
	const body = INSTEAD[file] ? INSTEAD[file]() : file.endsWith('.json') ? null : undescribed(read(file));
	if (body === null) {
		const json = JSON.parse(fs.readFileSync(path.join(DIST, file), 'utf8'));
		// A game's Pokemon: the learnsets are the team builder's.
		if (json.species) for (const id of Object.keys(json.species)) json.species[id] = pick(json.species[id], SPECIES);
		if (json.learnsets) for (const id of Object.keys(json.learnsets)) json.learnsets[id] = {};
		return `FILES['/${file}'] = ${JSON.stringify(JSON.stringify(json))};`;
	}
	return `FILES['/${file}'] = function (module, exports, require, __dirname) {\n${body}\n};`;
}).join('\n');

const small = code => esbuild.transformSync(code, { minify: true, target: 'es2020', charset: 'utf8', legalComments: 'none' }).code;
const NOTICE = `/* Written by scripts/build-calc-engine.js. Pokemon Showdown's simulator (https://github.com/smogon/pokemon-showdown),
 * Copyright (c) 2011-2026 Guangcong Luo and other contributors, MIT License: see /calc/LICENSE.txt. */\n`;

fs.mkdirSync(OUT, { recursive: true });
const write = (name, code) => {
	fs.writeFileSync(path.join(OUT, name), NOTICE + (process.env.PLAIN ? code : small(code))); // PLAIN=1: to read it in a debugger
	const zipped = require('zlib').gzipSync(fs.readFileSync(path.join(OUT, name))).length;
	console.log(`${name}: ${Math.round(fs.statSync(path.join(OUT, name)).size / 1024)}KB, ${Math.round(zipped / 1024)}KB zipped`);
};
const source = name => fs.readFileSync(path.join(HERE, name), 'utf8');
write('engine.js', `(function () {
'use strict';
${source('runtime.js')}
${pack(ENGINE)}
const exports_ = {};
${source('engine.js')}
${source('calc.js')}
globalThis.VelvetEngine = Object.assign(exports_, { add(files) { files(FILES); } });
})();`);
for (const [id, { files = [], ...ruleset }] of Object.entries(RULESETS)) {
	const wanted = [...reach([`data/mods/${ruleset.mod}/scripts.js`, ...files])];
	write(`${id}.js`, `VelvetEngine.add(function (FILES) {\n'use strict';\n${pack(wanted)}\n});\nVelvetEngine.know(${JSON.stringify(ruleset.mod)}, ${JSON.stringify(ruleset)});`);
	console.log(`  ${wanted.length} files`);
}

/*
 * What the pages say of a ruleset before its file is there: js/velvet-calc-rulesets.js. All of it is asked of
 * the packed files themselves, so a new weather, screen or Field is on the page after the next build.
 */
const vm = require('vm');
const context = vm.createContext({ console });
context.globalThis = context;
const run = name => vm.runInContext(fs.readFileSync(path.join(OUT, name), 'utf8'), context, { filename: name });
run('engine.js');
/** Events a condition can change damage by. (What only makes a move fail is not offered.) */
const COUNTS = /^on(?:Any|Foe|Source|Ally)?(?:BasePower|ModifyAtk|ModifySpA|ModifyDef|ModifySpD|ModifyDamage|WeatherModifyDamage|Effectiveness|ModifyType|ModifyBoost|NegateImmunity)$/;
/** What the calculator has a switch of its own for, and what stands for nothing a player would tick. */
const HAVE = ['reflect', 'lightscreen', 'auroraveil', 'charge', 'helpinghand', 'foresight', 'protect', 'healblock', 'miracleeye', 'gravity', 'wonderroom'];
const engine = context.VelvetEngine;
const rulesets = Object.entries(RULESETS).map(([id, { name, mod, formats }]) => {
	run(`${id}.js`);
	const dex = engine.dex(mod);
	const official = engine.dex(`gen${dex.gen}`);
	const by = list => [...list].sort((a, b) => (a[1] < b[1] ? -1 : 1));
	const isNew = condition => !official.conditions.get(condition).exists && !official.moves.get(condition).exists;
	const title = condition => (dex.moves.get(condition).exists ? dex.moves.get(condition) : dex.conditions.get(condition)).name;

	const brings = {};
	const enters = [];
	const holder = {};
	for (const species of dex.species.all()) for (const ability of Object.values(species.abilities)) holder[ability] = holder[ability] || species.name;
	for (const ability of dex.abilities.all()) {
		if (!holder[ability.name]) continue;
		const { weather, terrain, own, foe } = engine.arrival(mod, { species: holder[ability.name], ability: ability.name, moves: ['tackle'] });
		if (weather || terrain) brings[ability.name] = [weather, terrain];
		if ([own, foe].some(stages => Object.values(stages).some(Boolean)) && !['Download', 'Supersweet Syrup'].includes(ability.name)) enters.push(ability.name);
	}
	const weathers = new Set(Object.values(brings).map(([weather]) => weather));
	const terrains = new Set(Object.values(brings).map(([, terrain]) => terrain));
	const sides = new Map();
	for (const move of dex.moves.all()) {
		if (move.isNonstandard === 'CAP') continue;
		if (move.weather) weathers.add(dex.toID(move.weather));
		if (move.terrain) terrains.add(move.terrain);
		const damaging = condition => condition && !HAVE.includes(condition) && Object.keys(dex.conditions.get(condition)).some(key => COUNTS.test(key));
		if (damaging(move.sideCondition)) sides.set(move.sideCondition, title(move.sideCondition));
		for (const effect of [move, move.self, move.secondary, ...(move.secondaries || [])]) if (effect && damaging(effect.volatileStatus)) sides.set(`on:${effect.volatileStatus}`, title(effect.volatileStatus));
	}
	weathers.delete('');
	terrains.delete('');
	const places = Object.keys(RULESETS[id].files).length && RULESETS[id].files.includes('data/velvet/partner-fields.js') ? Object.entries(engine.require('./data/velvet/partner-fields.js').FIELDS).map(([place, field]) => [place, field.name]) : [];
	// (Hail is official, but the ninth generation's page has no button for it.)
	const named = list => by([...list].filter(condition => isNew(condition) || condition === 'hail').map(condition => [condition, title(condition)]));
	return { id, name, mod, formats, brings, enters, weathers: named(weathers), terrains: named(terrains), places: by(places), sides: by(sides) };
});
fs.writeFileSync(path.join(ROOT, 'client', 'js', 'velvet-calc-rulesets.js'), `/**
 * The rulesets of this server's own that the damage calculators have, and what their pages show for each.
 *
 * Generated by scripts/build-calc-engine.js - do not edit by hand.
 */
window.VELVET_RULESETS = ${JSON.stringify(rulesets, null, '\t').replace(/\[\n\t+("(?:[^"\\]|\\.)*"),\n\t+("(?:[^"\\]|\\.)*")\n\t+\]/g, '[$1, $2]')};
`);
for (const { name, formats, weathers, terrains, places, sides, enters } of rulesets) {
	console.log(`${name}: ${formats.length} formats, ${weathers.length} weathers, ${terrains.length} terrains, ${places.length} Fields, ${sides.length} conditions, ${enters.length} abilities on coming in`);
}
