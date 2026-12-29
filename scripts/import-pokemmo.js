'use strict';
/**
 * PokeMMO's numbers, from what is public about it to what the server reads.
 *
 *   node scripts/import-pokemmo.js <folder>
 *   npm run setup && node scripts/build-partner.js
 *
 * The folder has pokedex.js, learnsets.js, formats-data.js and learnsets.ts of `pokemmo-data`, the tables of the
 * PokeMMO Showdown client (github.com/luizxd0/pokemon-showdown-client). They are read as text, for the facts in
 * them: stats, abilities, tiers and who learns what. None is kept here, and no code comes from there.
 *
 * Writes data/velvet/ruleset-pokemmo.json, what is not as in Showdown's own fifth generation (ruleset-pokemmo.js
 * lays it over):
 *   tiers      { tier: "ids" }; UT is who is in none and may play everywhere
 *   doubles    the Ubers of doubles, "ids"
 *   species    { id: { baseStats, abilities } }, only what changed
 *   learnsets  { id: ["what came", "what went"] }
 */

const fs = require('fs');
const path = require('path');
const { Dex } = require('pokemon-showdown');

const from = process.argv[2];
const text = file => fs.readFileSync(path.join(from, file), 'utf8');
const table = file => { const all = text(file); return JSON.parse(all.slice(all.indexOf('{'), all.lastIndexOf('}') + 1)); };
const [theirs, learnsets, formats] = ['pokedex.js', 'learnsets.js', 'formats-data.js'].map(table);
/** The game's own movepools; who isn't among them has today's there, for want of any: as in the fifth generation here. */
const own = new Set([...text('learnsets.ts').matchAll(/^\t([a-z0-9]+): \{/gm)].map(found => found[1]));
const dex = Dex.mod('gen5');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const TIERS = ['Uber', 'OU', 'UU', 'NU', 'UT'];
const tiers = Object.fromEntries(TIERS.map(tier => [tier, []]));
const doubles = [];
const out = { species: {}, learnsets: {} };
const left = [];
for (const [id, mon] of Object.entries(theirs)) {
	const s = dex.species.get(id);
	const { tier, doublesTier } = formats[id] || {};
	if (!s.exists || s.isNonstandard || s.isCosmeticForme || tier === 'Illegal' || (!tier && s.battleOnly)) { left.push(id); continue; }
	if (tier) tiers[TIERS.includes(tier) ? tier : 'UT'].push(id); // (a forme without one is where its Pokemon is; the two Nidoran are written LC)
	else if (s.forme) tiers[TIERS.find(t => tiers[t].includes(Dex.toID(s.baseSpecies)))].push(id);
	if (doublesTier === 'DUber' || (!doublesTier && s.forme && doubles.includes(Dex.toID(s.baseSpecies)))) doubles.push(id);

	const row = {};
	if (!same(mon.baseStats, s.baseStats)) row.baseStats = mon.baseStats;
	// Slot S is what the game does not have yet.
	const abilities = Object.fromEntries(Object.entries(mon.abilities).filter(([slot]) => slot !== 'S').map(([slot, name]) => [slot, Dex.abilities.get(name).name]));
	const set = all => [...new Set(Object.values(all).map(Dex.toID))].sort();
	if (!same(set(abilities), set(s.abilities))) row.abilities = abilities;
	if (!same(mon.types, s.types)) row.types = mon.types;
	if (Object.keys(row).length) out.species[id] = row;

	if (!own.has(id) || !learnsets[id] || !learnsets[id].learnset) continue;
	const { learnset = {} } = dex.species.getLearnsetData(id);
	const now = Object.keys(learnsets[id].learnset).filter(move => Dex.moves.get(move).exists);
	const was = Object.keys(learnset).filter(move => learnset[move].some(how => +how[0] <= 5));
	const [came, went] = [now.filter(move => !was.includes(move)), was.filter(move => !now.includes(move))];
	if (came.length || went.length) out.learnsets[id] = [came.sort().join(' '), ...(went.length ? [went.sort().join(' ')] : [])];
}
const lines = (name, rows) => `"${name}": {\n${Object.entries(rows).map(([key, row]) => `${JSON.stringify(key)}: ${JSON.stringify(row)}`).join(',\n')}\n}`;
const file = path.join(__dirname, '..', 'data', 'velvet', 'ruleset-pokemmo.json');
fs.writeFileSync(file, `{\n${[
	lines('tiers', Object.fromEntries(Object.entries(tiers).map(([tier, ids]) => [tier, ids.join(' ')]))),
	`"doubles": ${JSON.stringify(doubles.filter(id => !left.includes(id)).join(' '))}`, lines('species', out.species), lines('learnsets', out.learnsets),
].join(',\n')}\n}\n`);
JSON.parse(fs.readFileSync(file, 'utf8'));
console.log(TIERS.map(tier => `${tier} ${tiers[tier].length}`).join(', '), `; changed: ${Object.keys(out.species).length} Pokemon, ${Object.keys(out.learnsets).length} movepools; ${fs.statSync(file).size} bytes`);
console.log('left out:', left.join(' '));
