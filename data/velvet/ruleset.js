'use strict';
/**
 * Fangames: the rulesets with changed official Pokemon, as the Dawn / Chromatic server plays them: Rebalanced,
 * GPT and Rebalanced Classic. Showdown's own ninth generation, in which hundreds of official Pokemon have other
 * stats, types, abilities and movepools, some moves and abilities work otherwise, and the tiers are their own.
 *
 * Credit: the Dawn / Chromatic server and those who made the rulesets, from what it has public. The code is ours.
 *
 * A ruleset is a mod of its own (gen9rebalanced; scripts/setup-config.js writes it) over the ninth generation:
 *   - ruleset-<id>.json, written by scripts/import-ruleset.js: who is in it, its tiers, and what is different,
 *     as differences only;
 *   - ruleset-<id>.js: what is more than a number (its own abilities, moves and items, and `patch`).
 * Who isn't in its tiers does not exist there, nor do Z-Crystals unless it has them. No other format knows any of this.
 *
 * The tiers are not Showdown's (OUBL, HU, AU, FU), so its ban lists cannot name them: a format has a `cap`, the
 * highest tier that may play, and who is above it is refused below. All Megas are AG; `megas` are those let in.
 *
 * PokeMMO is over the fifth generation (`gen`) and lays its tables itself (`apply` in ruleset-pokemmo.js).
 * Touhoumons is another's whole mod, Showdown's own Pet Mod, carried as it is (`official`: upstream/data/mods/,
 * brought by scripts/sync-showdown.js); ruleset-touhoumons.js has the little that is ours in it.
 *
 * Memory: a mod is made at the first use of one of its formats and let go after the last battle, like the rest
 * of the section (`forget`). A movepool is put together when it is asked for.
 */

const fs = require('fs');
const path = require('path');

const TIERS = ['AG', 'Uber', 'OUBL', 'OU', 'UUBL', 'UU', 'RUBL', 'RU', 'HUBL', 'HU', 'NUBL', 'NU', 'AUBL', 'AU', 'PUBL', 'PU', 'ZUBL', 'ZU', 'FUBL', 'FU', 'NFE', 'LC'];
const words = text => (text || '').split(' ').filter(Boolean);
const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * `gen`: the generation it is over, if not the ninth. `learn: 'all'`: every move a Pokemon ever learned is one it learns, not
 * only what the ninth generation gives; `leave`: who is left out (for the importer); `from`: the
 * Fangames section's games whose Pokemon it has; `code`: another ruleset's file, if it has none; `without`: what of that file it has not; `also`: more games
 * that have moves and abilities of its, for the client.
 *
 * `section`: the section its formats are in, if not Fangames. `written`: it is all in its ruleset-<id>.js, without a json: `data` is a
 * function, with `own` in what it gives, Pokemon of its own, each made from an official one; `FORMAT`, what its formats do besides; `POKEMON`,
 * `FIELD` and `BATTLE`, its versions of functions of the engine;
 * `Teams`, its team generator.
 *
 * `formats`, by what follows the ruleset's name: `cap`, `ban` and `megas` as above, and Showdown's own rules and bans.
 * `team`: random teams, by that function of the mod's own generator. `tiers`: the ruleset's own, where they are others than TIERS.
 * A string in `like` starts from another of its formats. All as the partner server's /tier says them.
 */
