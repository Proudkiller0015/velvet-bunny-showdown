'use strict';
/**
 * The fan games' own formats: from what each source says to what the server reads.
 *
 *   node scripts/import-fangame.js && npm run setup && node scripts/build-partner.js
 *
 * Reads art/fangame/<game>.json, one for each of GAMES in data/velvet/fangame.js, which says a game as its
 * sources have it: the official Pokemon in it (`dex`), the custom ones (`customs`, whose data is in
 * data/velvet/partner-*.json), its tiers in the order of the list, and the official Pokemon, moves,
 * abilities and items it changes, as they are there. Writes data/velvet/fangame-<game>.json: the same as
 * differences from the plain generation and nothing else, for the server has 512 MB.
 *
 * `learnsets` there is the whole movepool a Pokemon has in the game; here { id: ["what came", "what went"] }.
 * `own` are custom Pokemon that only this format has, whole (Digimon Showdown's).
 * `later` are the moves and abilities of a later generation that somebody in the game has: they exist there.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { Dex } = require('pokemon-showdown');
const { toID } = Dex;
const { GAMES, counts, own: codeOf } = require(path.join(ROOT, 'data', 'velvet', 'fangame.js'));
const velvet = name => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'velvet', name), 'utf8'));
const words = text => (text || '').split(' ').filter(Boolean);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const LISTS = velvet('partner-games.json');
const SPECIES = Object.assign({}, ...Object.keys(LISTS).map(game => velvet(`partner-${game}.json`).species));
const LEARNSETS = Object.assign({}, ...Object.keys(LISTS).map(game => velvet(`partner-${game}.json`).learnsets));
/** The moves, abilities and items of the section, by who has the code. */
const SECTION = { moves: {}, abilities: {}, items: {} };
const partner = require(path.join(ROOT, 'data', 'velvet', 'partner.js'));
for (const game of Object.keys(partner.GAMES)) {
	const { MOVES = {}, ABILITIES = {} } = require(path.join(ROOT, 'data', 'velvet', `partner-${game}.js`));
	for (const id of Object.keys(MOVES)) SECTION.moves[id] = game;
	for (const id of Object.keys(ABILITIES)) SECTION.abilities[id] = game;
	for (const id of partner.itemsOf(game)) SECTION.items[id] = game;
}

