'use strict';
/**
 * Fangames, the fan games' own formats: each game as it is played, in its own generation, with its
 * custom Pokemon and the official ones that exist there, its tiers, and what it changes in official
 * Pokemon, moves, abilities and items ("[Gen 6] Infinity OU"). The formats under them in the same section
 * (partner.js) put the custom Pokemon alone into the ninth generation; those are another thing and stay.
 *
 * A game here is a mod of its own (gen6infinity; scripts/setup-config.js writes it) over its generation's, so
 * the type chart, critical hits, weather, paralysis and all the rest are that generation's. Over it come:
 *   - the custom Pokemon, moves, abilities and items of the Partner section's games in `from`: the same
 *     data and code (partner-<game>.json and .js), nothing twice;
 *   - fangame-<game>.json, written by scripts/import-fangame.js: who is in the game, the tiers, and what is
 *     different from the plain generation, as differences only;
 *   - fangame-<game>.js where a change is more than a number (`patch`).
 * Digimon Showdown has its Pokemon there too (`own`), and draws its teams at random.
 * Whoever isn't in the game does not exist in its format.
 *
 * Rules: as on the Dawn / Chromatic server, where these are the games' main formats: "Standard Fan Game" and
 * a ban on the game's own OUBL, Uber and AG. What that rule holds is not said; here it is the generation's
 * "Standard", with the custom content allowed. OUBL is Uber to the server; the builder shows the difference.
 *
 * Memory: a game's mod is made at the first use of its format and let go like the rest of the section
 * (`forget`), and so are the generations it is laid over, if they were not there before.
 */

const fs = require('fs');
const path = require('path');
const partner = require('./partner.js');
const types = require('./partner-types.js');

const TYPES = ['Bug', 'Dark', 'Dragon', 'Electric', 'Fairy', 'Fighting', 'Fire', 'Flying', 'Ghost', 'Grass', 'Ground', 'Ice', 'Normal', 'Poison', 'Psychic', 'Rock', 'Steel', 'Water'];
const GEMS = TYPES.map(type => `${type} Gem`);
const CRYSTALS = ['Buginium', 'Darkinium', 'Dragonium', 'Electrium', 'Fairium', 'Fightinium', 'Firium', 'Flyinium', 'Ghostium', 'Grassium', 'Groundium', 'Icium', 'Normalium', 'Poisonium', 'Psychium', 'Rockium', 'Steelium', 'Waterium', 'Cleanium', 'Elastium'].map(name => `${name} Z`);

/**
 * `name` and `gen` make the format and the mod. `from`: the Partner section's games whose code it plays with.
 * `all`: a movepool there is every move of the generation the Pokemon ever learned, not only in it.
 * `crit`: what a critical hit does, if not the generation's. `types`: theirs that exist in it. `rules`, `bans` and `unbans`: where they are not Dawn's usual ones.
 */
