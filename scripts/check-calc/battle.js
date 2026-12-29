'use strict';
/**
 * The server's answer, for scripts/check-calc.js: a real battle in one of its formats, in which the attacker
 * chooses its move and the defender Splash, for which it has to recharge, played once for each damage roll. Nothing is asked of the damage
 * formula directly: a move that takes a turn to charge, hits twice or lands two turns later does so here.
 *
 * Only luck is taken out. Every move hits, a chance comes up when it is certain, and the damage roll, which
 * the engine draws in `randomizer` and nowhere else, is the one asked for.
 */
const path = require('path');
const { Battle, Dex } = require(path.join(__dirname, '..', '..', 'node_modules', 'pokemon-showdown'));
const partner = require(path.join(__dirname, '..', '..', 'data', 'velvet', 'partner.js'));
require(path.join(__dirname, '..', '..', 'data', 'velvet', 'fangame.js')); // (its Fields formats are among partner.js's)
const { RULESETS } = require('../calc-engine/rulesets.js');

/** Where a ruleset is played. */
const FORMATS = { ...Object.fromEntries(Object.entries(RULESETS).map(([id, { formats }]) => [id, formats[0]])), official: 'gen9customgame', fangames: partner.formatId(), fields: partner.FIELDS_FORMAT };
const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const FULL = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };

const setOf = (mon, moves) => ({
	name: '', species: mon.species, item: mon.item || '', ability: mon.ability || 'No Ability', moves, nature: mon.nature || 'Serious', gender: mon.gender || '',
	level: mon.level || 100, evs: { ...NONE, ...mon.evs }, ivs: { ...FULL, ...mon.ivs }, happiness: moves[0] === 'Frustration' ? 0 : 255, teraType: mon.tera || undefined,
});

/** The battle after the first Pokemon came out and what the case says is there is there. */
function begin(ruleset, c, roll, reply = 'splash') {
	const id = FORMATS[c.place ? 'fields' : ruleset];
	const format = Object.assign(Object.create(Dex.formats.get(id)), c.doubles ? { gameType: 'doubles' } : {});
	// (Asked without a Field, a format fought on them has none.)
	if (!c.place && partner.FIELDS_FORMATS.includes(id)) format.onBegin = format.onBattleStart = undefined;
	const b = new Battle({ format, formatid: format.id, seed: [1, 2, 3, 4] });
	b.randomizer = damage => b.trunc(b.trunc(damage * roll) / 100);
	b.randomChance = (a, of) => (b.effect.id === 'confusion' ? b.gen < 7 : of === 100 || a >= of);
	b.random = (from, to) => (from === undefined ? 0 : to === undefined ? from - 1 : from);
	b.sample = list => (list.length === 20 || list.length === 8 && list[7] === 5 ? 3 : list[0]); // two to five hits: three
	const beside = c.doubles ? [setOf({ species: 'Chansey' }, ['splash'])] : [];
	b.setPlayer('p1', { team: [setOf(c.attacker, [c.move]), ...beside] });
	b.setPlayer('p2', { team: [setOf(c.defender, [reply]), ...beside] });
	if (b.requestState === 'teampreview') {
		if (c.place) b.choose('p1', `field ${c.place}`);
		b.makeChoices('default', 'default');
	}
	const [me, foe] = [b.p1.active[0], b.p2.active[0]];
	// A Silvally-Dragon with no Memory is a Normal type here, and a Dragon in a calculator: it is meant as what it is called.
	for (const [mon, pokemon] of [[c.attacker, me], [c.defender, foe]]) {
		const species = b.dex.species.get(mon.species);
		if (!['Arceus', 'Silvally'].includes(species.baseSpecies) || !species.requiredItems || species.requiredItems.includes(mon.item)) continue;
		pokemon.setType(species.types, true);
		const { getTypes } = pokemon;
		pokemon.getTypes = function (...how) { return this.terastallized ? getTypes.apply(this, how) : this.types.slice(); };
	}
	b.came = { weather: b.field.weather, terrain: b.field.terrain };
	if (c.weather) { b.field.clearWeather(); b.field.setWeather(c.weather, foe); }
	if (c.terrain) { b.field.clearTerrain(); b.field.setTerrain(c.terrain, foe); }
	for (const room of c.rooms || []) b.field.addPseudoWeather(room, foe);
	for (const [mon, pokemon, other] of [[c.attacker, me, foe], [c.defender, foe, me]]) {
		for (const condition of mon.side || []) pokemon.side.addSideCondition(condition, pokemon, b.dex.getActiveMove(condition));
		for (const volatile of mon.volatiles || []) pokemon.addVolatile(volatile, other, b.dex.getActiveMove('tackle'));
		if (mon.boosts) for (const stat of Object.keys(mon.boosts)) pokemon.boosts[stat] = Math.max(-6, Math.min(6, pokemon.boosts[stat] + mon.boosts[stat]));
		if (mon.hp) pokemon.hp = Math.max(1, Math.floor(pokemon.maxhp * mon.hp));
		// A Berry for low HP was eaten when it got low: its stage is among the boosts, or it isn't there.
		const { eatItem } = pokemon;
		pokemon.eatItem = function (...how) { return b.event && b.event.id === 'Update' ? false : eatItem.apply(this, how); };
		if (mon.status) { pokemon.status = mon.status; pokemon.statusState = b.initEffectState({ id: mon.status, target: pokemon, stage: 0 }); }
	}
	return b;
}

