'use strict';
/**
 * The partner server's Pokemon, from its own data to ours.
 *
 * A new game: its row in GAMES (data/velvet/partner.js), art/partner/<game>.json, its code
 * (data/velvet/partner-<game>.js; what another game has already is only named there, in SHARED), a type it brings (partner-types.js), its name in HERE of
 * scripts/partner-pictures.py and an animation for each move (LIKE in scripts/build-partner.js). Then run
 * this, setup, partner-pictures.py, and this line again:
 *
 *   node scripts/import-partner.js && npm run setup && node scripts/build-partner.js
 *
 * Reads art/partner/<game>.json, one for each of GAMES in data/velvet/partner.js: the Pokemon of the
 * partner server (Dawn / Chromatic) this one did not have, copied out of what that server has public, with
 * its owner's OK, as plain data. Writes data/velvet/partner-<game>.json, and partner-games.json, the list of
 * who is where. Moves, abilities and items are code and are written by hand in partner-<game>.js; only
 * the species and the learnsets come from here.
 *
 * What changes on the way in:
 *   - Numbers. A forme of an official Pokemon has that one's number, as Showdown's own regional formes
 *     do (so Species Clause counts Gyarados and Gyarados-Aevian as one Pokemon). A fan game's own Pokemon
 *     keeps the partner server's, which is negative, and its formes have the same; where two had one
 *     number (Actan and Urayne), one gets a free one (NUMS).
 *   - A Mega's base species is the Pokemon (Golisopod), its forme "Aevian-Mega" and what it changes
 *     from `battleOnly`, the way Showdown writes Tatsugiri-Curly-Mega. The same for Unfezant-Aevian-F,
 *     written like Basculegion-F.
 *   - Evolutions that named a Pokemon wrongly ("Paras-Aevian-Zombie", Lampent-Aevian into Chandelure).
 *   - Learnsets of a fan game's own Pokemon say "6M", "6E" and so on for how a move is learned: here it is
 *     the ninth generation's, or the validator would look for their fathers and events in the sixth's. So do
 *     those of its formes of official Pokemon where none of it is the ninth's (the Egho forms).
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
// What an entry says instead, where it names a Pokemon wrongly or one that is not here ({ id: { prevo: null } }).
const FIX = {
	/*
	 * Digimon. Six evolve from either of two there (the first stands), Kunemon, Tentomon, Crabmon and
	 * Pagumon are not there at all, and some lines are written at one end only.
	 */
	botamon: { evos: ['Koromon', 'Motimon', 'Tsunomon'] }, koromon: { prevo: 'Botamon' }, motimon: { evos: ['Palmon'] },
	agumon: { evos: ['Greymon', 'Tyrannomon', 'Numemon', 'Monochromon', 'Ogremon'] },
	palmon: { evos: ['Togemon', 'Shellmon', 'Numemon', 'Vegiemon', 'RedVegiemon'] },
	monochromon: { prevo: 'Agumon' }, ogremon: { prevo: 'Agumon' }, frigimon: { prevo: 'Gomamon' },
	drimogemon: { prevo: 'Elecmon' }, mojyamon: { prevo: 'Elecmon' }, unimon: { prevo: 'Elecmon' }, leomon: { prevo: 'Elecmon' },
	piximon: { prevo: 'Unimon' }, whamon: { prevo: 'Coelamon' }, magnaangemon: { prevo: 'Angemon' }, saberleomon: { prevo: 'Leomon' },
	togemon: { evos: ['Lillymon'] }, lillymon: { prevo: 'Togemon' }, numemon: { evos: ['Monzaemon'] }, monzaemon: { prevo: 'Numemon' },
	seadramon: { evos: ['MegaSeadramon'] }, skullgreymon: { evos: ['Machinedramon'] },
	megakabuterimon: { evoType: 'levelFriendship', evoLevel: undefined },
	corsoreefnuclear: { prevo: null }, // from Corsola-Nuclear, which is not here
	// Project Untamed's lines, as the game has them.
	techuppi: { prevo: null, evos: ['Lupacabra'] }, lupacabra: { prevo: 'Techuppi' }, zhusk: { evos: ['Mayzmen', 'Blazea'] },
	khatchet: { evos: ['Makwahurt'] }, cafecaracha: { evos: ['Flitjitter'] }, roserademazah: { prevo: 'Roselia-Mazah' },
	vanilluxemazah: { prevo: 'Vanillish-Mazah' }, dittomazah: { changesFrom: 'Ditto' },
	// It names what most of them evolve into, and not what those come from.
	...Object.fromEntries(Object.entries({
		gastronaut: 'Expursum', quetzillian: 'Quexcell', bathygigas: 'Cettoeko', laguna: 'Pacuna', roadraptor: 'Aveor', noctavispa: 'Chicatta',
		flitjitter: 'Cafe\u0301caracha', mayzmen: 'Zhusk', blazea: 'Zhusk', yoronaqua: 'Yaquena', papellaude: 'Burmy-Mazah', makwahurt: 'K\u2019Hatchet',
		hummipummel: 'Humbeat', dupedillo: 'Bowllo', cawmadame: 'Corvoyant', rustache: 'Mingot', gyaradosmazah: 'Magikarp-Mazah', lumiliko: 'Lumipop',
		specterzal: 'Wrrazal', tartusk: 'Elegoop', geocoprion: 'Charcopal', mudsmache: 'Mudbray-Mazah', crustang: 'Crabrawler-Mazah', beakraft: 'Beakpeep',
		nanahi: 'Banagnaw', potassopod: 'Banagnaw', peroxotal: 'Amphibark',
	}).map(([id, prevo]) => [id, { prevo }])),
	// Vega. It evolves from either of two there; the first stands.
	planite: { prevo: 'Lunatone' },
	bidoofxenoversal: { baseSpecies: 'Bidoof' },
	yellogre: { color: 'Yellow' }, // "Yellogre"
	sandridgerarmira: { baseSpecies: 'Sandridger' }, // Daybreak's, on its own there
	// Sanctified: some lines are written at one end only.
	squimshi: { evos: ['Gummelid', 'Gummelid-Sanctified'] }, ibroxiz: { evos: ['Wicketox'] },
};
// The number of a Pokemon whose own is another's.
const NUMS = {
	yellogre: -7776, greendon: -7777, metaknightbrawl: -7778, // 7776 to 7778 there
	actan: -6361,
	devileon: -8911, // Dynameon's
	// Pokemon Infinity's second lot, numbered from where the first one was still going.
	skulkraken: -7539, viledoom: -7540, mortossum: -7541, shroomage: -7542, girafaraf: -7543, giragira: -7544, orcabyss: -7545, joltalope: -7546, mewthree: -7547,
	// Sanctified's, that had Syruplat's, Voltigant's and Clenss's.
	platipyre: -10991, tapuiiwi: -10992, maelorka: -10993, scourchin: -10994,
	// Project Untamed's that have another one's, there or in another game (Burbrawl, Elttar, Metunn, Bidoof-Xenoversal).
	humbeat: -18032, vladikrab: -18033, phytide: -18034, venorayge: -18035,
	// Vega's: Kinegasus has the same number.
	yunesis: -7195,
};
// Moves spelled wrongly in a learnset, or by an old name.
const MOVES = {
	transfrom: 'transform', vicegrip: 'visegrip', supernova: 'impactevent',
	posionleaf: 'poisonleaf', sharpsoot: 'sharpshoot', metalpincher: 'metalpincer', // Vega's
	relfect: 'reflect', aerialce: 'aerialace', // Daybreak's
};
const KEEP = ['types', 'gender', 'baseStats', 'abilities', 'heightm', 'weightkg', 'color', 'eggGroups', 'canHatch',
	'evoType', 'evoCondition', 'evoItem', 'evoMove', 'evoLevel', 'requiredItem', 'requiredItems', 'requiredAbility'];
