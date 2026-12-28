'use strict';
/**
 * The partner Pokemon for the client: writes client/js/velvet-partner-data.js.
 *
 *   npm run setup && node scripts/build-partner.js
 *
 * Run it after every change to data/velvet/partner.js or partner-data.json. Read by
 * client/js/velvet-partner.js. Everything comes from the gen9partner mod's own dex (so setup first),
 * and `foreign` from the rules: what the builder's National Dex list holds because RP put it there, and
 * the Partner section refuses.
 */

const fs = require('fs');
const path = require('path');
const { Dex, TeamValidator } = require('pokemon-showdown');

const ROOT = path.join(__dirname, '..');
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const dex = Dex.mod(partner.MOD.id);
const rp = Dex.mod('gen9rp');
const names = JSON.parse(fs.readFileSync(path.join(ROOT, 'art', 'partner', 'source.json'), 'utf8')).sprites;
const SPRITES = path.join(ROOT, 'client', 'sprites', 'partner');

/** Where each character of an id sits in the display name (see offsetsFor in velvet-data.js). */
function offsetsFor(name) {
	let offset = 0;
	let out = '';
	for (const c of name) if (/[a-z0-9]/i.test(c)) out += Math.min(offset, 9); else offset++;
	return out;
}
const pick = (from, keys) => Object.fromEntries(keys.filter(k => from[k] !== undefined && from[k] !== '' && from[k] !== null).map(k => [k, from[k]]));

const species = {};
const learnsets = {};
for (const id of [...partner.SPECIES, ...partner.FORMES]) {
	const s = dex.species.get(id);
	species[id] = {
		...pick(s, ['num', 'name', 'baseSpecies', 'forme', 'types', 'gender', 'baseStats', 'abilities', 'heightm', 'weightkg', 'color', 'eggGroups',
			'prevo', 'evoType', 'evoCondition', 'evoItem', 'evoLevel', 'requiredItem', 'battleOnly']),
		game: s.game, tier: s.tier, gen: 9,
	};
	if (s.evos.length) species[id].evos = s.evos;
	if (s.battleOnly) continue;
	// The builder's letters: '9' is what National Dex asks for, 'a' the region-born mark, 'e' an egg move.
	const learnset = dex.species.getLearnsetData(id).learnset;
	const order = Object.keys(learnset).sort((a, b) => partner.MOVE_IDS.includes(b) - partner.MOVE_IDS.includes(a));
	learnsets[id] = Object.fromEntries(order.map(m => [m, learnset[m].some(from => from.startsWith('9E')) ? '9ae' : '9a']));
}
const moves = Object.fromEntries(partner.MOVE_IDS.map(id => [id, pick(dex.moves.get(id), ['num', 'accuracy', 'basePower', 'category', 'name', 'pp', 'priority', 'flags',
	'secondary', 'drain', 'recoil', 'multihit', 'critRatio', 'target', 'type', 'desc', 'shortDesc', 'zMove', 'gen'])]));
const abilities = Object.fromEntries(partner.ABILITY_IDS.map(id => [id, pick(dex.abilities.get(id), ['num', 'name', 'desc', 'shortDesc', 'rating', 'flags', 'gen'])]));
const items = Object.fromEntries(partner.ITEM_IDS.map(id => [id, pick(dex.items.get(id), ['num', 'name', 'spritenum', 'megaStone', 'itemUser', 'desc', 'shortDesc', 'gen'])]));

// Each game's format, and what is only another game's there: its moves and abilities are those its Pokemon have.
const games = {};
const formats = { [partner.formatId()]: '' };
for (const game of Object.keys(partner.GAMES)) {
	const members = Object.keys(species).filter(id => species[id].game === game);
	const learned = new Set(members.flatMap(id => Object.keys(learnsets[id] || {})));
	const had = new Set(members.flatMap(id => Object.values(species[id].abilities).map(Dex.toID)));
	formats[partner.formatId(game)] = game;
	games[game] = {
		...partner.GAMES[game],
		move: partner.MOVE_IDS.filter(id => learned.has(id)),
		ability: partner.ABILITY_IDS.filter(id => had.has(id)),
		item: partner.ITEM_IDS.filter(id => dex.items.get(id).game === game),
	};
}

