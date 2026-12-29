'use strict';
/**
 * Partner: the partner server's Pokemon, by the fan game they come from, in a dex of their own.
 *
 * Credit: data and sprites from the Dawn / Chromatic server, from what it has public, with its owner's OK. Each
 * fan game's own credit is in its file (partner-<game>.js).
 *
 * A game is a data file, partner-<game>.json (species and learnsets, plain data, written by
 * scripts/import-partner.js), and a code file, partner-<game>.js: its abilities, moves and items, which
 * were descriptions only over there, so the code is ours. partner-games.json is the list of who is in
 * which game.
 *
 * They are kept away from RP on purpose (the owner, 28 Dec 2026: "a partner tier away from rp"), and
 * from everything else by the same means: this is not part of data/velvet/index.js and so not of the RP
 * layer. It is a mod, gen9partner (scripts/setup-config.js writes it), that lays these over Showdown's
 * own ninth generation, and only the formats of the Fangames section play on it (config/custom-formats.js
 * takes them from `formats` below): one for each fan game, with that game's Pokemon and nothing else, and
 * [Gen 9] All Fangames. To players all of this is "Fangames"; "partner" is only its name in the code (it was the
 * section's too, for a day). No other format's dex has ever heard of them, so none can accept, generate
 * or roll one: there is no ban list to forget.
 *
 * Memory: the server has 512 MB. At boot only the formats are made. The mod's dex comes with the first
 * use of one of these formats and knows every name, but a game's data file is read when one of its Pokemon is
 * asked about, and a learnset is unpacked when it is wanted. `forget` lets go of all of it.
 */

const fs = require('fs');
const path = require('path');
const types = require('./partner-types.js');
const mix = require('./partner-mix.js');

/**
 * The fan games, in the order the formats and the teambuilder's headings come in. A Pokemon says which
 * is its own (`game`). A game is listed once it has a Pokemon; "misc" is for those of no game.
 * `size`: how many are in a team where the game has not even six.
 * `short` is the label beside a Pokemon's name in the teambuilder, which has room for about six letters.
 * `megasOnly`: a game with no Pokemon of its own, only Megas of official ones. In its format those play, with
 * their stone, another item or none.
 */
const GAMES = {
	rejuvenationreborn: { name: 'Rejuvenation / Reborn', short: 'Rejuv' },
	infinity: { name: 'Infinity', short: 'Infin' },
	digimon: { name: 'Digimon', short: 'Digi' },
	uranium: { name: 'Uranium', short: 'Uran' },
	insurgence: { name: 'Insurgence', short: 'Insur' },
	untamed: { name: 'Project Untamed', short: 'Untam' },
	vega: { name: 'Vega', short: 'Vega' },
	xenoverse: { name: 'Xenoverse', short: 'Xeno' },
	radicalred: { name: 'Radical Red', short: 'RadR' },
	blazingemerald: { name: 'Blazing Emerald', short: 'Blaz' },
	daybreak: { name: 'Daybreak', short: 'Dayb' },
	espionage: { name: 'Espionage', short: 'Espio', megasOnly: true },
	sanctified: { name: 'Sanctified', short: 'Sanct' },
	misc: { name: 'Misc', short: 'Misc', size: 4 },
};
const EVERYTHING = 'All Fangames';
const FIELDS = 'Fields';
/**
 * Whose battle music plays where, by a game's id or a format's: games of the music's own index
 * (Config.velvetMusic + index.json), tracks of the sound menu ('ps:' Showdown's, 'ours:' this server's), or
 * 'all' of the index. A game that isn't here plays the index's game of its own name; none there, or an
 * empty list: Showdown's music as everywhere. A format of `fan` goes by its own id, then its game's.
 */
