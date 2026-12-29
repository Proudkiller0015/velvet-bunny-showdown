'use strict';
/**
 * The calculators' answers, for scripts/check-calc.js: the same files a browser gets, run here, asked the way
 * their page asks (createPokemon and getMoveDetails in js/shared_controls.js).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CLIENT = path.join(__dirname, '..', '..', 'client');
const FILES = ['util', 'stats', 'data/species', 'data/types', 'data/natures', 'data/abilities', 'data/moves', 'data/items', 'data/index', 'move', 'pokemon', 'field', 'items',
	'mechanics/util', 'mechanics/gen789', 'mechanics/gen56', 'mechanics/gen4', 'mechanics/gen3', 'mechanics/gen12', 'calc', 'desc', 'result'];

/** `ours`: files of our own on top, by path; without them it is Showdown's calculator as it is. */
function load(official, ours) {
	const context = vm.createContext({ console: { log() {}, error() {} }, setInterval: () => 0, clearInterval() {}, document: {} });
	context.window = context.globalThis = context;
	const run = file => vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
	vm.runInContext('var exports = {}; var calc = exports; function require() { return exports; }', context);
	// (adaptable.js and index.js only re-export the others, which here is one object onto itself.)
	for (const file of FILES) run(path.join(official, `${file}.js`));
	for (const file of ours) run(file);
	return context;
}

const WEATHERS = { sunnyday: 'Sun', raindance: 'Rain', sandstorm: 'Sand', hail: 'Hail', snowscape: 'Snow', desolateland: 'Harsh Sunshine', primordialsea: 'Heavy Rain', deltastream: 'Strong Winds' };
const TERRAINS = { electricterrain: 'Electric', grassyterrain: 'Grassy', mistyterrain: 'Misty', psychicterrain: 'Psychic' };
const SIDES = { reflect: 'isReflect', lightscreen: 'isLightScreen', auroraveil: 'isAuroraVeil', tailwind: 'isTailwind' };
const ON = { charge: 'isCharge', foresight: 'isForesight', helpinghand: 'isHelpingHand' };

/** Abilities whose tick box starts empty (TOGGLE_ABILITIES in js/shared_controls.js). */
const OFF = ['Flash Fire', 'Minus', 'Plus', 'Unburden', 'Analytic', 'Stakeout', 'Electromorphosis'];

/** One case, as the page would put it. `came` is the weather and terrain the two bring, which the page ticks by itself. */
function ask({ calc, GEN }, c, came) {
	const gen = calc.Generations.get(GEN);
	const table = calc.MOVES[GEN][c.move];
	if (!table) throw new Error(`no such move: ${c.move}`);
	const pokemon = (mon, moves) => {
		if (!calc.SPECIES[GEN][mon.species] && !gen.species.get(calc.toID(mon.species))) throw new Error(`no such Pokemon: ${mon.species}`);
		const make = curHP => new calc.Pokemon(gen, mon.species, {
			level: mon.level || 100, ability: mon.ability, abilityOn: !OFF.includes(mon.ability), item: mon.item || '', nature: mon.nature || 'Serious', gender: mon.gender || undefined,
			evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...mon.evs }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31, ...mon.ivs },
			boosts: { ...mon.boosts }, status: mon.status || '', toxicCounter: 0, curHP, teraType: mon.tera && c.tera ? mon.tera : undefined, moves,
		});
		const full = make();
		return mon.hp ? make(Math.max(1, Math.floor(full.maxHP() * mon.hp))) : full;
	};
	const side = mon => {
		const out = new calc.Side({});
		for (const id of mon.side || []) if (SIDES[id]) out[SIDES[id]] = true;
		for (const id of mon.volatiles || []) if (ON[id]) out[ON[id]] = true;
		return out;
	};
	const attacker = pokemon(c.attacker, [new calc.Move(gen, c.move)]);
	const defender = pokemon(c.defender, []);
	const several = Array.isArray(table.multihit) ? (c.attacker.ability === 'Skill Link' ? 5 : c.attacker.item === 'Loaded Dice' ? 4 : 3) : table.multihit;
	const move = new calc.Move(gen, c.move, {
		ability: c.attacker.ability, item: c.attacker.item, isCrit: !!(c.crit || table.willCrit), hits: several, isStellarFirstUse: true,
		overrides: { basePower: table.bp, type: table.type, category: table.category },
	});
	const weather = c.weather || came.weather;
	const terrain = c.terrain || came.terrain;
	const field = new calc.Field({
		gameType: c.doubles ? 'Doubles' : 'Singles', weather: WEATHERS[weather] || weather || undefined, terrain: TERRAINS[terrain] || terrain || undefined,
		isGravity: (c.rooms || []).includes('gravity'), isWonderRoom: (c.rooms || []).includes('wonderroom'), isMagicRoom: (c.rooms || []).includes('magicroom'),
		attackerSide: side(c.attacker), defenderSide: side(c.defender),
	});
	field.velvet = { place: c.place || '' };
	for (const [key, mon] of [['attackerSide', c.attacker], ['defenderSide', c.defender]]) field[key].velvet = [...(mon.side || []).filter(id => !SIDES[id]), ...(mon.volatiles || []).filter(id => !ON[id]).map(id => `on:${id}`)];
	const result = calc.calculate(gen, attacker, defender, move, field);
	if (result.velvetError) throw result.velvetError;
	const { damage } = result;
	const list = Array.isArray(damage) ? damage : [damage];
	const hits = Array.isArray(list[0]) ? list : list.length === 16 ? [list] : list.map(hit => Array(16).fill(hit));
	// The words are part of the answer: they must be there, whatever is in them.
	const words = result.fullDesc('%', false);
	if (/undefined|NaN/.test(words)) throw new Error(`description: ${words}`);
	return { hits: hits.length === 1 && !hits[0][15] ? [] : hits, words };
}

/** Whether everything in a case is in its menus. */
const knows = ({ calc, GEN }) => c => !!calc.MOVES[GEN][c.move] && [c.attacker, c.defender].every(mon => calc.SPECIES[GEN][mon.species] && calc.ABILITIES[GEN].includes(mon.ability) && (!mon.item || calc.ITEMS[GEN].includes(mon.item)));

/** The page's calculator with one of our rulesets on, or 'official'. */
exports.page = (ruleset, official = path.join(CLIENT, 'calc', 'official', 'calc')) => {
	const ours = [path.join(CLIENT, 'js', 'velvet-calc-rulesets.js'), path.join(CLIENT, 'js', 'velvet-calc.js')];
	const id = ruleset === 'fields' ? 'fangames' : ruleset;
	const context = load(official, ours);
	const said = context.VELVET_RULESETS.find(r => r.id === id);
	if (said) for (const file of ['engine', ...said.parts, id]) vm.runInContext(fs.readFileSync(path.join(CLIENT, 'calc', `${file}.js`), 'utf8'), context, { filename: `${file}.js` });
	context.GEN = said ? said.gen : 9;
	context.VelvetCalc.use(id === 'official' ? '' : id);
	return { calc: context.calc, knows: knows(context), ask: (c, came) => ask(context, c, came) };
};
/** Other files than today's in our own place: for a before and after. */
exports.older = (official, ...ours) => {
	const context = load(official, ours);
	context.GEN = 9;
	return { calc: context.calc, knows: knows(context), ask: (c, came) => ask(context, c, came) };
};
