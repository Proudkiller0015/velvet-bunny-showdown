'use strict';
/**
 * Fangames, PokeMMO: the online game of the first five generations, in its own numbers. What of it is more than
 * a number, and how its tables are laid (ruleset-pokemmo.json, by scripts/import-pokemmo.js; ruleset.js asks here).
 *
 * Credit: the PokeMMO team, and those who play it on Showdown, for what they have public:
 *   - luizxd0/pokemon-showdown-client, its `pokemmo-data`: who has which stats and abilities, learns what and is
 *     in which tier, and what moves, abilities and items are there;
 *   - PokeMMO-Showdown/mmoshowdown-damage-calc (MIT): how its damage is worked out.
 * Facts from both; the code is ours, or Showdown's own.
 *
 * How it was decided. The round of battle is the fifth generation's, as in the calculator: no Fairy, Steel resists
 * Dark and Ghost, a burn takes 1/8, a Gem gives 1.5x. A move, an ability and an item are what they are today, as in
 * those tables, but for the few in OLD. And from the calculator, else from the players' own teams:
 *   - a critical hit is 1.5x, paralysis halves Speed, screens in doubles are today's, a burn does not weaken Facade;
 *   - Sand Force is 1.5x; Outrage has 90 power;
 *   - weather an ability brings lasts five turns, or eight with its rock, as theirs carry one.
 */

const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const words = text => (text || '').split(' ').filter(Boolean);

/** Moves that are still the fifth generation's: Knock Off with 20 power and nothing more, no Fairy. */
const LATER_MOVES = ['snowscape'];
const OLD = ['knockoff', 'charm', 'sweetkiss', 'moonlight', 'naturepower'];
/** Items of later generations that it has, and items that are still the fifth's. */
const LATER = words('assaultvest clearamulet covertcloak ejectpack heavydutyboots loadeddice luminousmoss punchingglove roomservice safetygoggles snowball throatspray weaknesspolicy');
const OLD_ITEMS = /gem$|^souldew$/;
/** Who brings which weather. */
const WEATHER = { drizzle: 'raindance', drought: 'sunnyday', sandstream: 'sandstorm', snowwarning: 'snowscape' };

/** The last move and ability of the fifth generation, by number. */
const LAST = { Moves: 559, Abilities: 164 };
const later = (entry, table) => entry.gen > 5 || entry.num > LAST[table];
/** Today's entry of something, there for this generation; its text too, asked for when it is read. */
const today = (sim, table, what, now = {}, text = said => said) => {
	const entry = sim.data[table][what];
	return {
		...entry, ...now, ...(later(entry, table) ? { gen: 5 } : {}), isNonstandard: null,
		get shortDesc() { return text(sim[table.toLowerCase()].get(what).shortDesc); },
		get desc() { return text(sim[table.toLowerCase()].get(what).desc); },
	};
};

/** Lay it over the fifth generation's tables: entries are replaced, never edited, as they are the generation's too. */
function apply(dex, sim, it, change) {
	const { Pokedex, FormatsData, Learnsets, Abilities, Moves, Items, Conditions } = dex.dataCache;
	const tierOf = {};
	for (const tier in it.tiers) for (const mon of words(it.tiers[tier])) tierOf[mon] = tier;
	const doubles = words(it.doubles);

	for (const mon of Object.keys(Pokedex)) {
		const s = Pokedex[mon];
		if (s.isCosmeticForme) continue; // it is what its Pokemon is
		const tier = tierOf[mon] || (s.battleOnly && !/^(Mega|Primal|Gmax)/.test(s.forme) && tierOf[toID([s.battleOnly].flat()[0])]);
		if (!tier) { FormatsData[mon] = { tier: 'Illegal', doublesTier: 'Illegal', natDexTier: 'Illegal', isNonstandard: 'Past' }; continue; }
		FormatsData[mon] = { tier, doublesTier: doubles.includes(mon) ? 'DUber' : '(DUU)', natDexTier: tier, isNonstandard: null, unreleasedHidden: false };
		if (it.species[mon]) Pokedex[mon] = { ...s, ...it.species[mon] };

		const { learnset = it.learnsets[mon] && {} } = Learnsets[mon] || {}; // (Deoxys' and other formes have one of their own there)
		if (!learnset) continue;
		const [came, went] = (it.learnsets[mon] || []).map(words);
		// Put together when it is asked for. All by machine: how a move is learned is not the question here.
		let made = null;
		Object.defineProperty(Learnsets, mon, { enumerable: true, configurable: true, get() {
			if (made && made.deref()) return made.deref();
			const moves = Object.keys(learnset).filter(move => learnset[move].some(how => +how[0] <= 5) && !(went && went.includes(move))).concat(came || []);
			const row = { learnset: Object.fromEntries(moves.map(move => [move, ['5M']])) };
			made = new WeakRef(row);
			return row;
		} });
	}

	const own = { outrage: { basePower: 90 }, allyswitch: { priority: 1 } };
	for (const [move, entry] of Object.entries(sim.data.Moves)) {
		if (OLD.includes(move) || entry.num < 1 || (later(entry, 'Moves') && !LATER_MOVES.includes(move))) continue;
		Moves[move] = today(sim, 'Moves', move, own[move]);
	}
	const { getHiddenPower } = dex;
	dex.getHiddenPower = ivs => ({ ...getHiddenPower.call(dex, ivs), power: 60 });
	// (The engine asks for the eighth generation there.)
	Moves.toxic.onModifyMove = (move, pokemon) => { if (pokemon.hasType('Poison')) move.accuracy = true; };

	const has = new Set(Object.keys(tierOf).flatMap(mon => Object.values(Pokedex[mon].abilities).map(toID)));
	for (const ability of has) Abilities[ability] = today(sim, 'Abilities', ability);
	Abilities.sandforce = today(sim, 'Abilities', 'sandforce', {}, said => said.replace('1.3', '1.5'));
	change(Abilities, 'sandforce', 'onBasePower', () => function (basePower, attacker, defender, move) {
		if (this.field.isWeather('sandstorm') && ['Rock', 'Ground', 'Steel'].includes(move.type)) return this.chainModify(1.5);
	});
	for (const ability in WEATHER) {
		change(Abilities, ability, 'onStart', theirs => function (...args) {
			if (this.field.weather !== WEATHER[ability]) return theirs.apply(this, args); // what is there already goes on
		});
	}

	for (const item in Items) {
		const { gen, isNonstandard } = Items[item];
		if (LATER.includes(item) || (!OLD_ITEMS.test(item) && !isNonstandard && gen <= 5)) Items[item] = today(sim, 'Items', item);
	}

	Conditions.par = { ...Conditions.par, onModifySpe: sim.data.Conditions.par.onModifySpe };
	for (const weather of [...Object.values(WEATHER), 'hail']) {
		change(Conditions, weather, 'onFieldStart', theirs => function (...args) {
			const { duration } = this.effectState;
			theirs.apply(this, args);
			this.effectState.duration = duration; // the engine makes an ability's last for good in this generation
		});
	}
}

/** The engine's own, called with what is different here. */
const ACTIONS = {
	modifyDamage(baseDamage, pokemon, target, move, ...rest) {
		move.critModifier ||= 1.5;
		const theirs = Object.getPrototypeOf(this).modifyDamage;
		const { status } = pokemon;
		if (move.id === 'facade' && status === 'brn') pokemon.status = '';
		try {
			return theirs.call(this, baseDamage, pokemon, target, move, ...rest);
		} finally {
			pokemon.status = status;
		}
	},
};

module.exports = { apply, ACTIONS, words };
