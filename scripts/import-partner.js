'use strict';
/**
 * The partner server's Pokemon, from its own data to ours.
 *
 *   node scripts/import-partner.js && npm run setup && node scripts/build-partner.js
 *
 * Reads art/partner/source.json: the 67 Pokemon of the partner server (Dawn / Chromatic, the MTDL
 * league) this one did not have, copied out of that server's client data as plain data. Writes
 * data/velvet/partner-data.json, which data/velvet/partner.js loads. Moves, abilities and items are
 * code and are written by hand there; only the species and the learnsets come from here.
 *
 * What changes on the way in:
 *   - Numbers. Theirs run from -4011; a forme here has its base Pokemon's number, as Showdown's own
 *     regional formes do (so Species Clause counts Gyarados and Gyarados-Aevian as one Pokemon).
 *   - A Mega's base species is the Pokemon (Golisopod), its forme "Aevian-Mega" and what it changes
 *     from `battleOnly`, the way Showdown writes Tatsugiri-Curly-Mega. The same for Unfezant-Aevian-F,
 *     written like Basculegion-F.
 *   - Evolutions that named a Pokemon wrongly ("Paras-Aevian-Zombie", Lampent-Aevian into Chandelure).
 *   - Unfezant-Aevian-F gets Unfezant-Aevian's learnset, which it read through its base there.
 *   - Tiers: none of theirs. Each gets the fan game it comes from instead (`game`, GAMES in partner.js).
 *     All 67 are Pokemon Rejuvenation's: its wiki lists every Aevian form, the two dominant fusions of
 *     Solrock and Lunatone, and Reborn's Florges, which both games have.
 * Stats, types, abilities, learnsets, size, colour and egg groups are theirs, untouched
 * (test/partner.test.js compares them).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const source = JSON.parse(fs.readFileSync(path.join(ROOT, 'art', 'partner', 'source.json'), 'utf8'));
const { Dex } = require('pokemon-showdown');
const toID = Dex.toID;

const EVOS = {
	parasaevian: ['Parasect-Aevian'], parasaevianz: [], lampentaevian: ['Chandelure-Aevian'],
};
// One table of the source, one fan game.
const GAME = 'rejuvenationreborn';
const KEEP = ['types', 'gender', 'baseStats', 'abilities', 'heightm', 'weightkg', 'color', 'eggGroups', 'canHatch',
	'evoType', 'evoCondition', 'evoItem', 'evoLevel', 'requiredItem', 'requiredAbility'];

const species = {};
for (const [id, from] of Object.entries(source.pokedex)) {
	if (toID(from.name) !== id) throw new Error(`${id} is called ${from.name}`);
	// The official Pokemon it is a forme of: the longest official name its own starts with ("Kommo-o-Aevian").
	const parts = from.name.split('-');
	let base = null;
	for (let n = parts.length - 1; n > 0 && !base; n--) {
		const official = Dex.species.get(parts.slice(0, n).join('-'));
		if (official.exists && official.name === parts.slice(0, n).join('-')) base = official;
	}
	if (!base) throw new Error(`${from.name}: no official Pokemon to be a forme of`);
	const entry = { num: base.num, name: from.name, baseSpecies: base.name, forme: from.name.slice(base.name.length + 1) };
	for (const key of KEEP) if (from[key] !== undefined) entry[key] = from[key];
	entry.gen = 9;
	entry.game = GAME;
	if (entry.forme.endsWith('Mega')) entry.battleOnly = from.name.slice(0, -'-Mega'.length);
	if (from.battleOnly) entry.battleOnly = from.battleOnly;
	if (!entry.battleOnly) {
		if (from.prevo) entry.prevo = from.prevo;
		const evos = EVOS[id] || from.evos;
		if (evos && evos.length) entry.evos = evos;
		if (entry.evoItem && !entry.evoType) entry.evoType = 'useItem';
	} else {
		for (const key of ['evoType', 'evoCondition', 'evoItem', 'evoLevel']) delete entry[key];
	}
	species[id] = entry;
}

// Everything an evolution names has to exist: here, or among the official Pokemon.
const known = name => species[toID(name)] || Dex.species.get(name).exists;
for (const s of Object.values(species)) {
	for (const name of [s.prevo, s.battleOnly, ...(s.evos || [])]) if (name && !known(name)) throw new Error(`${s.name} names ${name}, which does not exist`);
}

const learnsets = {};
for (const [id, learnset] of Object.entries(source.learnsets)) learnsets[id] = learnset;
learnsets.unfezantaevianf = source.learnsets.unfezantaevian;
for (const [id, s] of Object.entries(species)) if (!s.battleOnly && !learnsets[id]) throw new Error(`${s.name} has no learnset`);

const rows = table => '{\n' + Object.entries(table).map(([id, row]) => `\t\t${JSON.stringify(id)}: ${JSON.stringify(row)}`).join(',\n') + '\n\t}';
const target = path.join(ROOT, 'data', 'velvet', 'partner-data.json');
fs.writeFileSync(target, `{\n\t"species": ${rows(species)},\n\t"learnsets": ${rows(learnsets)}\n}\n`);
console.log(`${Object.keys(species).length} species, ${Object.keys(learnsets).length} learnsets -> ${path.relative(ROOT, target)}`);