const MUSIC = {
	rejuvenationreborn: ['rejuvenation', 'reborn'],
	digimon: ['digimonworld'],
	// Those without music of their own: official themes of the games they are made from, or that they play.
	radicalred: ['ps:hgss-kanto-trainer', 'ps:hgss-johto-trainer', 'ps:bw2-kanto-gym-leader'],
	blazingemerald: ['blazingemerald', 'ps:oras-trainer', 'ps:oras-rival', 'ours:events/trainer-rse'],
	espionage: ['ps:xy-trainer', 'ps:xy-rival', 'ps:sm-trainer', 'ps:sm-rival'],
	sanctified: ['ps:spl-elite4', 'ps:bw-subway-trainer', 'ours:events/elite-four-dppt', 'ours:events/champion-cynthia'],
	misc: ['all'],
	gen9allfangames: ['all'],
	gen9worldscollideou: ['all'],
	...Object.fromEntries(['gen9fields', 'gen9fieldsdoubles', 'gen9fieldsfreeforall', 'gen9randomcrest', 'gen9fieldsmixandmega'].map(id => [id, ['rejuvenation', 'reborn']])),
};
const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const json = name => JSON.parse(fs.readFileSync(path.join(__dirname, `partner-${name}.json`), 'utf8'));
/** What has been read so far: the list of who is where, and the games asked about. */
let read = {};
/**
 * The list: for each game its Pokemon (`species`), the battle-only ones (`formes`: Megas and the like,
 * never picked, only turned into), and what official Pokemon must say of them (`links`).
 */
const list = () => (read.games ||= json('games'));
const game = id => (read[id] ||= json(id));
const each = key => Object.keys(GAMES).flatMap(id => list()[id][key]);
/** A game's code. */
const code = id => require(`./partner-${id}.js`);
const all = key => Object.assign({}, ...Object.keys(GAMES).map(id => code(id)[key]));
/** What two games have in common is in one's code; the other names it: SHARED = { amplifier: 'insurgence' }. */
const shared = id => code(id).SHARED || {};
const itemsOf = id => [...Object.keys(code(id).STONES || {}), ...(code(id).items ? Object.keys(code(id).items({ upgrade: {} })) : [])];
/**
 * The games' versions of the engine's functions. One in a game's POKEMON, ACTIONS or BATTLE stands in for
 * the engine's, and only one game can have it; one in its `wrap` is given what is there so far, so that
 * several games can have their own. `ids`: of which games; `parent`: the functions the generation they
 * are laid over has itself (fangame.js: an older one may).
 */
const engine = (key, ids = Object.keys(GAMES), parent = {}) => {
	const out = {};
	for (const id of ids) {
		for (const [name, own] of Object.entries(code(id)[key] || {})) {
			if (out[name]) throw new Error(`partner: ${name} of ${key} is another game's already: put ${id}'s in its wrap`);
			out[name] = own;
		}
	}
	for (const id of ids) {
		for (const [name, around] of Object.entries((code(id).wrap || {})[key] || {})) {
			out[name] = around(out[name] || parent[name] || function (...args) { return Object.getPrototypeOf(this)[name].apply(this, args); });
		}
	}
	return out;
};

/** "9M": "tackle growl" and so on, as Showdown has it. Moves learned the same way share the array. */
function unpack(packed) {
	const learnset = {};
	for (const [from, moves] of Object.entries(packed)) {
		const sources = from.split(' ');
		for (const move of moves.split(' ')) learnset[move] = sources;
	}
	return { learnset };
}

/** What a Pokemon Mega Evolves into with a game's stone: none of the regional formes of an official one, nor the other Urshifu. */
const megaOf = (item, species) => (item.game && item.megaStone && !/^(Alola|Galar|Hisui|Paldea)/.test(species.forme) &&
	(item.megaStone[species.name] || (!species.game && !/^Rapid-Strike/.test(species.forme) && item.megaStone[species.baseSpecies]))) || null;

/** A Mega Stone's entry, from its row in a game's STONES. */
const stoneRow = (id, { num, name, of, into = `${of}-Mega`, icon }, Items, gen = 9) => ({
	name, num, gen, game: id,
	spritenum: Items[icon].spritenum,
	megaStone: { [of]: into },
	itemUser: [of],
	onTakeItem(item, source) {
		return !item.megaStone[source.baseSpecies.name] && !Object.values(item.megaStone).includes(source.baseSpecies.name);
	},
	desc: `If held by a ${of}, this item allows it to Mega Evolve in battle.`,
	shortDesc: `If held by a ${of}, this item allows it to Mega Evolve in battle.`,
});