const GAMES = {
	infinity: { name: 'Infinity', gen: 6, from: ['infinity', 'digimon'], types: ['Cosmic', 'Neutral'] },
	// Its trainers go up to level 120, and so do its battles between players.
	insurgence: { name: 'Insurgence', gen: 6, from: ['insurgence'], types: ['Crystal'], level: 120, rules: ['Standard', 'Max Level = 120', 'Default Level = 120', 'Overflow Stat Mod'] },
	// Let's Go Digimon: random teams of its own Digimon, all of them (`own` in its file); the section has some of the same with other stats.
	digimon: { name: 'Digimon Showdown', format: '[Digimon] Digimon Showdown Singles', gen: 9, from: ['digimon'], rules: ['Cancel Mod', 'Dynamax Clause', 'HP Percentage Mod', 'Team Preview', 'Terastal Clause'], bans: [] },
	uranium: { name: 'Uranium', gen: 6, from: ['uranium'], types: ['Nuclear'] },
	// Its battles between players have critical hits of 1.5 times the damage, not the generation's 2. Regigigas is without its Slow Start by Titan.
	xenoverse: { name: 'Xenoverse', gen: 5, from: ['xenoverse'], types: ['Sound'], crit: 1.5, bans: ['Uber', 'AG', 'Regigigas + Titan'] },
	// The rules of the third generation's OU, but nobody is shut out for Soundproof or Sand Veil, the only ability of some of its own; Dizzy Whirl raises evasion.
	vega: {
		name: 'Vega', gen: 3, from: ['vega'], rules: ['Standard', 'One Boost Passer Clause', 'Accuracy Trap Clause', 'Freeze Clause Mod', 'Speed Pass Clause'],
		bans: ['Uber', 'AG', 'Quick Claw', 'Assist', 'Dizzy Whirl', 'Swagger', 'Baton Pass + Block', 'Baton Pass + Mean Look', 'Baton Pass + Spider Web'],
	},
	daybreak: { name: 'Daybreak', gen: 7, from: ['daybreak'] },
	// Nothing there gives evasion, so what is banned for it is not.
	untamed: { name: 'Untamed', gen: 8, from: ['untamed'], rules: ['Standard NatDex', 'Terastal Clause', 'Z-Move Clause', 'Dynamax Clause'], unbans: ['Sand Veil', 'Snow Cloak', 'Double Team', 'Minimize'] },
	// Its own two moves that raise evasion go the way of Double Team, and Shadow Tag goes as in the generation's OU: Yamask and Cofagrigus, who have no other ability, are Uber for it.
	blazingemerald: { name: 'Blazing Emerald', gen: 6, from: ['blazingemerald'], types: ['Neutral'], bans: ['Uber', 'AG', 'Lugia-Shadow', 'Mewtwo-Armor', 'Shadow Tag', 'Audacity', 'Twirlenade'] }, // the two have no tier for this game: as Lugia and Mewtwo, who are Uber in it
	// A National Dex: every Pokemon, move and item there ever was. Megas, and the Z-Crystals that are one Pokemon's.
	sanctified: {
		name: 'Sanctified', gen: 9, from: ['sanctified'], types: ['Clean', 'Elastic'], rules: ['Standard NatDex', 'Terastal Clause'],
		bans: ['Uber', 'AG', 'Arena Trap', 'Moody', 'Power Construct', 'Shadow Tag', "King's Rock", 'Quick Claw', 'Razor Fang', 'Assist', 'Baton Pass', 'Shed Tail', ...CRYSTALS],
		unbans: ['Light of Ruin', ...GEMS],
	},
	// Its own list of Pokemon, with every move of the ninth generation they ever learned (`all`), and its own Megas alone.
	espionage: {
		name: 'Espionage', gen: 9, from: ['espionage'], all: true,
		bans: ['Uber', 'AG', 'Arena Trap', 'Moody', 'Sand Veil', 'Shadow Tag', 'Snow Cloak', "King's Rock", 'Razor Fang', 'Baton Pass', 'Last Respects', 'Shed Tail'],
	},
	// The National Dex Fields of the Dawn / Chromatic server, with these two games' own alone (`fields`: fought on the Fields).
	rejuvenationreborn: {
		name: 'Rejuvenation / Reborn', gen: 9, from: ['rejuvenationreborn'], fields: true, rules: ['Standard NatDex', 'Dynamax Clause', 'Freeze Clause Mod'],
		bans: ['Uber', 'AG', 'Arena Trap', 'Moody', 'Power Construct', 'Shadow Tag', "King's Rock", 'Quick Claw', 'Razor Fang', 'Assist', 'Baton Pass', 'Last Respects', 'Shed Tail'],
		unbans: ['Roaring Moon', 'Houndstone', 'Shedinja', 'Blaziken', 'Gholdengo', 'Melmetal', 'Regieleki', 'Walking Wake', 'Dragapult', 'Light of Ruin', 'Booster Energy', 'Sand Veil', 'Snow Cloak'],
	},
	// All of them together: the National Dex with the custom ones of ten games, as on the Dawn / Chromatic server, with its tiers. Of what it bans, Cursed Sash, Trickster, Enigma Orb and Eden Berry are not here.
	worldscollide: {
		name: 'Worlds Collide', gen: 9, from: ['infinity', 'digimon', 'uranium', 'insurgence', 'untamed', 'vega', 'xenoverse', 'radicalred', 'blazingemerald', 'daybreak'], types: ['Cosmic', 'Neutral', 'Nuclear', 'Crystal', 'Sound'],
		rules: ['Standard NatDex', 'Terastal Clause', 'Z-Move Clause'],
		bans: [
			'Uber', 'AG', 'Arena Trap', 'Moody', 'Shadow Tag', "King's Rock", 'Quick Claw', 'Razor Fang', 'Assist', 'Baton Pass', 'Thousand Arrows', 'Last Respects', 'Veiled Sky', 'Velvet Scales', 'Sketch', 'Trick Rock', 'Shade Trance',
			'Dark Void', 'Deep Yawn', 'Grass Whistle', 'Hypnosis', 'Sing', 'Sleep Powder', 'Spore', 'Yawn',
		],
	},
	// There is no Terastallizing in it.
	radicalred: { name: 'Radical Red', gen: 9, from: ['radicalred'], rules: ['Standard', 'Terastal Clause'] },
};
const BANS = ['Uber', 'AG'];
const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const words = text => (text || '').split(' ').filter(Boolean);

