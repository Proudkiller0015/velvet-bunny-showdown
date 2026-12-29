'use strict';
/**
 * The partner server's Pokemon, from its own data to ours.
 *
 *   node scripts/import-partner.js && npm run setup && node scripts/build-partner.js
 *
 * Reads art/partner/<game>.json, one for each of GAMES in data/velvet/partner.js: the Pokemon of the
 * partner server (Dawn / Chromatic, the MTDL league) this one did not have, copied out of that server's
 * client data as plain data. Writes data/velvet/partner-<game>.json, and partner-games.json, the list of
 * who is where. Moves, abilities and items are code and are written by hand in partner-<game>.js; only
 * the species and the learnsets come from here.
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
 *     The first 67 are Pokemon Rejuvenation's: its wiki lists every Aevian form, the two dominant fusions of
 *     Solrock and Lunatone, and Reborn's Florges, which both games have.
 * Stats, types, abilities, learnsets, size, colour and egg groups are theirs, untouched
 * (test/partner.test.js compares them).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { Dex } = require('pokemon-showdown');
const toID = Dex.toID;
const { GAMES } = require(path.join(ROOT, 'data', 'velvet', 'partner.js'));

const EVOS = {
	parasaevian: ['Parasect-Aevian'], parasaevianz: [], lampentaevian: ['Chandelure-Aevian'],
};
const KEEP = ['types', 'gender', 'baseStats', 'abilities', 'heightm', 'weightkg', 'color', 'eggGroups', 'canHatch',
	'evoType', 'evoCondition', 'evoItem', 'evoLevel', 'requiredItem', 'requiredItems', 'requiredAbility'];
// What a Mega Evolves from where its name does not say.
const MEGA_OF = { urshifursmegar: 'Urshifu-Rapid-Strike' };

const games = {};
const sources = Object.fromEntries(Object.keys(GAMES).map(game => [game, JSON.parse(fs.readFileSync(path.join(ROOT, 'art', 'partner', `${game}.json`), 'utf8'))]));
const everyone = Object.assign({}, ...Object.keys(GAMES).map(game => (games[game] = read(sources[game], game)).species));

function read(source, game) {
	const species = {};
	for (const [id, from] of Object.entries(source.pokedex)) {
		if (toID(from.name) !== id) throw new Error(`${id} is called ${from.name}`);
		// The official Pokemon it is a forme of: the longest official name its own starts with ("Kommo-o-Aevian").
		const parts = from.name.split(/-Mega\b/)[0].split('-');
		let base = null;
		for (let n = parts.length - (parts.join('-') === from.name ? 1 : 0); n > 0 && !base; n--) {
			const official = Dex.species.get(parts.slice(0, n).join('-'));
			if (official.exists && official.name === parts.slice(0, n).join('-')) base = official;
		}
		if (!base) throw new Error(`${from.name}: no official Pokemon to be a forme of`);
		const entry = { num: base.num, name: from.name, baseSpecies: base.name, forme: from.name.slice(base.name.length + 1) };
		for (const key of KEEP) if (from[key] !== undefined) entry[key] = from[key];
		if (entry.requiredItems) entry.requiredItem = entry.requiredItems[0];
		entry.gen = 9;
		// Names as Showdown has them ("Well-baked Body"), and without a space at the end.
		entry.abilities = Object.fromEntries(Object.entries(from.abilities).map(([slot, name]) => [slot, Dex.abilities.get(name).exists ? Dex.abilities.get(name).name : name.trim()]));
		entry.game = game;
		if (/\bMega\b/.test(entry.forme)) entry.battleOnly = MEGA_OF[id] || from.name.slice(0, from.name.indexOf('-Mega'));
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

	const learnsets = { ...source.learnsets };
	if (species.unfezantaevianf) learnsets.unfezantaevianf = learnsets.unfezantaevian;
	for (const [id, s] of Object.entries(species)) if (!s.battleOnly && !learnsets[id]) {
		// One that is an official Pokemon in another form learns what that one does.
		if (!source.pokedex[id].changesFrom) throw new Error(`${s.name} has no learnset`);
		s.changesFrom = source.pokedex[id].changesFrom;
	}
	return { species, learnsets };
}

// Everything an evolution names has to exist: here, or among the official Pokemon.
const known = name => everyone[toID(name)] || Dex.species.get(name).exists;
for (const s of Object.values(everyone)) {
	for (const name of [s.prevo, s.battleOnly, ...(s.evos || [])]) if (name && !known(name)) throw new Error(`${s.name} names ${name}, which does not exist`);
}

/** { "9M": "tackle growl" }: the moves by the way they are learned, a fifth of the size. unpack() in partner.js reads it. */
function pack(learnset) {
	const by = {};
	for (const [move, from] of Object.entries(learnset)) (by[from.join(' ')] ||= []).push(move);
	return Object.fromEntries(Object.entries(by).map(([from, moves]) => [from, moves.join(' ')]));
}
const rows = table => '{\n' + Object.entries(table).map(([id, row]) => `\t\t${JSON.stringify(id)}: ${JSON.stringify(row)}`).join(',\n') + '\n\t}';
const write = (name, text) => fs.writeFileSync(path.join(ROOT, 'data', 'velvet', `partner-${name}.json`), text);

// Their own Pokemon list their formes in their own rows.
for (const s of Object.values(everyone)) {
	const base = s.baseSpecies && everyone[toID(s.baseSpecies)];
	if (!base) continue;
	(base.otherFormes ||= []).push(s.name);
	(base.formeOrder ||= [base.name]).push(s.name);
}

const list = {};
for (const [game, { species, learnsets }] of Object.entries(games)) {
	// What official Pokemon say of them: their formes, and what evolves into one.
	const links = {};
	const add = (name, key, what) => {
		const id = toID(name);
		if (!everyone[id]) ((links[id] ||= {})[key] ||= []).push(what);
	};
	for (const s of Object.values(species)) {
		if (s.baseSpecies) add(s.baseSpecies, 'otherFormes', s.name);
		if (s.prevo) add(s.prevo, 'evos', s.name);
	}
	const ids = Object.keys(species);
	list[game] = { species: ids.filter(id => !species[id].battleOnly), formes: ids.filter(id => species[id].battleOnly), links };
	list[game].megas = list[game].formes.filter(id => species[id].requiredItem);
	if (list[game].species.some(id => !learnsets[id])) list[game].learners = list[game].species.filter(id => learnsets[id]);
	write(game, `{\n\t"species": ${rows(species)},\n\t"learnsets": ${rows(Object.fromEntries(Object.entries(learnsets).filter(([id]) => species[id] && !species[id].battleOnly).map(([id, l]) => [id, pack(l)])))}\n}\n`);
	console.log(`${GAMES[game].name}: ${ids.length} species, ${Object.keys(learnsets).length} learnsets`);
}
write('games', '{\n' + Object.entries(list).map(([game, row]) =>
	`\t${JSON.stringify(game)}: {\n${Object.entries(row).map(([key, value]) => `\t\t"${key}": ${JSON.stringify(value)}`).join(',\n')}\n\t}`).join(',\n') + '\n}\n');