/** One handler of an official entry, wrapped, in this mod's table. */
const change = (table, id, key, wrap) => {
	if (!table[id] || typeof table[id][key] !== 'function') throw new Error(`partner: ${id} has no ${key} to change`);
	table[id] = { ...table[id], [key]: wrap(table[id][key]) };
};

/**
 * Lay the games over the mod's own tables (called by gen9partner's scripts.js, with `this` its dex). Its
 * tables hold the parent's entries by reference, so an entry is replaced, never edited.
 */
exports.apply = (dex) => {
	const { Pokedex, FormatsData, Learnsets, Abilities, Moves, Items, TypeChart } = dex.dataCache;
	// "Custom" keeps them out of what picks a type at random (Conversion 2).
	types.lay(TypeChart, { isNonstandard: 'Custom' });
	const fresh = (table, id, what) => {
		if (Object.prototype.hasOwnProperty.call(table, id)) throw new Error(`partner: there is already ${what} ${id}`);
	};
	/** An entry that is worked out when somebody looks at it. */
	const when = (table, id, what, get) => {
		fresh(table, id, what);
		Object.defineProperty(table, id, { get, enumerable: true, configurable: true });
	};
	const adopt = (table, entries, what, row = entry => entry) => {
		for (const [id, entry] of Object.entries(entries)) {
			fresh(table, id, what);
			table[id] = row(entry, id);
		}
	};
	for (const id of Object.keys(GAMES)) {
		const { species, formes, learners = species, links } = list()[id];
		// Unranked: where a tier would stand, the game.
		const { name } = GAMES[id];
		const tier = { tier: name, doublesTier: name, natDexTier: name };
		for (const mon of [...species, ...formes]) {
			when(Pokedex, mon, 'the Pokemon', () => game(id).species[mon]);
			FormatsData[mon] = tier;
		}
		for (const mon of learners) when(Learnsets, mon, 'the learnset', () => unpack(game(id).learnsets[mon]));
		// The official Pokemon they are formes of list them, and the ones that evolve into one say so.
		for (const [mon, { evos = [], otherFormes = [] }] of Object.entries(links)) {
			const row = Pokedex[mon] = { ...Pokedex[mon] };
			if (evos.length) row.evos = [...(row.evos || []), ...evos];
			if (!otherFormes.length) continue;
			row.formeOrder = [...(row.formeOrder || [row.name]), ...otherFormes];
			row.otherFormes = [...(row.otherFormes || []), ...otherFormes];
		}
	}
	for (const id of Object.keys(GAMES)) {
		const { ABILITIES, MOVES, STONES, items } = code(id);
		adopt(Abilities, ABILITIES || {}, 'the ability', a => ({ ...a, gen: 9 }));
		adopt(Moves, MOVES || {}, 'the move', m => ({ priority: 0, target: 'normal', secondary: null, ...m, gen: 9 }));
		adopt(Items, STONES || {}, 'the item', stone => stoneRow(id, stone, Items));
		if (items) adopt(Items, items(Items), 'the item');
	}
	for (const id of Object.keys(GAMES)) for (const [what, from] of Object.entries(shared(id))) {
		if (![...Object.keys(code(from).ABILITIES || {}), ...Object.keys(code(from).MOVES || {}), ...itemsOf(from)].includes(what)) throw new Error(`partner: ${from} has no ${what} for ${id} to share`);
	}
	for (const id of Object.keys(GAMES)) if (code(id).patch) code(id).patch(dex.dataCache, change);
	require('./partner-hazards.js').patch(dex.dataCache, change);
	// A name of theirs is not short for an official one here ("Wildfire" for G-Max Wildfire). The other way
	// round it is: a packed team is read with the official dex, which makes a Wildfire a G-Max Wildfire.
	const own = new Set([...Object.keys(all('MOVES')), ...Object.keys(all('ABILITIES')), ...exports.ITEM_IDS, ...exports.SPECIES, ...exports.FORMES]);
	const { getAlias } = dex;
	const taken = {};
	for (const id of own) if (getAlias.call(dex, id)) taken[getAlias.call(dex, id)] = id;
	dex.getAlias = id => (own.has(id) ? undefined : taken[id] || getAlias.call(dex, id));
};

