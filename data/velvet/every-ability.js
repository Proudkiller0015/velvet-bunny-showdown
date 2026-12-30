'use strict';
/**
 * Every Ability, W Seed's (ruleset-mtdl.js): every ability of the main games at once, the bad ones too.
 *
 * Showdown's Shared Power has an ability besides one's own as a volatile condition, "ability:<id>", that the
 * battle asks like any other. These are such conditions too, all of them put on when the holder comes in and taken
 * off when it leaves or faints. They are kept in a place of their own (`pokemon.m.every`), so that the battle needs to go
 * only through those that have an answer to what it asks (`findPokemonEventHandlers`): it asks hundreds of times a turn.
 *
 * What else had to be told about them, in this mod alone: `hasAbility`, that they count; Neutralizing Gas, Air Lock and
 * Cloud Nine, which the battle looks for in the one real ability; and that nothing takes Every Ability away: an ability
 * it is given (Trace, Wandering Spirit, Mummy) comes on top.
 */

const { Dex } = require('../../sim/dex');
const HOLDER = 'everyability';
const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * The ones it hasn't got after all. Imposter: it would turn into the foe on entry and never be a Ferroseed. Klutz: it
 * couldn't use its item (the owner, 30 Dec 2026).
 */
const NOT = ['imposter', 'klutz'];
let all = null;
/** Those of the main games: numbered in Showdown's own list. (No Ability is 0, and what CAP made up is below it.) */
const list = () => (all ||= Object.keys(Dex.data.Abilities).filter(id => Dex.data.Abilities[id].num > 0 && Dex.data.Abilities[id].isNonstandard !== 'CAP' && !NOT.includes(id)));
/** The order they start in: whoever takes the weather or the terrain last has it. (Desolate Land's sun: the owner, 30 Dec 2026. Primordial Sea's rain until then.) */
const LAST = ['deltastream', 'primordialsea', 'desolateland', 'neutralizinggas', 'trace'];
const order = () => [...list().filter(id => !LAST.includes(id)), ...LAST];
/** Those of them that have an answer to what the battle asks (a callback's name). */
const answers = {};
const answering = (dex, callback) => (answers[callback] ||= list().filter(id => dex.abilities.getByID(id)[callback] !== undefined || (callback === 'onSwitchIn' && dex.abilities.getByID(id).onStart !== undefined)));

/** What these lines come to: what each ability says of itself is left out, and of the weather and the terrain only the last word is said. */
function sum(lines, pokemon) {
	const mine = [`${pokemon}`, `${pokemon.side.id}${'abc'[pokemon.position]}: ${pokemon.name}`]; // disguised or not
	const out = [], last = {}, boosts = {};
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (line.startsWith('|split|')) { out.push(line, lines[i + 1], lines[i + 2]); i += 2; continue; }
		const [, kind, who, what, by] = line.split('|');
		if (['-ability', '-activate', '-block', '-fail', '-immune', '-hint', '-message'].includes(kind) && (mine.includes(who) || !/^p\d/.test(who))) continue;
		if (/^-(start|end)$/.test(kind) && mine.includes(who) && /^(ability: )?(Neutralizing Gas|Slow Start|Flash Fire|fallenundefined)$/.test(what)) continue;
		const paradox = /^-(start|end)$/.test(kind) && (/^(protosynthesis|quarkdrive)/.exec(toID(what)) || [])[0];
		if (paradox) { if (kind === '-start') last[`${paradox} ${who}`] = line; else delete last[`${paradox} ${who}`]; continue; }
		if (/^-(weather|fieldstart|fieldend)$/.test(kind)) { last[kind === '-weather' ? 'weather' : 'field'] = line; continue; }
		if (kind === '-start' && what === 'typechange') { last[`type ${who}`] = line; continue; }
		if (/^-(un)?boost$/.test(kind)) {
			const key = `${who}|${what}`;
			boosts[key] = (boosts[key] || 0) + (kind === '-boost' ? +by : -by);
			continue;
		}
		out.push(line);
	}
	for (const key in boosts) if (boosts[key]) out.push(`|-${boosts[key] > 0 ? 'boost' : 'unboost'}|${key}|${Math.abs(boosts[key])}`);
	return [...out, ...Object.values(last)];
}
function quietly(battle, pokemon, work) {
	const from = battle.log.length;
	work();
	battle.log.push(...sum(battle.log.splice(from), pokemon));
}
/** An ability of its as the battle's condition, under Shared Power's name for it. */
function condition(dex, id) {
	const { conditionCache } = dex.conditions;
	const key = `ability:${id}`;
	if (!conditionCache.has(key)) {
		// (The battle's own copy would have no name when it is written into a line.)
		const ability = dex.abilities.getByID(id);
		conditionCache.set(key, Object.freeze(Object.assign(Object.create(Object.getPrototypeOf(ability)), ability, { id: key })));
	}
	return conditionCache.get(key);
}
const put = (battle, pokemon, id) => {
	pokemon.m.every[id] = battle.initEffectState({ id: `ability:${id}`, target: pokemon });
};
const event = (battle, pokemon, id, name) => {
	const effect = condition(battle.dex, id);
	if (effect[`on${name}`] !== undefined) battle.singleEvent(name, effect, pokemon.m.every[id], pokemon);
};
const has = (pokemon, id) => !!(pokemon.m.every && pokemon.m.every[id]);