// What a Mega Evolves from where its name does not say.
const MEGA_OF = { urshifursmegar: 'Urshifu-Rapid-Strike' };

const games = {};
const sources = Object.fromEntries(Object.keys(GAMES).map(game => [game, JSON.parse(fs.readFileSync(path.join(ROOT, 'art', 'partner', `${game}.json`), 'utf8'))]));
const everyone = Object.assign({}, ...Object.keys(GAMES).map(game => (games[game] = read(sources[game], game)).species));
for (const [game, { species }] of Object.entries(games)) {
	for (const id of Object.keys(species)) if (everyone[id].game !== game) throw new Error(`${id} is in ${game} and in ${everyone[id].game}`);
}

function read(source, game) {
	const species = {};
	for (const [id, from] of Object.entries(source.pokedex)) {
		if (toID(from.name) !== id) throw new Error(`${id} is called ${from.name}`);
		Object.assign(from, FIX[id]);
		// The official Pokemon it is a forme of: the longest official name its own starts with ("Kommo-o-Aevian").
		const parts = from.name.split(/-Mega\b/)[0].split('-');
		let base = null;
		// (A negative number and no base named: one of its own, whatever its name starts with. "MissingNo.-I".)
		const alone = from.num < 0 && !from.baseSpecies;
		for (let n = parts.length - (parts.join('-') === from.name ? 1 : 0); n > 0 && !base && !alone; n--) {
			const official = Dex.species.get(parts.slice(0, n).join('-'));
			if (official.exists && !official.isCosmeticForme && official.name === parts.slice(0, n).join('-')) base = Dex.species.get(official.baseSpecies); // (Urshifu-Rapid-Strike's is Urshifu's)
		}
		// "Shadow-Mewtwo" says itself what it is a forme of.
		const said = !base && Dex.species.get(from.baseSpecies || '');
		if (said && said.exists) base = said;
		// Or one of the fan game's own, which the source names; or it is one ("S51-A" is no forme of S51).
		for (let of = from; !base && of.baseSpecies && of.baseSpecies !== of.name; of = source.pokedex[toID(of.baseSpecies)]) {
			const own = source.pokedex[toID(of.baseSpecies)];
			if (!own || !from.name.startsWith(`${own.name}-`)) throw new Error(`${from.name}: a forme of ${of.baseSpecies}?`);
			if (!own.baseSpecies || own.baseSpecies === own.name) base = own;
		}
		const ours = !base || !Dex.species.get(base.name).exists;
		const num = ours ? NUMS[toID(base ? base.name : from.name)] || (base || from).num : base.num;
		const entry = { num, name: from.name };
		if (base) Object.assign(entry, { baseSpecies: base.name, forme: from.name.startsWith(`${base.name}-`) ? from.name.slice(base.name.length + 1) : from.forme });
		if (ours && from.genderRatio) entry.genderRatio = from.genderRatio;
		for (const key of KEEP) if (from[key] !== undefined) entry[key] = from[key];
		if (entry.requiredItems) entry.requiredItem = entry.requiredItems[0];
		entry.gen = 9;
		// Names as Showdown has them ("Well-baked Body"), and without a space at the end.
		entry.abilities = Object.fromEntries(Object.entries(from.abilities).map(([slot, name]) => [slot, Dex.abilities.get(name).exists ? Dex.abilities.get(name).name : name.trim()]));
		entry.game = game;
		if (/\bMega\b/.test(entry.forme || '')) entry.battleOnly = MEGA_OF[id] || from.name.slice(0, from.name.indexOf('-Mega'));
		if (from.battleOnly) entry.battleOnly = from.battleOnly;
		if (!entry.battleOnly) {
			if (from.prevo) entry.prevo = from.prevo;
			const evos = EVOS[id] || from.evos;
			if (evos && evos.length) entry.evos = evos;
			if (entry.evoItem && !entry.evoType) entry.evoType = 'useItem';
		} else {
			for (const key of ['evoType', 'evoCondition', 'evoItem', 'evoMove', 'evoLevel']) delete entry[key];
		}
		species[id] = entry;
	}

	// Furfrou's trims in Project Untamed list the one move they have on top of Furfrou's.
	for (const [id, learnset] of Object.entries(source.learnsets)) {
		if (/^furfrou.+untamed$/.test(id)) source.learnsets[id] = { ...Dex.species.getLearnsetData('furfrou').learnset, ...learnset };
	}
	const learnsets = Object.fromEntries(Object.entries(source.learnsets).map(([id, learnset]) => [id, species[id].num > 0 && recent(learnset) ? learnset : ninth(learnset)]));
	if (species.unfezantaevianf) learnsets.unfezantaevianf = learnsets.unfezantaevian;
	for (const [id, s] of Object.entries(species)) if (!s.battleOnly && !learnsets[id]) {
		// One that is a Pokemon in another form learns what that one does.
		s.changesFrom = source.pokedex[id].changesFrom || (learnsets[toID(s.baseSpecies)] && s.baseSpecies);
		if (!s.changesFrom) throw new Error(`${s.name} has no learnset`);
	}
	return { species, learnsets };
}
/** Whether a forme's learnset is of this generation, as Showdown's are; Infinity's are "8M" throughout. */
function recent(learnset) {
	return Object.values(learnset).flat().some(how => how[0] === '9');
}
/** "6L12" as "9L12"; an event's move as a machine's, for the event itself is not in the data, and one past level 100 (MissingNo.-I). */
function ninth(learnset) {
	return Object.fromEntries(Object.entries(learnset).map(([move, from]) => [MOVES[move] || move, [...new Set(from.map(how => (how[1] === 'S' || +how.slice(2) > 100 ? '9M' : '9' + how.slice(1))))]]));
}

// Everything an evolution names has to exist: here, or among the official Pokemon.
const known = name => everyone[toID(name)] || Dex.species.get(name).exists;
for (const s of Object.values(everyone)) {
	for (const name of [s.prevo, s.battleOnly, ...(s.evos || [])]) if (name && !known(name)) throw new Error(`${s.name} names ${name}, which does not exist`);
}
// Species Clause goes by the number.
const numbers = {};
for (const s of Object.values(everyone)) {
	const base = s.baseSpecies || s.name;
	if ((numbers[s.num] ||= base) !== base) throw new Error(`${base} and ${numbers[s.num]} are both number ${s.num}`);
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
