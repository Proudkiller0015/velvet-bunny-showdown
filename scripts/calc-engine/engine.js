/**
 * One attack, made by the simulator, with every damage roll it can have.
 *
 * `attack(mod, question)` sets up a battle as the question says, has the attacker use its move, and reads
 * what the damage formula answers: for each hit all sixteen rolls, the lowest first. Nothing here knows an
 * ability or a move by what it does. What an entry in data/velvet says happens, happens.
 *
 * A question:
 *   attacker, defender   { species, ability, item, nature, level, gender, evs, ivs, moves,
 *                          baseStats, types     what the user typed over the species' own
 *                          hp                   a part of the whole, 0 to 1
 *                          status, toxic, boosts, tera (a type), max (true or 'gmax'),
 *                          fainted              allies that have fainted
 *                          boosted              the stat of Protosynthesis and Quark Drive, 'auto' or ''
 *                          abilityOn            false: what the ability does on coming in, or its condition, isn't there
 *                          entry                false: nothing it does on coming in is counted (a battle under way: it is in the boosts)
 *                          mixed                the item whose forme it has taken something of (Mix and Mega)
 *                          volatiles, side      ids of conditions on it and on its side
 *                          allies }             abilities of others beside it
 *   move                 { name, crit, hits, times, z, max, stellar, streak (Metronome), power, type, category }
 *   weather, terrain, rooms, place (a Field of partner-fields.js), auras (abilities of others in the battle), doubles,
 *   crowd (more than one to hit where everybody fights for themselves)
 */
const require = requireFrom('/');
const toID = text => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const formats = {};
/** What a ruleset's formats do otherwise than the engine by itself (scripts/calc-engine/rulesets.js), by mod. */
const rules = {};
/** No rules at all: a set is played as it is written. */
function formatOf(mod, doubles) {
	const id = `calc${mod}${doubles ? 'doubles' : ''}`;
	if (formats[id]) return formats[id];
	const { RuleTable } = require('./sim/dex-formats');
	const ruleTable = new RuleTable();
	for (const rule of (rules[mod] && rules[mod].rules) || []) ruleTable.set(rule, '');
	return formats[id] = { id, name: 'Calculator', effectType: 'Format', mod, gameType: doubles ? 'doubles' : 'singles', playerCount: 2, ruleset: [], banlist: [], ruleTable, exists: true, battle: rules[mod] && rules[mod].overflows === false ? { trunc: Math.trunc } : undefined };
}
function dexOf(mod) {
	const { Dex } = require('./sim/dex');
	// (The dex lists its mods once, and this one's file and its parents' may have come since.)
	if (!Dex.dexes[mod]) for (const here of fs.readdirSync('/data/mods')) if (!Dex.dexes[here]) Dex.dexes[here] = new Dex.ModdedDex(here);
	return Dex.mod(mod);
}

/** What a Pokemon was, to have it that way again: a roll is asked sixteen times, and a berry is eaten once. */
function remember(objects) {
	const copy = v => (Array.isArray(v) ? v.slice() : { ...v });
	const plain = v => v && typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null || ('effectOrder' in v && !('sides' in v)));
	const saved = objects.map(object => Object.keys(object).map(key => {
		const value = object[key];
		if (!plain(value) || Object.isFrozen(value) || key === 'set' || key === 'species' || key === 'baseSpecies' || key === 'moveHitData') return [key, value, null, null];
		// Volatiles and the like: a table of states.
		const inner = key === 'volatiles' ? Object.entries(value).map(([, state]) => [state, copy(state)]) : null;
		return [key, value, copy(value), inner];
	}));
	const put = (into, from) => {
		if (Array.isArray(into)) return into.splice(0, into.length, ...from);
		for (const key of Object.keys(into)) if (!(key in from)) delete into[key];
		Object.assign(into, from);
	};
	const same = (a, b) => {
		const keys = Object.keys(b);
		return Object.keys(a).length === keys.length && keys.every(key => a[key] === b[key]);
	};
	/** Put it all back; whether anything had changed. */
	return () => {
		let changed = false;
		objects.forEach((object, i) => {
			if (Object.keys(object).length !== saved[i].length) {
				const keys = new Set(saved[i].map(([key]) => key));
				for (const key of Object.keys(object)) if (!keys.has(key)) { delete object[key]; changed = true; }
			}
			for (const [key, value, was, inner] of saved[i]) {
				if (object[key] !== value) { object[key] = value; changed = true; }
				if (was && !same(value, was)) { put(value, was); changed = true; }
				if (inner) for (const [state, before] of inner) if (!same(state, before)) { put(state, before); changed = true; }
			}
		});
		return changed;
	};
}