const NO_LUCK = ["King's Rock", 'Quick Claw', 'Razor Fang', 'Focus Band', 'Quick Draw'];
const REBALANCED = ['Standard', 'Sleep Moves Clause', '!Sleep Clause Mod', 'Terastal Clause'];
const OU_BANS = ['Arena Trap', 'Moody', 'Sand Veil', 'Shadow Tag', 'Snow Cloak', 'Baton Pass', 'Shed Tail', ...NO_LUCK];
const POKEMMO_BANS = ['Heavy-Duty Boots', 'Sand Veil', 'Snow Cloak', "King's Rock", 'Razor Fang'];
const MEGAS = {
	rebalancedou: 'venusaur charizardx charizardy beedrill pidgeot slowbro gengar pinsir gyarados aerodactyl dragonite ampharos steelix scizor heracross houndoom tyranitar sceptile blaziken swampert gardevoir mawile sableye aggron medicham manectric sharpedo camerupt altaria banette absol glalie metagross latias latios lopunny lucario abomasnow gallade audino diancie clefable victreebel starmie meganium feraligatr emboar skarmory excadrill scolipede scrafty eelektross chandelure chesnaught delphox greninja pyroar malamar dragalge hawlucha barbaracle drampa falinks golisopod absolz',
	rebalancedubers: 'venusaur charizardx charizardy blastoise beedrill pidgeot alakazam slowbro gengar kangaskhan pinsir gyarados aerodactyl dragonite mewtwox mewtwoy ampharos steelix scizor heracross houndoom tyranitar sceptile blaziken swampert gardevoir mawile sableye aggron medicham manectric sharpedo camerupt altaria banette absol glalie salamence metagross latias latios lopunny garchomp lucario abomasnow gallade audino diancie groudonprimal kyogreprimal rayquaza clefable victreebel starmie meganium feraligatr emboar skarmory excadrill scolipede scrafty eelektross chandelure chesnaught delphox greninja pyroar malamar dragalge hawlucha barbaracle drampa falinks golisopod',
	rebalanceduu: 'venusaur beedrill pidgeot pinsir gyarados ampharos steelix houndoom sceptile gardevoir aggron manectric sharpedo camerupt altaria absol glalie abomasnow audino',
	gptou: 'venusaur charizardx charizardy beedrill pidgeot slowbro gyarados ampharos steelix scizor heracross houndoom tyranitar sceptile swampert sableye aggron manectric camerupt altaria absol glalie latias lopunny abomasnow audino raichux raichuy clefable victreebel starmie dragonite meganium feraligatr skarmory chimecho absolz staraptor garchompz lucarioz froslass heatran darkrai emboar excadrill scolipede scrafty eelektross chandelure golurk chesnaught delphox greninja pyroar floette meowsticm meowsticf malamar barbaracle dragalge hawlucha crabominable golisopod zeraora falinks glimmora tatsugiricurly tatsugiridroopy tatsugiristretchy',
	gptubers: 'venusaur charizardx charizardy blastoise beedrill pidgeot alakazam slowbro pinsir gyarados kangaskhan aerodactyl mewtwox mewtwoy ampharos steelix scizor heracross houndoom tyranitar sceptile blaziken swampert gardevoir mawile sableye aggron medicham manectric sharpedo camerupt altaria absol glalie salamence metagross latias latios lopunny garchomp lucario abomasnow audino groudonprimal kyogreprimal raichux raichuy clefable victreebel starmie dragonite meganium feraligatr skarmory chimecho absolz staraptor garchompz lucarioz froslass heatran darkrai emboar excadrill scolipede scrafty eelektross chandelure golurk chesnaught delphox greninja pyroar floette meowsticm meowsticf malamar barbaracle dragalge hawlucha crabominable golisopod zeraora falinks glimmora tatsugiricurly tatsugiridroopy tatsugiristretchy magearna magearnaoriginal scovillain zygarde',
};
/** "charizardx" for charizardmegax. */
const megas = list => words(list).map(id => (/primal$/.test(id) ? id : id.replace(/^(charizard|mewtwo|raichu)?([xy])?(.*?)(z)?$/, (all, two, side, name, z) => (two ? `${two}mega${side || ''}` : `${all.replace(/^(absol|garchomp|lucario)z$/, '$1')}mega${/^(absol|garchomp|lucario)z$/.test(all) ? 'z' : ''}`))));