/** Whether the section's dex is in memory. */
exports.loaded = () => !!require('../../sim/dex').Dex.dexes[exports.MOD.id].dataCache;
/** A format's id, without custom rules; one that is still called "[Gen 9] Partner: Vega" (an old replay or team) by its name of today. */
const idOf = format => {
	const id = toID(String(format || '').split('@@@')[0]);
	return Object.prototype.hasOwnProperty.call(exports.OLD_IDS, id) ? exports.OLD_IDS[id] : id;
};
/** Whether a format is one of these, by name or id. */
exports.isFormat = format => IDS.has(idOf(format));
/** A format's name of today: another one than was asked about only for an old one of these. */
exports.nameNow = format => {
	const id = toID(format);
	const now = Object.prototype.hasOwnProperty.call(exports.OLD_IDS, id) && exports.OLD_IDS[id];
	return now ? NAMES.find(name => toID(name) === now) : format;
};

/** Let go of the dex and of all that was read. The next one to ask gets a new one; a battle still on keeps its own. */
exports.forget = used => {
	const { Dex } = require('../../sim/dex');
	if (exports.loaded()) Dex.dexes[exports.MOD.id] = new Dex.ModdedDex(exports.MOD.id);
	read = {};
	require('./partner-older.js').release(used);
};

/**
 * The mod's `actions`: one of theirs Mega Evolves with its own stone and no other. The engine lets a
 * forme use its base species' stone, and a Gyarados-Aevian holding a Gyaradosite came out as the
 * Water/Dark Mega Gyarados.
 */
const ACTIONS = {
	canMegaEvo(pokemon) {
		const item = pokemon.getItem();
		if (item.game && item.megaStone) return megaOf(item, pokemon.baseSpecies);
		if (!pokemon.baseSpecies.game) return Object.getPrototypeOf(this).canMegaEvo.call(this, pokemon);
		return (item.megaStone && item.megaStone[pokemon.baseSpecies.name]) || null;
	},
};

/**
 * What a Pokemon's stats come to now, for the tooltip: the client works that out from a list of names, in
 * which no field, Crest or ability of a fan game is. Asked as the engine asks when it needs one, for a move
 * of no type. Nothing in the battle is changed by asking, its random numbers included.
 *
 * `parts.POKEMON` is in every mod of the Fangames section: this one, each fan game's own (fangame.js) and each
 * ruleset's (ruleset.js). A new one there has it by itself.
 */
const MODIFY = { atk: 'ModifyAtk', def: 'ModifyDef', spa: 'ModifySpA', spd: 'ModifySpD', spe: 'ModifySpe' };
function statsNow(pokemon) {
	const { battle } = pokemon;
	const { prng, log, event, effect, effectState, eventDepth } = battle;
	const lines = log.length;
	const out = {};
	battle.prng = prng.clone();
	for (const [stat, ask] of Object.entries(MODIFY)) {
		const move = { id: '', name: '', type: '???', category: stat.startsWith('sp') ? 'Special' : 'Physical', basePower: 0, flags: {}, target: 'normal', effectType: 'Move' };
		try {
			out[stat] = stat === 'spe' ? pokemon.getStat(stat) : battle.runEvent(ask, pokemon, null, move, pokemon.getStat(stat, false, true));
		} catch (e) {
			// One that needs to know the target: the client's own number stays.
			Object.assign(battle, { event, effect, effectState, eventDepth });
		}
	}
	battle.prng = prng;
	log.length = lines;
	return out;
}
const POKEMON = {
	getSwitchRequestData(forAlly) {
		const entry = Object.getPrototypeOf(this).getSwitchRequestData.call(this, forAlly);
		if (this.isActive && this.hp) entry.statsNow = statsNow(this);
		return entry;
	},
};