for (const [game, { gen, from, all }] of Object.entries(GAMES)) {
	const file = path.join(ROOT, 'art', 'fangame', `${game}.json`);
	if (!fs.existsSync(file)) { console.log(`${game}: no art/fangame/${game}.json yet`); continue; }
	const source = JSON.parse(fs.readFileSync(file, 'utf8'));
	const dex = Dex.mod(`gen${gen}`);
	const missing = [];
	// Its own beside the section's (fangame-<game>.js).
	const mine = source.own || {};
	const OWN = Object.fromEntries(Object.entries(SECTION).map(([table, ids]) => [table, { ...ids }]));
	for (const id of Object.keys(codeOf(game).MOVES || {})) OWN.moves[id] = game;
	for (const id of Object.keys(codeOf(game).ABILITIES || {})) OWN.abilities[id] = game;
	const out = { dex: words(source.dex).map(toID).sort().join(' '), customs: words(source.customs).join(' ') };
	for (const id of words(out.dex)) if (!Dex.species.get(id).exists) throw new Error(`${game}: no ${id}`);
	for (const id of words(out.customs)) if (!SPECIES[id] && !mine[id]) throw new Error(`${game}: no ${id} in the Partner section`);
	const members = new Set([...words(out.dex), ...words(out.customs)]);

	out.tiers = {};
	const placed = new Set();
	for (const [tier, ids] of Object.entries(source.tiers)) {
		const here = words(ids).filter(id => members.has(id) || members.has(toID(Dex.species.get(id).baseSpecies)));
		for (const id of here) placed.add(id);
		if (here.length) out.tiers[tier] = here.join(' ');
	}

	// What the game changes in the official Pokemon, and where a custom one is not there as the Partner section has it.
	// (An ability named twice is there once: the second time it would be a Hidden Ability, with those rules.)
	const each = abilities => Object.fromEntries(Object.entries(abilities).filter(([, name], i, all) => all.findIndex(other => other[1] === name) === i));
	out.species = {};
	for (const [id, now] of Object.entries(source.species || {})) {
		if (!members.has(id)) throw new Error(`${game}: ${id} is changed and not in it`);
		const was = SPECIES[id] || dex.species.get(id);
		const row = {};
		for (const [key, value] of Object.entries(now)) {
			const old = was[key];
			const full = key === 'baseStats' ? { ...old, ...value } : key === 'abilities' ? each(value) : value;
			if (!same(Object.entries(full).sort(), Object.entries(old || {}).sort()) && !same(full, old)) row[key] = full;
		}
		if (Object.keys(row).length) out.species[id] = row;
	}

	out.own = mine;
	out.learnsets = {};
	const learned = new Set();
	const plain = id => {
		if (mine[id]) return [];
		if (SPECIES[id]) return Object.values(LEARNSETS[id] || {}).flatMap(words);
		const { learnset } = dex.data.Learnsets[id] || {};
		return Object.keys(learnset || {}).filter(move => learnset[move].some(how => counts(game, how)) && !(all && dex.moves.get(move).isNonstandard));
	};
	for (const [id, moves] of Object.entries(source.learnsets || {})) {
		const now = words(moves).filter(move => {
			const there = OWN.moves[move] || (Dex.moves.get(move).exists && Dex.moves.get(move).id === move);
			if (!there) missing.push(`${id}: ${move}`);
			return there;
		});
		for (const move of now) learned.add(move);
		const was = plain(id);
		const came = now.filter(move => !was.includes(move)), went = was.filter(move => !now.includes(move));
		// Without a difference, a move only an event has would still ask for the event's Pokemon.
		const event = !SPECIES[id] && !mine[id] && !all && Object.values((dex.data.Learnsets[id] || {}).learnset || {}).some(ways => { const then = ways.filter(how => +how[0] <= gen); return then.length && then.every(how => how[1] === 'S'); });
		if (came.length || went.length || event) out.learnsets[id] = [came.join(' '), went.join(' ')];
	}
	for (const id of words(out.customs)) if (!mine[id]) for (const moves of Object.values(LEARNSETS[id] || {})) for (const move of words(moves)) learned.add(move);

	for (const table of ['moves', 'abilities', 'items']) {
		out[table] = {};
		for (const [id, now] of Object.entries(source[table] || {})) {
			const was = OWN[table][id] ? Dex.mod(partner.MOD.id)[table].get(id) : dex[table].get(id);
			if (!was.exists) throw new Error(`${game}: no ${id} among the ${table}`);
			const row = Object.fromEntries(Object.entries(now).filter(([key, value]) => !same(value, was[key])));
			if (Object.keys(row).length) out[table][id] = row;
		}
	}

	// Of a later generation, or another fan game's.
	const abilities = new Set([...words(out.customs).map(id => mine[id] || SPECIES[id]), ...words(out.dex).map(id => out.species[id]?.abilities ? {} : dex.species.get(id)), ...Object.values(out.species)].flatMap(s => Object.values(s.abilities || {})).map(toID));
	const own = new Set([...from, game]);
	const borrow = {};
	const later = { moves: [], abilities: [] };
	for (const [table, ids] of [['moves', learned], ['abilities', abilities]]) for (const id of ids) {
		const official = dex[table].get(id);
		if (OWN[table][id]) { if (!own.has(OWN[table][id])) (borrow[OWN[table][id]] ||= []).push(id); continue; }
		if (!official.exists) { missing.push(id); continue; }
		if (official.isNonstandard && official.num > 0) later[table].push(id);
	}
	for (const id of Object.keys(out.moves)) if (dex.moves.get(id).isNonstandard && !later.moves.includes(id)) later.moves.push(id);
	for (const table of ['moves', 'abilities']) if (later[table].length) (out.later ||= {})[table] = later[table].sort().join(' ');
	if (Object.keys(borrow).length) out.borrow = Object.fromEntries(Object.entries(borrow).map(([id, what]) => [id, what.sort().join(' ')]));

	const rows = value => (typeof value === 'object' && !Array.isArray(value) ?
		`{\n${Object.entries(value).map(([id, row]) => `\t\t${JSON.stringify(id)}: ${JSON.stringify(row)}`).join(',\n')}\n\t}` : JSON.stringify(value));
	const keep = Object.entries(out).filter(([, value]) => typeof value === 'string' ? value : Object.keys(value).length);
	fs.writeFileSync(path.join(ROOT, 'data', 'velvet', `fangame-${game}.json`), `{\n${keep.map(([key, value]) => `\t"${key}": ${rows(value)}`).join(',\n')}\n}\n`);

	const loose = words(out.customs).filter(id => !placed.has(id) && !(mine[id] || SPECIES[id]).battleOnly);
	console.log(`${GAMES[game].name}: ${words(out.dex).length} official and ${words(out.customs).length} custom Pokemon; changed: ${Object.keys(out.species).length} Pokemon, ` +
		`${Object.keys(out.learnsets).length} movepools, ${Object.keys(out.moves).length} moves, ${Object.keys(out.abilities).length} abilities, ${Object.keys(out.items).length} items` +
		(loose.length ? `; without a tier: ${loose.join(' ')}` : '') + (missing.length ? `; NOT KNOWN HERE: ${[...new Set(missing)].join(', ')}` : ''));
}