const RULESETS = {
	rebalanced: {
		name: 'Rebalanced', from: ['misc'],
		about: 'Official Pok&eacute;mon with new stats, types, abilities and movepools',
		formats: {
			OU: { cap: 'OU', rules: REBALANCED, bans: [...OU_BANS, 'Light Clay', 'Soul Dew'] },
			Ubers: { cap: 'Uber', rules: ['Standard', 'Terastal Clause'], bans: ["King's Rock", 'Baton Pass'] },
			OUBL: { cap: 'OUBL', rules: ['Standard', 'Terastal Clause'], bans: ["King's Rock", 'Baton Pass', 'Arena Trap', 'Shadow Tag', 'Moody', 'Dark Void', 'Soul Dew'] },
			UU: { like: 'OU', cap: 'UU' },
			RU: { like: 'UU', cap: 'RU' },
			HU: { like: 'RU', cap: 'HU', bans: ['Drizzle'] },
			NU: { like: 'HU', cap: 'NU', bans: ['Drought'] },
			AU: { like: 'NU', cap: 'AU' },
			PU: { like: 'AU', cap: 'PU' },
			ZU: { like: 'PU', cap: 'ZU' },
			FU: { like: 'ZU', cap: 'FU' },
			LC: {
				cap: 'LC', rules: ['Little Cup', 'Standard', '!Sleep Clause Mod', 'Terastal Clause'], bans: ['Moody', 'Heat Rock', 'Baton Pass', 'Sticky Web'],
				ban: 'aipom basculinwhitestriped dunsparce duraludon girafarig gligar tangela misdreavus murkrow qwilfishhisui scyther sneasel sneaselhisui stantler yanma',
			},
			Draft: { cap: 'Uber', rules: REBALANCED, bans: ["King's Rock"] },
			'OU With Tera': {
				cap: 'OU', rules: REBALANCED.slice(0, -1), bans: [...OU_BANS, 'Light Clay', 'Soul Dew', 'Tera Blast'],
				ban: 'ogerponhearthflame terapagos regieleki melmetal espathra',
			},
			Monotype: { like: 'OU', rules: ['Same Type Clause'], ban: 'marshadow regigigas zygarde genesect' },
			'OU Megas': { like: 'OU', megas: megas(MEGAS.rebalancedou) },
			'Ubers Megas': { cap: 'Uber', rules: REBALANCED, bans: ["King's Rock", 'Baton Pass'], megas: megas(MEGAS.rebalancedubers) },
			'UU Megas': { like: 'UU', megas: megas(MEGAS.rebalanceduu) },
			Doubles: { doubles: true, rules: ['Flat Rules', 'Open Team Sheets'], bans: ['DUber', 'Soul Dew', 'Moody', 'Sand Veil', 'Snow Cloak', "King's Rock"] },
			'Custom Game': { custom: true, rules: ['Team Preview', 'Cancel Mod', 'Max Team Size = 24', 'Max Move Count = 24', 'Max Level = 9999', 'Default Level = 100'] },
		},
	},
	gpt: {
		name: 'GPT', from: ['misc'], also: ['insurgence', 'uranium', 'untamed'], learn: 'all', zMoves: true, leave: ['magikarpprimordial'], // nobody says what its abilities do
		about: 'National Dex with Pok&eacute;mon that have new stats, types and abilities, new moves and new Megas',
		formats: {
			OU: {
				cap: 'OU', rules: ['Standard NatDex', 'Terastal Clause', 'Ability Clause = 1', 'Z-Move Clause'], unbans: ['Light of Ruin'],
				bans: ['Arena Trap', 'Moody', 'Shadow Tag', "King's Rock", 'Baton Pass', 'Focus Band', 'Shed Tail', 'Leppa Berry', 'Assist', 'Huge Power', 'Pure Power', 'Razor Fang'],
			},
			Ubers: { cap: 'Uber', rules: ['Standard NatDex', 'Terastal Clause', 'Ability Clause = 1', 'Z-Move Clause'], bans: ["King's Rock", 'Baton Pass', 'Assist', 'Leppa Berry'], unbans: ['Light of Ruin'] },
			OUBL: { like: 'Ubers', cap: 'OUBL', bans: ['Huge Power', 'Pure Power', 'Shadow Tag', 'Arena Trap'] },
			UU: { like: 'OU', cap: 'UU' },
			RU: { like: 'UU', cap: 'RU' },
			Monotype: {
				rules: ['Standard NatDex', 'Terastal Clause', 'Ability Clause = 1', 'Z-Move Clause', 'Same Type Clause'], unbans: ['Light of Ruin'],
				bans: ['Annihilape', 'Arceus', 'Baxcalibur', 'Calyrex-Ice', 'Calyrex-Shadow', 'Chi-Yu', 'Blaziken', 'Deoxys-Base', 'Deoxys-Attack', 'Dialga', 'Dialga-Origin', 'Eternatus', 'Giratina', 'Giratina-Origin', 'Groudon', 'Ho-Oh', 'Iron Bundle', 'Koraidon', 'Kyogre', 'Kyurem-Black', 'Kyurem-White', 'Lugia', 'Lunala', 'Magearna', 'Mewtwo', 'Miraidon', 'Necrozma-Dawn-Wings', 'Necrozma-Dusk-Mane', 'Palafin', 'Palkia', 'Palkia-Origin', 'Rayquaza', 'Reshiram', 'Shaymin-Sky', 'Solgaleo', 'Urshifu-Base', 'Zacian', 'Zacian-Crowned', 'Zamazenta-Crowned', 'Zekrom',
					'Moody', 'Shadow Tag', 'Booster Energy', 'Damp Rock', 'Focus Band', "King's Rock", 'Quick Claw', 'Razor Fang', 'Smooth Rock', 'Baton Pass', 'Last Respects', 'Shed Tail'],
			},
			'OU Hectic Edition': {
				cap: 'OU', rules: ['Standard NatDex'], unbans: ['Light of Ruin'], ban: 'genesectchill',
				bans: ['Arena Trap', 'Moody', 'Shadow Tag', "King's Rock", 'Baton Pass', 'Quick Draw', 'Quick Claw', 'Focus Band', 'Shed Tail', 'Leppa Berry', 'Assist', 'Last Respects', 'Huge Power', 'Pure Power'],
				megas: [...megas(MEGAS.gptou), 'haxorus', 'tapukoko', 'keldeoresolute'],
			},
			'Ubers Hectic Edition': { cap: 'Uber', rules: ['Standard NatDex'], bans: ["King's Rock", 'Baton Pass', 'Assist'], unbans: ['Light of Ruin'], megas: megas(MEGAS.gptubers) },
		},
	},
	rebalancedclassic: {
		name: 'Rebalanced Classic', code: 'rebalanced', from: ['misc'], without: ['rayquazite', 'tealmask'],
		about: 'Rebalanced as it began: the Pok&eacute;mon of Paldea alone, with new stats, types, abilities and movepools',
		formats: {
			OU: { cap: 'OU', rules: REBALANCED, bans: OU_BANS },
			Ubers: { cap: 'Uber', rules: ['Standard', 'Terastal Clause'], bans: ["King's Rock", 'Baton Pass'] },
			UU: { like: 'OU', cap: 'UU' },
			RU: { like: 'UU', cap: 'RU' },
		},
	},
	touhoumons: {
		name: 'Touhoumons', official: true, learn: 'all', tiers: ['Touhoumons'],
		about: "The characters of the Touhou Project as Pok&eacute;mon: Showdown's Pet Mod of December 2026",
		formats: {
			'': { cap: 'Touhoumons', rules: ['Standard NatDex', 'Terastal Clause', '!Evasion Clause', 'Evasion Moves Clause', 'Data Preview', 'Z-Move Clause'], bans: [] },
			Doubles: { like: '', doubles: true },
			'Random Battle': { team: 'randomTouhou', rules: ['[Gen 9] Random Battle', 'Terastal Clause', 'Data Preview'], bans: [] },
		},
	},
	pokemmo: {
		name: 'PokeMMO', gen: 5, tiers: ['Uber', 'OU', 'UU', 'NU', 'UT'],
		about: "The online game of the first five generations: today's stats and moves in the fifth's battles, and abilities and movepools of its own",
		formats: {
			OU: { cap: 'OU', rules: ['Standard', 'Sleep Moves Clause'], bans: POKEMMO_BANS },
			UU: { like: 'OU', cap: 'UU' },
			NU: { like: 'UU', cap: 'NU' },
			'Doubles OU': { doubles: true, rules: ['Standard', 'Sleep Moves Clause'], bans: ['DUber', ...POKEMMO_BANS] },
		},
	},
	mtdl: {
		name: 'MTDL Super Staff Bros', section: 'Partner', written: true, learn: 'all', tiers: ['MTDL'],
		about: "Random teams of the MTDL server's staff, each with an ability and moves of their own",
		formats: {
			'': { cap: 'MTDL', team: 'randomStaff', rules: ['Team Preview', 'HP Percentage Mod', 'Cancel Mod', 'Sleep Clause Mod', 'Endless Battle Clause'], bans: [] },
		},
	},
	v2: {
		name: 'V2', section: 'V2', written: true, learn: 'all', zMoves: true,
		about: "v.2's format: National Dex OU with the RP buffs v.2 likes, and some new ones",
		formats: {
			OU: {
				cap: 'OU', rules: ['Standard NatDex', 'Terastal Clause'],
				bans: ['Arena Trap', 'Moody', 'Power Construct', 'Shadow Tag', "King's Rock", 'Quick Claw', 'Razor Fang', 'Assist', 'Baton Pass', 'Last Respects', 'Shed Tail'],
			},
		},
	},
};

