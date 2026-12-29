'use strict';
/**
 * The partner server's rulesets with changed official Pokemon: from its public client data to what the
 * server reads.
 *
 *   node scripts/import-ruleset.js <tables.json> <dawn.json> <changelog.txt> [ruleset]
 *   npm run setup && node scripts/build-ruleset.js
 *
 * tables.json is the partner server's teambuilder-tables.js as JSON (one table for each ruleset, by its mod:
 * `overrideSpeciesData`, `overrideMoveData`, `learnsets`, `tiers`), dawn.json its pokedex, moves, abilities and
 * items (`dex`, `mv`, `ab`, `it`), both read as text; changelog.txt the public document its forum links as
 * Rebalanced's list of changes. None of the three is kept here: they are megabytes, and theirs.
 *
 * Writes data/velvet/ruleset-<id>.json for each of RULESETS in data/velvet/ruleset.js: what is not as in Showdown's
 * own ninth generation, and nothing else, for the server has 512 MB.
 *   tiers      { tier: "ids" }, in the order of the list; who is in none is not in the ruleset
 *   species    { id: { baseStats, types, abilities } }, only what changed
 *   learnsets  { id: ["what came", "what went"] }
 *   moves      { id: { ... } }, the numbers; what a move does otherwise is code (ruleset-<id>.js)
 *   back       the moves Scarlet and Violet took away that exist here
 *   items      the same for items; a Mega Stone comes with its Mega
 */

const fs = require('fs');
const path = require('path');
const { Dex } = require('pokemon-showdown');
const { toID } = Dex;

const ROOT = path.join(__dirname, '..');
const [tablesFile, dawnFile, changelogFile, only] = process.argv.slice(2);
const tables = JSON.parse(fs.readFileSync(tablesFile, 'utf8'));
const dawn = JSON.parse(fs.readFileSync(dawnFile, 'utf8'));
const { RULESETS, modOf, code } = require(path.join(ROOT, 'data', 'velvet', 'ruleset.js'));
const partner = Dex.mod('gen9partner');
const dex = Dex.mod('gen9');

/** The changelog's "Movepool Additions", by Pokemon: { charizard: ['toxic', ...] }. */
function additions(text) {
	// As they are written there.
	const MOVES = { thunduruskick: 'thunderouskick', psyshoch: 'psyshock' };
	const MONS = { victreebell: 'victreebel', ghastly: 'gastly', cherrysunshine: 'cherrimsunshine', lickylicky: 'lickilicky', poiple: 'poipole', urshifur: 'urshifurapidstrike', scovillian: 'scovillain', revaroom: 'revavroom' };
	const out = {}, unread = new Set();
	let mon = '', blank = true;
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim().replace(/[‘’]/g, "'");
		if (/^Move Changes$/.test(line)) break;
		if (!line) { blank = true; continue; }
		const learns = /^(?:Movepool|Moveset|New) (?:Additions?|Changes|Moves):\s*(.+)$/i.exec(line);
		if (learns) {
			for (const name of learns[1].split(/\s*[,.]\s*/)) {
				const id = MOVES[toID(name)] || toID(name);
				if (!id) continue;
				if (!dex.moves.get(id).exists) unread.add(name); else (out[mon] ||= []).push(dex.moves.get(id).id);
			}
		} else if (blank && !line.includes(':')) {
			mon = toID(line.replace(/\(.*/, ''));
			mon = MONS[mon] || mon;
			if (!dex.species.get(mon).exists) unread.add(line); else mon = dex.species.get(mon).id;
		}
		blank = false;
	}
	return { out, unread };
}
const changelog = additions(fs.readFileSync(changelogFile, 'utf8'));
if (changelog.unread.size) console.log('changelog, not read:', [...changelog.unread].join(' | '));
/** "Everything that has ever ... has it again", as the changelog begins. */
const RETURNED = ['scald', 'superpower', 'teleport', 'mysticalfire', 'defog', 'healbell', 'roost', 'pursuit', 'dualchop'];
/** Given back by hand and in no list: its validator says so, or its forum's sample sets have them. */
const PROVEN = { charizard: ['irontail', 'dualwingbeat'], venusaur: ['outrage'], toxapex: ['knockoff'], dragonite: ['dualwingbeat'] };

/** One row there for what Showdown has several of. */
const FORMES = { tatsugirimega: ['tatsugiricurlymega', 'tatsugiridroopymega', 'tatsugiristretchymega'] };

const same = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b || {}).sort());