exports.list = list;
exports.ABILITY = {
	name: 'Every Ability',
	// The disguise is on before anybody sees it.
	onBeforeSwitchIn(pokemon) {
		this.dex.abilities.get('illusion').onBeforeSwitchIn.call(this, pokemon);
	},
	onStart(pokemon) {
		if (!pokemon.illusion) this.add('-ability', pokemon, 'Every Ability');
		this.add('-message', `${list().length} abilities start at once. Nobody has read them all.`);
		quietly(this, pokemon, () => {
			pokemon.m.every = {};
			pokemon.m.given = [];
			for (const id of list()) put(this, pokemon, id);
			for (const id of order()) {
				if (!pokemon.hp) return;
				// Neutralizing Gas ends every disguise it finds. Not its own.
				const { illusion } = pokemon;
				if (id === 'neutralizinggas') pokemon.illusion = null;
				event(this, pokemon, id, 'SwitchIn');
				event(this, pokemon, id, 'Start');
				if (id === 'neutralizinggas') pokemon.illusion = illusion;
			}
		});
	},
	// Desolate Land's sun, once it's out, is there for as long as this is: no Primordial Sea or Delta Stream takes its place.
	onAnySetWeather(target, source, weather) {
		if (this.field.weather === 'desolateland' && weather.id !== 'desolateland') return false;
	},
	onEnd(pokemon) {
		if (!pokemon.m.every) return;
		quietly(this, pokemon, () => {
			for (const id in pokemon.m.every) if (id !== 'illusion') event(this, pokemon, id, 'End');
		});
		pokemon.m.every = null;
	},
	flags: { cantsuppress: 1, failskillswap: 1, failroleplay: 1, noentrain: 1, noreceiver: 1, notrace: 1 },
	rating: 5,
	shortDesc: 'It has every ability of the main games at once, the bad ones too.',
	desc: 'This Pokemon has every ability of the main games at the same time: Wonder Guard, Huge Power and Magic Guard, and Truant, Slow Start and Defeatist as well. Of its weathers it is always the extremely harsh sun that stays, and of its terrains Psychic Terrain. Those made for one Pokemon do nothing. What it copies or is given, such as with Trace, comes on top. Moves that ignore abilities ignore most of it.',
};

/** The engine's functions as they are in this mod. `this` is a Pokemon, and `real` has the engine's own. */
const real = it => Object.getPrototypeOf(it);
exports.POKEMON = {
	hasAbility(ability) {
		if (real(this).hasAbility.call(this, ability)) return true;
		return [ability].flat().some(one => has(this, toID(one))) && !this.ignoringAbility();
	},
	ignoringAbility() {
		if (real(this).ignoringAbility.call(this)) return true;
		if (this.getAbility().flags['cantsuppress'] || this.getAbility().gasproof || this.item === 'abilityshield') return false;
		return this.battle.getAllActive().some(other => other !== this && has(other, 'neutralizinggas') && !other.abilityState.ending);
	},
	setAbility(ability, source, effect, isFromFormeChange, isTransform) {
		const { id, name } = this.battle.dex.abilities.get(ability);
		if (this.ability !== HOLDER) {
			// Nobody else gets it, not by turning into it either: two of them would be too much of a good thing.
			return id === HOLDER ? false : real(this).setAbility.call(this, ability, source, effect, isFromFormeChange, isTransform);
		}
		if (!this.hp || !id || id === HOLDER || !this.m.every || has(this, id)) return false;
		put(this.battle, this, id);
		this.m.given.push(id);
		this.battle.add('-ability', this, name);
		event(this.battle, this, id, 'Start');
		return HOLDER;
	},
};
exports.FIELD = {
	suppressingWeather() {
		return real(this).suppressingWeather.call(this) ||
			this.battle.getAllActive().some(pokemon => (has(pokemon, 'airlock') || has(pokemon, 'cloudnine')) && !pokemon.abilityState.ending);
	},
};
exports.BATTLE = {
	findPokemonEventHandlers(pokemon, callbackName, getKey) {
		const handlers = real(this).findPokemonEventHandlers.call(this, pokemon, callbackName, getKey);
		const { every } = pokemon.m;
		if (!every) return handlers;
		for (const id of [...answering(this.dex, callbackName), ...pokemon.m.given]) {
			const effect = condition(this.dex, id);
			const callback = this.getCallback(pokemon, effect, callbackName);
			if (callback === undefined) continue;
			// At the end of a turn the battle passes over what it doesn't find among the volatile conditions (`fieldEvent`): there the state comes with the callback.
			const residual = callbackName === 'onResidual' && function (...args) {
				if (pokemon.m.every !== every) return;
				this.effectState = every[id];
				return callback.apply(this, args);
			};
			handlers.push(this.resolvePriority({ effect, callback: residual || callback, state: residual ? undefined : every[id], end: null, effectHolder: pokemon }, callbackName));
		}
		return handlers;
	},
};
/** Wandering Spirit swaps abilities. Every Ability can't be swapped: who touches it gets Wandering Spirit, and it gets theirs as one more. */
exports.wanderingSpirit = theirs => function (damage, target, source, move) {
	if (target.ability !== HOLDER) return theirs.call(this, damage, target, source, move);
	if (!this.checkMoveMakesContact(move, source, target) || source.getAbility().flags['failskillswap'] || source.getAbility().flags['cantsuppress']) return;
	const was = source.ability;
	if (was !== 'wanderingspirit' && source.setAbility('wanderingspirit', target)) target.setAbility(was, source);
};
