'use strict';
/**
 * The fan games' own formats (Fangames) for the client: client/partner/fangame-<game>.json, one for
 * each game, read by client/js/velvet-fangame.js. A part of scripts/build-partner.js, which writes them:
 *
 *   npm run setup && node scripts/build-partner.js
 *
 * The client has the generation's own data and, of the custom Pokemon, moves, abilities and items, the
 * Partner section's files; here is what the game's mod answers differently, its tiers, and its movepools.
 * `changes` is said in the builder and in a battle: what the game changed in an official Pokemon,
 * move, ability or item, old and new.
 */

const fs = require('fs');
const path = require('path');
const { Dex, TeamValidator } = require('pokemon-showdown');
const fangame = require('pokemon-showdown/dist/data/velvet/fangame.js');
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const rulesets = require('pokemon-showdown/dist/data/velvet/ruleset.js'); // Rebalanced and GPT: built as the games are

const ROOT = path.join(__dirname, '..');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NAMES = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
const names = s => [...new Set(Object.values(s.abilities))];

/** An index into the file's list of moves, as two characters. */
const two = n => n.toString(36).padStart(2, '0');

/** Where each character of an id sits in the display name (see offsetsFor in velvet-data.js). */
function offsetsFor(name) {
	let offset = 0;
	let out = '';
	for (const c of name) if (/[a-z0-9]/i.test(c)) out += Math.min(offset, 9); else offset++;
	return out;
}

/** What the page knows a custom one of a game's or ruleset's from already: the section's games; for Touhoumons RP too, whose Touhou characters they are, and for a `written` one, which borrows from it. (Said to be this format's, RP's builder would hide it.) */
const knownTo = id => (table, what) => {
	const there = Dex.mod(partner.MOD.id)[table].get(what);
	const { official, written } = rulesets.RULESETS[id] || {};
	return there.exists || !(official || written) ? there : Dex.mod('gen9rp')[table].get(what);
};

/** What only this format has (fangame-<game>.js), in the shape of a Partner game's file; the page has not got it. */
function ownOf(id, dex) {
	const known = knownTo(id);
	const fresh = (table, entries = {}) => Object.fromEntries(Object.entries(entries).filter(([what]) => dex[table].get(what).exists && !known(table, what).exists));
	const ruleset = rulesets.RULESETS[id];
	const { LIKE = {}, ART = {}, FIELDS, TEXT, LOOKS = {}, SIZES = {}, SOUNDS, BIGGER, ...code } = ruleset ? rulesets.code(id) : fangame.own(id);
	if (ruleset && ruleset.official) Object.assign(code, { MOVES: dex.data.Moves, ABILITIES: dex.data.Abilities, ITEMS: () => dex.data.Items });
	const [MOVES, ABILITIES, ITEMS] = [fresh('moves', code.MOVES), fresh('abilities', code.ABILITIES), fresh('items', typeof code.ITEMS === 'function' ? code.ITEMS(Dex.data.Items) : code.ITEMS)];
	const pick = (from, keys) => Object.fromEntries(keys.filter(k => from[k] !== undefined && from[k] !== '' && from[k] !== null).map(k => [k, from[k]]));
	const rows = (table, ids, keys) => Object.fromEntries(Object.keys(ids).map(what => [what, pick(dex[table].get(what), keys)]));
	for (const move of Object.keys(MOVES)) if (!Dex.moves.get(LIKE[move]).exists) throw new Error(`no animation for ${move}`);
	const moves = rows('moves', MOVES, ['num', 'accuracy', 'basePower', 'category', 'name', 'pp', 'priority', 'flags', 'secondary', 'drain', 'recoil', 'multihit', 'critRatio', 'target', 'type', 'desc', 'shortDesc', 'gen']);
	const abilities = rows('abilities', ABILITIES, ['num', 'name', 'desc', 'shortDesc', 'rating', 'flags', 'gen']);
	const items = rows('items', ITEMS, ['num', 'name', 'spritenum', 'megaStone', 'itemUser', 'fling', 'isBerry', 'naturalGift', 'desc', 'shortDesc', 'gen']);
	// Its own Pokemon: like one with a picture already (ART), or with their own (Digimon Showdown's).
	const mine = ruleset ? [] : Object.keys(fangame.data(id).own || {}).filter(mon => !known('species', mon).exists);
	const drawn = Object.keys(LOOKS).map(mon => [mon, drawnOf(mon, SIZES[mon])]).filter(([, pictures]) => pictures);
	const art = Object.fromEntries([...mine.map(mon => [mon, artOf(mon)]), ...drawn]);
	const species = rows('species', { ...ART, ...art, ...LOOKS }, ['num', 'name', 'baseSpecies', 'forme', 'types', 'genderRatio', 'gender', 'baseStats', 'abilities', 'heightm', 'weightkg', 'battleOnly', 'gen']);
	if (ruleset) for (const mon of dex.species.all()) if (mon.exists && !mon.isNonstandard && !known('species', mon.id).exists && !species[mon.id]) throw new Error(`no picture for ${mon.name}`);
	const search = [[species, 'pokemon'], [moves, 'move'], [abilities, 'ability'], [items, 'item']].flatMap(([table, type]) => Object.keys(table).map(what => [what, type, offsetsFor(table[what].name)]));
	// By its second word too: "seed" for Fiery Seed.
	const aliases = search.flatMap(([what, type]) => {
		const parts = { pokemon: species, move: moves, ability: abilities, item: items }[type][what].name.split(/[ -]/).map(Dex.toID);
		return parts.slice(1).map((part, i) => [parts.slice(i + 1).join(''), type, what, parts.slice(0, i + 1).join('').length]);
	});
	return { species, moves, abilities, items, art, ...(Object.keys(ART).length ? { artOf: ART } : {}), anims: LIKE, search, aliases, ...(FIELDS ? { fields: FIELDS } : {}), ...(TEXT ? { text: TEXT } : {}), ...(SOUNDS ? { sounds: SOUNDS } : {}), ...(BIGGER ? { bigger: BIGGER } : {}), ...(Object.keys(LOOKS).length ? { looks: LOOKS } : {}) };
}