const modOf = id => `gen${GAMES[id].gen}${id}`;
const nameOf = id => GAMES[id].format || `[Gen ${GAMES[id].gen}] ${GAMES[id].name} OU`;
const FORMATS = Object.fromEntries(Object.keys(GAMES).map(id => [toID(nameOf(id)), id]));
// Whoever asks about a Fields battle (the command to pick one, the client, the calculators) asks partner.js.
for (const id of Object.keys(GAMES)) if (GAMES[id].fields && !partner.FIELDS_FORMATS.includes(toID(nameOf(id)))) partner.FIELDS_FORMATS.push(toID(nameOf(id)));
/** A forme that only plays where it is named: the others come with their Pokemon, if there were any in its generation. */
const APART = /^(Mega|Primal|Alola|Galar|Hisui|Paldea|Gmax|Totem|Starter|Eternamax)|-(Mega|Gmax|Totem)/;
/** The server knows the tier above OU as Uber alone. */
const TIERS = { OUBL: 'Uber' };

const data = id => JSON.parse(fs.readFileSync(path.join(__dirname, `fangame-${id}.json`), 'utf8'));
/** What of a game is code, if anything. */
const own = id => (fs.existsSync(path.join(__dirname, `fangame-${id}.js`)) ? require(`./fangame-${id}.js`) : {});

/** Whether a way an official Pokemon learns a move is one here: the ninth generation asks for its own ways, except where `all` or a National Dex takes every one. */
const counts = (id, how) => +how[0] <= GAMES[id].gen && (GAMES[id].gen < 9 || GAMES[id].all || exports.natdex(id) || +how[0] === 9);
exports.counts = counts;