const late = (name, get) => Object.defineProperty(exports, name, { get, enumerable: true });
/** The mod's own versions of the functions of a Pokemon, of `actions` and of the battle. */
late('POKEMON', () => ({ ...engine('POKEMON'), ...POKEMON }));
late('ACTIONS', () => ({ ...engine('ACTIONS'), ...ACTIONS }));
late('BATTLE', () => engine('BATTLE'));

/**
 * One whose form comes with what it holds is in that form, as Arceus is with a Plate: Shyleon with a
 * Terrestrial Ring, Bidoof-Xenoversal with an Insect Plate, Volcarona-Delta with its armor.
 * (Showdown's `forcedForme` looks at the base species.)
 */
function formeByItem(set) {
	const species = this.dex.species.get(set.species);
	const { name } = this.dex.items.get(set.item);
	if (!species.game || !name) return;
	const forme = (this.dex.species.get(species.baseSpecies).otherFormes || []).map(other => this.dex.species.get(other))
		.find(other => !other.battleOnly && other.name.startsWith(`${species.name}-`) && (other.requiredItems || []).includes(name));
	if (!forme) return;
	set.species = forme.name;
	if (!Object.values(forme.abilities).includes(this.dex.abilities.get(set.ability).name)) set.ability = forme.abilities[0];
}

exports.MOD = { id: 'gen9partner', gen: 9, inherit: 'gen9' };
exports.GAMES = GAMES;
exports.MUSIC = MUSIC;
exports.TYPES = types.TYPES;
const nameOf = game => `[Gen 9] ${game ? GAMES[game].name : EVERYTHING}`;
exports.formatId = game => toID(nameOf(game));
/** The formats fought on the Fields (partner-fields.js, which nothing else reads), and the first of them. (fangame.js adds one.) */
const ON_FIELDS = [FIELDS, `${FIELDS} Doubles`, `${FIELDS} Free-For-All`, 'Random Crest', `${FIELDS} Mix and Mega`].map(name => `[Gen 9] ${name}`);
exports.FIELDS_FORMATS = ON_FIELDS.map(toID);
exports.FIELDS_FORMAT = exports.FIELDS_FORMATS[0];
const NAMES = [...Object.keys(GAMES).map(nameOf), nameOf(), ...ON_FIELDS];
const IDS = new Set(NAMES.map(toID));
/** What they were called on 28 Dec 2026, when the section was "Partner": saved replays and teams still say it. */
exports.OLD_IDS = {
	...Object.fromEntries(Object.keys(GAMES).map(game => [toID(`gen9partner${GAMES[game].name}`), exports.formatId(game)])),
	gen9partnereverything: exports.formatId(), gen9partnerfields: exports.FIELDS_FORMAT,
};
/**
 * The section's formats, for config/custom-formats.js. National Dex's own rules without its ban list.
 * A game's own format takes that game's Pokemon alone, not even the official ones (the owner, 28 Dec
 * 2026); All Fangames takes every one of them and all that National Dex has. Challenges and tournaments
 * only: `ladder: false` keeps everyTierLadderable (showdown-config.js) from opening them to the ladder.
 * `above`: formats that go directly above a game's own, by its id: { infinity: [{ name: '[Gen 6] Infinity OU', ... }] }.
 */