for (const id of Object.keys(RULESETS)) {
	if (RULESETS[id].official || RULESETS[id].gen) continue; // carried whole (scripts/sync-showdown.js), or with an importer of its own
	if (only && id !== only) continue;
	const { learn, leave = [], from = [] } = RULESETS[id];
	const { abilities: unknown = [], moves: undescribed = [] } = code(id).UNKNOWN || {};
	const table = tables[modOf(id)];
	const out = { tiers: {}, species: {}, learnsets: {}, moves: {}, back: '' };
	const get = mon => (dex.species.get(mon).exists ? dex.species.get(mon) : partner.species.get(mon));

	/** An ability's name as it is written here ("Solid ROck"). */
	const spelled = name => ((code(id).ABILITIES || {})[toID(name)] || (partner.abilities.get(name).exists ? partner.abilities.get(name) : { name })).name;

	const members = [];
	let tier = '';
	for (const row of table.tiers) {
		if (Array.isArray(row)) { tier = row[1].startsWith('NFE') ? 'NFE' : row[1]; continue; }
		if (leave.includes(row)) continue;
		if (!get(row).exists) { console.log(`${id}: ${row} is not known here: left out`); continue; }
		for (const mon of FORMES[row] || [row]) {
			members.push(mon);
			out.tiers[tier] = out.tiers[tier] ? `${out.tiers[tier]} ${mon}` : mon;
		}
	}
	// A Mega that a format lets in and that has no tier there: AG, as all of them.
	for (const mon of new Set(Object.values(RULESETS[id].formats).flatMap(format => format.megas || []))) {
		if (members.includes(mon)) continue;
		if (dex.species.get(mon).id !== mon) throw new Error(`${id}: ${mon} is no Mega`);
		members.push(mon);
		out.tiers.AG += ` ${mon}`;
	}
	// What its table changes without giving it a tier: what somebody in it turns into in a battle.
	const inBattle = Object.keys(table.overrideSpeciesData).filter(mon => {
		const s = dex.species.get(mon);
		return !members.includes(mon) && s.exists && s.id === mon && s.battleOnly && !/(^|-)(Mega|Primal|Gmax)/.test(s.forme) && members.includes(toID(s.baseSpecies));
	});

	for (const mon of [...members, ...inBattle]) {
		const ours = get(mon);
		if (dex.data.Pokedex[mon] && dex.data.Pokedex[mon].isCosmeticForme) continue;
		// A cosmetic forme has no row of its own there, and needs none here if it has none: it is as its base species.
		const theirs = dawn.dex[mon] && dawn.dex[mon].baseStats;
		if (!theirs && !dex.data.Pokedex[mon]) continue;
		const like = (table.overrideSpeciesData[toID(ours.baseSpecies)] || {}).cosmeticFormes || [];
		const there = (!table.overrideSpeciesData[mon] && Object.keys(FORMES).find(one => FORMES[one].includes(mon))) || mon;
		const from = theirs && !like.includes(ours.name) ? there : toID(ours.baseSpecies);
		const now = table.overrideSpeciesData[from] || {};
		const was = dawn.dex[from];
		const row = {};
		const stats = { ...was.baseStats, ...now.baseStats };
		if (!same(stats, ours.baseStats)) row.baseStats = stats;
		const types = now.types || was.types;
		if (types.join() !== ours.types.join()) row.types = types;
		const abilities = Object.fromEntries(Object.entries(now.abilities && now.abilities[0] ? now.abilities : was.abilities).map(([slot, name]) => [slot, spelled(name)]));
		if (!same(abilities, ours.abilities)) row.abilities = abilities;
		if (Object.keys(row).length) out.species[mon] = row;
	}

	// An ability nobody describes is left out; who has no other is left out with it.
	const without = [];
	for (const mon of members) {
		const row = out.species[mon];
		if (!row || !row.abilities || !Object.values(row.abilities).some(name => unknown.includes(toID(name)))) continue;
		const kept = Object.entries(row.abilities).filter(([, name]) => !unknown.includes(toID(name)));
		if (kept.length) {
			row.abilities = Object.fromEntries(kept.map(([slot, name], i) => [slot === 'H' && i ? slot : i, name]));
			if (same(row.abilities, get(mon).abilities)) delete row.abilities;
			if (!Object.keys(row).length) delete out.species[mon];
			continue;
		}
		without.push(mon);
		delete out.species[mon];
		for (const tier in out.tiers) out.tiers[tier] = out.tiers[tier].split(' ').filter(other => other !== mon).join(' ');
	}
	if (without.length) console.log(`${id}: no ability that anybody describes, left out: ${without.join(' ')}`);

	const strange = new Set(), gone = new Set();
	const { MOVES = {} } = code(id);
	for (const mon of members) {
		if (without.includes(mon)) continue;
		if (dawn.dex[mon] && dawn.dex[mon].isCosmeticForme && !dex.data.Learnsets[mon]) continue;
		const all = table.learnsets[dawn.dex[mon] && dawn.dex[mon].isCosmeticForme ? toID(get(mon).baseSpecies) : mon];
		if (!all) continue;
		const { learnset = {} } = (dex.species.get(mon).exists ? dex : partner).species.getLearnsetData(mon);
		if (!Object.keys(learnset).length && get(mon).changesFrom) continue; // it learns what that one does
		const native = Object.values(learnset).some(from => from.some(how => /^9[^S]/.test(how)));
		// Its table gives everybody all they ever learned (a fault of its builder that its own list of faults names):
		// what counts is what the ninth generation or the changelog gives.
		const has = move => learnset[move] && (learn === 'all' || !native || learnset[move].some(how => how[0] === '9'));
		const said = [...changelog.out[mon] || [], ...PROVEN[mon] || []];
		const came = [];
		for (const move of Object.keys(all)) {
			if (has(move)) continue;
			if (undescribed.includes(move)) continue;
			if (learnset[move] && move !== 'toxic' && !RETURNED.includes(move) && !said.includes(move)) continue;
			if (!MOVES[move] && (!partner.moves.get(move).exists || partner.moves.get(move).id !== move)) { strange.add(`${mon}: ${move}`); continue; }
			// Given to it, but the ninth generation has not got the move and the ruleset does not bring it back.
			if (learn !== 'all' && !MOVES[move] && dex.moves.get(move).exists && dex.moves.get(move).isNonstandard && (table.overrideMoveData[move] || {}).isNonstandard !== null) { gone.add(`${mon}: ${move}`); continue; }
			came.push(move);
		}
		const went = Object.keys(learnset).filter(move => has(move) && !all[move]);
		if (came.length || went.length) out.learnsets[mon] = [came.join(' '), went.join(' ')];
	}
	if (gone.size) console.log(`${id}: moves the ruleset itself has not got: ${[...gone].join(', ')}`);
	if (strange.size) console.log(`${id}: moves nobody knows: ${[...strange].join(', ')}`);

	const back = [];
	for (const [move, now] of Object.entries(table.overrideMoveData)) {
		if (MOVES[move] || undescribed.includes(move)) continue;
		const was = partner.moves.get(move);
		if (!was.exists || was.id !== move) { console.log(`${id}: the move ${move} is not known here`); continue; }
		if (now.isNonstandard === null && was.isNonstandard) back.push(move);
		const differs = from.flatMap(game => (require(path.join(ROOT, 'data', 'velvet', `partner-${game}.js`)).DIFFERS || {})[move] || []);
		const row = Object.fromEntries(Object.entries(now).filter(([key, value]) => key !== 'isNonstandard' && !differs.includes(key) && (
			key === 'flags' ? !same(value, was.flags) : value !== was[key])));
		if (Object.keys(row).length) out.moves[move] = row;
	}
	out.back = back.sort().join(' ');
	out.items = table.items.filter(item => typeof item === 'string' && dex.items.get(item).isNonstandard === 'Past' && !dex.items.get(item).megaStone && !dex.items.get(item).isPrimalOrb &&
		(!dex.items.get(item).zMove || RULESETS[id].zMoves)).sort().join(' ');

	const rows = value => (typeof value === 'object' ? `{\n${Object.entries(value).map(([key, row]) => `\t\t${JSON.stringify(key)}: ${JSON.stringify(row)}`).join(',\n')}\n\t}` : JSON.stringify(value));
	const file = path.join(ROOT, 'data', 'velvet', `ruleset-${id}.json`);
	fs.writeFileSync(file, `{\n${Object.entries(out).map(([key, value]) => `\t"${key}": ${rows(value)}`).join(',\n')}\n}\n`);
	console.log(`${id}: ${members.length} Pokemon; changed ${Object.keys(out.species).length}, movepools ${Object.keys(out.learnsets).length}, moves ${Object.keys(out.moves).length}, back ${back.length}; ${fs.statSync(file).size} bytes`);
}