const genOf = id => RULESETS[id].gen || 9;
const modOf = id => `gen${genOf(id)}${id}`;
const nameOf = (id, format) => `[Gen ${genOf(id)}] ${RULESETS[id].name} ${format}`.trim();
/** One of a ruleset's formats, with what it has from the one it is like. */
const spec = (id, format) => {
	const own = RULESETS[id].formats[format];
	if (own.like === undefined) return own;
	const from = spec(id, own.like);
	return { ...from, ...own, rules: [...from.rules, ...(own.rules || [])], bans: [...from.bans, ...(own.bans || [])], ban: [from.ban, own.ban].filter(Boolean).join(' ') };
};
const FORMATS = {};
for (const id of Object.keys(RULESETS)) for (const format of Object.keys(RULESETS[id].formats)) FORMATS[toID(nameOf(id, format))] = [id, format];
const of = format => FORMATS[toID(String(format || '').split('@@@')[0])] || [];

/** Who is in a mod that is carried whole: whom the generation itself hasn't got. */
const newIn = Pokedex => Object.keys(Pokedex).filter(mon => !Object.prototype.hasOwnProperty.call(sim().mod('gen9').data.Pokedex, mon));
const data = id => {
	if (RULESETS[id].written) return code(id).data();
	if (!RULESETS[id].official) return JSON.parse(fs.readFileSync(path.join(__dirname, `ruleset-${id}.json`), 'utf8'));
	return { tiers: { [RULESETS[id].tiers[0]]: newIn(sim().mod(modOf(id)).data.Pokedex).join(' ') }, species: {}, learnsets: {}, moves: {} };
};
const code = id => require(`./ruleset-${RULESETS[id].code || id}.js`);
const sim = () => require('../../sim/dex').Dex;