/** A Pokemon's pictures, in the shape scripts/build-partner.js gives them: all of these are 96x96. */
const PICTURES = JSON.parse(fs.readFileSync(path.join(ROOT, 'art', 'partner', 'pictures.json'), 'utf8'));
function artOf(mon) {
	if (!PICTURES[mon]) throw new Error(`no pictures for ${mon}`);
	return [[`${mon}.png`, 96, 96], [`${mon}-back.png`, 96, 96], PICTURES[mon][2]];
}

/** The pictures of a Pokemon that looks like another one until it has some (LOOKS): there are three, or none. Of any size, drawn `width` across. */
function drawnOf(mon, width = 96) {
	const at = file => path.join(ROOT, 'client', 'sprites', 'partner', file);
	const files = [`${mon}.png`, `${mon}-back.png`, `${mon}-icon.png`];
	const missing = files.filter(file => !fs.existsSync(at(file)));
	if (missing.length === files.length) return null;
	if (missing.length) throw new Error(`${mon} has a picture, but no ${missing.join(' and no ')}`);
	return files.slice(0, 2).map(file => {
		const png = fs.readFileSync(at(file));
		const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
		return w === 96 && h === 96 && width === 96 ? [file, 96, 96] : [file, width, Math.round(h * width / w), 1];
	});
}