exports.formats = (above = {}) => {
	/**
	 * The Evasion Abilities Clause, but for a Pokemon that has no other ability: Uranium's Pufluff would be
	 * legal nowhere. (The clause's own ban is lifted by `unbanlist`.)
	 */
	const EVASIVE = ['Sand Veil', 'Snow Cloak'];
	const evasive = (dex, set) => {
		const species = dex.species.get(set.species);
		const ability = dex.abilities.get(set.ability).name;
		if (!EVASIVE.includes(ability) || Object.values(species.abilities).every(name => EVASIVE.includes(name))) return [];
		return [`${set.name || species.name}'s ability ${ability} is banned by Evasion Abilities Clause.`];
	};
	const common = {
		mod: exports.MOD.id,
		// National Dex refuses Light of Ruin by name; here Angemon and MagnaAngemon learn it.
		ruleset: ['Standard NatDex', 'Terastal Clause', '+Light of Ruin'],
		unbanlist: EVASIVE,
		ladder: false,
		searchShow: false,
		challengeShow: true,
		tournamentShow: true,
		rated: false,
		onChangeSet: formeByItem,
	};
	const fields = {
		...common,
		onValidateSet(set) {
			return evasive(this.dex, set);
		},
		onBegin() { require('./partner-fields.js').begin(this); },
		onBattleStart() { require('./partner-fields.js').start(this); },
	};
	const [singles, doubles, freeForAll, randomCrest, mixAndMega] = ON_FIELDS;
	return [
		...Object.keys(GAMES).flatMap(game => [...(above[game] || []), {
			...common,
			name: nameOf(game),
			desc: GAMES[game].megasOnly ? `The official Pok&eacute;mon that have a Mega in ${GAMES[game].name}, with its stone or without. Unranked.` : `Only the custom Pok&eacute;mon of ${game === 'misc' ? 'no fan game in particular' : GAMES[game].name}. Unranked.`,
			ruleset: [...common.ruleset, ...(GAMES[game].size ? [`Max Team Size = ${GAMES[game].size}`] : [])],
			partnerGame: game, // read by the bot's team builder too
			onValidateSet(set) {
				const problems = evasive(this.dex, set);
				const species = this.dex.species.get(set.species);
				const item = this.dex.items.get(set.item);
				// An official Pokemon plays here as what it Mega Evolves or reverts into with an item of this game's.
				const into = exports.has(game, item) && (item.isPrimalOrb ? item.itemUser.includes(species.baseSpecies) : megaOf(item, species));
				if (GAMES[game].megasOnly && species.exists) {
					// One of these with any item; of the Mega Stones, its own of this game.
					const own = species.game === game ? this.dex.species.get(species.battleOnly) : species;
					if (!exports.playsIn(game, own, this.dex)) problems.push(`${species.name} is not from ${GAMES[game].name}: only the official Pokémon that have a Mega there are legal here, with their stone, another item or none. ${EVERYTHING} takes them all.`);
					else if (item.megaStone && (!item.game || exports.has(game, item)) && !megaOf(item, own)) problems.push(`${own.name} can't hold ${item.name} here: the only Mega Stone it can have is its own from ${GAMES[game].name}.`);
				} else if (species.exists && species.game !== game && !into) problems.push(`${species.name} is not from ${GAMES[game].name}: only that game's Pokémon are legal here. ${EVERYTHING} takes them all.`);
				if (item.game && !exports.has(game, item)) problems.push(`${item.name} is not from ${GAMES[game].name}. ${EVERYTHING} takes them all.`);
				// Sketch learns any move there is: here none that is another fan game's, unless one that is learned as well.
				for (const name of species.game === game ? set.moves || [] : []) {
					const move = this.dex.moves.get(name);
					if (!ownerOf(move.id) || ownerOf(move.id) === game || this.dex.species.getFullLearnset(species.id).some(({ learnset }) => learnset && learnset[move.id])) continue;
					problems.push(`${species.name}'s move ${move.name} is not from ${GAMES[game].name}. ${EVERYTHING} takes them all.`);
				}
				return problems;
			},
		}]),
		...(above.worldscollide || []),
		{
			...common,
			name: nameOf(),
			desc: 'National Dex plus every custom Pok&eacute;mon of every fan game. Unranked.',
			onValidateSet(set) {
				return evasive(this.dex, set);
			},
		},
		{
			...fields, name: singles,
			desc: `${EVERYTHING}, fought on one of the Fields, which changes what Pok&eacute;mon, abilities and moves do there. Both players may pick the field during team preview. Unranked.`,
		},
		{
			...fields, name: doubles, gameType: 'doubles',
			desc: `[Gen 9] ${FIELDS} with two Pok&eacute;mon on each side. Unranked.`,
			ruleset: [...common.ruleset, 'Gravity Sleep Clause'],
		},
		{
			...fields, name: freeForAll, gameType: 'freeforall', tournamentShow: false,
			desc: `[Gen 9] ${FIELDS} for four players, everybody against everybody. Challenge one, then <code>/addplayer</code> the other two. Unranked.`,
		},
		{
			name: randomCrest, mod: common.mod, team: 'random',
			desc: 'Randomized teams of Pok&eacute;mon that have a Crest, each with its own, on a random field. Unranked.',
			ruleset: ['Obtainable', 'Species Clause', 'HP Percentage Mod', 'Cancel Mod', 'Sleep Clause Mod', 'Freeze Clause Mod', 'Endless Battle Clause', 'Illusion Level Mod', 'Terastal Clause'],
			ladder: false, searchShow: false, challengeShow: true, tournamentShow: true, rated: false,
			onBegin() { require('./partner-fields.js').begin(this, { pick: false }); },
			onBattleStart: fields.onBattleStart,
		},
		{
			...fields, name: mixAndMega,
			desc: `[Gen 9] ${FIELDS} where any Pok&eacute;mon can hold any Mega Stone, the fan games' too, or any item that brings a forme, and takes what the forme changes. Unranked.`,
			ruleset: [...common.ruleset, 'Overflow Stat Mod', 'Sleep Moves Clause'],
			banlist: mix.BANS,
			restricted: mix.RESTRICTED,
			...mix.HANDLERS,
			onBegin() {
				require('./partner-fields.js').begin(this);
				mix.begin(this);
			},
			onBattleStart() {
				mix.start(this);
				require('./partner-fields.js').start(this);
			},
		},
	];
};
/** Ids: those that can be picked, and the battle-only ones. */
late('SPECIES', () => each('species'));
late('FORMES', () => each('formes'));
/** Those the teambuilder lists: with the Megas, picked as in National Dex, which puts the stone on. */
late('MEGAS', () => each('megas'));
/** What official Pokemon say of them: [id, { otherFormes, evos }]. */
late('LINKS', () => Object.keys(GAMES).flatMap(id => Object.entries(list()[id].links)));
exports.speciesOf = id => list()[id].species;
/** The stones of a game of Megas alone, by the official Pokemon they are for: { charizard: 'Charizardite Z' }. */
exports.stonesOf = id => (id && GAMES[id].megasOnly ? Object.fromEntries(Object.values(code(id).STONES).map(({ of, name }) => [toID(of), name])) : null);
/** Whether an official Pokemon plays in the format of such a game: it Mega Evolves with one of its stones. */
exports.playsIn = (id, species, dex) => !species.game && Object.keys(code(id).STONES).some(stone => megaOf(dex.items.get(stone), species));
/**
 * What the bot's team builder chooses from (src/teambuilder.js): a game's Pokemon, or for Everything the
 * official ones and up to 200 of theirs, other ones the next time (`turn`). All of them at once would
 * cost its process some 20 MB, and the box has 512 (measured 28 Dec 2026).
 */
exports.draw = (id, turn = 0) => {
	if (id) return Object.keys(exports.stonesOf(id) || {}).concat(exports.speciesOf(id));
	const theirs = each('species');
	const step = Math.ceil(theirs.length / 200);
	const official = require('../../sim/dex').Dex.mod(exports.MOD.inherit).species.all().map(s => s.id);
	return [...official, ...theirs.filter((_, i) => i % step === turn % step)];
};
late('MOVE_IDS', () => Object.keys(all('MOVES')));
late('ABILITY_IDS', () => Object.keys(all('ABILITIES')));
late('ITEM_IDS', () => Object.keys(GAMES).flatMap(itemsOf));
/** The game that has the code of a move, if one has. */
const ownerOf = move => Object.keys(GAMES).find(id => (code(id).MOVES || {})[move]);
/** Whether an item is one of a game's: its own, or one it shares. */
exports.has = (game, item) => !!item.game && (item.game === game || shared(game)[item.id] === item.game);
/** What the fan games' own formats (fangame.js) are made of as well. */
exports.itemsOf = itemsOf;
exports.parts = { code, game, list, unpack, change, engine, stoneRow, formeByItem, ACTIONS, POKEMON, rest: () => { read = {}; } };
