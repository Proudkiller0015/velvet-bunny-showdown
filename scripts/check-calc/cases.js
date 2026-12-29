'use strict';
/**
 * The fights scripts/check-calc.js asks about. Everything a ruleset has takes part, each in fights that give
 * it a chance to matter: every Pokemon attacking and defending, every damaging move, every ability and item
 * on both sides, every weather, terrain, screen and Field. The same number always makes the same fights.
 */

/** A small generator (mulberry32): the same seed, the same fights. */
function dice(seed) {
	let a = seed >>> 0;
	const next = () => {
		a = (a + 0x6D2B79F5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	return { next, one: list => list[Math.floor(next() * list.length)], chance: p => next() < p, upTo: n => Math.floor(next() * n) };
}

/**
 * Moves whose damage depends on what happened earlier in the battle (damage taken, turns, layers), on luck
 * alone, or on another move: neither calculator is told of that, and there is no one answer.
 */
const NO_ONE_ANSWER = ['counter', 'mirrorcoat', 'metalburst', 'comeuppance', 'bide', 'magnitude', 'present', 'psywave', 'beatup', 'metronome', 'copycat', 'mefirst', 'sleeptalk', 'assist', 'mirrormove',
	'naturepower', 'snatch', 'struggle', 'spitup', 'belch', 'pollenpuff', 'fling', 'ficklebeam', 'triplekick', 'doubleshock', 'burnup', 'lastresort', 'snore', 'grudge', 'uproar', 'round', 'fusionbolt', 'fusionflare', 'echoedvoice', 'furycutter', 'iceball', 'rollout', 'ragefist'];
const NOT_NOW = ['Imposter', "Queen's Morph", 'Truant', 'Lazy'];

exports.make = (ruleset, dex, info, { seed = 1, size = 1, only } = {}) => {
	const roll = dice(seed);
	const cases = [];
	const cap = thing => ['CAP', ...(ruleset === 'official' ? ['Custom'] : [])].includes(thing.isNonstandard) || (!info.past && (['Past', 'Future', 'LGPE', 'Gigantamax'].includes(thing.isNonstandard) || thing.gen > info.gen));
	// (In a game's own format the official Pokemon are its own too: it changed them.)
	const own = thing => (!info.past ? true : ruleset === 'fangames' ? thing.game || thing.num < 0 : ruleset === 'rp' ? thing.num < 0 : false);
	const outside = s => info.past && !['rp', 'fangames', 'official'].includes(ruleset) && s.natDexTier === 'Illegal'; // not in that ruleset, and not on the page
	const species = dex.species.all().filter(s => s.exists && !cap(s) && !outside(s) && !s.isCosmeticForme && !/Gmax$/.test(s.forme) && s.baseStats.hp > 1 && !/Totem|Starter|^Pikachu-|Eternamax/.test(s.name));
	const attacks = dex.moves.all().filter(m => m.exists && !cap(m) && m.category !== 'Status' && !m.isZ && !m.isMax && !m.realMove && !NO_ONE_ANSWER.includes(m.id) && !m.ohko);
	const abilities = dex.abilities.all().filter(a => a.exists && !cap(a) && a.id !== 'noability');
	const items = dex.items.all().filter(i => i.exists && !cap(i));
	const holders = {};
	for (const s of species) for (const ability of Object.values(s.abilities)) (holders[ability] = holders[ability] || []).push(s);
	const mine = species.filter(own);
	const some = () => (mine.length && roll.chance(0.5) ? roll.one(mine) : roll.one(species));
	const natures = ['Adamant', 'Modest', 'Bold', 'Calm', 'Jolly', 'Timid', 'Serious', 'Brave', 'Quiet'];
	const evs = () => ({ hp: roll.one([0, 4, 252]), atk: roll.one([0, 100, 252]), def: roll.one([0, 4, 252]), spa: roll.one([0, 100, 252]), spd: roll.one([0, 4, 252]), spe: roll.one([0, 60, 252]) });
	const mon = (s, more = {}) => ({ species: s.name, ability: roll.one(Object.values(s.abilities)), nature: roll.one(natures), evs: evs(), gender: s.gender || roll.one(['M', 'F']), ...(info.level ? { level: info.level } : {}), ...more });
	/** An attack that suits it: of its own types more often than not. */
	const attack = s => {
		const suits = attacks.filter(m => s.types.includes(m.type));
		return (suits.length && roll.chance(0.6) ? roll.one(suits) : roll.one(attacks)).name;
	};
	const add = (about, name, c) => {
		// One that becomes its foe on coming in has not got the move any more; a lazy one loafs about first.
		if (NOT_NOW.includes(c.attacker.ability)) return;
		if (only && !only.includes(about)) return;
		cases.push({ about, name, ...c });
	};
	const times = n => Array.from({ length: Math.max(1, Math.round(n * size)) }, (_, i) => i);

	for (const s of species) {
		if (!own(s) && ruleset !== 'official' && !roll.chance(0.25 * size)) continue;
		add('Pokemon', s.name, { attacker: mon(s), defender: mon(some()), move: attack(s) });
		add('Pokemon', s.name, { attacker: mon(some()), defender: mon(s), move: roll.one(attacks).name });
	}
	for (const m of attacks) {
		for (const i of times(own(m) ? 4 : 1)) add('moves', m.name, { attacker: mon(some()), defender: mon(some()), move: m.name, crit: i === 1 });
	}
	const state = i => ({
		...(i % 4 === 1 ? { status: roll.one(['brn', 'psn', 'tox', 'par']) } : {}), ...(i % 3 === 1 ? { hp: roll.one([0.25, 0.5, 0.75]) } : {}),
		...(i % 5 === 2 ? { boosts: { atk: roll.one([-1, 1, 2]), spa: roll.one([-1, 1, 2]), def: roll.one([-1, 0, 1]), spd: roll.one([-1, 0, 1]) } } : {}),
	});
	const weathers = info.weathers;
	const terrains = info.terrains;
	const around = i => ({ ...(i % 4 === 3 ? { weather: roll.one(weathers) } : {}), ...(i % 5 === 3 ? { terrain: roll.one(terrains) } : {}), ...(i % 7 === 4 ? { crit: true } : {}) });
	for (const a of abilities) {
		const with_ = holders[a.name] || [roll.one(species)];
		for (const i of times(own(a) ? 10 : 4)) {
			const s = roll.one(with_);
			add('abilities', a.name, { attacker: mon(s, { ability: a.name, ...state(i) }), defender: mon(some(), state(i + 1)), move: attack(s), ...around(i) });
		}
		for (const i of times(own(a) ? 6 : 3)) add('abilities', a.name, { attacker: mon(some(), state(i + 2)), defender: mon(roll.one(with_), { ability: a.name, ...state(i) }), move: roll.one(attacks).name, ...around(i) });
	}
	const plain = item => !/ite( [XYZ])?$|ium Z$/.test(item.name) || item.game;
	for (const item of items) {
		if (!plain(item) && !own(item)) continue;
		const users = (item.itemUser || []).map(name => dex.species.get(name)).filter(s => s.exists && !cap(s) && !outside(s));
		const formes = item.megaStone ? Object.values(item.megaStone).map(name => dex.species.get(name)).filter(s => s.exists && !cap(s) && !outside(s)) : [];
		for (const i of times(own(item) ? 6 : 2)) {
			const s = formes.length ? roll.one(formes) : users.length ? roll.one(users) : some();
			if (i % 3 !== 2) add('items', item.name, { attacker: mon(s, { item: item.name, ...state(i) }), defender: mon(some()), move: attack(s), ...around(i) });
			else add('items', item.name, { attacker: mon(some()), defender: mon(s, { item: item.name, ...state(i) }), move: roll.one(attacks).name, ...around(i) });
		}
	}
	for (const weather of weathers) for (const i of times(info.newWeathers.includes(weather) ? 60 : 20)) add('weathers', weather, { attacker: mon(some(), state(i)), defender: mon(some()), move: roll.one(attacks).name, weather });
	for (const terrain of terrains) for (const i of times(info.newTerrains.includes(terrain) ? 60 : 20)) add('terrains', terrain, { attacker: mon(some(), state(i)), defender: mon(some()), move: roll.one(attacks).name, terrain });
	for (const id of [...info.sides, 'reflect', 'lightscreen', 'auroraveil', 'on:charge', 'on:helpinghand', 'on:foresight']) {
		for (const i of times(12)) {
			const what = id.startsWith('on:') ? { volatiles: [id.slice(3)] } : { side: [id] };
			const onAttacker = ['on:charge', 'on:helpinghand', 'on:wickedenergy', 'on:zealousdance', 'on:electrify'].includes(id) || (i % 4 === 3 && !id.startsWith('on:'));
			add('conditions', id, { attacker: mon(some(), onAttacker ? what : {}), defender: mon(some(), onAttacker ? {} : what), move: roll.one(attacks).name });
		}
	}
	for (const room of ['gravity', 'wonderroom', 'magicroom']) for (const i of times(12)) add('conditions', room, { attacker: mon(some(), i % 2 ? { item: 'Life Orb' } : {}), defender: mon(some()), move: roll.one(attacks).name, rooms: [room] });
	// (The fan games' formats have the Terastal Clause.)
	if (ruleset !== 'fangames' && info.gen > 8) for (const type of dex.types.all().filter(t => !t.isNonstandard && t.name !== 'Stellar')) for (const i of times(4)) {
		const tera = { tera: type.name };
		add('Tera', type.name, { attacker: mon(some(), tera), defender: mon(some()), move: i % 2 ? 'Tera Blast' : attack({ types: [type.name] }), tera: true });
	}
	for (const place of info.places || []) {
		const field = info.FIELDS[place];
		// What the Field speaks of by name, and then anything.
		const spoken = [...Object.keys(field.power || {}), ...Object.keys(field.moves || {})].map(id => dex.moves.get(id)).filter(m => attacks.some(a => a.id === m.id));
		const able = [...Object.keys(field.active || {}), ...Object.keys(field.entry || {})].map(id => dex.abilities.get(id).name);
		for (const m of spoken) add('Fields', field.name, { attacker: mon(some()), defender: mon(some()), move: m.name, place });
		for (const ability of able) if (holders[ability]) {
			const s = roll.one(holders[ability]);
			add('Fields', field.name, { attacker: mon(s, { ability }), defender: mon(some()), move: attack(s), place });
		}
		for (const i of times(40)) add('Fields', field.name, { attacker: mon(some(), state(i)), defender: mon(some()), move: roll.one(attacks).name, place, ...(i % 6 === 5 ? { weather: roll.one(weathers) } : {}) });
	}
	for (const i of times(120)) add('doubles', 'doubles', { attacker: mon(some(), state(i)), defender: mon(some()), move: roll.one(attacks.filter(m => i % 2 || /^allAdjacent/.test(m.target))).name, doubles: true });
	return cases;
};