/** One handler of an official entry, wrapped, in this mod's table. */
const change = (table, id, key, wrap) => {
	if (!table[id] || typeof table[id][key] !== 'function') throw new Error(`ruleset: ${id} has no ${key} to change`);
	table[id] = { ...table[id], [key]: wrap(table[id][key]) };
};
const LEARNS = ['9M'];
const OUT = { tier: 'Illegal', doublesTier: 'Illegal', natDexTier: 'Illegal', isNonstandard: 'Past' };

/** What is ours in a mod that is carried whole: who isn't in it does not exist, and `patch`. */
function applyOfficial(dex, id) {
	const { Pokedex, FormatsData } = dex.dataCache;
	const [tier] = RULESETS[id].tiers;
	const theirs = new Set(newIn(Pokedex));
	for (const mon of Object.keys(Pokedex)) FormatsData[mon] = theirs.has(mon) ? { tier, doublesTier: tier, natDexTier: tier } : OUT;
	code(id).patch(dex.dataCache, change);
}

/** Lay a ruleset over its mod's tables. They hold the ninth generation's entries by reference: replaced, never edited. */
function apply(dex, id) {
	const { learn, from = [], without = [] } = RULESETS[id];
	const it = data(id);
	const tables = dex.dataCache;
	const { Pokedex, FormatsData, Learnsets, Abilities, Moves, Items } = tables;
	const { ABILITIES = {}, MOVES = {}, ITEMS = () => ({}), patch } = code(id);

	const tierOf = {};
	for (const tier in it.tiers) for (const mon of words(it.tiers[tier])) tierOf[mon] = tier;

	// The Fangames section's that it has: the same data and code as there.
	for (const game of from) {
		const { species, learnsets } = JSON.parse(fs.readFileSync(path.join(__dirname, `partner-${game}.json`), 'utf8'));
		const theirs = require(`./partner-${game}.js`);
		for (const mon in species) {
			if (!tierOf[mon]) continue;
			Pokedex[mon] = species[mon];
			const learnset = {};
			for (const moves of Object.values(learnsets[mon])) for (const move of words(moves)) learnset[move] = LEARNS;
			Learnsets[mon] = { learnset };
			for (const ability of Object.values(species[mon].abilities).map(toID)) if ((theirs.ABILITIES || {})[ability]) Abilities[ability] = { ...theirs.ABILITIES[ability], gen: 9 };
			for (const move in learnset) if (theirs.MOVES[move]) Moves[move] = { priority: 0, target: 'normal', secondary: null, ...theirs.MOVES[move], gen: 9 };
		}
	}

	for (const mon in it.own) {
		const [from, row] = it.own[mon];
		const { otherFormes, formeOrder, cosmeticFormes, prevo, evoLevel, tags, ...like } = Pokedex[from];
		Pokedex[mon] = { ...like, ...row, gen: 9 };
		Learnsets[mon] = Learnsets[from];
	}

	for (const mon of Object.keys(Pokedex)) {
		const s = Pokedex[mon];
		if (s.isCosmeticForme) continue; // it is its base species, and a row of its own here would take its abilities away
		const tier = tierOf[mon] || (s.battleOnly && !/(^|-)(Mega|Primal|Gmax)/.test(s.forme) && tierOf[toID([s.battleOnly].flat()[0])]);
		if (!tier) { FormatsData[mon] = OUT; continue; }
		const { doublesTier } = FormatsData[mon] || {};
		FormatsData[mon] = { tier, natDexTier: tier, doublesTier: !doublesTier || doublesTier === 'Illegal' ? '(DUU)' : doublesTier };
		if (it.species[mon]) Pokedex[mon] = { ...s, ...it.species[mon] };
	}

	// A movepool, put together when somebody asks for it. What the ninth generation has not is learned by machine: how
	// is not the question here.
	for (const mon of Object.keys(Learnsets)) {
		if (!tierOf[mon] || !Learnsets[mon].learnset) continue;
		const plain = Learnsets[mon];
		const [came, went] = (it.learnsets[mon] || []).map(words);
		let made = null;
		Object.defineProperty(Learnsets, mon, { enumerable: true, configurable: true, get() {
			if (made && made.deref()) return made.deref();
			const { learnset } = plain;
			const native = move => learnset[move].some(how => how[0] === '9');
			// (An event alone does not put it into Scarlet and Violet: Meltan.)
			const all = learn === 'all' || !Object.values(learnset).some(from => from.some(how => /^9[^S]/.test(how)));
			const now = {};
			for (const move in learnset) {
				if (went && went.includes(move)) continue;
				if (all && !native(move)) now[move] = LEARNS; else if (native(move)) now[move] = learnset[move];
			}
			for (const move of came || []) now[move] = LEARNS;
			const row = { ...plain, learnset: now };
			made = new WeakRef(row);
			return row;
		} });
	}

	for (const move of words(it.back)) Moves[move] = { ...Moves[move], isNonstandard: null };
	for (const move in it.moves) Moves[move] = { ...Moves[move], ...it.moves[move] };
	for (const item of words(it.items)) Items[item] = { ...Items[item], isNonstandard: null };
	for (const [item, stone] of Object.entries(Items)) {
		const into = stone.megaStone ? Object.values(stone.megaStone) : stone.isPrimalOrb ? stone.itemUser.map(name => `${name}-Primal`) : [];
		if (into.length && stone.isNonstandard && into.some(name => tierOf[toID(name)])) Items[item] = { ...stone, isNonstandard: null };
	}
	const fresh = (table, entries, row) => {
		for (const what in entries) {
			if (without.includes(what)) continue;
			if (Object.prototype.hasOwnProperty.call(table, what)) throw new Error(`ruleset: there is already ${what}`);
			table[what] = row(entries[what]);
		}
	};
	fresh(Abilities, ABILITIES, a => ({ ...a, gen: 9 }));
	fresh(Moves, MOVES, m => ({ priority: 0, target: 'normal', secondary: null, ...m, gen: 9 }));
	fresh(Items, ITEMS(Items), i => ({ ...i, gen: 9 }));
	if (patch) patch(tables, change);
}