/** Lay a game over its generation's tables. They hold the parent's entries by reference: replaced, never edited. */
function apply(dex, id) {
	const { gen, from, crit, all } = GAMES[id];
	const { code, game, list, unpack, change, stoneRow } = partner.parts;
	const it = data(id);
	const tables = dex.dataCache;
	const { Pokedex, FormatsData, Learnsets, Abilities, Moves, Items, TypeChart } = tables;
	types.lay(TypeChart, { isNonstandard: 'Custom' }, GAMES[id].types || []);

	/** A movepool, worked out when somebody asks for it. All by machine: how a move is learned is not the question here. */
	const learns = (mon, plain) => Object.defineProperty(Learnsets, mon, { enumerable: true, configurable: true, get: () => {
		const [came, went] = ((it.learnsets || {})[mon] || []).map(words);
		const moves = plain().filter(move => !went || !went.includes(move)).concat(came || []);
		return { learnset: Object.fromEntries(moves.map(move => [move, [`${gen}M`]])) };
	} });

	// The custom ones.
	const customs = new Set(words(it.customs));
	const names = new Set(customs);
	for (const of of from) {
		const { species } = game(of);
		for (const mon of Object.keys(species)) {
			if (!customs.has(mon) || (it.own || {})[mon]) continue;
			const row = Pokedex[mon] = { ...species[mon], ...(it.species || {})[mon], gen };
			// Its Hidden Ability is one it has anyway: not hidden then.
			if (row.abilities.H && row.abilities.H === row.abilities[0]) row.abilities = Object.fromEntries(Object.entries(row.abilities).filter(([slot]) => slot !== 'H'));
			if (game(of).learnsets[mon] || (it.learnsets || {})[mon]) learns(mon, () => (game(of).learnsets[mon] ? Object.keys(unpack(game(of).learnsets[mon]).learnset) : []));
		}
		for (const [mon, { evos = [], otherFormes = [] }] of Object.entries(list()[of].links)) {
			const [come, are] = [evos, otherFormes].map(all => all.filter(name => customs.has(toID(name))));
			if (!come.length && !are.length) continue;
			const row = Pokedex[mon] = { ...Pokedex[mon] };
			if (come.length) row.evos = [...(row.evos || []), ...come];
			if (!are.length) continue;
			row.formeOrder = [...(row.formeOrder || [row.name]), ...are];
			row.otherFormes = [...(row.otherFormes || []), ...are];
		}
	}
	for (const [mon, row] of Object.entries(it.own || {})) {
		Pokedex[mon] = { ...row, gen, game: id };
		if ((it.learnsets || {})[mon]) learns(mon, () => []);
	}
	const adopt = (table, entries, row) => {
		for (const [what, entry] of Object.entries(entries)) {
			table[what] = row(entry, what);
			names.add(what);
		}
	};
	const move = m => ({ priority: 0, target: 'normal', secondary: null, ...m, gen });
	const ability = a => ({ ...a, gen });
	for (const of of from) {
		const { ABILITIES, MOVES, STONES, items } = code(of);
		adopt(Abilities, ABILITIES || {}, ability);
		adopt(Moves, MOVES || {}, move);
		adopt(Items, STONES || {}, stone => stoneRow(of, stone, Items, gen));
		if (items) adopt(Items, items(Items), item => ({ ...item, gen }));
	}
	adopt(Abilities, own(id).ABILITIES || {}, ability);
	adopt(Moves, own(id).MOVES || {}, move);
	const { ITEMS = {} } = own(id);
	adopt(Items, typeof ITEMS === 'function' ? ITEMS(Items) : ITEMS, item => ({ ...item, gen }));
	// What some of them have from yet another game.
	for (const [of, what] of Object.entries(it.borrow || {})) {
		const { ABILITIES = {}, MOVES = {} } = code(of);
		for (const thing of words(what)) adopt(MOVES[thing] ? Moves : Abilities, { [thing]: MOVES[thing] || ABILITIES[thing] }, MOVES[thing] ? move : ability);
	}
	// What a later generation brought, or an earlier one had, and this game has.
	for (const [table, ids] of [[Moves, it.later && it.later.moves], [Abilities, it.later && it.later.abilities]]) {
		for (const what of words(ids)) table[what] = { ...table[what], gen, isNonstandard: null };
	}

	// Who is in it, and its tiers.
	const tierOf = {};
	for (const [tier, ids] of Object.entries(it.tiers)) for (const mon of words(ids)) tierOf[mon] = TIERS[tier] || tier;
	const there = new Set(words(it.dex));
	const row = tier => ({ tier, doublesTier: tier, natDexTier: tier, isNonstandard: null, unreleasedHidden: false });
	const OUT = { tier: 'Illegal', doublesTier: 'Illegal', natDexTier: 'Illegal', isNonstandard: 'Past' };
	const inIt = mon => customs.has(mon) || there.has(mon) ||
		(!!Pokedex[mon].forme && !Pokedex[mon].game && !APART.test(Pokedex[mon].forme) && !(gen < 9 && Pokedex[mon].gen > gen) && there.has(toID(Pokedex[mon].baseSpecies)));
	for (const mon of Object.keys(Pokedex)) {
		if (Pokedex[mon].isCosmeticForme) continue; // it is what its Pokemon is
		if (!inIt(mon)) { FormatsData[mon] = OUT; continue; }
		const s = Pokedex[mon];
		// An official forme the game's list doesn't name has the tier of its own generation, not its Pokemon's: Shaymin-Sky, Kyurem-White, Landorus-Therian.
		const official = gen < 9 && s.forme && !s.battleOnly && !customs.has(mon) && String((FormatsData[mon] || {}).tier).replace(/[()]/g, '');
		FormatsData[mon] = row(tierOf[mon] || (/^(AG|Uber|[OURNPZ]U(BL)?)$/.test(official) && official) || tierOf[toID(s.battleOnly || s.baseSpecies)] || (s.evos ? (s.prevo ? 'NFE' : 'LC') : 'New'));
		if (customs.has(mon)) continue;
		if ((it.species || {})[mon] || dex.gen < 9) Pokedex[mon] = { ...s, ...(it.species || {})[mon], ...(late(s, gen) ? { gen } : {}) };
		const { learnset } = Learnsets[mon] || {};
		if (!(it.learnsets || {})[mon] && !(all && learnset)) continue;
		learns(mon, () => Object.keys(learnset || {}).filter(move => learnset[move].some(how => counts(id, how))));
	}
	// The stones of Megas it does not have.
	for (const [item, stone] of Object.entries(Items)) {
		const into = stone.megaStone ? Object.values(stone.megaStone) : stone.isPrimalOrb ? stone.itemUser.map(name => `${name}-Primal`) : [];
		if (into.length && !into.some(name => Pokedex[toID(name)] && FormatsData[toID(name)] !== OUT)) Items[item] = { ...stone, isNonstandard: 'Past' };
	}

	for (const [table, key] of [[Moves, 'moves'], [Abilities, 'abilities'], [Items, 'items']]) {
		for (const [what, now] of Object.entries(it[key] || {})) table[what] = { ...table[what], ...now };
	}
	for (const of of from) if (code(of).patch) code(of).patch(tables, change);
	require('./partner-hazards.js').patch(tables, change);
	if (own(id).patch) own(id).patch(tables, change);
	if (crit) for (const what of Object.keys(Moves)) Moves[what] = { critModifier: crit, ...Moves[what] };

	// As in partner.js: a name of theirs is not short for an official one.
	const { getAlias } = dex;
	const taken = {};
	for (const what of names) if (getAlias.call(dex, what)) taken[getAlias.call(dex, what)] = what;
	dex.getAlias = what => (names.has(what) ? undefined : taken[what] || getAlias.call(dex, what));
}
/** Whether an official Pokemon came after a generation, by its number or its forme. */
const LAST = [0, 151, 251, 386, 493, 649, 721, 809, 905, 1025];
const late = (s, gen) => (s.gen || LAST.findIndex(n => s.num <= n)) > gen || /^(Alola|Galar|Hisui|Paldea)/.test(s.forme || '') || (gen < 6 && /^(Mega|Primal)/.test(s.forme || ''));