/** A battle's state for a condition that is simply there. */
const state = (battle, id, target, more = {}) => battle.initEffectState({ id, target, ...more });

function setOf(dex, mon) {
	const species = dex.species.get(mon.species);
	return {
		name: species.name, species: species.name, item: mon.item || '', ability: mon.ability || 'No Ability',
		moves: (mon.moves && mon.moves.length ? mon.moves : ['splash']).map(toID), nature: mon.nature || 'Serious', gender: mon.gender || '',
		evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...mon.evs }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31, ...mon.ivs },
		level: mon.level || 100, happiness: mon.moves && mon.moves.includes('Frustration') ? 0 : 255, teraType: mon.tera || undefined, gigantamax: mon.max === 'gmax', dynamaxLevel: 10,
	};
}
const GHOST = { species: 'Blissey', moves: ['splash'] };
/** Those that lend an ability from beside. */
const ghost = ability => ({ ...GHOST, ability, species: toID(ability) === 'flowergift' ? 'Cherrim' : 'Blissey' });

const LOCKED = ['setWeather', 'clearWeather', 'setTerrain', 'clearTerrain'];
const STATUS = { psn: 'psn', tox: 'tox', brn: 'brn', par: 'par', slp: 'slp', frz: 'frz' };

/** The battle of a question, both Pokemon in and nothing done yet. */
function setUp(mod, q) {
	const { Battle } = require('./sim/battle');
	const dex = dexOf(mod);
	const log = [];
	const format = Object.create(formatOf(mod, q.doubles));
	const battle = new Battle({ format, formatid: format.id, seed: [1, 2, 3, 4] });
	battle.log = [];
	battle.add = (...parts) => { log.push(parts.map(String).join('|')); };
	battle.addMove = battle.add;
	for (const quiet of ['attrLastMove', 'retargetLastMove', 'hint', 'debug', 'addSplit', 'makeRequest', 'sendUpdates']) battle[quiet] = () => {};
	// Luck: every hit lands, no chance comes up that isn't a certainty.
	battle.randomChance = (a, of) => of === 100 || a >= of;
	battle.random = (from, to) => (from === undefined ? 0 : to === undefined ? from - 1 : from);
	battle.sample = list => (list.length === 20 ? 3 : list[0]); // two to five hits that nobody chose: three
	battle.endTurn = function () {
		this.turn++;
		for (const pokemon of this.getAllActive()) {
			pokemon.newlySwitched = false;
			pokemon.moveThisTurn = '';
			pokemon.activeTurns++;
		}
	};

	const auras = (q.auras || []).map(ghost);
	// (In a double battle there is somebody beside each.)
	const allies = mon => [...(mon.allies || []).map(ghost), ...(q.doubles && !(mon.allies || []).length ? [GHOST] : [])];
	const teams = [[q.attacker, ...allies(q.attacker)], [q.defender, ...allies(q.defender), ...auras]];
	const { start } = battle;
	battle.start = () => {};
	teams.forEach((team, i) => battle.setPlayer(`p${i + 1}`, { name: `p${i + 1}`, team: team.map(mon => setOf(dex, mon)) }));
	delete battle.start;
	const mains = battle.sides.map(side => side.pokemon[0]);
	const [attacker, defender] = mains;
	battle.sides.forEach((side, i) => {
		while (side.active.length < teams[i].length) side.active.push(null);
		const mon = i ? q.defender : q.attacker;
		side.totalFainted = mon.fainted || 0;
		if (mon.mixed) {
			const mix = require('./data/velvet/partner-mix.js');
			const { ability } = mains[i];
			mix.arm(battle);
			mix.become(battle, mains[i], mix.formeOf(dex.items.get(mon.mixed), dex));
			mains[i].ability = mains[i].baseAbility = ability;
			format.onBasePower = mix.HANDLERS.onBasePower;
		}
		// What was typed over the species' own.
		if (mon.baseStats || mon.types) {
			const own = mains[i];
			const base = Object.assign(Object.create(Object.getPrototypeOf(own.baseSpecies)), own.baseSpecies);
			if (mon.baseStats) base.baseStats = { ...base.baseStats, ...mon.baseStats };
			if (mon.types) base.types = mon.types;
			own.baseSpecies = base;
			own.maxhp = 0;
			own.setSpecies(base);
		}
		for (const id of mon.side || []) {
			const [name, layers] = id.split(':');
			side.sideConditions[name] = state(battle, name, side, { duration: 0, layers: Number(layers) || 1 });
		}
	});
	// Of the others only the abilities are here: nobody is aimed at but the two.
	mains.forEach((pokemon, i) => {
		pokemon.foes = pokemon.adjacentFoes = () => [mains[1 - i]];
	});

	const { field } = battle;
	const there = new Set();
	const placed = () => {
		if (q.weather) {
			field.weather = toID(q.weather);
			field.weatherState = state(battle, field.weather, field, { duration: 0 });
		}
		if (q.terrain) {
			field.terrain = toID(q.terrain);
			field.terrainState = state(battle, field.terrain, field, { duration: 0 });
		}
		for (const id of q.rooms || []) field.pseudoWeather[id] = state(battle, id, field, { duration: 0 });
	};
	format.onBattleStart = () => {
		if (q.place) {
			const places = require('./data/velvet/partner-fields.js');
			places.begin(battle);
			field.addPseudoWeather(q.place);
			if (places.FIELDS[q.place].setup) places.FIELDS[q.place].setup.call(battle);
		}
		placed();
		// The weather is what the question says, whoever comes in.
		if (!q.arriving) for (const change of LOCKED) field[change] = () => false;
	};
	/** Whose doing it is, and whether that is asked for. */
	const { boost } = battle;
	battle.boost = function (boosts, target, source, effect, ...rest) {
		const by = source || (this.event && this.event.source) || target || (this.event && this.event.target);
		const why = effect || this.effect;
		const at = mains.indexOf(by);
		const mon = [q.attacker, q.defender][at];
		if (mon && (mon.entry === false || (mon.abilityOn === false && why && why.effectType === 'Ability'))) return null;
		if (at < 0 && by) return null;
		return boost.call(this, boosts, target, source, effect, ...rest);
	};
	start.call(battle);
	for (const change of LOCKED) delete field[change];
	battle.boost = boost;

	mains.forEach((pokemon, i) => {
		const mon = i ? q.defender : q.attacker;
		// A forme that comes with what it holds is that forme here without it too (a Silvally-Dragon with no Memory).
		if (mon.asForme) {
			pokemon.setType(mon.asForme, true);
			// (Its ability would say Normal, whatever it is set to.)
			const { getTypes } = pokemon;
			pokemon.getTypes = function (...how) { return this.terastallized ? getTypes.apply(this, how) : this.types.slice(); };
		}
		if (mon.tera && !pokemon.terastallized) {
			pokemon.teraType = mon.tera;
			battle.actions.terastallize(pokemon);
		}
		if (mon.max) pokemon.addVolatile('dynamax');
		for (const [stat, stage] of Object.entries(mon.boosts || {})) {
			if (stat in pokemon.boosts && stage) pokemon.boosts[stat] = Math.max(-6, Math.min(6, pokemon.boosts[stat] + stage));
		}
		if (mon.hp !== undefined && mon.hp < 1) pokemon.hp = Math.max(1, mon.exactHp && mon.maxHp === pokemon.maxhp ? mon.exactHp : Math.round(pokemon.maxhp * mon.hp));
		// (One that burns itself on coming in is burned, Kindled Fury. One that falls asleep is awake when it attacks.)
		if (mon.entry === false || pokemon.status === 'slp') pokemon.status = '';
		if (STATUS[mon.status]) {
			pokemon.status = mon.status;
			pokemon.statusState = state(battle, mon.status, pokemon, { stage: mon.toxic || 0, time: 3, startTime: 3 });
		}
		for (const id of mon.volatiles || []) if (!pokemon.volatiles[id]) pokemon.addVolatile(id, mains[1 - i]);
		const { ability } = pokemon;
		if (mon.abilityOn === false && pokemon.volatiles[ability]) pokemon.removeVolatile(ability);
		for (const [name, booster] of [['protosynthesis', 'Protosynthesis'], ['quarkdrive', 'Quark Drive']]) {
			if (mon.boosted === undefined || !pokemon.hasAbility(booster)) continue;
			if (!mon.boosted) { delete pokemon.volatiles[name]; continue; }
			if (!pokemon.volatiles[name]) pokemon.volatiles[name] = state(battle, name, pokemon, { bestStat: pokemon.getBestStat(false, true) });
			if (mon.boosted !== 'auto') pokemon.volatiles[name].bestStat = mon.boosted;
		}
	});
	return { battle, dex, attacker, defender, log };
}