/** The generations between a ruleset's and the ninth that its mod brought into memory, which go with it: { gen5pokemmo: ['gen5', ...] }. */
const brought = {};
const broughtBy = id => {
	const { dexes } = sim();
	if (dexes[modOf(id)].dataCache) return;
	brought[id] = [];
	for (let gen = genOf(id); gen < 9; gen++) if (!dexes[`gen${gen}`].dataCache) brought[id].push(`gen${gen}`);
};

/** A ruleset's mod, for the file scripts/setup-config.js writes. */
exports.scripts = id => {
	const { POKEMON } = require('./partner.js').parts;
	const { written } = RULESETS[id];
	const { apply: lay, ACTIONS, POKEMON: own, FIELD, BATTLE } = genOf(id) < 9 || written ? code(id) : {};
	const theirs = RULESETS[id].official ? require(`../mods/${modOf(id)}/official.js`).Scripts : {};
	return {
		gen: genOf(id),
		inherit: `gen${genOf(id)}`,
		...theirs,
		// Read when the mod is being loaded, before its parents are: the moment to see who is there already.
		get init() {
			require('./partner-older.js').mark();
			broughtBy(id);
			return function () { if (lay) lay(this, sim(), data(id), change); else (RULESETS[id].official ? applyOfficial : apply)(this, id); };
		},
		...(ACTIONS ? { actions: ACTIONS } : {}),
		...BATTLE,
		...(FIELD ? { field: FIELD } : {}),
		pokemon: { ...theirs.pokemon, ...POKEMON, ...own },
	};
};