function build(id) {
	const known = knownTo(id);
	const ruleset = rulesets.RULESETS[id];
	const { types } = ruleset || fangame.GAMES[id];
	const dex = Dex.mod(fangame.modOf(id));
	const plain = Dex.forGen(dex.gen);
	const official = !!ruleset && ruleset.official;
	const { tiers, customs: theirs, own: made = {} } = ruleset ? rulesets.data(id) : fangame.data(id);
	const customs = new Set(ruleset ? Object.values(tiers).flatMap(ids => ids.split(' ')).filter(mon => official || made[mon] || dex.species.get(mon).game) : theirs.split(' '));
	const { ruleTable } = ruleset ? { ruleTable: { isBanned: () => false } } : new TeamValidator(fangame.nameOf(id)); // (a ruleset has several, and its formats say which)
	/** Whether it is legal: in a National Dex ruleset, what is of the past too. */
	const natdex = ruleset ? ruleset.learn === 'all' : fangame.natdex(id);
	const there = row => !row.isNonstandard || (natdex && ['Past', 'Unobtainable'].includes(row.isNonstandard));
	const pool = (from, mon) => new Set(from.species.getMovePool(mon, natdex));
	const out = { species: {}, moves: {}, abilities: {}, items: {}, learnsets: {}, changes: { pokemon: {}, move: {}, ability: {}, item: {} }, came: {}, gone: {} };

	/** The fields of a row that are not the generation's; all of what is new in it. */
	const differ = (now, was, fields) => Object.fromEntries(fields.filter(f => !same(now[f], was[f])).map(f => [f, now[f] === undefined ? null : now[f]]));

	// Pokemon.
	const members = dex.species.all().filter(s => s.exists && !s.isNonstandard && s.tier !== 'Illegal' && !s.isCosmeticForme);
	for (const s of members) {
		const was = plain.species.get(s.id);
		const FIELDS = ['types', 'baseStats', 'abilities', 'weightkg', 'requiredItem'];
		if (customs.has(s.id)) { out.species[s.id] = { gen: dex.gen, ...differ(s, known('species', s.id), official ? [...FIELDS, 'baseSpecies', 'battleOnly'] : FIELDS) }; continue; }
		const row = differ(s, was, FIELDS);
		if (was.gen > dex.gen) row.gen = dex.gen;
		if (Object.keys(row).length) out.species[s.id] = row;
		const said = {};
		if (row.types) said.types = [was.types.join('/'), s.types.join('/')];
		if (row.baseStats) said.stats = Object.fromEntries(Object.keys(NAMES).filter(k => was.baseStats[k] !== s.baseStats[k]).map(k => [NAMES[k], [was.baseStats[k], s.baseStats[k]]]));
		if (row.abilities && !same(names(was).sort(), names(s).sort())) {
			said.abilities = [names(was).join(' / '), names(s).join(' / ')];
			said.fresh = names(s).filter(a => !names(was).includes(a));
		}
		if (row.weightkg) said.weight = [was.weightkg, s.weightkg];
		if (Object.keys(said).length) out.changes.pokemon[s.id] = said;
	}

	// Its movepool, all of it (its pre-evolutions' too), and which of them the official one does not learn in this generation.
	const moveIds = [];
	const at = new Map();
	const code = move => {
		if (!at.has(move)) { at.set(move, two(moveIds.length)); moveIds.push(move); }
		return at.get(move);
	};
	out.newMoves = {};
	for (const s of members) {
		if (s.battleOnly) continue;
		const now = new Set([...pool(dex, s.id)].filter(move => there(dex.moves.get(move)) && !ruleTable.isBanned(`move:${move}`)));
		out.learnsets[s.id] = [...now].sort().map(code).join('');
		if (customs.has(s.id)) continue;
		const before = pool(plain, s.id);
		const [came, went] = [[...now].filter(m => !before.has(m)), [...before].filter(m => !pool(dex, s.id).has(m))];
		if (came.length) out.newMoves[s.id] = came.map(code).join('');
		if (came.length || went.length) out.changes.pokemon[s.id] = { ...out.changes.pokemon[s.id], moves: [came.length, went.length] };
	}
	out.moveIds = moveIds.join(' ');

	// Moves, abilities and items: custom ones are only put into this generation.
	const own = { moves: new Set(), abilities: new Set(), items: new Set() };
	const TABLES = [['moves', 'move', ['type', 'category', 'basePower', 'accuracy', 'pp', 'priority', 'target', 'flags', 'multihit', 'critRatio', 'drain', 'recoil']],
		['abilities', 'ability', []], ['items', 'item', ['megaStone', 'itemUser']]];
	for (const [table, type, fields] of TABLES) {
		const come = [], went = [];
		for (const now of dex[table].all()) {
			const was = plain[table].get(now.id);
			if (/^Hidden Power ./.test(now.name)) { // (the types say it with the move itself; the lists show each one's power)
				if (now.basePower !== was.basePower) out[table][now.id] = { ...out[table][now.id], basePower: now.basePower };
				continue;
			}
			const legal = there(now) && !ruleTable.isBanned(`${type}:${now.id}`);
			const official = Dex[table].get(now.id).id === now.id && Dex[table].get(now.id).exists; // (Wildfire is no G-Max Wildfire)
			if (!official) {
				if (!legal) continue;
				own[table].add(now.id);
				// (Where it isn't as in the section, that too.)
				const there = known(table, now.id);
				const text = there.exists && now.shortDesc !== there.shortDesc ? { shortDesc: now.shortDesc, desc: now.desc } : {};
				out[table][now.id] = { gen: dex.gen, isNonstandard: null, ...(there.exists ? differ(now, there, fields) : {}), ...(dex.gen < 4 && now.category ? { category: now.category } : {}), ...text };
				come.push(now.id);
				continue;
			}
			if (!legal) { if (was.exists && there(was)) went.push(now.id); continue; }
			const row = differ(now, was, fields);
			const said = [];
			// What it does, in the game's words, where that is new.
			const word = { basePower: 'Power', accuracy: 'Accuracy', pp: 'PP', priority: 'Priority', category: 'Category', type: 'Type' };
			for (const f of Object.keys(word)) if (f in row) said.push(`${word[f]} ${was[f] === true ? '—' : was[f]} → ${now[f] === true ? '—' : now[f]}`);
			const told = now.shortDesc || now.desc;
			const effect = told && told !== (was.shortDesc || was.desc);
			if (effect) { row.shortDesc = told; row.desc = now.desc || told; }
			if (!there(was) || was.gen > dex.gen) { row.gen = Math.min(now.gen, dex.gen); row.isNonstandard = null; come.push(now.id); }
			if (Object.keys(row).length) out[table][now.id] = row;
			if (said.length || effect) out.changes[type][now.id] = [said.join(', ')];
		}
		out.came[type] = come.join(' ');
		out.gone[type] = went.join(' ');
	}

	out.tiers = Object.entries(tiers);
	out.own = ownOf(id, dex);
	out.types = (types || []).map(type => type.toLowerCase());
	// Before the sixth generation the client has no Fairy and another Steel.
	if (dex.gen < 6) out.chart = Object.fromEntries(dex.types.all().filter(type => type.exists && !type.isNonstandard || (types || []).includes(type.name)).filter(type => !same(type.damageTaken, plain.types.get(type.name).damageTaken) || plain.types.get(type.name).isNonstandard).map(type => [type.id, type.damageTaken]));
	const all = Object.values(out.changes.pokemon);
	const real = all.filter(change => Object.keys(change).join() !== 'moves').length;
	console.log(`  ${ruleset ? ruleset.name : fangame.nameOf(id)}: ${members.length} Pokemon, ${customs.size} custom; changed: ${real} Pokemon and ${all.length - real} more in their moves alone, ` +
		`${Object.keys(out.changes.move).length} moves, ${Object.keys(out.changes.ability).length} abilities, ${Object.keys(out.changes.item).length} items`);
	return out;
}