/** The sixteen rolls, low to high, as `randomizer` makes them. */
const ROLLS = Array.from({ length: 16 }, (_, i) => 85 + i);

/** Moves whose user has moved after the target's turn, or before it. */
function order(battle, q, attacker, defender, move) {
	battle.updateSpeed();
	const priority = battle.runEvent('ModifyPriority', attacker, defender, move, battle.singleEvent('ModifyPriority', move, null, attacker, defender, move, move.priority) || 0) || 0;
	move.priority = priority;
	let first = priority > 0 || (priority === 0 && attacker.getActionSpeed() > defender.getActionSpeed());
	if (attacker.hasAbility('analytic') && q.attacker.abilityOn) first = false;
	battle.queue.clear();
	if (!first) return;
	// It is about to attack.
	const own = defender.moveSlots.map(slot => battle.dex.getActiveMove(slot.id)).find(m => m.category !== 'Status') || battle.dex.getActiveMove('tackle');
	battle.queue.list.push({ choice: 'move', order: 200, priority: own.priority, fractionalPriority: 0, speed: defender.speed, pokemon: defender, targetLoc: 1, moveid: own.id, move: own });
}

exports_.attack = (mod, q) => {
	const { battle, dex, attacker, defender, log } = setUp(mod, q);
	if (q.crowd) battle.gameType = 'freeforall';
	const { actions } = battle;
	const hits = [];
	const notes = new Map();
	const out = { moveName: q.move.name, hits, notes, immune: '', type: '', category: '', power: 0, crit: false };
	const pick = q.move;
	// What the other one is about to do is ours to say, not its own: it keeps its form (Protean Maxima).
	const { willMove } = battle.queue;
	battle.queue.willMove = function (pokemon) { return pokemon === defender && battle.event && battle.event.id === 'Update' ? null : willMove.call(this, pokemon); };

	// The power the formula starts from: BasePower is asked with it.
	let power = 0;
	const { runEvent } = battle;
	battle.runEvent = function (event, target, source, effect, relay, ...rest) {
		if (event === 'BasePower' && noting && !power) power = relay;
		return runEvent.call(this, event, target, source, effect, relay, ...rest);
	};
	const { chainModify } = battle;
	let noting = false;
	battle.chainModify = function (numerator, denominator = 1) {
		if (noting && this.effect && this.effect.name) {
			const by = Array.isArray(numerator) ? numerator[0] / numerator[1] : numerator / denominator;
			// Velvet Press gives the Assault Vest its 1.5x itself: the description names the item.
			if (by !== 1 && this.effect.id === 'velvetpress' && attacker.hasItem('assaultvest')) notes.set('assaultvest', { name: 'Assault Vest', type: 'Item', by, of: 'attacker' });
			else if (by !== 1) notes.set(this.effect.id, { name: this.effect.name, type: this.effect.effectType, by, of: this.effectState && this.effectState.target === attacker ? 'attacker' : this.effectState && this.effectState.target === defender ? 'defender' : '' });
		}
		return chainModify.call(this, numerator, denominator);
	};

	const { getDamage, modifyDamage } = actions;
	let rolls = null;
	// The roll comes in the last part of the formula: what is before it is worked out once.
	actions.modifyDamage = function (...args) {
		if (!rolls) return modifyDamage.apply(this, args);
		const { randomizer } = battle;
		const again = remember([attacker, defender, args[3]]);
		let changes = true;
		let last;
		ROLLS.forEach((roll, i) => {
			if (i && changes) changes = again();
			noting = i === 15;
			battle.randomizer = damage => battle.trunc(battle.trunc(damage * roll) / 100);
			last = modifyDamage.apply(this, args);
			rolls.push(typeof last === 'number' ? last : 0);
		});
		battle.randomizer = randomizer;
		return last;
	};
	actions.getDamage = function (source, target, move, ...rest) {
		if (target !== defender || source !== attacker || typeof move !== 'object') return getDamage.call(this, source, target, move, ...rest);
		rolls = [];
		noting = true;
		const last = getDamage.call(this, source, target, move, ...rest);
		noting = false;
		const all = rolls;
		rolls = null;
		if (typeof last === 'number' && !all.length) all.push(...ROLLS.map(() => last));
		if (typeof last !== 'number') return last;
		const data = target.getMoveHitData(move);
		// What takes a part of the damage as it is dealt, short of a knockout.
		if (last > 0) {
			const back = remember([attacker, defender, move]);
			const { hp } = target;
			const dealt = all.map(damage => {
				target.hp = Math.max(hp, damage + 1);
				const left = battle.runEvent('Damage', target, source, move, damage, true);
				back();
				return left;
			});
			target.hp = hp;
			if (typeof dealt[15] === 'number' && dealt[15] && dealt[15] !== last) all.splice(0, 16, ...dealt.map(damage => battle.clampIntRange(damage || 0, 1)));
		}
		hits.push(all);
		// What the description says of it: the stats it goes by, and their stages then.
		const user = move.overrideOffensivePokemon === 'target' ? target : source;
		const attack = move.overrideOffensiveStat || (move.category === 'Physical' ? 'atk' : 'spa');
		const defense = move.overrideDefensiveStat || (move.category === 'Physical' ? 'def' : 'spd');
		if (hits.length === 1) {
			Object.assign(out, {
				moveName: move.name, power: power || move.basePower,
				offense: { stat: attack, boost: move.ignoreOffensive || (data.crit && user.boosts[attack] < 0) ? 0 : user.boosts[attack] || 0, foe: user === target },
				defense: { stat: defense, boost: move.ignoreDefensive || (data.crit && target.boosts[defense] > 0) ? 0 : target.boosts[defense] || 0 },
			});
		}
		Object.assign(out, { type: move.type, category: battle.getCategory(move), crit: !!data.crit, effectiveness: data.typeMod, flat: !!(move.ohko || move.damageCallback || move.damage) });
		// It stands through all of it, however many hits there are.
		return Math.min(last, target.hp - 1);
	};

	const make = () => {
		const move = dex.getActiveMove(pick.name);
		if (pick.power !== undefined && pick.power !== move.basePower) {
			move.basePower = pick.power;
			delete move.basePowerCallback;
		}
		if (pick.type && pick.type !== move.type) {
			move.type = pick.type;
			delete move.onModifyType;
		}
		if (pick.category && pick.category !== move.category && move.category !== 'Status') move.category = pick.category;
		if (pick.crit) move.willCrit = true; else if (move.willCrit) move.willCrit = false;
		if (pick.hits && move.multihit) move.multihit = pick.hits;
		return move;
	};
	if (pick.stellar === false) attacker.stellarBoostedTypes = [...dex.types.names(), 'Stellar'];
	for (const slot of attacker.moveSlots) if (slot.id !== toID(pick.name)) slot.used = true; // Last Resort
	attacker.activeMoveActions = 0;
	if (q.attacker.leaving) attacker.switchFlag = true;
	if (q.defender.leaving) defender.beingCalledBack = true;
	if (attacker.hasAbility('stakeout')) defender.activeTurns = q.attacker.abilityOn ? 0 : 1;

	const hp = attacker.hp;
	const use = () => {
		const move = make();
		attacker.activeMoveActions++;
		// The turn begins: an ability may look at the move that was chosen (Protean Maxima). What a berry does by itself has happened before.
		battle.queue.clear();
		battle.queue.list.push({ choice: 'move', order: 200, priority: move.priority, pokemon: attacker, targetLoc: 1, moveid: move.id, move });
		for (const pokemon of [attacker, defender]) battle.singleEvent('Update', pokemon.getAbility(), pokemon.abilityState, pokemon);
		order(battle, q, attacker, defender, move);
		battle.activeMove = null;
		// What comes right before a move (Blaze Boost). It isn't asked whether it can move: it does.
		const { status } = attacker;
		attacker.status = '';
		battle.setActiveMove(move, attacker, defender);
		battle.runEvent('BeforeMove', attacker, defender, move);
		attacker.status = status;
		const options = { target: move.target === 'self' ? attacker : defender };
		if (pick.z && dex.moves.get(pick.name).category !== 'Status') options.zMove = true;
		if (pick.max) options.maxMove = true;
		if (pick.streak) {
			const metronome = attacker.volatiles['metronome'];
			attacker.moveLastTurnResult = true;
			if (metronome) Object.assign(metronome, { lastMove: move.id, numConsecutive: pick.streak - 1 });
		}
		if ((q.doubles || q.crowd) && ['allAdjacent', 'allAdjacentFoes'].includes(move.target) && !pick.z && !pick.max) move.spreadHit = true;
		battle.setActiveMove(null);
		actions.useMove(move, attacker, options);
	};
	for (let time = 0; time < (pick.times || 1); time++) {
		const before = hits.length;
		if (time) {
			attacker.hp = hp;
			attacker.fainted = false;
			battle.faintQueue = [];
		}
		use();
		// The turn it charged for.
		if (hits.length === before && attacker.volatiles['twoturnmove']) use();
		// An attack that lands later.
		const later = defender.side.slotConditions[defender.position];
		if (hits.length === before && later) for (const id of Object.keys(later)) if (later[id].move) defender.side.removeSlotCondition(defender, id);
	}
	const says = log.filter(line => /^-(immune|fail|activate|miss|notarget)/.test(line)).pop();
	if (!hits.length && says) out.immune = (/\[from\] (?:ability|item|move): ([^|]+)/.exec(says) || [])[1] || says.split('|')[0].slice(1);
	out.attacker = { boosts: { ...attacker.boosts }, stats: {}, types: attacker.getTypes(), species: attacker.species.name };
	out.speed = [attacker.getStat('spe'), defender.getStat('spe')];
	return out;
};

/** What a Pokemon brings with it as it comes in: a weather, a terrain, stages of its own or its foe's. */
exports_.arrival = (mod, mon) => {
	const { battle, attacker, defender } = setUp(mod, { arriving: true, attacker: mon, defender: GHOST });
	return { weather: battle.field.weather, terrain: battle.field.terrain, own: { ...attacker.boosts }, foe: { ...defender.boosts }, types: attacker.getTypes() };
};
exports_.dex = dexOf;
exports_.know = (mod, ruleset) => { rules[mod] = ruleset; };
exports_.require = require;