const tiersOf = id => RULESETS[id].tiers || TIERS;
/** Why a Pokemon may not play in one of a ruleset's formats, or ''. `as`: what it turns into with what it holds. */
function refused(id, format, species, as = species) {
	const { cap, ban = '', megas: allowed = [] } = spec(id, format);
	const rank = tier => tiersOf(id).indexOf(tier);
	const name = `${RULESETS[id].name} ${format}`.trim();
	if (rank(species.tier) < 0) return `${species.name} is not in ${RULESETS[id].name}.`;
	const out = words(ban);
	if (out.includes(species.id) || out.includes(toID(species.baseSpecies))) return `${species.name} is banned in ${name}.`;
	if (!cap) return '';
	for (const mon of new Set([species, as])) {
		if (allowed.includes(mon.id) || rank(mon.tier) >= rank(cap)) continue;
		return `${mon.name} is ${mon.tier} in ${RULESETS[id].name}, which is above ${name}.`;
	}
	return '';
}
/** What a Pokemon is once it holds this: its Mega or Primal. */
const turnsInto = (dex, species, item) => {
	const into = item.megaStone ? item.megaStone[species.name] || item.megaStone[species.baseSpecies] : item.isPrimalOrb && item.itemUser.includes(species.baseSpecies) ? `${species.baseSpecies}-Primal` : '';
	return into ? dex.species.get(into) : species;
};

exports.RULESETS = RULESETS;
exports.TIERS = TIERS;
exports.genOf = genOf;
exports.modOf = modOf;
exports.nameOf = nameOf;
exports.spec = spec;
exports.data = data;
exports.code = code;
exports.tiersOf = tiersOf;
/** Which ruleset a format is of, by its name or id, or null. */
exports.rulesetOf = format => of(format)[0] || null;
exports.isFormat = format => !!of(format)[0];
exports.formatIds = id => Object.keys(FORMATS).filter(format => FORMATS[format][0] === id);
exports.refused = refused;