const sim = () => require('../../sim/dex').Dex;
/** The generations each game's mod brought into memory that were not there before: { gen6infinity: ['gen6', 'gen7'] }. */
const brought = {};

/** A game's mod, for the file scripts/setup-config.js writes. */
exports.scripts = id => {
	const { gen, from } = GAMES[id];
	const { engine, ACTIONS, POKEMON } = partner.parts;
	const engines = key => ({ inherit: true, ...engine(key, from), ...{ ACTIONS, POKEMON }[key] });
	return {
		gen,
		inherit: `gen${gen}`,
		// Read when the mod is being loaded, before its parents are: the moment to see who is there already.
		get init() {
			require('./partner-older.js').mark();
			const { dexes } = sim();
			if (!dexes[modOf(id)].dataCache) {
				brought[modOf(id)] = [];
				for (let g = gen; g < 9; g++) if (!dexes[`gen${g}`].dataCache) brought[modOf(id)].push(`gen${g}`);
			}
			return function () { apply(this, id); };
		},
		pokemon: engines('POKEMON'),
		actions: engines('ACTIONS'),
		...engine('BATTLE', from),
	};
};

exports.GAMES = GAMES;
exports.modOf = modOf;
exports.nameOf = nameOf;
/** A National Dex format: what is of the past is legal as well. */
exports.natdex = id => ((GAMES[id] || {}).rules || []).includes('Standard NatDex');
/** Which game's format a name or an id is, if it is one. */
exports.gameOf = format => FORMATS[toID(String(format || '').split('@@@')[0])] || null;
exports.isFormat = format => !!exports.gameOf(format);
exports.data = data;
exports.own = own;
exports.loaded = () => Object.keys(GAMES).filter(id => sim().dexes[modOf(id)] && sim().dexes[modOf(id)].dataCache);
/**
 * Let go of the games nobody plays (`playing`: the ids of those somebody does), and of the generations that came with
 * them, unless `used` says that one is needed. Whoever still has one keeps it; the next to ask gets a new one.
 */