/** A ruleset's formats: `banned` are the tiers nobody of which may play, `out` who else may not. */
function formatsOf(id) {
	const { name, from = [], also = [], learn, written } = rulesets.RULESETS[id];
	const dex = Dex.mod(rulesets.modOf(id));
	const { tiers } = rulesets.data(id);
	const { NAMES: called, SKINS: skins, MEGA: mega } = written ? rulesets.code(id) : {};
	for (const [file] of Object.values(skins || {})) for (const side of ['', '-back']) if (!fs.existsSync(path.join(ROOT, 'client', 'sprites', 'partner', `${file}${side}.png`))) throw new Error(`no picture ${file}${side}.png`);
	return Object.keys(rulesets.RULESETS[id].formats).map(format => {
		const { ruleTable } = new TeamValidator(rulesets.nameOf(id, format));
		const { custom, megas } = rulesets.spec(id, format);
		const not = mon => !custom && (!!rulesets.refused(id, format, dex.species.get(mon)) || ruleTable.isBannedSpecies(dex.species.get(mon)));
		const banned = Object.keys(tiers).filter(tier => tiers[tier].split(' ').every(not));
		const out = Object.keys(tiers).filter(tier => !banned.includes(tier)).flatMap(tier => tiers[tier].split(' ').filter(not));
		return [Dex.toID(rulesets.nameOf(id, format)), {
			id, name, gen: rulesets.genOf(id), mod: rulesets.modOf(id), games: [...from, ...also], banned, ...(out.length ? { out: out.join(' ') } : {}),
			...(learn === 'all' ? { as: 'gen9nationaldex' } : {}), ...(written ? { told: true } : {}), ...(called ? { called } : {}), ...(skins ? { skins } : {}), ...(mega ? { mega } : {}), ...(!megas && banned.includes('AG') ? { stones: false } : {}),
		}];
	});
}

/** Each game's file (`write(name, data)`); answers what the page has to know before one is there. */
exports.build = write => Object.fromEntries([...games(write), ...Object.keys(rulesets.RULESETS).flatMap(id => {
	write(`fangame-${id}`, build(id));
	return formatsOf(id);
})]);
const games = write => (Object.keys(fangame.GAMES).filter(id => fs.existsSync(path.join(ROOT, 'data', 'velvet', `fangame-${id}.json`))).map(id => {
	const { name, gen, from, level, bans = ['Uber', 'AG'] } = fangame.GAMES[id];
	write(`fangame-${id}`, build(id));
	return [fangame.nameOf(id).toLowerCase().replace(/[^a-z0-9]/g, ''), { id, name, gen, mod: fangame.modOf(id), games: from, banned: ['OUBL', ...bans], ...(level ? { level } : {}), ...(fangame.natdex(id) ? { as: `gen${gen}nationaldex` } : {}) }];
}));