// Typing finds them: a row for every name, and one for every later word of it ("aevian", "veil").
const search = [];
const aliases = [];
const shown = new Set(partner.SPECIES);
for (const [type, table] of [['pokemon', species], ['move', moves], ['ability', abilities], ['item', items]]) {
	for (const [id, row] of Object.entries(table)) {
		if (type === 'pokemon' && !shown.has(id)) continue;
		search.push([id, type, offsetsFor(row.name)]);
		const words = row.name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
		let at = 0;
		words.forEach((word, i) => {
			if (i) aliases.push([id.slice(at), type, id, at]);
			at += word.length;
		});
	}
}

// The pictures: 96x96, or bigger, drawn at 96 across and smoothed.
const art = {};
const sizeOf = file => {
	const png = fs.readFileSync(path.join(SPRITES, file));
	return [png.readUInt32BE(16), png.readUInt32BE(20)];
};
const picture = file => {
	const [w, h] = sizeOf(file);
	if (w === 96 && h === 96) return [file, 96, 96];
	const scale = Math.max(96 / w, 96 / h);
	return [file, Math.round(w * scale), Math.round(h * scale), 1];
};
for (const key of Object.keys(names)) {
	if (!fs.existsSync(path.join(SPRITES, `${key}.png`))) continue;
	art[key] = [picture(`${key}.png`), picture(`${key}-back.png`)];
	if (!fs.existsSync(path.join(SPRITES, `${key}-icon.png`))) throw new Error(`no icon for ${key}`);
}
for (const id of Object.keys(species)) if (!art[id]) throw new Error(`no sprites for ${id}`);

// What the builder's lists hold that this format refuses.
const validator = TeamValidator.get(partner.formatId());
const foreign = { pokemon: [], item: [], move: [], ability: [] };
for (const s of rp.species.all()) {
	const mine = dex.species.get(s.id);
	if (!mine.exists || mine.natDexTier === 'Illegal' || mine.natDexTier === 'Unreleased') foreign.pokemon.push(s.id);
}
for (const item of rp.items.all()) {
	const problems = validator.validateSet({ name: '', species: 'Pikachu', ability: 'Static', item: item.name, moves: ['protect'], nature: 'Hardy', level: 100, evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }, {});
	if ((problems || []).some(p => /does not exist|is banned/.test(p) && p.includes(item.name))) foreign.item.push(item.id);
}
for (const [key, table] of [['move', 'moves'], ['ability', 'abilities']]) for (const x of rp[table].all()) if (!dex[table].get(x.id).exists) foreign[key].push(x.id);

const table = rows => '{\n' + Object.entries(rows).map(([id, row]) => `\t\t${JSON.stringify(id)}: ${JSON.stringify(row)}`).join(',\n') + '\n\t}';
const out = `/**
 * The partner Pokemon, for the client. Generated by scripts/build-partner.js from data/velvet/partner.js:
 * do not edit by hand. Read by velvet-partner.js.
 */
window.VelvetPartner = {
	formats: ${JSON.stringify(formats)},
	games: ${table(games)},
	species: ${table(species)},
	learnsets: ${table(learnsets)},
	moves: ${table(moves)},
	abilities: ${table(abilities)},
	items: ${table(items)},
	art: ${table(art)},
	search: ${JSON.stringify(search)},
	aliases: ${JSON.stringify(aliases)},
	foreign: ${JSON.stringify(foreign)}
};
`;
fs.writeFileSync(path.join(ROOT, 'client', 'js', 'velvet-partner-data.js'), out);
console.log(`${Object.keys(species).length} species, ${Object.keys(moves).length} moves, ${Object.keys(abilities).length} abilities, ${Object.keys(items).length} items; foreign: ` +
	Object.entries(foreign).map(([k, v]) => `${v.length} ${k}`).join(', '));