exports.loaded = () => Object.keys(RULESETS).filter(id => sim().dexes[modOf(id)] && sim().dexes[modOf(id)].dataCache);
/** Let go of those nobody plays (`playing`: the ids of those somebody does), and of the generations that came with them unless `used`. A battle still on keeps its own. */
exports.forget = (playing = [], used = () => false) => {
	const { dexes, ModdedDex } = sim();
	const gone = exports.loaded().filter(id => !playing.includes(id));
	for (const id of gone) {
		dexes[modOf(id)] = new ModdedDex(modOf(id));
		for (const gen of brought[id] || []) if (!used(gen)) dexes[gen] = new ModdedDex(gen);
		if (!RULESETS[id].official) continue;
		// Showdown lays the generation into the very tables of a mod's files: read anew the next time.
		require('./partner-older.js').unload(modOf(id));
	}
	return gone;
};

/**
 * What the bot's team builder chooses from (src/teambuilder.js): the tier played and those just under it. The
 * whole ruleset at once would cost its process more, for Pokemon it would not pick.
 */
exports.draw = format => {
	const [id, name] = of(format);
	const { cap = 'OU' } = spec(id, name);
	const { tiers } = data(id);
	const order = tiersOf(id);
	const first = order.indexOf(cap);
	const out = [];
	for (let i = first; i < order.length && (out.length < 150 || i < first + 3); i++) {
		if (cap !== 'LC' && order[i] === 'LC') break;
		out.push(...words(tiers[order[i]]));
	}
	return out;
};

/** For the bot too: { species: stone }, the Megas that may play in a format; none where they are not let in. */
exports.stonesOf = format => {
	const [id, name] = of(format);
	const dex = sim().mod(modOf(id));
	const out = {};
	for (const { name: stone, megaStone } of dex.items.all()) {
		for (const [base, mega] of Object.entries(megaStone || {})) {
			const into = dex.species.get(mega);
			if (tiersOf(id).includes(into.tier) && !refused(id, name, dex.species.get(base), into)) out[dex.species.get(base).id] = stone;
		}
	}
	return out;
};

/** A section's formats, for config/custom-formats.js: at the end of Fangames, and Partner. On the ladder, but for a Custom Game. */
exports.formats = (section = 'Fangames') => Object.keys(RULESETS).filter(id => (RULESETS[id].section || 'Fangames') === section).flatMap(id => (
	Object.keys(RULESETS[id].formats).map(format => {
		const { rules, bans = [], unbans, doubles, custom, team, cap = 'OU' } = spec(id, format);
		const order = tiersOf(id);
		const under = n => order[order.indexOf(cap) + n];
		return {
			name: nameOf(id, format),
			mod: modOf(id),
			desc: `${RULESETS[id].about}${order === TIERS ? ', and tiers of its own' : ''}.${custom ? ' Unranked.' : ''}`,
			...(RULESETS[id].written ? code(id).FORMAT : {}),
			...(team ? { team } : {}),
			ruleset: rules,
			...(bans.length ? { banlist: bans } : {}),
			...(unbans ? { unbanlist: unbans } : {}),
			...(doubles ? { gameType: 'doubles' } : {}),
			...(custom ? { debug: true, battle: { trunc: Math.trunc } } : {}),
			...(custom ? { ladder: false, searchShow: false, rated: false } : { searchShow: true, rated: true }),
			challengeShow: true,
			tournamentShow: !custom,
			fanGame: id, // read by the bot's team builder too (fangame.js answers for these as well)
			tierWeights: { [cap]: 4, ...(under(1) ? { [under(1)]: 3 } : {}), ...(under(2) ? { [under(2)]: 2 } : {}) }, // how often it draws from which tier
			...(custom || team ? {} : {
				onValidateSet(set) {
					const species = this.dex.species.get(set.species);
					const item = this.dex.items.get(set.item);
					const problems = [];
					const not = species.exists && refused(id, format, species, turnsInto(this.dex, species, item));
					if (not) problems.push(not);
					return problems;
				},
			}),
		};
	})
));