/** For one roll: the damage of each hit, and why not if there is none. */
function play(ruleset, c, roll, reply) {
	const b = begin(ruleset, c, roll, reply);
	const [me, foe] = [b.p1.active[0], b.p2.active[0]];
	const hits = [];
	// It does nothing with its turn: a Splash would make a Protean Pokemon a Normal type.
	if (!reply) foe.addVolatile('mustrecharge');
	// Nor is it the form its Splash would call for (Insurgence's Eevee-Mega).
	const { willMove } = b.queue;
	b.queue.willMove = function (pokemon) { return pokemon === foe && b.effect.id === 'proteanmaxima' ? null : willMove.call(this, pokemon); };
	const { getDamage } = b.actions;
	b.actions.getDamage = function (source, target, move, ...rest) {
		// (What a condition of a turn is asked about is there, whoever was faster.)
		if (source === me && target === foe) for (const id of c.defender.volatiles || []) if (!foe.volatiles[id]) foe.addVolatile(id, me, move);
		const damage = getDamage.call(this, source, target, move, ...rest);
		if (source === me && target === foe && typeof damage === 'number') hits.push(damage);
		return damage;
	};
	// What takes a part of it as it is dealt counts too, if it stands.
	const { spreadDamage } = b;
	b.spreadDamage = function (damage, targets, source, effect, ...rest) {
		const dealt = spreadDamage.call(this, damage, targets, source, effect, ...rest);
		const at = targets ? targets.indexOf(foe) : -1;
		if (at >= 0 && source === me && effect && effect.effectType === 'Move' && foe.hp > 1 && dealt[at] && hits.length && hits[hits.length - 1] === damage[at]) hits[hits.length - 1] = dealt[at];
		return dealt;
	};
	const { useMoveInner } = b.actions;
	b.actions.useMoveInner = function (move, pokemon, ...rest) {
		if (pokemon !== me) return useMoveInner.call(this, move, pokemon, ...rest);
		const active = b.dex.getActiveMove(move);
		if (c.crit) active.willCrit = true;
		return useMoveInner.call(this, active, pokemon, ...rest);
	};
	const say = `move 1${c.tera ? ' terastallize' : ''}${c.doubles && ['normal', 'any', 'adjacentFoe'].includes(b.dex.moves.get(c.move).target) ? ' 1' : ''}${c.doubles ? ', move 1' : ''}`;
	if (!b.choose('p1', say)) { const skip = b.p1.choice.error; b.destroy(); return { skip }; }
	b.choose('p2', c.doubles ? `move 1, move 1` : 'default');
	for (let more = 0; more < 3 && !hits.length && !b.ended && me.hp && foe.hp && b.requestState === 'move'; more++) {
		// Charging, or on its way.
		if (!me.volatiles['twoturnmove'] && !foe.side.slotConditions[0]['futuremove']) break;
		b.makeChoices('default', 'default');
	}
	const out = foe.fainted || foe.hp <= 0;
	b.destroy();
	return { hits, out };
}

/** All sixteen rolls of every hit: [[lowest, ..., highest], ...]. */
exports.ask = (ruleset, c) => {
	let reply;
	const one = play(ruleset, c, 100);
	if (one.skip) return one;
	const move = Dex.forFormat(FORMATS[ruleset]).moves.get(c.move);
	if (!one.hits.length && ['onTry', 'onTryHit', 'onTryMove'].some(key => /willMove/.test(String(move[key])))) {
		// A move that needs its target to be attacking.
		const again = play(ruleset, c, 100, 'swift');
		if (again.hits && again.hits.length) reply = 'swift';
	}
	const rolls = [];
	let out = false;
	for (let roll = 85; roll <= 100; roll++) {
		const played = play(ruleset, c, roll, reply);
		rolls.push(played.hits);
		out = out || played.out;
	}
	const count = Math.max(...rolls.map(hits => hits.length));
	// A strong roll may knock it out before the last hit: the weaker ones say what that does.
	return { hits: Array.from({ length: count }, (_, i) => rolls.map(hits => (i < hits.length ? hits[i] : null))), out };
};
/** What the two bring with them as they come in. */
exports.arrival = (ruleset, c) => {
	const b = begin(ruleset, { ...c, weather: '', terrain: '' }, 100);
	const { came } = b;
	b.destroy();
	return came;
};
/** The battle as it stands before the attack, as somebody who watches it would know it: for the panel. */
exports.now = (ruleset, c) => {
	const b = begin(ruleset, c, 100);
	const { dex } = b;
	const seen = [b.p1.active[0], b.p2.active[0]].map(pokemon => ({
		species: pokemon.species.name, ability: dex.abilities.get(pokemon.ability).name, item: pokemon.item ? dex.items.get(pokemon.item).name : '', hp: pokemon.hp, maxhp: pokemon.maxhp, status: pokemon.status,
		boosts: { ...pokemon.boosts }, stats: { hp: pokemon.maxhp, ...pokemon.storedStats }, volatiles: Object.keys(pokemon.volatiles), gender: pokemon.gender, level: pokemon.level, transformed: pokemon.transformed,
	}));
	const out = { seen, weather: b.field.weather, terrain: b.field.terrain, place: c.place ? dex.conditions.get(c.place).name : '' };
	b.destroy();
	return out;
};
exports.dexOf = ruleset => Dex.forFormat(FORMATS[ruleset]);
exports.FORMATS = FORMATS;