exports.forget = (playing = [], used = () => false) => {
	const { dexes, ModdedDex } = sim();
	const gone = exports.loaded().filter(id => GAMES[id] && !playing.includes(id));
	for (const id of gone) {
		dexes[modOf(id)] = new ModdedDex(modOf(id));
		for (const gen of brought[modOf(id)] || []) {
			if (used(gen) || playing.some(other => +gen[3] >= GAMES[other].gen)) continue;
			dexes[gen] = new ModdedDex(gen);
		}
	}
	if (gone.length) partner.parts.rest();
	return gone;
};

/**
 * Whom the bot's teams are drawn from: the game's own Pokemon and as many official ones, both of its tiers
 * from OU to RU (or OUBL downwards, whatever is legal), another part of the official ones each time.
 */
exports.draw = (id, turn = 0) => {
	const { customs, tiers } = data(id);
	// Espionage's own are all Megas: whoever has one.
	const all = words(customs).every(mon => /mega/.test(mon));
	const mine = new Set(words(customs).map(mon => (all ? mon.replace(/mega.*$/, '') : mon)));
	const of = wanted => Object.entries(tiers).filter(([tier]) => wanted.test(tier)).flatMap(([, ids]) => words(ids)).filter(mon => !/mega/.test(mon));
	const good = of(/^(OU|UUBL|UU|RUBL|RU)$/);
	const official = good.filter(mon => !mine.has(mon));
	let theirs = all ? [...mine] : good.filter(mon => mine.has(mon));
	// A game whose own are mostly further down brings those of NU as well, and of PU.
	for (const tier of [/^(NUBL|NU)$/, /^(PUBL|PU)$/]) if (theirs.length < 10) theirs = [...theirs, ...of(tier).filter(mon => mine.has(mon))];
	const step = Math.max(1, Math.floor(official.length / Math.max(theirs.length, 30)));
	return [...theirs, ...official.filter((_, i) => i % step === turn % step)];
};

/** The formats, by the game above whose own one in the Fangames section each goes (partner.js puts them there). */
exports.formats = () => Object.fromEntries(Object.entries(GAMES).map(([id, { name, gen, rules, bans, unbans }]) => [id, [{
	name: nameOf(id),
	mod: modOf(id),
	desc: `Pok&eacute;mon ${name} as it is played: its custom Pok&eacute;mon and the official ones that are in the game, with the game's changes and tiers. Unranked.`,
	ruleset: rules || ['Standard'],
	banlist: bans || BANS,
	...(unbans ? { unbanlist: unbans } : {}),
	ladder: false, // unranked for good, as the rest of the section
	searchShow: false,
	challengeShow: true,
	tournamentShow: true,
	rated: false,
	fanGame: id, // read by the bot's team builder too
	onChangeSet: partner.parts.formeByItem,
	...own(id).FORMAT,
	onValidateSet(set) {
		const species = this.dex.species.get(set.species);
		const asked = sim().species.get(set.species);
		if (asked.exists && species.isNonstandard === 'Past' && gen > 1) return [`${asked.name} is not in Pokémon ${name}.`];
	},
}]]));

/*
 * The rulesets with changed official Pokemon (ruleset.js: Rebalanced, GPT) have a mod for their formats as the games have:
 * whoever asks about a format, for its dex, its memory or a team, asks here for both.
 */
const rulesets = require('./ruleset.js');
{
	const { gameOf, loaded, forget, draw } = exports;
	exports.gameOf = format => gameOf(format) || rulesets.rulesetOf(format);
	exports.modOf = id => (GAMES[id] ? modOf(id) : rulesets.modOf(id));
	exports.loaded = () => [...loaded(), ...rulesets.loaded()];
	exports.forget = (playing = [], used) => {
		const gone = [...forget(playing.filter(id => GAMES[id]), used), ...rulesets.forget(playing, used)];
		require('./partner-older.js').release(used);
		return gone;
	};
	exports.draw = (id, turn, format) => (GAMES[id] ? draw(id, turn) : rulesets.draw(format));
}
