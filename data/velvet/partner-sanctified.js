'use strict';
/**
 * Partner: what the Pokemon of Sanctified use that Showdown does not have (partner.js lays it into the
 * section's dex): the original Pokemon of the Spiral Sanctum, their moves, abilities, Megas and items.
 *
 * Credit: the Spiral server's Sanctified project; data and sprites from the Dawn / Chromatic server, from
 * what it has public, with its owner's OK. There is no public source of its mechanics: over there they are
 * descriptions only, and all the code here is ours.
 *
 * The numbers are Dawn's. Where a text and the numbers disagree the numbers stand, but for Bath Bomb. How
 * a text that can be read in more than one way is read here (test/partner-sanctified.test.js has a test for
 * each):
 *   Clean, Elastic        what they take is Dawn's; what they do to the official types is said nowhere: neutral.
 *   Friction Bomb         10% to confuse (the text says 20% to flinch). Gatling Gum hits three times (2 to 5),
 *                         Rubber Tongue paralyzes at 5% a hit (10%), Sanctifying Blade lowers Attack at 10%
 *                         (30%), Regrowth heals 1/4 (33%), Mist Jet has 30% recoil (33%), Rapture Nova lowers
 *                         both defenses (Defense).
 *   Bath Bomb             lowers its user's attacking stats; the numbers have it raise the target's.
 *   Mystic Fang           flinches at 10%, as its text says; the numbers have no effect.
 *   Cauterize             is Cauterize-Sanctified: the name is another game's move.
 *   Flash Freeze, Frigid, Cleansing Torque   freeze. "Frostbite" is in some of the texts, the status is frz.
 *   Jab                   +1 priority on its user's first turn out, and no Fake Out: it works later too.
 *   Rebound Laser         counts stages up and down, and sets them all to 0 whether it hits or not.
 *   Purge                 takes one type at random; a Pokemon can end up with none.
 *   Debris Burst          "loses power": half. One layer, on the target's side; any Toxic Spikes count.
 *   Blimping Gumption     counts each kind of hazard once for each side it lies on, not its layers.
 *   Elastackle            both: the target is forced out, and the user switches.
 *   Air Purify            cures everyone on the field, the foes too.
 *   Exfoliate             is for another Pokemon, a foe in singles, as Decorate is.
 *   Syrup Shield          makes them eat a Berry, and leaves other single-use items alone.
 *   Holy Tear             is an attack: Snatch does not steal it, Protect stops it. Sandy Claw does not bounce.
 *   Grit and Grind        "builds Rage": the effect of the move Rage, until its next move.
 *   Conditioning          the same foe's same move, turn after turn: 100, 75, 50, then 25% power.
 *   White Knight          at the end of a turn, for an ally at less than half its HP; once in a battle.
 *   Contraction, Specialist   "moves first": before any foe has moved this turn.
 *   Dual Injection        50% on contact: poison, or a cure if the target already has a status.
 *   Detritivore           clears the hazards of both sides, after they hurt it.
 *   Pantheon              for each that has it, with another one on the field, on either side.
 *   Gordian Knot          traps for the turn after the contact. Boundless Joy pays for its own drops too.
 *   Dark Arts             its own attacks alone. Cure-All heals the whole party.
 *   Light Projection      Panikyu is still hurt by the hit that ends it.
 *   Symphony              has no text: 1.3x to sound moves, in the place Punk Rock has its own.
 * The official moves that the Sanctified format changed (Poison Tail, Submission, Tidy Up and some thirty more)
 * are the usual ones here: the whole section plays on one dex. Its kicks and whips are its own lists.
 * Left out, for there is nothing to say what they do: Forbidden Arts and Amelioration, and with them the Megas of
 * Scarcane and Scarmata; Riftwalker, Wyrmorift's hidden Ability; the moves Enchanting Rhythm and
 * Gumblast. Golurk-Sanctified's Flying form needs a move that does not exist. The Cumber and Jogi Berries
 * would never do anything, with nothing weak to those two types.
 */

const { ALL, NAMES } = require('./partner-hazards.js');

const SUN = ['sunnyday', 'desolateland'];
const RAIN = ['raindance', 'primordialsea'];
const SNOW = ['hail', 'snowscape'];
/** Anticyclone's type in any other weather, the fan games' own too. */
const WEATHERS = { sandstorm: 'Rock', newmoon: 'Dark', fallout: 'Nuclear', thunderstorm: 'Electric', acidrain: 'Poison', eclipse: 'Dark' };
/** Official moves, in the format's own two lists; those of its own have a flag. */
const KICKS = ['axekick', 'blazekick', 'doublekick', 'highjumpkick', 'jumpkick', 'lowkick', 'megakick', 'rollingkick', 'thunderouskick', 'triplekick', 'tropkick', 'triplearrows', 'tripleaxel'];
const WHIPS = ['poisontail', 'aquatail', 'dragontail', 'irontail', 'tailslap', 'powerwhip', 'firelash', 'lashout', 'vinewhip', 'brutalswing', 'slam'];
const SCREENS = ['reflect', 'lightscreen', 'auroraveil', 'safeguard', 'mist'];
const X1_2 = [4915, 4096];
const X1_3 = [5325, 4096];

// ---- What several of them do.

/** The hazards that lie on these sides (or on both): [id, side, layers]. */
const hazards = (battle, sides = battle.sides) => sides.flatMap(side => ALL.filter(id => side.sideConditions[id]).map(id => [id, side, side.sideConditions[id].layers || 1]));
/** Takes hazards away, all of them or `most` kinds at random, and says which they were. */
function sweep(battle, sides, source, from, most = Infinity) {
	let found = hazards(battle, [sides].flat());
	if (found.length > most) found = Array.from({ length: most }, () => battle.sample(found));
	for (const [id, side] of found) {
		side.removeSideCondition(id);
		battle.add('-sideend', side, NAMES[id], `[from] ${from}`, `[of] ${source}`);
	}
	return found;
}
/** Jetstream Blast. */
function blowAway(target, source) {
	this.field.clearTerrain();
	sweep(this, this.sides, source, 'move: Jetstream Blast');
}
function clearSky() {
	if (this.field.weather && !['desolateland', 'primordialsea', 'deltastream'].includes(this.field.weather)) this.field.clearWeather();
}
/** Other types until it switches out. */
function retype(battle, target, types) {
	if (target.setType(types)) battle.add('-start', target, 'typechange', types.join('/'));
}
/** A second type for a move's effectiveness, as Flying Press has. */
const alsoAs = type => function (typeMod, target, against) { return typeMod + this.dex.getEffectiveness(type, against); };
/** One of the moves that protect for a turn: from status moves too, and what a touch does. */
const shield = (status, touched) => ({
	duration: 1,
	onStart(target) {
		this.add('-singleturn', target, 'move: Protect');
	},
	onTryHitPriority: 3,
	onTryHit(target, source, move) {
		if (this.checkMoveBypassesProtect(move, source, target, status)) return;
		if (move.smartTarget) move.smartTarget = false;
		else this.add('-activate', target, 'move: Protect');
		const locked = source.getVolatile('lockedmove');
		if (locked && locked.duration === 2) delete source.volatiles['lockedmove'];
		if (touched && this.checkMoveMakesContact(move, source, target)) touched.call(this, source, target);
		return this.NOT_FAIL;
	},
	onHit(target, source, move) {
		if (touched && move.isZOrMaxPowered && this.checkMoveMakesContact(move, source, target)) touched.call(this, source, target);
	},
});

/** 1.5x (or so) to the offensive stat for the attacks of a type, as Steelworker has it. */
const stronger = (name, num, type) => {
	const boost = function (value, attacker, defender, move) {
		if (move.type === type) return this.chainModify(1.5);
	};
	return {
		name, num, rating: 3.5, flags: {},
		desc: `This Pokemon's offensive stat is multiplied by 1.5 while using a ${type}-type attack.`,
		shortDesc: `This Pokemon's offensive stat is 1.5x with ${type}-type attacks.`,
		onModifyAtkPriority: 5, onModifyAtk: boost, onModifySpAPriority: 5, onModifySpA: boost,
	};
};
/** More power to some moves. */
const boosted = (priority, power, which) => ({
	onBasePowerPriority: priority,
	onBasePower(basePower, attacker, defender, move) {
		if (which(move)) return this.chainModify(power);
	},
	flags: {},
});
/** Steely Spirit for another type, at 1.2x. */
const sphere = (name, num, type) => ({
	name, num, rating: 2.5, flags: {},
	desc: `This Pokemon and its allies' ${type}-type attacks have their power multiplied by 1.2.`,
	shortDesc: `This Pokemon and its allies' ${type} moves have 1.2x power.`,
	onAllyBasePowerPriority: 22,
	onAllyBasePower(basePower, attacker, defender, move) {
		if (move.type === type) return this.chainModify(X1_2);
	},
});
/** Moves of a type are drawn to it and do nothing, as with Lightning Rod. */
const draws = (name, num, type, boosts, words, short) => ({
	name, num, rating: 3, flags: { breakable: 1 },
	desc: `This Pokemon is immune to ${type}-type moves${words}. If it is not the target of a single-target ${type}-type move used by another Pokemon, it redirects that move to itself, if it is within the range of that move.`,
	shortDesc: `This Pokemon draws ${type} moves to itself${short}; ${type} immunity.`,
	onTryHit(target, source, move) {
		if (target === source || move.type !== type) return;
		if (!boosts || !this.boost(boosts)) this.add('-immune', target, `[from] ability: ${name}`);
		return null;
	},
	onAnyRedirectTarget(target, source, source2, move) {
		if (move.type !== type || move.flags['pledgecombo']) return;
		const redirectTarget = ['randomNormal', 'adjacentFoe'].includes(move.target) ? 'normal' : move.target;
		if (!this.validTarget(this.effectState.target, source, redirectTarget)) return;
		if (move.smartTarget) move.smartTarget = false;
		if (this.effectState.target !== target) this.add('-activate', this.effectState.target, `ability: ${name}`);
		return this.effectState.target;
	},
});
/** Whether no foe has moved yet this turn. */
const first = pokemon => pokemon.foes().every(foe => !foe.moveThisTurn);
/** No weather, no terrain and none of the rooms. */
const empty = field => !field.weather && !field.terrain && !['trickroom', 'magicroom', 'wonderroom'].some(id => field.pseudoWeather[id]);
const CRASHES = ['axekick', 'highjumpkick', 'jumpkick', 'supercellslam'];

const ABILITIES = {
	orbital: {
		name: 'Orbital', num: -1700, rating: 3, flags: {},
		desc: 'While this Pokemon is active, the field is under the effect of Gravity.',
		shortDesc: 'While this Pokemon is active, the field is affected by Gravity.',
		onStart(pokemon) {
			this.add('-ability', pokemon, 'Orbital');
			this.field.addPseudoWeather('gravity', pokemon, this.effect);
			// For as long as it stays, one that was there already too.
			this.field.pseudoWeather['gravity'].duration = 0;
		},
		onEnd(pokemon) {
			if (!this.getAllActive().some(other => other !== pokemon && other.hasAbility('orbital'))) this.field.removePseudoWeather('gravity');
		},
	},
	rooted: {
		name: 'Rooted', num: -1701, rating: 1, flags: {},
		desc: 'On switch-in, this Pokemon has the effect of Ingrain: it restores 1/16 of its maximum HP at the end of each turn, is grounded, and cannot switch out or be forced to.',
		shortDesc: 'On switch-in, this Pokemon has the effect of Ingrain.',
		onStart(pokemon) {
			this.add('-ability', pokemon, 'Rooted');
			pokemon.addVolatile('ingrain', pokemon, this.effect);
		},
	},
	dynamo: {
		name: 'Dynamo', num: -1702, rating: 3, flags: {},
		desc: "This Pokemon's contact moves have a 30% chance of paralyzing.",
		shortDesc: "This Pokemon's contact moves have a 30% chance of paralyzing.",
		// Poison Touch's way.
		onSourceDamagingHit(damage, target, source, move) {
			if (target.hasAbility('shielddust') || target.hasItem('covertcloak')) return;
			if (this.checkMoveMakesContact(move, target, source) && this.randomChance(3, 10)) target.trySetStatus('par', source);
		},
	},
	specialist: {
		name: 'Specialist', num: -1703, rating: 4, flags: {},
		desc: "This Pokemon's critical hit ratio is raised by 2 stages for a move without a raised priority, if no opposing Pokemon has moved yet this turn.",
		shortDesc: 'Critical hit ratio +2 if it moves first, but not with priority moves.',
		onModifyCritRatio(critRatio, source, target, move) {
			if (move.priority <= 0 && first(source)) return critRatio + 2;
		},
	},
	turbogenerator: {
		name: 'Turbogenerator', num: -1704, rating: 3, flags: {},
		desc: 'After this Pokemon successfully uses an Electric-type move, it restores 1/6 of its maximum HP, rounded down.',
		shortDesc: 'This Pokemon heals 1/6 of its max HP when it uses an Electric move.',
		onAfterMove(source, target, move) {
			if (move.type === 'Electric' && source.hp && source.moveThisTurnResult !== false) this.heal(source.baseMaxhp / 6, source, source);
		},
	},
	darkarts: {
		...boosted(22, 1.25, move => ['Ghost', 'Dark'].includes(move.type)), name: 'Dark Arts', num: -1705, rating: 3.5,
		desc: "This Pokemon's Ghost- and Dark-type attacks have their power multiplied by 1.25.",
		shortDesc: "This Pokemon's Ghost and Dark moves have 1.25x power.",
	},
	snowpacking: {
		name: 'Snow Packing', num: -1706, rating: 2, flags: {},
		desc: "If the weather is Hail or Snowscape, this Pokemon's Attack is multiplied by 1.5.",
		shortDesc: "If Hail or Snowscape is active, this Pokemon's Attack is 1.5x.",
		onModifyAtkPriority: 5,
		onModifyAtk(atk, pokemon) {
			if (SNOW.includes(pokemon.effectiveWeather())) return this.chainModify(1.5);
		},
	},
	exoskeleton: {
		name: 'Exoskeleton', num: -1707, rating: 3, flags: { breakable: 1 },
		desc: 'This Pokemon takes half damage from Rock-type attacks and Stealth Rock, and 1.5 times the damage from Fighting-type attacks.',
		shortDesc: '0.5x damage from Rock attacks and Stealth Rock, 1.5x from Fighting attacks.',
		onSourceModifyAtkPriority: 6,
		onSourceModifyAtk(atk, attacker, defender, move) {
			if (['Rock', 'Fighting'].includes(move.type)) return this.chainModify(move.type === 'Rock' ? 0.5 : 1.5);
		},
		onSourceModifySpAPriority: 5,
		onSourceModifySpA(atk, attacker, defender, move) {
			if (['Rock', 'Fighting'].includes(move.type)) return this.chainModify(move.type === 'Rock' ? 0.5 : 1.5);
		},
		onDamage(damage, target, source, effect) {
			if (effect && effect.id === 'stealthrock') return damage / 2;
		},
	},
	breakneck: {
		name: 'Breakneck', num: -1708, rating: 3, flags: {},
		desc: "This Pokemon's attacks of 60 power or less have their priority increased by 1, including Struggle. Those whose power varies are left as they are.",
		shortDesc: "This Pokemon's moves of 60 power or less have +1 priority, including Struggle.",
		onModifyPriority(priority, pokemon, target, move) {
			if (move.category !== 'Status' && move.basePower > 0 && move.basePower <= 60) return priority + 1;
		},
	},
	nullspace: {
		name: 'Null Space', num: -1709, rating: 4, flags: { breakable: 1 },
		desc: "This Pokemon ignores other Pokemon's Attack, Special Attack, and accuracy stat stages when taking damage, and ignores other Pokemon's Defense, Special Defense, and evasiveness stat stages when dealing damage.",
		shortDesc: "This Pokemon ignores other Pokemon's stat stages when taking or doing damage.",
		onAnyModifyBoost(boosts, pokemon) {
			const me = this.effectState.target;
			if (me === pokemon) return;
			if (me === this.activePokemon && pokemon === this.activeTarget) Object.assign(boosts, { def: 0, spd: 0, evasion: 0 });
			if (pokemon === this.activePokemon && me === this.activeTarget) Object.assign(boosts, { atk: 0, def: 0, spa: 0, accuracy: 0 });
		},
	},
	dualinjection: {
		name: 'Dual Injection', num: -1710, rating: 2, flags: {},
		desc: "This Pokemon's contact moves have a 50% chance to poison the target. If it has a non-volatile status condition already, they have a 50% chance to cure it.",
		shortDesc: 'Contact moves: 50% chance to poison, or to cure a target that has a status.',
		onSourceDamagingHit(damage, target, source, move) {
			if (!target.hp || target.hasAbility('shielddust') || target.hasItem('covertcloak')) return;
			if (!this.checkMoveMakesContact(move, target, source) || !this.randomChance(1, 2)) return;
			if (!target.status) target.trySetStatus('psn', source);
			// (Once for a move: what its second hit cures, its first may have done.)
			else if (move.hit === 1) target.cureStatus();
		},
	},
	contraction: {
		name: 'Contraction', num: -1711, rating: 4, flags: {},
		desc: "This Pokemon's Attack is multiplied by 1.5 if no opposing Pokemon has moved yet this turn.",
		shortDesc: "If this Pokemon moves first, its Attack is 1.5x.",
		onModifyAtkPriority: 5,
		onModifyAtk(atk, pokemon) {
			if (first(pokemon)) return this.chainModify(1.5);
		},
	},
	stonegaze: {
		name: 'Stone Gaze', num: -1712, rating: 2, flags: {},
		desc: "This Pokemon's attacks without a chance to paralyze gain a 10% chance to paralyze the target.",
		shortDesc: "This Pokemon's attacks gain a 10% chance to paralyze.",
		// Stench's way.
		onModifyMovePriority: -1,
		onModifyMove(move) {
			if (move.category === 'Status') return;
			move.secondaries ||= [];
			if (!move.secondaries.some(secondary => secondary.status === 'par')) move.secondaries.push({ chance: 10, status: 'par' });
		},
	},
	gritandgrind: {
		name: 'Grit and Grind', num: -1713, rating: 2, flags: {},
		desc: "After this Pokemon hits with a contact move, it has the effect of Rage: until its next move, its Attack is raised by 1 stage each time it is hit by another Pokemon's attack.",
		shortDesc: 'After a contact move: Attack +1 for each hit it takes until its next move.',
		onSourceDamagingHit(damage, target, source, move) {
			if (source.hp && this.checkMoveMakesContact(move, source, target)) source.addVolatile('rage');
		},
	},
	initialfury: {
		name: 'Initial Fury', num: -1714, rating: 4, flags: {},
		desc: "This Pokemon's offensive stat is multiplied by 1.5 for the first move it uses after it switches in.",
		shortDesc: "This Pokemon's offensive stat is 1.5x for its first move after switching in.",
		onModifyAtkPriority: 5,
		onModifyAtk(atk, pokemon) {
			if (pokemon.activeMoveActions <= 1) return this.chainModify(1.5);
		},
		onModifySpAPriority: 5,
		onModifySpA(spa, pokemon) {
			if (pokemon.activeMoveActions <= 1) return this.chainModify(1.5);
		},
	},
	chainstriker: {
		name: 'Chain Striker', num: -1715, rating: 3.5, flags: {},
		desc: 'The damage of a move this Pokemon uses on consecutive turns is multiplied by 1.1, 1.2, 1.3, 1.5 and 2 at the most. It goes back to normal if the move fails, or the Pokemon switches out or uses another move.',
		shortDesc: 'Damage of moves used on consecutive turns is increased. Max 2x after 5 turns.',
		onTryMovePriority: -2,
		onTryMove(pokemon, target, move) {
			if (move.callsMove) return;
			const again = this.effectState.move === move.id && (pokemon.moveLastTurnResult || pokemon.volatiles['twoturnmove']);
			this.effectState.times = again ? Math.min(5, this.effectState.times + 1) : 0;
			this.effectState.move = move.id;
		},
		onModifyDamage() {
			if (this.effectState.times) return this.chainModify([0, 1.1, 1.2, 1.3, 1.5, 2][this.effectState.times]);
		},
	},
	germaphobe: stronger('Germaphobe', -1716, 'Clean'),
	tempestwinds: {
		...boosted(23, X1_2, move => move.flags['wind']), name: 'Tempest Winds', num: -1717, rating: 3,
		desc: "This Pokemon's wind attacks have their power multiplied by 1.2.",
		shortDesc: "This Pokemon's wind moves have 1.2x power.",
	},
	relentless: {
		name: 'Relentless', num: -1718, rating: 4, flags: {},
		desc: 'If this Pokemon knocks out a target with a move it would have to recharge after, it does not have to.',
		shortDesc: 'No need to recharge after a move that knocks out its target.',
		onSourceAfterFaint(length, target, source, effect) {
			if (!effect || effect.effectType !== 'Move' || !source.volatiles['mustrecharge']) return;
			this.add('-activate', source, 'ability: Relentless');
			source.removeVolatile('mustrecharge');
		},
	},
	gordianknot: {
		name: 'Gordian Knot', num: -1719, rating: 4, flags: {},
		desc: 'A Pokemon that makes contact with this Pokemon cannot switch out until the end of the next turn.',
		shortDesc: 'A Pokemon making contact with this Pokemon is trapped until the end of the next turn.',
		onDamagingHit(damage, target, source, move) {
			if (source.hp && this.checkMoveMakesContact(move, source, target, true)) source.addVolatile('gordianknot', target);
		},
		condition: {
			noCopy: true,
			duration: 2,
			onStart(pokemon, source) {
				this.add('-activate', pokemon, 'trapped', '[from] ability: Gordian Knot', `[of] ${source}`);
			},
			onRestart() {
				this.effectState.duration = 2;
			},
			onTrapPokemon(pokemon) {
				pokemon.tryTrap();
			},
		},
	},
	epidemic: {
		name: 'Epidemic', num: -1720, rating: 3, flags: {},
		desc: "This Pokemon's Speed is multiplied by 1+(X*0.1), where X is the total number of times any Pokemon has fainted on the user's side, and X cannot be greater than 5.",
		shortDesc: 'This Pokemon has 10% more Speed for each fainted ally, up to 5 allies.',
		onModifySpePriority: 5,
		onModifySpe(spe, pokemon) {
			return this.chainModify(1 + 0.1 * Math.min(5, pokemon.side.totalFainted));
		},
	},
	conditioning: {
		name: 'Conditioning', num: -1721, rating: 3.5, flags: { breakable: 1 },
		desc: 'An attack that the same Pokemon uses against this one on consecutive turns has 75% of its power the second time, 50% the third and 25% from then on.',
		shortDesc: 'Attacks used against it turn after turn: 25% less power each time, down to 25%.',
		onTryHit(target, source, move) {
			if (target === source || move.category === 'Status') return;
			const seen = (this.effectState.seen ||= {});
			const last = seen[source.fullname];
			const again = last && last.move === move.id && last.turn >= this.turn - 1;
			seen[source.fullname] = { move: move.id, turn: this.turn, times: again ? last.times + (last.turn < this.turn ? 1 : 0) : 0 };
		},
		onSourceBasePowerPriority: 17,
		onSourceBasePower(basePower, attacker, defender, move) {
			const last = (this.effectState.seen || {})[attacker.fullname];
			if (last && last.move === move.id && last.times) return this.chainModify(Math.max(0.25, 1 - 0.25 * last.times));
		},
	},
	thornybody: {
		name: 'Thorny Body', num: -1722, rating: 2.5, flags: {},
		desc: 'Pokemon making contact with this Pokemon lose 1/8 of their maximum HP, rounded down.',
		shortDesc: 'Pokemon making contact with this Pokemon lose 1/8 of their max HP.',
		onDamagingHitOrder: 1,
		onDamagingHit(damage, target, source, move) {
			if (this.checkMoveMakesContact(move, source, target, true)) this.damage(source.baseMaxhp / 8, source, target);
		},
	},
	whiteknight: {
		name: 'White Knight', num: -1723, rating: 3, flags: {},
		desc: 'Once this Pokemon has been on the field, it comes back for an ally: if an active one has less than 1/2 of its maximum HP at the end of a turn, this Pokemon switches in for it. This happens once per battle.',
		shortDesc: 'Once per battle, switches in for an ally below half HP, if it was on the field before.',
		onStart(pokemon) {
			if (!pokemon.m.knighted) pokemon.side.addSideCondition('whiteknight', pokemon, this.effect);
		},
		condition: {
			onSideResidualOrder: 30,
			onSideResidual(side) {
				const knight = this.effectState.source;
				if (!knight || !knight.hp || knight.isActive || knight.baseAbility !== 'whiteknight') return;
				const ally = side.active.find(pokemon => pokemon && pokemon.hp && pokemon.hp < pokemon.maxhp / 2 && !pokemon.volatiles['commanding'] && !pokemon.isSkyDropped());
				if (!ally) return;
				knight.m.knighted = true;
				side.removeSideCondition('whiteknight');
				this.add('-message', `${knight.name} comes to ${ally.name}'s rescue!`);
				this.actions.switchIn(knight, ally.position, null, true);
				this.add('-ability', knight, 'White Knight');
			},
		},
	},
	adept: {
		name: 'Adept', num: -1724, rating: 2, flags: {},
		desc: "This Pokemon's physical attacks that make contact become special attacks and have their power multiplied by 1.2.",
		shortDesc: "This Pokemon's physical contact moves become special and have 1.2x power.",
		onModifyMovePriority: 22,
		onModifyMove(move) {
			if (move.category !== 'Physical' || !move.flags['contact']) return;
			move.category = 'Special';
			move.adept = true;
		},
		onBasePowerPriority: 23,
		onBasePower(basePower, attacker, defender, move) {
			if (move.adept) return this.chainModify(X1_2);
		},
	},
	mythicarcher: {
		name: 'Mythic Archer', num: -1725, rating: 4, flags: {},
		desc: "This Pokemon's physical attacks that do not make contact become special attacks and have their power multiplied by 1.3.",
		shortDesc: "This Pokemon's non-contact physical moves become special and have 1.3x power.",
		onModifyMovePriority: 22,
		onModifyMove(move) {
			if (move.category !== 'Physical' || move.flags['contact']) return;
			move.category = 'Special';
			move.mythic = true;
		},
		onBasePowerPriority: 23,
		onBasePower(basePower, attacker, defender, move) {
			if (move.mythic) return this.chainModify(X1_3);
		},
	},
	pantheon: {
		name: 'Pantheon', num: -1726, rating: 1, flags: {},
		desc: "If another Pokemon with this Ability is on the field, on either side, this Pokemon's highest stat, not counting HP or stat stages, is multiplied by 1.5.",
		shortDesc: 'If another Pokemon with Pantheon is on the field, its highest stat is 1.5x.',
		...Object.fromEntries(['Atk', 'Def', 'SpA', 'SpD', 'Spe'].flatMap(stat => [[`onModify${stat}Priority`, stat === 'Def' || stat === 'SpD' ? 6 : 5], [`onModify${stat}`, function (value, pokemon) {
			if (pokemon.getBestStat(false, true) !== stat.toLowerCase()) return;
			if (this.getAllActive().some(other => other !== pokemon && other.hasAbility('pantheon'))) return this.chainModify(1.5);
		}]])),
	},
	frontloadassault: {
		name: 'Frontload Assault', num: -1727, rating: 4, flags: {},
		desc: 'The first time in a battle that this Pokemon uses an attack, its critical hit ratio is raised by 3 stages until it switches out.',
		shortDesc: 'From its first attack until it switches out: critical hit ratio +3. Once per battle.',
		onBeforeMovePriority: 0.5,
		onBeforeMove(pokemon, target, move) {
			if (move.category === 'Status' || pokemon.m.frontloaded) return;
			pokemon.m.frontloaded = true;
			this.add('-activate', pokemon, 'ability: Frontload Assault');
			pokemon.addVolatile('frontloadassault');
		},
		condition: {
			noCopy: true,
			onModifyCritRatio(critRatio, pokemon) {
				if (pokemon.hasAbility('frontloadassault')) return critRatio + 3;
			},
		},
	},
	phytogenetic: stronger('Phytogenetic', -1728, 'Grass'),
	malintent: {
		name: 'Malintent', num: -1729, rating: 3.5, flags: {},
		desc: 'When this Pokemon uses Toxic Spikes, both layers are set at once.',
		shortDesc: 'This Pokemon sets 2 layers of Toxic Spikes instead of 1.',
		onModifyMove(move) {
			if (move.id === 'toxicspikes') move.onHitSide = function (side, source, effect) { side.addSideCondition('toxicspikes', source, effect); };
		},
	},
	symphony: {
		...boosted(7, X1_3, move => move.flags['sound']), name: 'Symphony', num: -1730, rating: 3.5,
		desc: "This Pokemon's sound-based attacks have their power multiplied by 1.3.",
		shortDesc: "This Pokemon's sound moves have 1.3x power.",
	},
	envious: {
		name: 'Envious', num: -1731, rating: 4, flags: {},
		desc: "On switch-in, this Pokemon's Attack is raised by 1 stage if an opposing Pokemon has a raised stat stage.",
		shortDesc: "On switch-in, this Pokemon's Attack is raised by 1 if a foe has a stat raised.",
		onStart(pokemon) {
			if (pokemon.foes().some(foe => Object.values(foe.boosts).some(by => by > 0))) this.boost({ atk: 1 }, pokemon, pokemon);
		},
	},
	elementacles: {
		name: 'Elementacles', num: -1732, rating: 4, flags: {},
		desc: "This Pokemon's type changes to match the type of the punch-based move it is about to use, each time. This effect comes after all effects that change a move's type.",
		shortDesc: "This Pokemon's type changes to the type of the punch-based move it is using.",
		onPrepareHit(source, target, move) {
			if (!move.flags['punch'] || move.hasBounced || move.sourceEffect === 'snatch' || move.type === '???' || source.getTypes().join() === move.type) return;
			if (source.setType(move.type)) this.add('-start', source, 'typechange', move.type, '[from] ability: Elementacles');
		},
	},
	electrosphere: sphere('Electrosphere', -1733, 'Electric'),
	volcanicsurge: {
		name: 'Volcanic Surge', num: -1734, rating: 4, flags: {},
		desc: 'On switch-in, this Pokemon summons Volcanic Terrain.',
		shortDesc: 'On switch-in, this Pokemon summons Volcanic Terrain.',
		onStart(source) { this.field.setTerrain('volcanicterrain'); },
	},
	forestsprotection: {
		name: "Forest's Protection", num: -1735, rating: 4, flags: { breakable: 1 },
		desc: 'This Pokemon is immune to attacks that are four times as effective against it.',
		shortDesc: 'This Pokemon is immune to what it would be 4x weak to.',
		onTryHit(target, source, move) {
			if (target === source || move.category === 'Status' || move.type === '???' || !target.runImmunity(move) || target.runEffectiveness(move) < 2) return;
			this.add('-immune', target, "[from] ability: Forest's Protection");
			return null;
		},
	},
	sterilize: {
		name: 'Sterilize', num: -1736, rating: 4, flags: {},
		desc: "This Pokemon's Normal-type moves become Clean-type moves and have their power multiplied by 1.2. This effect comes after other effects that change a move's type, but before Ion Deluge and Electrify's effects.",
		shortDesc: "This Pokemon's Normal-type moves become Clean type and have 1.2x power.",
		onModifyTypePriority: -1,
		onModifyType(move, pokemon) {
			if (move.type !== 'Normal' || ['judgment', 'multiattack', 'naturalgift', 'revelationdance', 'technoblast', 'terrainpulse', 'weatherball'].includes(move.id)) return;
			if ((move.isZ && move.category !== 'Status') || (move.id === 'terablast' && pokemon.terastallized)) return;
			move.type = 'Clean';
			move.typeChangerBoosted = this.effect;
		},
		onBasePowerPriority: 23,
		onBasePower(basePower, pokemon, target, move) {
			if (move.typeChangerBoosted === this.effect) return this.chainModify(X1_2);
		},
	},
	bubblearmor: {
		name: 'Bubble Armor', num: -1737, rating: 4, flags: {},
		desc: "This Pokemon's Defense and Special Defense are raised by 1 stage after it is damaged by a Water-type attack.",
		shortDesc: "This Pokemon's Defense and Sp. Def are raised by 1 when hit by a Water attack.",
		onDamagingHit(damage, target, source, move) {
			if (move.type === 'Water') this.boost({ def: 1, spd: 1 });
		},
	},
	insulation: {
		name: 'Insulation', num: -1738, rating: 3, flags: { breakable: 1 },
		desc: 'This Pokemon takes 3/4 damage from Electric-, Fire- and Ice-type attacks.',
		shortDesc: 'This Pokemon takes 0.75x damage from Electric, Fire and Ice attacks.',
		onSourceModifyDamagePriority: 6,
		onSourceModifyDamage(damage, source, target, move) {
			if (['Electric', 'Fire', 'Ice'].includes(move.type)) return this.chainModify(0.75);
		},
	},
	hydrosphere: sphere('Hydrosphere', -1739, 'Water'),
	recoilingrecovery: {
		name: 'Recoiling Recovery', num: -1740, rating: 2, flags: { breakable: 1 },
		desc: "Prevents other Pokemon from lowering this Pokemon's stat stages. Each time one tries, this Pokemon restores 16% of its maximum HP, rounded down.",
		shortDesc: "Other Pokemon can't lower its stat stages; it heals 16% of its max HP when one tries.",
		onTryBoost(boost, target, source, effect) {
			if (!source || target === source) return;
			let tried = false;
			for (const stat in boost) if (boost[stat] < 0) {
				delete boost[stat];
				tried = true;
			}
			if (!tried) return;
			if (!effect.secondaries && effect.id !== 'octolock') this.add('-fail', target, 'unboost', '[from] ability: Recoiling Recovery', `[of] ${target}`);
			this.heal(target.baseMaxhp * 0.16, target, target);
		},
	},
	boostingblessing: {
		name: 'Boosting Blessing', num: -1741, rating: 3.5, flags: {},
		desc: "Each Pokemon that this Pokemon's status moves heal has its Attack and Special Attack raised by 1 stage.",
		shortDesc: "This Pokemon's healing moves give their targets +1 Attack and Sp. Atk.",
		onAnyTryHealPriority: -10,
		onAnyTryHeal(damage, target, source, effect) {
			const me = this.effectState.target;
			if (!damage || !effect || effect.effectType !== 'Move' || effect.category !== 'Status' || this.activePokemon !== me || !this.activeMove || this.activeMove.id !== effect.id) return;
			if (target.hp && target.hp < target.maxhp) this.boost({ atk: 1, spa: 1 }, target, me);
		},
	},
	dominus: {
		name: 'Dominus', num: -1742, rating: 2, flags: {},
		desc: 'If this Pokemon attacks and knocks out another Pokemon, one of its stats, a random one, is raised by 2 stages.',
		shortDesc: 'If this Pokemon knocks out another with an attack, a random stat is raised by 2.',
		onSourceAfterFaint(length, target, source, effect) {
			if (!effect || effect.effectType !== 'Move') return;
			const stats = ['atk', 'def', 'spa', 'spd', 'spe'].filter(stat => source.boosts[stat] < 6);
			if (stats.length) this.boost({ [this.sample(stats)]: 2 }, source);
		},
	},
	toxinabsorb: draws('Toxin Absorb', -1743, 'Poison', { spa: 1 }, ' and raises its Special Attack by 1 stage when hit by one', ' to raise Sp. Atk by 1'),
	deepbreath: {
		name: 'Deep Breath', num: -1744, rating: 3, flags: {},
		desc: "After an attack of this Pokemon fails or misses, its next attack is a critical hit if it hits.",
		shortDesc: 'After an attack fails or misses, the next one is always a critical hit.',
		onModifyMove(move) {
			if (this.effectState.ready && move.category !== 'Status') move.willCrit = true;
		},
		onAfterMove(source, target, move) {
			if (move.category === 'Status' || !source.hp) return;
			const ready = source.moveThisTurnResult === false;
			if (ready && !this.effectState.ready) this.add('-activate', source, 'ability: Deep Breath');
			this.effectState.ready = ready;
		},
	},
	detritivore: {
		name: 'Detritivore', num: -1745, rating: 4.5, flags: {},
		desc: 'On switch-in, this Pokemon ends the hazards on both sides of the field and restores 6% of its maximum HP, rounded down, for each layer of them.',
		shortDesc: 'On switch-in, clears all hazards. Heals 6% of its max HP for each layer.',
		onStart(pokemon) {
			const layers = hazards(this).reduce((sum, [, , count]) => sum + count, 0);
			if (!layers) return;
			this.add('-ability', pokemon, 'Detritivore');
			sweep(this, this.sides, pokemon, 'ability: Detritivore');
			this.heal(pokemon.baseMaxhp * 0.06 * layers, pokemon, pokemon);
		},
	},
	lightprojection: {
		name: 'Light Projection', num: -1746, rating: 3.5,
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1, notransform: 1 },
		desc: "If this Pokemon is a Panikyu, the damage of its attacks is multiplied by 1.5 until it takes damage from an attack. It is then a Panikyu-Busted for the rest of the battle.",
		shortDesc: '(Panikyu only) Its attacks do 1.5x damage until it takes damage from an attack.',
		onModifyDamage(damage, source) {
			if (source.species.id === 'panikyu') return this.chainModify(1.5);
		},
		onDamagingHit(damage, target) {
			if (target.species.id === 'panikyu') this.effectState.busted = true;
		},
		onUpdate(pokemon) {
			if (!this.effectState.busted || !pokemon.hp || pokemon.species.id !== 'panikyu') return;
			this.add('-activate', pokemon, 'ability: Light Projection');
			pokemon.formeChange('Panikyu-Busted', this.effect, true);
		},
	},
	flowstate: {
		name: 'Flow State', num: -1747, rating: 3, flags: { breakable: 1 },
		desc: "On the turn this Pokemon switches in, other Pokemon's status moves do not affect it.",
		shortDesc: 'On the turn it switches in, this Pokemon is immune to status moves.',
		onTryHit(target, source, move) {
			if (target.activeTurns || target === source || move.category !== 'Status') return;
			this.add('-immune', target, '[from] ability: Flow State');
			return null;
		},
	},
	greedygullet: {
		name: 'Greedy Gullet', num: -1748, rating: 4, flags: {},
		desc: 'At the end of each turn, this Pokemon gains a use of Stockpile, up to three, without its stats being raised.',
		shortDesc: 'Gains 1 Stockpile at the end of each turn, without the stat boosts.',
		onResidualOrder: 28,
		onResidualSubOrder: 2,
		onResidual(pokemon) {
			const stock = pokemon.volatiles['stockpile'];
			if (stock && stock.layers >= 3) return;
			this.add('-ability', pokemon, 'Greedy Gullet');
			if (stock) stock.layers++;
			else pokemon.volatiles['stockpile'] = this.initEffectState({ id: 'stockpile', name: 'Stockpile', target: pokemon, source: pokemon, layers: 1, def: 0, spd: 0 });
			this.add('-start', pokemon, `stockpile${pokemon.volatiles['stockpile'].layers}`);
		},
	},
	kicker: {
		...boosted(23, X1_2, move => move.flags['kick'] || KICKS.includes(move.id)), name: 'Kicker', num: -1749, rating: 3,
		desc: "This Pokemon's kick-based attacks have their power multiplied by 1.2.",
		shortDesc: "This Pokemon's kick-based attacks have 1.2x power.",
	},
	cureall: {
		name: 'Cure-All', num: -1750, rating: 4, flags: {},
		desc: 'When this Pokemon faints, every other Pokemon in its party restores 1/4 of its maximum HP, rounded down, and is cured of its non-volatile status condition.',
		shortDesc: 'When it faints, its party is healed by 25% and cured of status.',
		onFaint(pokemon) {
			this.add('-activate', pokemon, 'ability: Cure-All');
			for (const ally of pokemon.side.pokemon) {
				if (ally === pokemon || ally.fainted || !ally.hp) continue;
				ally.cureStatus();
				if (ally.isActive) this.heal(ally.baseMaxhp / 4, ally, pokemon);
				else if (ally.heal(this.trunc(ally.baseMaxhp / 4))) this.add('-heal', ally, ally.getHealth, '[silent]');
			}
		},
	},
	pioneer: {
		name: 'Pioneer', num: -1751, rating: 5, flags: {},
		desc: "If this Pokemon is active on the first turn of the battle, its Attack, Defense, Special Attack, Special Defense and Speed are multiplied by 1.2 until it switches out.",
		shortDesc: 'If it is out on the first turn, all its stats are 1.2x until it switches out.',
		onStart(pokemon) {
			if (this.turn > 1) return;
			this.add('-ability', pokemon, 'Pioneer');
			this.effectState.pioneer = true;
		},
		...Object.fromEntries(['Atk', 'Def', 'SpA', 'SpD', 'Spe'].flatMap(stat => [[`onModify${stat}Priority`, 5], [`onModify${stat}`, function () {
			if (this.effectState.pioneer) return this.chainModify(X1_2);
		}]])),
	},
	beefguard: {
		...draws('Beef Guard', -1752, 'Fighting', null, '', ''),
		desc: "This Pokemon is immune to Fighting-type moves. If it is not the target of a single-target Fighting-type move used by another Pokemon, it redirects that move to itself, if it is within the range of that move. Its ally restores 1.2 times as much HP from any healing.",
		shortDesc: 'Draws Fighting moves to itself; Fighting immunity. Its ally recovers 1.2x HP.',
		onAllyTryHealPriority: 1,
		onAllyTryHeal(damage, target) {
			if (target !== this.effectState.target) return this.chainModify(X1_2);
		},
	},
	pyrosphere: sphere('Pyrosphere', -1753, 'Fire'),
	elastic: {
		name: 'Elastic', num: -1754, rating: 4, flags: {},
		desc: 'The first time in a battle that one of its moves has no PP left, this Pokemon restores all of that move\'s PP.',
		shortDesc: 'Once per battle, a move that runs out of PP gets it all back.',
		onUpdate(pokemon) {
			const slot = pokemon.hp && !pokemon.m.elastic && !pokemon.transformed && pokemon.moveSlots.find(move => !move.pp);
			if (!slot) return;
			pokemon.m.elastic = true;
			slot.pp = slot.maxpp;
			this.add('-activate', pokemon, 'ability: Elastic', slot.move);
		},
	},
	adaptiveskin: {
		name: 'Adaptive Skin', num: -1755, rating: 4, flags: {},
		desc: "After this Pokemon is damaged by a physical attack, its Defense is raised by 1 stage; after a special one, its Special Defense is.",
		shortDesc: 'When hit by an attack, the defense it was up against is raised by 1.',
		onDamagingHit(damage, target, source, move) {
			this.boost(this.getCategory(move) === 'Physical' ? { def: 1 } : { spd: 1 });
		},
	},
	punchify: stronger('Punchify', -1756, 'Fighting'),
	daunt: {
		name: 'Daunt', num: -1757, rating: 3.5, flags: {},
		desc: 'On switch-in, this Pokemon lowers the Special Attack of opposing Pokemon by 1 stage. Pokemon behind a substitute are immune.',
		shortDesc: 'On switch-in, this Pokemon lowers the Sp. Atk of opponents by 1 stage.',
		onStart(pokemon) {
			let shown = false;
			for (const target of pokemon.adjacentFoes()) {
				if (!shown) this.add('-ability', pokemon, 'Daunt', 'boost');
				shown = true;
				if (target.volatiles['substitute']) this.add('-immune', target);
				else this.boost({ spa: -1 }, target, pokemon, null, true);
			}
		},
	},
	intuition: {
		name: 'Intuition', num: -1758, rating: 4, flags: { breakable: 1 },
		desc: "On the turn this Pokemon switches in, other Pokemon's status moves and the secondary effects of their attacks do not affect it.",
		shortDesc: 'On the turn it switches in: immune to status moves and secondary effects.',
		onTryHit(target, source, move) {
			if (target.activeTurns || target === source || move.category !== 'Status') return;
			this.add('-immune', target, '[from] ability: Intuition');
			return null;
		},
		// Shield Dust's.
		onModifySecondaries(secondaries) {
			if (!this.effectState.target.activeTurns) return secondaries.filter(effect => !!effect.self);
		},
	},
	frigid: {
		name: 'Frigid', num: -1759, rating: 2, flags: {},
		desc: '30% chance a Pokemon making contact with this Pokemon will be frozen.',
		shortDesc: '30% chance a Pokemon making contact with this Pokemon will be frozen.',
		onDamagingHit(damage, target, source, move) {
			if (this.checkMoveMakesContact(move, source, target) && this.randomChance(3, 10)) source.trySetStatus('frz', target);
		},
	},
	scourging: {
		...boosted(23, X1_2, move => move.flags['whip'] || WHIPS.includes(move.id)), name: 'Scourging', num: -1760, rating: 3,
		desc: "This Pokemon's tail- and whip-based attacks have their power multiplied by 1.2.",
		shortDesc: "This Pokemon's tail and whip attacks have 1.2x power.",
	},
	harbinger: {
		name: 'Harbinger', num: -1761, rating: 3, flags: {},
		desc: 'Whatever this Pokemon would poison is badly poisoned instead.',
		shortDesc: 'If this Pokemon poisons a Pokemon, it badly poisons it instead.',
	},
	devouringluster: draws('Devouring Luster', -1762, 'Bug', { atk: 1, spa: 1 }, ' and raises its Attack and Special Attack by 1 stage when hit by one', ' to raise Atk, Sp. Atk by 1'),
	voidarbiter: {
		name: 'Void Arbiter', num: -1763, rating: 2, flags: { breakable: 1 },
		desc: "If there is no weather, no terrain and no Trick Room, Magic Room or Wonder Room, this Pokemon's Defense and Special Defense are multiplied by 1.1.",
		shortDesc: 'With no weather, terrain or room, its Defense and Sp. Def are 1.1x.',
		onModifyDefPriority: 6,
		onModifyDef() { if (empty(this.field)) return this.chainModify(1.1); },
		onModifySpDPriority: 6,
		onModifySpD() { if (empty(this.field)) return this.chainModify(1.1); },
	},
	pinecloak: {
		name: 'Pine Cloak', num: -1764, rating: 3, flags: { breakable: 1 },
		desc: 'Ice-type attacks are resisted by this Pokemon, whatever its types are.',
		shortDesc: 'This Pokemon resists Ice-type attacks regardless of its typing.',
		onEffectiveness(typeMod, target, type, move) {
			if (move.type !== 'Ice') return;
			// For all its types together: -1, or less if they resist it more by themselves.
			const types = target.getTypes();
			if (type !== types[0]) return 0;
			return Math.min(-1, types.reduce((sum, one) => sum + this.dex.getEffectiveness(move, one), 0));
		},
	},
	ignition: {
		name: 'Ignition', num: -1765, rating: 3.5, flags: { breakable: 1 },
		desc: 'This Pokemon is immune to Fire-type moves and restores 1/4 of its maximum HP, rounded down, when hit by a Fire-type move.',
		shortDesc: 'This Pokemon heals 1/4 of its max HP when hit by Fire moves; Fire immunity.',
		onTryHit(target, source, move) {
			if (target === source || move.type !== 'Fire') return;
			if (!this.heal(target.baseMaxhp / 4)) this.add('-immune', target, '[from] ability: Ignition');
			return null;
		},
	},
	vicarious: {
		name: 'Vicarious', num: -1766, rating: 2.5, flags: {},
		desc: "This Pokemon does not take recoil damage besides Struggle, Life Orb, and that from having to give up HP, nor crash damage. Its attacks do not make contact with the target.",
		shortDesc: "This Pokemon takes no recoil or crash damage, and its attacks don't make contact.",
		onModifyMove(move) {
			delete move.flags['contact'];
		},
		onDamage(damage, target, source, effect) {
			if (effect.id === 'recoil' && this.activeMove && this.activeMove.id !== 'struggle') return null;
			if (target === source && CRASHES.includes(effect.id)) return null;
		},
	},
	boundlessjoy: {
		name: 'Boundless Joy', num: -1767, rating: 2, flags: {},
		desc: "Each time this Pokemon or an ally has a stat stage lowered, by anyone, it restores 1/3 of its maximum HP, rounded down.",
		shortDesc: 'It and its allies restore 1/3 of their max HP when a stat of theirs is lowered.',
		onAllyAfterEachBoost(boost, target) {
			if (Object.values(boost).some(by => by < 0)) this.effectState.lowered = target;
		},
		onAllyAfterBoost(boost, target) {
			if (this.effectState.lowered !== target) return;
			this.effectState.lowered = null;
			this.heal(target.baseMaxhp / 3, target, this.effectState.target);
		},
	},
};

const MOVES = {
	cauterizesanctified: {
		num: -1700, name: 'Cauterize-Sanctified', type: 'Clean', category: 'Physical', basePower: 20, accuracy: 90, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 100, status: 'brn' },
		desc: 'Has a 100% chance to burn the target.',
		shortDesc: '100% chance to burn the target.',
	},
	cleansingblast: {
		num: -1701, name: 'Cleansing Blast', type: 'Clean', category: 'Special', basePower: 80, accuracy: true, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: {
			chance: 10,
			onHit(target) {
				target.clearBoosts();
				this.add('-clearboost', target);
			},
		},
		desc: "This move does not check accuracy. Has a 10% chance to set all of the target's stat stages back to 0.",
		shortDesc: "Does not check accuracy. 10% chance to reset target's stats.",
	},
	manastrike: {
		num: -1702, name: 'Mana Strike', type: 'Fairy', category: 'Physical', basePower: 80, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, punch: 1 },
		overrideDefensiveStat: 'spd',
		desc: 'Deals damage to the target based on its Special Defense instead of Defense.',
		shortDesc: 'Damages target based on Sp. Def, not Defense.',
	},
	volcanicterrain: {
		num: -1703, name: 'Volcanic Terrain', type: 'Fire', category: 'Status', basePower: 0, accuracy: true, pp: 10,
		flags: { nonsky: 1, metronome: 1 },
		target: 'all',
		terrain: 'volcanicterrain',
		zMove: { boost: { spa: 1 } },
		condition: {
			effectType: 'Terrain',
			duration: 5,
			durationCallback(source) {
				return source && source.hasItem('terrainextender') ? 8 : 5;
			},
			onCriticalHit: false,
			onFieldStart(field, source, effect) {
				if (effect && effect.effectType === 'Ability') this.add('-fieldstart', 'move: Volcanic Terrain', `[from] ability: ${effect.name}`, `[of] ${source}`);
				else this.add('-fieldstart', 'move: Volcanic Terrain');
			},
			onResidualOrder: 5,
			onResidualSubOrder: 2,
			onResidual(pokemon) {
				if (!pokemon.isGrounded() || pokemon.isSemiInvulnerable()) return;
				if (pokemon.hasItem('lavacake')) this.heal(pokemon.baseMaxhp / 16, pokemon, pokemon, this.dex.items.get('lavacake'));
				else if (!pokemon.hasType('Fire')) this.damage(pokemon.baseMaxhp / 16, pokemon, pokemon);
			},
			onFieldResidualOrder: 27,
			onFieldResidualSubOrder: 7,
			onFieldEnd() {
				this.add('-fieldend', 'move: Volcanic Terrain');
			},
		},
		desc: 'For 5 turns, the terrain becomes Volcanic Terrain. During the effect, no attack can be a critical hit, and at the end of each turn grounded Pokemon that are not Fire types lose 1/16 of their maximum HP, rounded down. Camouflage makes the user a Fire type, Nature Power becomes Lava Plume, Terrain Pulse is Fire type, and Secret Power has a 30% chance to burn. Lasts for 8 turns if the user is holding Terrain Extender. Fails if the current terrain is Volcanic Terrain.',
		shortDesc: '5 turns. No critical hits. Hurts grounded non-Fire types 1/16.',
	},
	contract: {
		num: -1704, name: 'Contract', type: 'Elastic', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1, dance: 1 },
		target: 'self',
		boosts: { def: 1, spe: 1 },
		zMove: { effect: 'clearnegativeboost' },
		desc: "Raises the user's Defense and Speed by 1 stage.",
		shortDesc: "Raises the user's Defense and Speed by 1.",
	},
	frictionbomb: {
		num: -1705, name: 'Friction Bomb', type: 'Elastic', category: 'Special', basePower: 60, accuracy: 95, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 10, volatileStatus: 'confusion' },
		zMove: { boost: { spa: 2 } },
		desc: 'Has a 10% chance to confuse the target.',
		shortDesc: '10% chance to confuse the target. Hits foe(s).',
	},
	igneousburst: {
		num: -1706, name: 'Igneous Burst', type: 'Fire', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		target: 'allAdjacentFoes',
		onBasePower(basePower, source) {
			if (this.field.isTerrain('volcanicterrain') && source.isGrounded()) return this.chainModify(1.5);
		},
		desc: "If the current terrain is Volcanic Terrain and the user is grounded, this move's power is multiplied by 1.5.",
		shortDesc: 'User on Volcanic Terrain: 1.5x power. Hits foe(s).',
	},
	oscillate: {
		num: -1707, name: 'Oscillate', type: 'Elastic', category: 'Status', basePower: 0, accuracy: true, pp: 5,
		flags: { snatch: 1, heal: 1, metronome: 1 },
		target: 'self',
		heal: [1, 3],
		self: { volatileStatus: 'focusenergy' },
		zMove: { effect: 'clearnegativeboost' },
		onModifyMove(move, pokemon) {
			// With nothing to heal, the rest still happens.
			if (pokemon.hp >= pokemon.maxhp) delete move.heal;
		},
		desc: 'The user restores 1/3 of its maximum HP, rounded half up, and its critical hit ratio is raised by 2 stages.',
		shortDesc: 'Heals the user by 1/3 of its max HP. Crit ratio +2.',
	},
	stretchout: {
		num: -1708, name: 'Stretch-Out', type: 'Elastic', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1, dance: 1 },
		target: 'self',
		boosts: { def: 1, spa: 1 },
		zMove: { effect: 'clearnegativeboost' },
		desc: "Raises the user's Defense and Special Attack by 1 stage.",
		shortDesc: "Raises the user's Defense and Sp. Atk by 1.",
	},
	twisttakedown: {
		num: -1709, name: 'Twist Takedown', type: 'Elastic', category: 'Physical', basePower: 100, accuracy: 90, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 50, boosts: { def: -1 } },
		desc: "Has a 50% chance to lower the target's Defense by 1 stage.",
		shortDesc: "50% chance to lower the target's Defense by 1.",
	},
	electrotail: {
		num: -1710, name: 'Electro Tail', type: 'Electric', category: 'Physical', basePower: 80, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, contact: 1, whip: 1 },
		target: 'allAdjacent',
		secondary: { chance: 10, status: 'par' },
		desc: 'Has a 10% chance to paralyze the target.',
		shortDesc: '10% chance to paralyze the target. Hits adjacent Pokemon.',
	},
	glacier: {
		num: -1711, name: 'Glacier', type: 'Ice', category: 'Physical', basePower: 100, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, nonsky: 1 },
		target: 'allAdjacent',
		desc: 'No additional effect.',
		shortDesc: 'No additional effect. Hits adjacent Pokemon.',
	},
	horncharge: {
		num: -1712, name: 'Horn Charge', type: 'Electric', category: 'Physical', basePower: 80, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, contact: 1 },
		secondary: { chance: 20, status: 'par' },
		desc: 'Has a 20% chance to paralyze the target.',
		shortDesc: '20% chance to paralyze the target.',
	},
	clearlight: {
		num: -1713, name: 'Clear Light', type: 'Clean', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { accuracy: 1 },
		zMove: { effect: 'clearnegativeboost' },
		onHit(pokemon) {
			pokemon.cureStatus();
		},
		desc: 'The user cures its non-volatile status condition and its accuracy is raised by 1 stage.',
		shortDesc: "Cures the user's status. Raises its accuracy by 1.",
	},
	elasticwhip: {
		num: -1714, name: 'Elastic Whip', type: 'Elastic', category: 'Physical', basePower: 90, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, whip: 1 },
		secondary: { chance: 10, boosts: { def: -1 } },
		desc: "Has a 10% chance to lower the target's Defense by 1 stage.",
		shortDesc: "10% chance to lower the target's Defense by 1.",
	},
	mysticforce: {
		num: -1715, name: 'Mystic Force', type: 'Dragon', category: 'Special', basePower: 80, accuracy: 95, pp: 15,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 30, self: { boosts: { spa: 1 } } },
		desc: "Has a 30% chance to raise the user's Special Attack by 1 stage.",
		shortDesc: "30% chance to raise the user's Sp. Atk by 1.",
	},
	psychocrash: {
		num: -1716, name: 'Psycho Crash', type: 'Psychic', category: 'Physical', basePower: 120, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		recoil: [33, 100],
		desc: 'If the target lost HP, the user takes recoil damage equal to 33% the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 33% recoil.',
	},
	flashfreeze: {
		num: -1717, name: 'Flash Freeze', type: 'Ice', category: 'Status', basePower: 0, accuracy: 85, pp: 15,
		flags: { protect: 1, reflectable: 1, mirror: 1, metronome: 1 },
		status: 'frz',
		desc: 'Freezes the target. Ice types are immune.',
		shortDesc: 'Freezes the target.',
	},
	snowslide: {
		num: -1718, name: 'Snowslide', type: 'Ice', category: 'Physical', basePower: 75, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		onModifyPriority(priority, source) {
			if (SNOW.includes(source.effectiveWeather())) return priority + 1;
		},
		desc: 'If the weather is Snowscape or Hail, this move has its priority increased by 1.',
		shortDesc: 'User in snow: +1 priority.',
	},
	adhesivewave: {
		num: -1719, name: 'Adhesive Wave', type: 'Elastic', category: 'Special', basePower: 95, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 10, boosts: { spe: -1 } },
		desc: "Has a 10% chance to lower the target's Speed by 1 stage.",
		shortDesc: "10% chance to lower the target's Speed by 1. Hits foe(s).",
	},
	anticyclone: {
		num: -1720, name: 'Anticyclone', type: 'Normal', category: 'Special', basePower: 75, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, wind: 1 },
		onTry(source) {
			return !!source.effectiveWeather();
		},
		onModifyType(move, pokemon) {
			const weather = pokemon.effectiveWeather();
			if (SUN.includes(weather)) move.type = 'Fire';
			else if (RAIN.includes(weather)) move.type = 'Water';
			else if (SNOW.includes(weather)) move.type = 'Ice';
			else move.type = WEATHERS[weather] || move.type;
		},
		onAfterMoveSecondarySelf: clearSky,
		desc: "This move's type is the weather's: Fire in sun, Water in rain, Rock in a sandstorm, Ice in snow. The weather ends after a hit, but for the ones of Primal Reversion and Delta Stream. Fails with no weather.",
		shortDesc: 'Needs weather. Takes its type, then ends it.',
	},
	darkmelody: {
		num: -1721, name: 'Dark Melody', type: 'Dark', category: 'Special', basePower: 85, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		secondary: { chance: 10, status: 'slp' },
		desc: 'Has a 10% chance to put the target to sleep.',
		shortDesc: '10% chance to put the target to sleep.',
	},
	elasticburst: {
		num: -1722, name: 'Elastic Burst', type: 'Elastic', category: 'Physical', basePower: 110, accuracy: 100, pp: 10, priority: -6,
		flags: { protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes last.',
	},
	kistorm: {
		num: -1723, name: 'Ki Storm', type: 'Fighting', category: 'Special', basePower: 105, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1, wind: 1 },
		onAfterMoveSecondarySelf: clearSky,
		desc: 'The weather ends after a hit, but for the ones of Primal Reversion and Delta Stream.',
		shortDesc: 'Ends the weather.',
	},
	purge: {
		num: -1724, name: 'Purge', type: 'Clean', category: 'Special', basePower: 80, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: {
			chance: 30,
			onHit(target) {
				const types = target.getTypes().filter(type => type !== '???');
				if (!types.length) return;
				const gone = this.sample(types);
				const left = types.filter(type => type !== gone);
				retype(this, target, left.length ? left : ['???']);
			},
		},
		desc: "Has a 30% chance to take one of the target's types away, a random one if it has two. A Pokemon with no type left has none until it switches out.",
		shortDesc: "30% chance to remove one of the target's types.",
	},
	reboundlaser: {
		num: -1725, name: 'Rebound Laser', type: 'Elastic', category: 'Special', basePower: 30, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		zMove: { basePower: 250 },
		maxMove: { basePower: 130 },
		basePowerCallback(pokemon) {
			return 30 + 20 * Object.values(pokemon.boosts).reduce((sum, by) => sum + Math.abs(by), 0);
		},
		onAfterMove(source) {
			if (!source.hp || !Object.values(source.boosts).some(Boolean)) return;
			source.clearBoosts();
			this.add('-clearboost', source);
		},
		desc: "Power is equal to 30+(X*20), where X is the number of stages the user's stats are raised or lowered by in all. Then the user's stat stages all go back to 0.",
		shortDesc: "+20 power for each of the user's stat stages, then resets them.",
	},
	retinabeam: {
		num: -1726, name: 'Retina Beam', type: 'Normal', category: 'Special', basePower: 110, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		self: { volatileStatus: 'retinabeam' },
		onTry(source) {
			const { times } = source.volatiles['retinabeam'] || { times: 0 };
			if (!times || this.randomChance(Math.max(0, 4 - times), 4)) return;
			this.add('-fail', source);
			this.attrLastMove('[still]');
			return null;
		},
		condition: {
			noCopy: true,
			duration: 2,
			onStart() { this.effectState.times = 1; },
			onRestart() {
				this.effectState.times++;
				this.effectState.duration = 2;
			},
		},
		desc: 'Used again on the next turn, this move works with a 75% chance, then 50%, 25% and not at all. Any turn without it starts it over.',
		shortDesc: 'More likely to fail each time in a row: 75, 50, 25, 0%.',
	},
	spincycle: {
		num: -1727, name: 'Spin Cycle', type: 'Clean', category: 'Physical', basePower: 80, accuracy: 95, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'any',
		secondary: { chance: 30, volatileStatus: 'confusion' },
		desc: 'Has a 30% chance to confuse the target.',
		shortDesc: '30% chance to confuse the target.',
	},
	thinkfast: {
		num: -1728, name: 'Think Fast', type: 'Psychic', category: 'Special', basePower: 40, accuracy: 100, pp: 30, priority: 1,
		flags: { protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	tsunami: {
		num: -1729, name: 'Tsunami', type: 'Water', category: 'Special', basePower: 130, accuracy: 90, pp: 5,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		self: { boosts: { spa: -2 } },
		desc: "Lowers the user's Special Attack by 2 stages.",
		shortDesc: "Lowers the user's Sp. Atk by 2. Hits foe(s).",
	},
	ultrapurge: {
		num: -1730, name: 'Ultrapurge', type: 'Clean', category: 'Special', basePower: 140, accuracy: 95, pp: 5,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		mindBlownRecoil: true,
		desc: 'The user loses 1/2 of its maximum HP, rounded up, whether or not this move is successful, unless it has the Magic Guard Ability.',
		shortDesc: 'User loses 50% max HP. Hits foe(s).',
	},
	windblast: {
		num: -1731, name: 'Wind Blast', type: 'Flying', category: 'Special', basePower: 90, accuracy: 100, pp: 10,
		flags: { protect: 1, pulse: 1, mirror: 1, distance: 1, wind: 1 },
		target: 'any',
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},
	bristleblast: {
		num: -1732, name: 'Bristle Blast', type: 'Bug', category: 'Special', basePower: 110, accuracy: 70, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 20, volatileStatus: 'flinch' },
		desc: 'Has a 20% chance to make the target flinch.',
		shortDesc: '20% chance to make the target flinch.',
	},
	fierycrash: {
		num: -1733, name: 'Fiery Crash', type: 'Fire', category: 'Physical', basePower: 90, accuracy: 95, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1, defrost: 1 },
		secondary: { chance: 20, self: { status: 'brn' } },
		desc: 'Has a 20% chance to burn the user.',
		shortDesc: '20% chance to burn the user.',
	},
	precisionwhap: {
		num: -1734, name: 'Precision Whap', type: 'Elastic', category: 'Physical', basePower: 80, accuracy: true, pp: 20,
		flags: { protect: 1, mirror: 1, contact: 1, whip: 1 },
		desc: 'This move does not check accuracy.',
		shortDesc: 'Does not check accuracy.',
	},
	espunch: {
		num: -1735, name: 'ES-Punch', type: 'Psychic', category: 'Physical', basePower: 80, accuracy: 100, pp: 10,
		flags: { contact: 1, punch: 1, protect: 1, mirror: 1, metronome: 1 },
		overrideDefensiveStat: 'spd',
		desc: 'Deals damage to the target based on its Special Defense instead of Defense.',
		shortDesc: 'Damages target based on Sp. Def, not Defense.',
	},
	landslide: {
		num: -1736, name: 'Landslide', type: 'Ground', category: 'Physical', basePower: 50, accuracy: 100, pp: 10, priority: -6,
		flags: { contact: 1, protect: 1, mirror: 1, noassist: 1, failcopycat: 1 },
		forceSwitch: true,
		desc: 'If both the user and the target have not fainted, the target is forced to switch out and be replaced with a random unfainted ally. This effect fails if the target used Ingrain previously, has the Suction Cups Ability, or this move hit a substitute.',
		shortDesc: 'Forces the target to switch to a random ally.',
	},
	mysticfang: {
		num: -1737, name: 'Mystic Fang', type: 'Fairy', category: 'Physical', basePower: 70, accuracy: true, pp: 15,
		flags: { bite: 1, contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 10, volatileStatus: 'flinch' },
		desc: 'This move does not check accuracy. Has a 10% chance to make the target flinch.',
		shortDesc: 'Does not check accuracy. 10% chance to flinch.',
	},
	plasticfang: {
		num: -1738, name: 'Plastic Fang', type: 'Elastic', category: 'Physical', basePower: 80, accuracy: 95, pp: 10,
		flags: { bite: 1, contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 20, volatileStatus: 'flinch' },
		desc: 'Has a 20% chance to make the target flinch.',
		shortDesc: '20% chance to make the target flinch.',
	},
	twintrunkwallop: {
		num: -1739, name: 'Twin Trunk Wallop', type: 'Grass', category: 'Physical', basePower: 60, accuracy: 100, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1 },
		multihit: 2,
		secondary: {
			chance: 30,
			onHit(target, source, move) {
				this.heal(source.baseMaxhp / 10, source, source, move);
			},
		},
		desc: "Hits twice. Each hit has a 30% chance to restore 1/10 of the user's maximum HP.",
		shortDesc: 'Hits 2 times. Each: 30% chance to heal 1/10 of max HP.',
	},
	bellyflop: {
		num: -1740, name: 'Belly Flop', type: 'Elastic', category: 'Physical', basePower: 0, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, nonsky: 1 },
		zMove: { basePower: 200 },
		maxMove: { basePower: 130 },
		basePowerCallback(pokemon, target) {
			const heavier = pokemon.getWeight() / target.getWeight();
			return heavier >= 5 ? 120 : heavier >= 4 ? 100 : heavier >= 3 ? 80 : heavier >= 2 ? 60 : 40;
		},
		desc: "This move's power is 120 if the user weighs five times as much as the target or more, 100 if four, 80 if three, 60 if twice as much, and 40 otherwise.",
		shortDesc: 'More power the heavier the user than the target.',
	},
	boltbreaker: {
		num: -1741, name: 'Boltbreaker', type: 'Electric', category: 'Physical', basePower: 70, accuracy: 100, pp: 5, priority: 2,
		flags: { contact: 1, protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		desc: 'Goes before most other moves, and hits through a substitute.',
		shortDesc: 'Nearly always goes first. Hits through substitutes.',
	},
	jab: {
		num: -1742, name: 'Jab', type: 'Fighting', category: 'Physical', basePower: 60, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1 },
		onModifyPriority(priority, source) {
			if (!source.activeMoveActions) return priority + 1;
		},
		desc: 'This move has its priority increased by 1 on the first turn the user is out. It can be used again after that, without it.',
		shortDesc: 'First turn out: +1 priority.',
	},
	astralfist: {
		num: -1743, name: 'Astral Fist', type: 'Dragon', category: 'Physical', basePower: 60, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1, heal: 1 },
		drain: [1, 3],
		ignoreImmunity: { Dragon: true },
		desc: 'The user recovers 1/3 the HP lost by the target, rounded half up. This move can hit Fairy types.',
		shortDesc: 'User recovers 1/3 of the damage dealt. Hits Fairy types.',
	},
	blindingshadow: {
		num: -1744, name: 'Blinding Shadow', type: 'Fairy', category: 'Special', basePower: 90, accuracy: 95, pp: 10,
		flags: { protect: 1, mirror: 1, distance: 1, pulse: 1 },
		target: 'any',
		ignoreImmunity: { Ghost: true },
		zMove: { basePower: 170 },
		onEffectiveness: alsoAs('Ghost'),
		desc: 'This move combines Ghost in its type effectiveness against the target. No type is immune to it.',
		shortDesc: 'Combines Ghost in its type effectiveness.',
	},
	brightstrike: {
		num: -1745, name: 'Bright Strike', type: 'Fairy', category: 'Physical', basePower: 100, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		willCrit: false,
		desc: 'This move cannot be a critical hit.',
		shortDesc: 'Cannot be a critical hit.',
	},
	mischiefmagic: {
		num: -1746, name: 'Mischief Magic', type: 'Ghost', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { spa: 1, spe: 1 },
		zMove: { boost: { atk: 4 } },
		desc: "Raises the user's Special Attack and Speed by 1 stage.",
		shortDesc: "Raises the user's Sp. Atk and Speed by 1.",
	},
	countershock: {
		num: -1747, name: 'Countershock', type: 'Electric', category: 'Physical', basePower: 90, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		onModifyMove(move, pokemon) {
			if (pokemon.volatiles['charge']) (move.secondaries ||= []).push({ chance: 50, status: 'par' });
		},
		desc: 'If the user is charged (Charge, Electromorphosis, Wind Power), this move has a 50% chance to paralyze the target.',
		shortDesc: 'If charged, 50% chance to paralyze.',
	},
	diffractingbeam: {
		num: -1748, name: 'Diffracting Beam', type: 'Electric', category: 'Special', basePower: 100, accuracy: 85, pp: 10,
		flags: { protect: 1, mirror: 1, bypasssub: 1 },
		target: 'allAdjacent',
		desc: 'Hits through a substitute.',
		shortDesc: 'Hits through substitutes. Hits adjacent Pokemon.',
	},
	sandyclaw: {
		num: -1749, name: 'Sandy Claw', type: 'Ground', category: 'Physical', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, boosts: { accuracy: -1 } },
		zMove: { boost: { evasion: 1 } },
		desc: "Has a 30% chance to lower the target's accuracy by 1 stage.",
		shortDesc: "30% chance to lower the target's accuracy by 1.",
	},
	diamonddust: {
		num: -1750, name: 'Diamond Dust', type: 'Rock', category: 'Special', basePower: 80, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, wind: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 100, boosts: { spe: -1 } },
		desc: "Has a 100% chance to lower the target's Speed by 1 stage.",
		shortDesc: "100% chance to lower the target's Speed by 1. Hits foe(s).",
	},
	jadeblade: {
		num: -1751, name: 'Jade Blade', type: 'Rock', category: 'Physical', basePower: 85, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},
	scare: {
		num: -1752, name: 'Scare', type: 'Ghost', category: 'Physical', basePower: 50, accuracy: 100, pp: 30,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 10, volatileStatus: 'flinch' },
		basePowerCallback(pokemon, target, move) {
			return move.basePower * (pokemon.hp >= pokemon.maxhp ? 2 : 1);
		},
		desc: 'Power doubles if the user is at full HP. Has a 10% chance to make the target flinch.',
		shortDesc: '2x power at full HP. 10% chance to flinch.',
	},
	windscythe: {
		num: -1753, name: 'Wind Scythe', type: 'Flying', category: 'Physical', basePower: 80, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1, wind: 1 },
		secondary: { chance: 20, volatileStatus: 'flinch' },
		desc: 'Has a 20% chance to make the target flinch.',
		shortDesc: '20% chance to make the target flinch.',
	},
	bonesplinter: {
		num: -1754, name: 'Bonesplinter', type: 'Ghost', category: 'Physical', basePower: 80, accuracy: 100, pp: 15,
		flags: { bite: 1, contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 20, boosts: { def: -1 } },
		desc: "Has a 20% chance to lower the target's Defense by 1 stage.",
		shortDesc: "20% chance to lower the target's Defense by 1.",
	},
	bleachshower: {
		num: -1755, name: 'Bleach Shower', type: 'Clean', category: 'Special', basePower: 100, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		self: { boosts: { def: -1, spd: -1 } },
		desc: "Lowers the user's Defense and Special Defense by 1 stage.",
		shortDesc: "Lowers the user's Defense and Sp. Def by 1.",
	},
	chemicalsplash: {
		num: -1756, name: 'Chemical Splash', type: 'Clean', category: 'Special', basePower: 50, accuracy: 95, pp: 20,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'brn' },
		desc: 'Has a 30% chance to burn the target.',
		shortDesc: '30% chance to burn the target.',
	},
	fatalsyringe: {
		num: -1757, name: 'Fatal Syringe', type: 'Clean', category: 'Physical', basePower: 120, accuracy: 85, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},
	puritypulse: {
		num: -1758, name: 'Purity Pulse', type: 'Clean', category: 'Special', basePower: 90, accuracy: 100, pp: 20,
		flags: { protect: 1, pulse: 1, mirror: 1 },
		onHit(target) {
			target.cureStatus();
		},
		desc: 'If the target has not fainted, it is cured of its non-volatile status condition.',
		shortDesc: "Cures the target's status.",
	},
	quarantine: {
		num: -1759, name: 'Quarantine', type: 'Clean', category: 'Status', basePower: 0, accuracy: true, pp: 20, priority: -6,
		flags: { reflectable: 1, mirror: 1, bypasssub: 1, allyanim: 1, metronome: 1, noassist: 1, failcopycat: 1 },
		forceSwitch: true,
		zMove: { boost: { spd: 1 } },
		desc: 'The target is forced to switch out and be replaced with a random unfainted ally. Fails if the target is the last unfainted Pokemon in its party, or if the target used Ingrain previously or has the Suction Cups Ability.',
		shortDesc: 'Forces the target to switch to a random ally.',
	},
	rubberknuckle: {
		num: -1760, name: 'Rubber Knuckle', type: 'Elastic', category: 'Physical', basePower: 75, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, punch: 1 },
		secondary: { chance: 10, volatileStatus: 'confusion' },
		zMove: { boost: { spe: 1 } },
		desc: 'Has a 10% chance to confuse the target.',
		shortDesc: '10% chance to confuse the target.',
	},
	burningrubber: {
		num: -1761, name: 'Burning Rubber', type: 'Elastic', category: 'Physical', basePower: 75, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: {
			chance: 40,
			onHit(target, source, move) {
				if (target.moveThisTurn) target.trySetStatus('brn', source, move);
			},
		},
		desc: 'If the target has already moved this turn, this move has a 40% chance to burn it.',
		shortDesc: 'If the target moved first, 40% chance to burn.',
	},
	doubledribble: {
		num: -1762, name: 'Double Dribble', type: 'Elastic', category: 'Physical', basePower: 0, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		zMove: { basePower: 160 },
		maxMove: { basePower: 130 },
		basePowerCallback(pokemon, target) {
			const faster = Math.floor(pokemon.getStat('spe') / target.getStat('spe'));
			return Number.isFinite(faster) ? [40, 60, 80, 120, 150][Math.min(faster, 4)] : 40;
		},
		desc: "This move's power is 150 if the user is four times as fast as the target or more, 120 if three, 80 if twice as fast, 60 if it is as fast or faster, and 40 otherwise.",
		shortDesc: 'More power the faster the user is than the target.',
	},
	elastackle: {
		num: -1763, name: 'Elastackle', type: 'Elastic', category: 'Physical', basePower: 65, accuracy: 100, pp: 10, priority: -6,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1, noassist: 1, failcopycat: 1 },
		selfSwitch: true,
		forceSwitch: true,
		desc: 'If this move hits, the target is forced to switch out for a random ally of its own, and the user switches out as well. Either one stays if it has nobody to switch to.',
		shortDesc: 'Goes last. Switches the target out, and the user.',
	},
	plasticpoke: {
		num: -1764, name: 'Plastic Poke', type: 'Elastic', category: 'Physical', basePower: 40, accuracy: true, pp: 30,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'This move does not check accuracy.',
		shortDesc: 'Does not check accuracy.',
	},
	rubberbullet: {
		num: -1765, name: 'Rubber Bullet', type: 'Elastic', category: 'Special', basePower: 70, accuracy: 95, pp: 10,
		flags: { bullet: 1, protect: 1, mirror: 1 },
		onBasePower(basePower, source, target) {
			if (target.moveThisTurn) return this.chainModify(1.5);
		},
		desc: "This move's power is multiplied by 1.5 if the target has already moved this turn.",
		shortDesc: '1.5x power if the user moves after the target.',
	},
	piercingeyes: {
		num: -1766, name: 'Piercing Eyes', type: 'Rock', category: 'Special', basePower: 100, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'par' },
		desc: 'Has a 30% chance to paralyze the target.',
		shortDesc: '30% chance to paralyze the target.',
	},
	peelout: {
		num: -1767, name: 'Peel Out', type: 'Elastic', category: 'Physical', basePower: 40, accuracy: 100, pp: 30, priority: 1,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	polymerization: {
		num: -1768, name: 'Polymerization', type: 'Elastic', category: 'Physical', basePower: 25, accuracy: 100, pp: 30,
		flags: { contact: 1, protect: 1, mirror: 1 },
		multihit: [2, 5],
		zMove: { basePower: 140 },
		desc: 'Hits two to five times. Has a 35% chance to hit two or three times and a 15% chance to hit four or five times.',
		shortDesc: 'Hits 2-5 times in one turn.',
	},
	ricochetshot: {
		num: -1769, name: 'Ricochet Shot', type: 'Elastic', category: 'Special', basePower: 80, accuracy: true, pp: 15,
		flags: { protect: 1, mirror: 1, bullet: 1 },
		ignoreAbility: true,
		desc: 'This move does not check accuracy. This move and its effects ignore the Abilities of other Pokemon.',
		shortDesc: 'Does not check accuracy. Ignores Abilities.',
	},
	ashestoashes: {
		num: -1770, name: 'Ashes To Ashes', type: 'Fire', category: 'Special', basePower: 130, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1, allyanim: 1, cantusetwice: 1 },
		target: 'allAdjacent',
		onHit(target, source) {
			const item = target.takeItem(source);
			if (item) this.add('-enditem', target, item.name, '[from] move: Ashes To Ashes', `[of] ${source}`);
		},
		desc: "The target's held item is destroyed, whatever it is, unless it is one that cannot be taken. The user cannot select this move on the next turn.",
		shortDesc: "Destroys the target's item. Can't be used twice in a row.",
	},
	exfoliate: {
		num: -1771, name: 'Exfoliate', type: 'Clean', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1 },
		boosts: { spa: 1, spd: 1 },
		zMove: { effect: 'clearnegativeboost' },
		desc: "Raises the target's Special Attack and Special Defense by 1 stage.",
		shortDesc: "Raises the target's Sp. Atk and Sp. Def by 1.",
	},
	wipe: {
		num: -1772, name: 'Wipe', type: 'Clean', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1 },
		target: 'self',
		onHit(pokemon) {
			const seed = pokemon.removeVolatile('leechseed');
			if (seed) this.add('-end', pokemon, 'Leech Seed', '[from] move: Wipe', `[of] ${pokemon}`);
			const swept = sweep(this, pokemon.side, pokemon, 'move: Wipe').length;
			const screens = SCREENS.filter(id => pokemon.side.removeSideCondition(id)).length;
			return !!(seed || swept || screens);
		},
		desc: "Ends the hazards and the Reflect, Light Screen, Aurora Veil, Safeguard and Mist on the user's side, and Leech Seed on the user. Fails if there is none of it.",
		shortDesc: "Clears hazards and screens from the user's side, and Leech Seed.",
	},
	flamingdesire: {
		num: -1773, name: 'Flaming Desire', type: 'Fairy', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 50, self: { boosts: { spa: 1 } } },
		desc: "Has a 50% chance to raise the user's Special Attack by 1 stage.",
		shortDesc: "50% chance to raise the user's Sp. Atk by 1.",
	},
	blotout: {
		num: -1774, name: 'Blot Out', type: 'Clean', category: 'Physical', basePower: 85, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 10, boosts: { accuracy: -1 } },
		desc: "Has a 10% chance to lower the target's accuracy by 1 stage.",
		shortDesc: "10% chance to lower the target's accuracy by 1.",
	},
	toxinwithdrawal: {
		num: -1775, name: 'Toxin Withdrawal', type: 'Clean', category: 'Physical', basePower: 65, accuracy: 100, pp: 30,
		flags: { contact: 1, protect: 1, mirror: 1 },
		basePowerCallback(pokemon, target, move) {
			return move.basePower * (target.status || target.hasAbility('comatose') ? 2 : 1);
		},
		onHit(target, source, move) {
			if (target.status) source.trySetStatus(target.status, target, move);
		},
		desc: 'Power doubles if the target has a non-volatile status condition. The user then gets the same one, if it can have it.',
		shortDesc: '2x power on a target with a status, which the user copies.',
	},
	soapyslide: {
		num: -1776, name: 'Soapy Slide', type: 'Clean', category: 'Physical', basePower: 70, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1 },
		onModifyPriority(priority, source) {
			if (RAIN.includes(source.effectiveWeather())) return priority + 1;
		},
		desc: 'If the weather is Rain Dance or Primordial Sea, this move has its priority increased by 1.',
		shortDesc: 'User in rain: +1 priority.',
	},
	featherdust: {
		num: -1777, name: 'Feather Dust', type: 'Clean', category: 'Physical', basePower: 25, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		multihit: [2, 5],
		zMove: { basePower: 140 },
		maxMove: { basePower: 130 },
		desc: 'Hits two to five times. Has a 35% chance to hit two or three times and a 15% chance to hit four or five times.',
		shortDesc: 'Hits 2-5 times in one turn.',
	},
	holytear: {
		num: -1778, name: 'Holy Tear', type: 'Clean', category: 'Special', basePower: 65, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, heal: 1, metronome: 1 },
		zMove: { effect: 'clearnegativeboost' },
		self: {
			onHit(pokemon, source, move) {
				this.heal(pokemon.baseMaxhp / 4, pokemon, pokemon, move);
			},
		},
		desc: 'The user restores 1/4 of its maximum HP.',
		shortDesc: 'Heals the user by 1/4 of its max HP.',
	},
	gatlinggum: {
		num: -1779, name: 'Gatling Gum', type: 'Elastic', category: 'Special', basePower: 25, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, metronome: 1, bullet: 1 },
		multihit: 3,
		maxMove: { basePower: 90 },
		desc: 'Hits three times.',
		shortDesc: 'Hits 3 times.',
	},
	gumspray: {
		num: -1780, name: 'Gum Spray', type: 'Elastic', category: 'Status', basePower: 0, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		volatileStatus: 'gumspray',
		condition: {
			noCopy: true,
			onStart(pokemon) {
				this.add('-start', pokemon, 'Gum Spray');
			},
			onUpdate(pokemon) {
				if (this.effectState.source && !this.effectState.source.isActive) pokemon.removeVolatile('gumspray');
			},
			onTrapPokemon(pokemon) {
				pokemon.tryTrap();
			},
			onResidualOrder: 14,
			onResidual(pokemon) {
				this.boost({ spe: -1 }, pokemon, this.effectState.source);
			},
			onEnd(pokemon) {
				this.add('-end', pokemon, 'Gum Spray', '[silent]');
			},
		},
		desc: 'The target cannot switch out and its Speed is lowered by 1 stage at the end of each turn, as long as the user is on the field. A Ghost type can still switch.',
		shortDesc: 'Traps the target. Lowers its Speed by 1 each turn.',
	},
	ignitionsand: {
		num: -1781, name: 'Ignition Sand', type: 'Rock', category: 'Special', basePower: 70, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		onHit(target, source, move) {
			target.addVolatile('powder', source, move);
		},
		desc: 'The target is covered in Powder: if it uses a Fire-type move this turn, the move fails and it loses 1/4 of its maximum HP, rounded half up.',
		shortDesc: 'Target: Fire moves fail this turn and hurt it 1/4.',
	},
	rubbertongue: {
		num: -1782, name: 'Rubber Tongue', type: 'Elastic', category: 'Physical', basePower: 40, accuracy: 90, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		multihit: 2,
		secondary: { chance: 5, status: 'par' },
		maxMove: { basePower: 130 },
		desc: 'Hits twice. Has a 5% chance to paralyze the target.',
		shortDesc: 'Hits 2 times in one turn. 5% chance to paralyze the target.',
	},
	saharashroud: {
		num: -1783, name: 'Sahara Shroud', type: 'Rock', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1, metronome: 1 },
		target: 'allySide',
		sideCondition: 'saharashroud',
		onTry() {
			return this.field.isWeather('sandstorm');
		},
		condition: {
			duration: 5,
			onSetStatus(status, target, source, effect) {
				if (!effect || !source || effect.id === 'yawn' || (effect.effectType === 'Move' && effect.infiltrates && !target.isAlly(source)) || target === source) return;
				if (effect.effectType === 'Move' && !effect.secondaries) this.add('-activate', target, 'move: Sahara Shroud');
				return null;
			},
			onTryAddVolatile(status, target, source, effect) {
				if (!effect || !source || !['confusion', 'yawn'].includes(status.id) || target === source || (effect.effectType === 'Move' && effect.infiltrates && !target.isAlly(source))) return;
				if (effect.effectType === 'Move' && !effect.secondaries) this.add('-activate', target, 'move: Sahara Shroud');
				return null;
			},
			onTryBoost(boost, target, source, effect) {
				if (!source || target === source || (effect.effectType === 'Move' && effect.infiltrates && !target.isAlly(source))) return;
				let stopped = false;
				for (const stat in boost) if (boost[stat] < 0) {
					delete boost[stat];
					stopped = true;
				}
				if (stopped && !effect.secondaries) this.add('-activate', target, 'move: Sahara Shroud');
			},
			// Unaware's way, for raised stats alone.
			onFoeModifyBoost(boosts, pokemon) {
				const { target } = this.effectState;
				const none = stats => { for (const stat of stats) if (boosts[stat] > 0) boosts[stat] = 0; };
				if (pokemon === this.activePokemon && this.activeTarget && this.activeTarget.side === target) none(['atk', 'def', 'spa', 'spd', 'spe', 'accuracy']);
				if (pokemon === this.activeTarget && this.activePokemon && this.activePokemon.side === target) none(['def', 'spd', 'evasion']);
			},
			onSideStart(side) {
				this.add('-sidestart', side, 'move: Sahara Shroud');
			},
			onSideResidualOrder: 26,
			onSideResidualSubOrder: 10,
			onSideEnd(side) {
				this.add('-sideend', side, 'move: Sahara Shroud');
			},
		},
		desc: "For 5 turns, the user's side cannot be given a status condition, be confused, or have its stats lowered by other Pokemon, and raised stats of the opposing side do not count in attacks to or from it. Fails unless the weather is Sandstorm.",
		shortDesc: "5 turns: no status, stat drops or foes' boosts. Sand only.",
	},
	lancesessence: {
		num: -1784, name: "Lance's Essence", type: 'Dark', category: 'Special', basePower: 80, accuracy: 90, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 100, boosts: { spa: -1 } },
		desc: "Has a 100% chance to lower the target's Special Attack by 1 stage.",
		shortDesc: "100% chance to lower the target's Sp. Atk by 1.",
	},
	searingslash: {
		num: -1785, name: 'Searing Slash', type: 'Fire', category: 'Physical', basePower: 140, accuracy: 100, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		recoil: [33, 100],
		desc: 'If the target lost HP, the user takes recoil damage equal to 33% the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 33% recoil.',
	},
	aquaimpact: {
		num: -1786, name: 'Aqua Impact', type: 'Water', category: 'Physical', basePower: 40, accuracy: 100, pp: 10, priority: 3,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		secondary: { chance: 100, volatileStatus: 'flinch' },
		basePowerCallback(pokemon, target, move) {
			return move.basePower * (['psn', 'tox'].includes(target.status) ? 2 : 1);
		},
		onTry(source) {
			if (source.activeMoveActions > 1) {
				this.hint('Aqua Impact only works on your first turn out.');
				return false;
			}
		},
		desc: "Has a 100% chance to make the target flinch. Power doubles if the target is poisoned. Fails unless it is the user's first turn on the field.",
		shortDesc: 'Hits first. First turn out only. Flinch. 2x if poisoned.',
	},
	kunaibarrage: {
		num: -1787, name: 'Kunai Barrage', type: 'Poison', category: 'Physical', basePower: 70, accuracy: 90, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		secondary: { chance: 100, status: 'psn' },
		desc: 'Has a 100% chance to poison the target.',
		shortDesc: '100% chance to poison the target.',
	},
	fractureblitz: {
		num: -1788, name: 'Fracture Blitz', type: 'Rock', category: 'Physical', basePower: 60, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		multihit: 2,
		recoil: [25, 100],
		maxMove: { basePower: 130 },
		desc: 'Hits twice. If the target lost HP, the user takes recoil damage equal to 1/4 the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Hits 2 times. Has 1/4 recoil.',
	},
	tailsweep: {
		num: -1789, name: 'Tail Sweep', type: 'Clean', category: 'Physical', basePower: 60, accuracy: 90, pp: 30,
		flags: { contact: 1, protect: 1, mirror: 1, whip: 1 },
		onAfterHit(target, source) {
			sweep(this, source.side, source, 'move: Tail Sweep', 1);
		},
		onAfterSubDamage(damage, target, source) {
			sweep(this, source.side, source, 'move: Tail Sweep', 1);
		},
		desc: "If this move hits, one kind of hazard on the user's side, a random one, is gone.",
		shortDesc: "Ends a random kind of hazard on the user's side.",
	},
	bathbomb: {
		num: -1790, name: 'Bath Bomb', type: 'Clean', category: 'Physical', basePower: 130, accuracy: 85, pp: 5,
		flags: { protect: 1, mirror: 1, metronome: 1, bullet: 1 },
		self: { boosts: { atk: -1, spa: -1 } },
		desc: "Lowers the user's Attack and Special Attack by 1 stage.",
		shortDesc: "Lowers the user's Attack and Sp. Atk by 1.",
	},
	firejet: {
		num: -1791, name: 'Fire Jet', type: 'Fire', category: 'Physical', basePower: 40, accuracy: 100, pp: 20, priority: 1,
		flags: { protect: 1, mirror: 1, metronome: 1, contact: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	eraserswipe: {
		num: -1792, name: 'Eraser Swipe', type: 'Elastic', category: 'Special', basePower: 75, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 50, volatileStatus: 'disable' },
		desc: 'Has a 50% chance to disable the last move the target used, for 4 turns.',
		shortDesc: "50% chance to disable the target's last move.",
	},
	shieldbeam: {
		num: -1793, name: 'Shield Beam', type: 'Steel', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		overrideOffensiveStat: 'spd',
		desc: "Deals damage with the user's Special Defense, and its stat stages, instead of its Special Attack.",
		shortDesc: "Uses user's Sp. Def stat as Sp. Atk in damage calculation.",
	},
	suddenshock: {
		num: -1794, name: 'Sudden Shock', type: 'Electric', category: 'Physical', basePower: 40, accuracy: 100, pp: 30, priority: 1,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	blossomingblast: {
		num: -1795, name: 'Blossoming Blast', type: 'Fairy', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		self: {
			onHit(pokemon) {
				this.add('-activate', pokemon, 'move: Blossoming Blast');
				for (const ally of pokemon.side.pokemon) ally.cureStatus();
			},
		},
		desc: "Every Pokemon in the user's party is cured of its non-volatile status condition.",
		shortDesc: "Cures the user's party of all status conditions.",
	},
	sanctifyingblade: {
		num: -1796, name: 'Sanctifying Blade', type: 'Fairy', category: 'Physical', basePower: 80, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1, slicing: 1 },
		secondary: { chance: 10, boosts: { atk: -1 } },
		desc: "Has a 10% chance to lower the target's Attack by 1 stage.",
		shortDesc: "10% chance to lower the target's Attack by 1.",
	},
	collisionburst: {
		num: -1797, name: 'Collision Burst', type: 'Fire', category: 'Physical', basePower: 100, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1, contact: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 10, volatileStatus: 'flinch' },
		desc: 'Has a 10% chance to make the target flinch.',
		shortDesc: '10% chance to make the target flinch. Hits foe(s).',
	},
	confettirain: {
		num: -1798, name: 'Confetti Rain', type: 'Fairy', category: 'Special', basePower: 60, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, self: { boosts: { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 } } },
		desc: "Has a 10% chance to raise the user's Attack, Defense, Special Attack, Special Defense, and Speed by 1 stage.",
		shortDesc: '10% chance to raise all stats by 1 (not acc/eva).',
	},
	liquifyingburst: {
		num: -1799, name: 'Liquifying Burst', type: 'Steel', category: 'Special', basePower: 80, accuracy: 95, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, status: 'brn' },
		onEffectiveness(typeMod, target, type) {
			if (type === 'Steel') return 1;
		},
		desc: 'This move is super effective against Steel types. Has a 10% chance to burn the target.',
		shortDesc: 'Super effective on Steel. 10% chance to burn.',
	},
	brainfreeze: {
		num: -2000, name: 'Brain Freeze', type: 'Ice', category: 'Physical', basePower: 100, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, distance: 1, metronome: 1 },
		target: 'any',
		secondary: { chance: 10, status: 'frz' },
		zMove: { basePower: 170 },
		onEffectiveness: alsoAs('Psychic'),
		desc: 'This move combines Psychic in its type effectiveness against the target. Has a 10% chance to freeze the target.',
		shortDesc: 'Combines Psychic in its effectiveness. 10% freeze.',
	},
	dryingcurse: {
		num: -2001, name: 'Drying Curse', type: 'Ghost', category: 'Special', basePower: 90, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		onHit(target) {
			if (target.hasType('Water')) retype(this, target, [...new Set(target.getTypes().map(type => (type === 'Water' ? 'Ghost' : type)))]);
		},
		desc: 'If the target is a Water type, that type becomes Ghost until it switches out.',
		shortDesc: "Turns the target's Water type into Ghost.",
	},
	syrupshield: {
		num: -2002, name: 'Syrup Shield', type: 'Fire', category: 'Status', basePower: 0, accuracy: true, pp: 10, priority: 4,
		flags: { metronome: 1, noassist: 1, failcopycat: 1 },
		target: 'self',
		volatileStatus: 'syrupshield',
		stallingMove: true,
		onPrepareHit(pokemon) {
			return !!this.queue.willAct() && this.runEvent('StallMove', pokemon);
		},
		onHit(pokemon) {
			pokemon.addVolatile('stall');
		},
		condition: shield(false, function (source, target) {
			source.trySetStatus('brn', target);
			if (source.getItem().isBerry) source.eatItem(true);
		}),
		desc: 'The user is protected from attacks made by other Pokemon during this turn, but not from status moves. Pokemon making contact with the user are burned, and eat their Berry if they hold one. This move has a 1/X chance of being successful, where X starts at 1 and triples each time this move is successfully used.',
		shortDesc: 'Protects from attacks. Contact: burn, and eats its Berry.',
	},
	syrupslash: {
		num: -2003, name: 'Syrup Slash', type: 'Fairy', category: 'Physical', basePower: 70, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, heal: 1, metronome: 1, slicing: 1 },
		drain: [1, 2],
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up. If Big Root is held by the user, the HP recovered is 1.3x normal, rounded half down.',
		shortDesc: 'User recovers 1/2 of the damage dealt.',
	},
	mercurybullet: {
		num: -2004, name: 'Mercury Bullet', type: 'Steel', category: 'Special', basePower: 90, accuracy: 95, pp: 15,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 100, status: 'psn' },
		desc: 'Has a 100% chance to poison the target.',
		shortDesc: '100% chance to poison the target.',
	},
	blastfield: {
		num: -2005, name: 'Blast Field', type: 'Electric', category: 'Special', basePower: 120, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		recoil: [33, 100],
		desc: 'If the target lost HP, the user takes recoil damage equal to 33% the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 33% recoil.',
	},
	magnetpulse: {
		num: -2006, name: 'Magnet Pulse', type: 'Electric', category: 'Special', basePower: 65, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1, pulse: 1 },
		target: 'allAdjacentFoes',
		volatileStatus: 'magnetpulse',
		condition: {
			noCopy: true,
			duration: 4,
			onStart(pokemon) {
				this.add('-start', pokemon, 'move: Magnet Pulse');
			},
			onDisableMove(pokemon) {
				for (const { id } of pokemon.moveSlots) if (this.dex.moves.get(id).type === 'Electric') pokemon.disableMove(id);
			},
			onBeforeMovePriority: 6,
			onBeforeMove(pokemon, target, move) {
				if (move.isZOrMaxPowered || move.type !== 'Electric') return;
				this.add('cant', pokemon, 'move: Magnet Pulse', move);
				return false;
			},
			onResidualOrder: 20,
			onEnd(pokemon) {
				this.add('-end', pokemon, 'move: Magnet Pulse');
			},
		},
		desc: 'For 4 turns, the targets cannot use Electric-type moves. Z-Moves are not prevented.',
		shortDesc: "Foe(s) can't use Electric moves for 4 turns.",
	},
	motherswarmth: {
		num: -2007, name: "Mother's Warmth", type: 'Normal', category: 'Status', basePower: 0, accuracy: true, pp: 10, priority: 4,
		flags: { metronome: 1, noassist: 1, failcopycat: 1 },
		target: 'self',
		volatileStatus: 'motherswarmth',
		stallingMove: true,
		onPrepareHit(pokemon) {
			return !!this.queue.willAct() && this.runEvent('StallMove', pokemon);
		},
		onHit(pokemon) {
			pokemon.addVolatile('stall');
			for (const ally of pokemon.side.pokemon) ally.cureStatus();
		},
		condition: shield(true),
		desc: 'The user is protected from most moves made by other Pokemon during this turn, and every Pokemon in its party is cured of its non-volatile status condition. This move has a 1/X chance of being successful, where X starts at 1 and triples each time this move is successfully used.',
		shortDesc: "Protects from moves. Cures the user's party of status.",
	},
	mythicarrows: {
		num: -2008, name: 'Mythic Arrows', type: 'Fairy', category: 'Physical', basePower: 90, accuracy: 95, pp: 15,
		flags: { protect: 1, mirror: 1 },
		critRatio: 2,
		secondary: { chance: 20, boosts: { spd: -1 } },
		desc: "Has a higher chance for a critical hit. Has a 20% chance to lower the target's Special Defense by 1 stage.",
		shortDesc: "High critical hit ratio. 20% chance to lower the target's Sp. Def by 1.",
	},
	interstellarrays: {
		num: -2009, name: 'Interstellar Rays', type: 'Psychic', category: 'Special', basePower: 100, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		target: 'allAdjacentFoes',
		onHit(target) {
			if (!target.getAbility().flags['cantsuppress']) target.addVolatile('gastroacid');
		},
		desc: 'The Abilities of the targets have no effect until they switch out, but for those that cannot be suppressed.',
		shortDesc: 'Suppresses the Ability of foe(s).',
	},
	regrowth: {
		num: -2010, name: 'Regrowth', type: 'Grass', category: 'Status', basePower: 0, accuracy: true, pp: 5,
		flags: { snatch: 1, heal: 1, metronome: 1 },
		target: 'self',
		heal: [1, 4],
		zMove: { effect: 'clearnegativeboost' },
		onModifyMove(move, pokemon) {
			// With nothing to heal, the rest still happens.
			if (pokemon.hp >= pokemon.maxhp) delete move.heal;
		},
		boosts: { spa: 1 },
		desc: 'The user restores 1/4 of its maximum HP, rounded half up, and its Special Attack is raised by 1 stage.',
		shortDesc: 'Heals the user by 1/4. Raises its Sp. Atk by 1.',
	},
	tribaltoxins: {
		num: -2011, name: 'Tribal Toxins', type: 'Grass', category: 'Status', basePower: 0, accuracy: 90, pp: 35,
		flags: { powder: 1, protect: 1, reflectable: 1, mirror: 1, metronome: 1 },
		status: 'psn',
		zMove: { boost: { def: 1 } },
		onHit(target, source) {
			const [atk, spa] = ['atk', 'spa'].map(stat => source.getStat(stat, false, true));
			if (atk !== spa) this.boost(atk > spa ? { def: -2 } : { spd: -2 }, target, source);
		},
		desc: "Poisons the target. Lowers its Defense by 2 stages if the user's Attack is higher than its Special Attack, or its Special Defense by 2 stages if it is the other way round. A tie causes no stat drop.",
		shortDesc: "Poisons. -2 Def or Sp. Def, by user's higher offense.",
	},
	danceoff: {
		num: -2012, name: 'Dance Off', type: 'Fairy', category: 'Physical', basePower: 95, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, dance: 1, metronome: 1 },
		onHit(target, source, move) {
			target.addVolatile('taunt', source, move);
		},
		desc: 'The target is taunted: it can only use attacks for its next three turns.',
		shortDesc: 'Applies Taunt to the target.',
	},
	beaconbarrage: {
		num: -2013, name: 'Beacon Barrage', type: 'Psychic', category: 'Special', basePower: 110, accuracy: 95, pp: 5,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		onBasePower(basePower, source, target, move) {
			if (target.runEffectiveness(move) < 0) return this.chainModify([5448, 4096]);
		},
		desc: "This move's power is multiplied by 1.33 if the target resists it.",
		shortDesc: '1.33x power on targets that resist it.',
	},
	chemicalfreeze: {
		num: -2014, name: 'Chemical Freeze', type: 'Poison', category: 'Special', basePower: 85, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		target: 'allAdjacent',
		secondary: { chance: 10, status: 'frz' },
		desc: 'Has a 10% chance to freeze the target.',
		shortDesc: '10% chance to freeze the target. Hits adjacent Pokemon.',
	},
	lethargicwhap: {
		num: -2015, name: 'Lethargic Whap', type: 'Normal', category: 'Physical', basePower: 75, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		onBasePower(basePower, source, target, move) {
			if (target.runEffectiveness(move) < 0) return this.chainModify(2);
		},
		desc: "This move's power is doubled if the target resists it.",
		shortDesc: '2x power on targets that resist it.',
	},
	volcanicslide: {
		num: -2016, name: 'Volcanic Slide', type: 'Rock', category: 'Special', basePower: 40, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		target: 'allAdjacentFoes',
		ignoreImmunity: true,
		onEffectiveness(typeMod) {
			return Math.max(0, typeMod);
		},
		desc: "This move's type effectiveness ignores the types that resist it.",
		shortDesc: 'Ignores resistances. Hits foe(s).',
	},
	stormcloudsmash: {
		num: -2017, name: 'Stormcloud Smash', type: 'Electric', category: 'Physical', basePower: 120, accuracy: 100, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		self: { boosts: { def: -1, spd: -1 } },
		desc: "Lowers the user's Defense and Special Defense by 1 stage.",
		shortDesc: "Lowers the user's Defense and Sp. Def by 1.",
	},
	debrisburst: {
		num: -2018, name: 'Debris Burst', type: 'Poison', category: 'Special', basePower: 160, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		basePowerCallback(pokemon, target, move) {
			return move.basePower / (this.sides.some(side => side.sideConditions['toxicspikes']) ? 2 : 1);
		},
		onHit(target, source, move) {
			target.side.addSideCondition('toxicspikes', source, move);
		},
		onAfterSubDamage(damage, target, source, move) {
			target.side.addSideCondition('toxicspikes', source, move);
		},
		desc: "One layer of Toxic Spikes is set on the target's side after a hit. This move's power is halved if there are Toxic Spikes on either side of the field.",
		shortDesc: 'Sets Toxic Spikes. Half power if there are any.',
	},
	jetstreamblast: {
		num: -2019, name: 'Jetstream Blast', type: 'Flying', category: 'Special', basePower: 75, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1, wind: 1, bullet: 1 },
		critRatio: 2,
		onAfterHit: blowAway,
		onAfterSubDamage(damage, target, source, move) {
			blowAway.call(this, target, source, move);
		},
		desc: 'Has a higher chance for a critical hit. A hit ends the terrain and the hazards on both sides.',
		shortDesc: 'High critical hit ratio. Ends terrain and all hazards.',
	},
	tectonicshock: {
		num: -2020, name: 'Tectonic Shock', type: 'Ground', category: 'Physical', basePower: 100, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, distance: 1, metronome: 1 },
		target: 'any',
		zMove: { basePower: 170 },
		onEffectiveness: alsoAs('Electric'),
		desc: 'This move combines Electric in its type effectiveness against the target.',
		shortDesc: 'Combines Electric in its type effectiveness.',
	},
	burstingsalve: {
		num: -2021, name: 'Bursting Salve', type: 'Fire', category: 'Physical', basePower: 15, accuracy: 100, pp: 10, priority: 1,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		multihit: [2, 5],
		desc: 'Hits two to five times. Has a 35% chance to hit two or three times and a 15% chance to hit four or five times.',
		shortDesc: 'Hits 2-5 times in one turn.',
	},
	automatonmight: {
		num: -2022, name: 'Automaton Might', type: 'Grass', category: 'Physical', basePower: 100, accuracy: 100, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: {
			chance: 100,
			onHit(target, source, move) {
				if (this.field.isTerrain('grassyterrain')) target.addVolatile('trapped', source, move, 'trapper');
			},
		},
		desc: 'If the current terrain is Grassy Terrain, the target cannot switch out as long as the user is on the field.',
		shortDesc: 'On Grassy Terrain: traps the target.',
	},
	sobashot: {
		num: -2023, name: 'Soba Shot', type: 'Ground', category: 'Special', basePower: 0, accuracy: true, pp: 20,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 100, boosts: { spe: -1 } },
		basePowerCallback(pokemon, target) {
			const weight = target.getWeight();
			return [100, 250, 500, 1000, 2000].filter(limit => weight >= limit).length * 20 + 20;
		},
		desc: "This move does not check accuracy. Has a 100% chance to lower the target's Speed by 1 stage. This move's power is 20 if the target weighs less than 10 kg, 40 if less than 25 kg, 60 if less than 50 kg, 80 if less than 100 kg, 100 if less than 200 kg, and 120 otherwise.",
		shortDesc: 'More power the heavier the target. Lowers its Speed by 1.',
	},
	airpurify: {
		num: -2024, name: 'Air Purify', type: 'Flying', category: 'Status', basePower: 0, accuracy: true, pp: 5,
		flags: { snatch: 1, distance: 1, bypasssub: 1, metronome: 1 },
		target: 'all',
		onHitField(target, source, move) {
			const wind = source.side.addSideCondition('tailwind', source, move);
			const cured = this.getAllActive().filter(pokemon => pokemon.cureStatus()).length;
			if (cured) this.boost({ spa: cured }, source, source, move);
			return !!(wind || cured);
		},
		desc: "The user's side gets a Tailwind. Every Pokemon on the field is cured of its non-volatile status condition, and the user's Special Attack is raised by 1 stage for each.",
		shortDesc: "Tailwind. Cures everyone's status: +1 Sp. Atk for each.",
	},
	heartbreak: {
		num: -2025, name: 'Heartbreak', type: 'Fairy', category: 'Special', basePower: 65, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 10, volatileStatus: 'attract' },
		basePowerCallback(pokemon, target, move) {
			return move.basePower * (target.volatiles['attract'] ? 2 : 1);
		},
		desc: 'Power doubles if the target is infatuated. Has a 10% chance to infatuate it, if it is of the opposite gender.',
		shortDesc: '2x power on infatuated foes. 10% chance to infatuate.',
	},
	blimpinggumption: {
		num: -2026, name: 'Blimping Gumption', type: 'Elastic', category: 'Special', basePower: 75, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		onTry(source) {
			return hazards(this).length > 0;
		},
		self: {
			onHit(pokemon, source, move) {
				this.heal(pokemon.baseMaxhp / 5 * hazards(this).length, pokemon, pokemon, move);
			},
		},
		desc: 'The user restores 1/5 of its maximum HP for each kind of hazard on each side of the field. Fails if there is none.',
		shortDesc: 'Heals 1/5 for each hazard on the field. Fails with none.',
	},
	crimsonsap: {
		num: -2027, name: 'Crimson Sap', type: 'Grass', category: 'Special', basePower: 70, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		volatileStatus: 'crimsonsap',
		condition: {
			noCopy: true,
			onStart(pokemon) {
				this.add('-start', pokemon, 'Crimson Sap');
			},
			onModifyPriority(priority) {
				return priority - 1;
			},
		},
		desc: "The target's moves have their priority lowered by 1 until it switches out.",
		shortDesc: "Target's moves have -1 priority until it switches out.",
	},
	spinysalvo: {
		num: -2028, name: 'Spiny Salvo', type: 'Steel', category: 'Physical', basePower: 25, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		multihit: [2, 5],
		onModifyMove(move, pokemon) {
			if (pokemon.getStat('spa', false, true) > pokemon.getStat('atk', false, true)) move.category = 'Special';
		},
		desc: "Hits two to five times. This move becomes a special attack if the user's Special Attack is greater than its Attack, including stat stage changes.",
		shortDesc: "Hits 2-5 times. Special if user's Sp. Atk > Atk.",
	},
	ancienthunt: {
		num: -2029, name: 'Ancient Hunt', type: 'Normal', category: 'Physical', basePower: 100, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1, bite: 1, contact: 1 },
		basePowerCallback(pokemon) {
			return pokemon.species.baseSpecies === 'Dracostomp' ? 100 : 50;
		},
		desc: "This move's power is 100 if the user is a Dracostomp, and 50 otherwise.",
		shortDesc: '100 power for Dracostomp, 50 for others.',
	},
	crystalclaws: {
		num: -2030, name: 'Crystal Claws', type: 'Rock', category: 'Physical', basePower: 90, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 10, boosts: { def: -1 } },
		desc: "Has a 10% chance to lower the target's Defense by 1 stage.",
		shortDesc: "10% chance to lower the target's Defense by 1.",
	},
	fortify: {
		num: -2031, name: 'Fortify', type: 'Rock', category: 'Status', basePower: 0, accuracy: true, pp: 5,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { def: 4 },
		volatileStatus: 'fortify',
		onTry(source, target, move) {
			if (source.volatiles['fortify']) return false;
			if (source.volatiles['trapped']) delete move.volatileStatus;
		},
		condition: {
			onStart(pokemon) {
				this.add('-start', pokemon, 'move: Fortify');
			},
			onTrapPokemon(pokemon) {
				pokemon.tryTrap();
			},
		},
		desc: "Raises the user's Defense by 4 stages, but it becomes prevented from switching out. The user can still switch out if it uses Baton Pass, Flip Turn, Parting Shot, Teleport, U-turn, or Volt Switch. If the user leaves the field using Baton Pass, the replacement will remain trapped. Fails if the user has already been prevented from switching by this effect.",
		shortDesc: "Raises the user's Defense by 4. Traps the user.",
	},
	dirtdrift: {
		num: -2032, name: 'Dirt Drift', type: 'Ground', category: 'Physical', basePower: 60, accuracy: 100, pp: 10, priority: 1,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		self: { boosts: { spe: -2 } },
		desc: "Lowers the user's Speed by 2 stages.",
		shortDesc: "Lowers the user's Speed by 2.",
	},
	lusterbreak: {
		num: -2033, name: 'Luster Break', type: 'Dark', category: 'Physical', basePower: 110, accuracy: 90, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		self: { boosts: { spe: -2 } },
		desc: "Lowers the user's Speed by 2 stages.",
		shortDesc: "Lowers the user's Speed by 2.",
	},
	mistjet: {
		num: -2034, name: 'Mist Jet', type: 'Dark', category: 'Physical', basePower: 110, accuracy: 90, pp: 5,
		flags: { protect: 1, mirror: 1 },
		recoil: [30, 100],
		overrideOffensiveStat: 'spe',
		desc: "Deals damage with the user's Speed instead of its Attack. If the target lost HP, the user takes recoil damage equal to 30% the HP lost by the target, rounded half up, but not less than 1 HP.",
		shortDesc: "Uses user's Speed as Attack. Has 30% recoil.",
	},
	burningweb: {
		num: -2035, name: 'Burning Web', type: 'Fire', category: 'Physical', basePower: 50, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		volatileStatus: 'burningweb',
		condition: {
			noCopy: true,
			duration: 2,
			onStart(pokemon) {
				this.add('-activate', pokemon, 'trapped');
			},
			onRestart() {
				this.effectState.duration = 2;
			},
			onTrapPokemon(pokemon) {
				pokemon.tryTrap();
			},
		},
		desc: 'The target cannot switch out until the end of the next turn.',
		shortDesc: 'Traps the target until the end of the next turn.',
	},
	voltstinger: {
		num: -2036, name: 'Volt Stinger', type: 'Electric', category: 'Physical', basePower: 80, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		critRatio: 2,
		secondary: { chance: 30, status: 'par' },
		desc: 'Has a higher chance for a critical hit. Has a 30% chance to paralyze the target.',
		shortDesc: 'High critical hit ratio. 30% chance to paralyze the target.',
	},
	swarmblind: {
		num: -2037, name: 'Swarmblind', type: 'Bug', category: 'Special', basePower: 110, accuracy: 95, pp: 10,
		flags: { protect: 1, mirror: 1, bypasssub: 1, metronome: 1 },
		volatileStatus: 'swarmblind',
		onHit(target, source, move) {
			if (target.hasType('Bug')) target.addVolatile('confusion', source, move);
		},
		condition: {
			duration: 1,
			onStart(pokemon) {
				this.add('-singleturn', pokemon, 'move: Swarmblind');
			},
			onAnyRedirectTargetPriority: 1,
			onAnyRedirectTarget(target, source, effect, move) {
				const me = this.effectState.target;
				if (source === me || !source.hasType('Bug') || me.isSkyDropped() || !this.validTarget(me, source, move.target)) return;
				if (move.smartTarget) move.smartTarget = false;
				return me;
			},
		},
		desc: 'Hits through a substitute. For the rest of the turn, moves used by Bug types go to the target if they can. A target that is a Bug type is confused.',
		shortDesc: "Bug types' moves go to the target. Confuses Bug types.",
	},
	ultraviolet: {
		num: -2038, name: 'Ultraviolet', type: 'Bug', category: 'Special', basePower: 120, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		self: { boosts: { spa: -1 } },
		desc: "Lowers the user's Special Attack by 1 stage.",
		shortDesc: "Lowers the user's Sp. Atk by 1. Hits foe(s).",
	},
	riftbreaker: {
		num: -2039, name: 'Riftbreaker', type: 'Psychic', category: 'Physical', basePower: 90, accuracy: 100, pp: 5,
		flags: { mirror: 1, metronome: 1 },
		breaksProtect: true,
		desc: "If this move is successful, it breaks through the target's Baneful Bunker, Burning Bulwark, Detect, King's Shield, Protect, Silk Trap, or Spiky Shield for this turn, allowing other Pokemon to attack the target normally. If the target's side is protected by Crafty Shield, Mat Block, Quick Guard, or Wide Guard, that protection is also broken for this turn.",
		shortDesc: "Breaks the target's protection for this turn.",
	},
	cleansingtorque: {
		num: -2040, name: 'Cleansing Torque', type: 'Clean', category: 'Physical', basePower: 80, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 10, status: 'frz' },
		desc: 'Has a 10% chance to freeze the target.',
		shortDesc: '10% chance to freeze the target.',
	},
	rapturenova: {
		num: -2041, name: 'Rapture Nova', type: 'Fairy', category: 'Special', basePower: 120, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		self: { boosts: { def: -1, spd: -1 } },
		desc: "Lowers the user's Defense and Special Defense by 1 stage.",
		shortDesc: "Lowers the user's Defense and Sp. Def by 1.",
	},
	luminarflare: {
		num: -2042, name: 'Luminar Flare', type: 'Psychic', category: 'Special', basePower: 180, accuracy: true, pp: 1,
		flags: {},
		target: 'allAdjacentFoes',
		isZ: 'invadiumz',
		game: 'sanctified', // no one learns it: an item's
		onEffectiveness: alsoAs('Fire'),
		desc: 'This move combines Fire in its type effectiveness against the target.',
		shortDesc: 'Combines Fire in its type effectiveness.',
	},
	alltostone: {
		num: -2043, name: 'All to Stone', type: 'Rock', category: 'Special', basePower: 190, accuracy: true, pp: 1,
		flags: {},
		target: 'allAdjacentFoes',
		isZ: 'petripentiumz',
		game: 'sanctified', // no one learns it: an item's
		onHit(target) {
			if (target.getTypes().join() !== 'Rock') retype(this, target, ['Rock']);
		},
		desc: 'The targets become pure Rock types until they switch out.',
		shortDesc: 'The targets become Rock type.',
	},
	churningchainsaw: {
		num: -2044, name: 'Churning Chainsaw', type: 'Steel', category: 'Physical', basePower: 180, accuracy: true, pp: 1,
		flags: { contact: 1 },
		isZ: 'sawcodiliumz',
		game: 'sanctified', // no one learns it: an item's
		onHit(target, source, move) {
			target.side.addSideCondition('gmaxsteelsurge', source, move);
		},
		onAfterSubDamage(damage, target, source, move) {
			target.side.addSideCondition('gmaxsteelsurge', source, move);
		},
		desc: 'After a hit, G-Max Steelsurge lies on the opposing side: it hurts Pokemon that switch in by their weakness to Steel.',
		shortDesc: 'Sets G-Max Steelsurge on the opposing side.',
	},
	silverbullet: {
		num: -2045, name: 'Silver Bullet', type: 'Steel', category: 'Special', basePower: 100, accuracy: 100, pp: 1,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		game: 'sanctified', // no one learns it: an item's
		onModifyMove(move, pokemon) {
			if (pokemon.getStat('atk', false, true) > pokemon.getStat('spa', false, true)) move.category = 'Physical';
		},
		desc: "The second half of Spiny Salvo with a Silver Round. This move becomes a physical attack if the user's Attack is greater than its Special Attack, including stat stage changes.",
		shortDesc: "Physical if user's Atk > Sp. Atk.",
	},
};

// ---- Items.

// The Mega Stones, with the picture of an official one.
const STONES = {
	sanctifiedaggronite: { num: 4730, name: 'Sanctified Aggronite', of: 'Aggron-Sanctified', icon: 'aggronite' },
	galvantite: { num: 4731, name: 'Galvantite', of: 'Galvantula', icon: 'manectite' },
	heatmorite: { num: 4732, name: 'Heatmorite', of: 'Heatmor', icon: 'cameruptite' },
	gyozitite: { num: 4733, name: 'Gyozitite', of: 'Gyozito', icon: 'lopunnite' },
	coleoterrite: { num: 4734, name: 'Coleoterrite', of: 'Coleoterra', icon: 'heracronite' },
	pyrocerite: { num: 4735, name: 'Pyrocerite', of: 'Pyrocerus', icon: 'charizarditey' },
	croelichite: { num: 4736, name: 'Croelichite', of: 'Croelich', icon: 'gengarite' },
	rampharosite: { num: 4737, name: 'Rampharosite', of: 'Rampharos', icon: 'ampharosite' },
	nihilegite: { num: 4738, name: 'Nihilegite', of: 'Nihilego', icon: 'diancite' },
};
/** 1.2x to the attacks of some types. */
const powers = (...types) => ({
	onBasePowerPriority: 15,
	onBasePower(basePower, user, target, move) {
		if (types.includes(move.type)) return this.chainModify(X1_2);
	},
});
/** Whether it is a Pokemon's own item, which nobody takes. */
const kept = num => function (item, pokemon, source) {
	return !(source && source.baseSpecies.num === num) && pokemon.baseSpecies.num !== num;
};
const items = Items => {
	let num = 4740;
	const row = (name, icon, desc, rest) => ({ name, num: num++, gen: 9, game: 'sanctified', spritenum: (Items[icon] || {}).spritenum, desc, shortDesc: desc, ...rest });
	const out = {};
	for (const [type, crystal, plate, plateIcon, memoryIcon] of [['Elastic', 'Elast', 'Stretch', 'mindplate', 'psychicmemory'], ['Clean', 'Clean', 'Sterile', 'splashplate', 'watermemory']]) {
		out[`${plate}plate`.toLowerCase()] = row(`${plate} Plate`, plateIcon, `Holder's ${type}-type attacks have 1.2x power. Judgment is ${type} type.`,
			{ onPlate: type, ...powers(type), onTakeItem: kept(493), forcedForme: `Arceus-${type}` });
		out[`${crystal}iumz`.toLowerCase()] = row(`${crystal}ium Z`, type === 'Clean' ? 'wateriumz' : 'psychiumz', `Lets the holder use ${/^E/.test(type) ? 'an' : 'a'} ${type}-type status move as a Z-Move.`,
			{ onPlate: type, onTakeItem: false, zMove: true, zMoveType: type, forcedForme: `Arceus-${type}` });
		out[`${type}memory`.toLowerCase()] = row(`${type} Memory`, memoryIcon, `Holder's Multi-Attack is ${type} type.`,
			{ onMemory: type, onTakeItem: kept(773), forcedForme: `Silvally-${type}`, itemUser: [`Silvally-${type}`] });
	}
	return Object.assign(out, {
		disinfectingspray: row('Disinfecting Spray', 'mysticwater', "Holder's Clean-type attacks have 1.2x power.", { fling: { basePower: 30 }, ...powers('Clean') }),
		bouncyball: row('Bouncy Ball', 'twistedspoon', "Holder's Elastic-type attacks have 1.2x power.", { fling: { basePower: 30 }, ...powers('Elastic') }),
		stealthew: row('Stealth - E.W.', 'souldew', "If held by a Latias-Sanctified or a Latios-Sanctified, its Dragon- and Dark-type attacks have 1.2x power.", {
			fling: { basePower: 30 }, itemUser: ['Latios-Sanctified', 'Latias-Sanctified'],
			onBasePowerPriority: 15,
			onBasePower(basePower, user, target, move) {
				if (/^lati[ao]ssanctified$/.test(user.baseSpecies.id) && ['Dragon', 'Dark'].includes(move.type)) return this.chainModify(X1_2);
			},
		}),
		dreamrelic: row('Dream Relic', 'griseousorb', 'If held by a Dracostomp, this item changes it to its Dream form when it switches in.', {
			isPrimalOrb: true, itemUser: ['Dracostomp'],
			onSwitchInPriority: -1,
			onSwitchIn(pokemon) {
				if (pokemon.isActive && pokemon.baseSpecies.name === 'Dracostomp' && !pokemon.transformed) pokemon.formeChange('Dracostomp-Dream', this.effect, true);
			},
			onTakeItem(item, source) { return source.baseSpecies.baseSpecies !== 'Dracostomp'; },
		}),
		sawcodiliumz: row('Sawcodilium Z', 'solganiumz', 'If held by a Sawcodil with Gyro Ball, it can use Churning Chainsaw.', { onTakeItem: false, zMove: 'Churning Chainsaw', zMoveFrom: 'Gyro Ball', itemUser: ['Sawcodil'] }),
		petripentiumz: row('Petripentium Z', 'lycaniumz', 'If held by a Petripent with Piercing Eyes, it can use All to Stone.', { onTakeItem: false, zMove: 'All to Stone', zMoveFrom: 'Piercing Eyes', itemUser: ['Petripent'] }),
		invadiumz: row('Invadium Z', 'lunaliumz', 'If held by an Invadar with Interstellar Rays, it can use Luminar Flare.', { onTakeItem: false, zMove: 'Luminar Flare', zMoveFrom: 'Interstellar Rays', itemUser: ['Invadar'] }),
		fluffypillow: row('Fluffy Pillow', 'leftovers', 'At the end of every turn, a holder that is asleep restores 1/10 of its max HP.', {
			fling: { basePower: 10 },
			onResidualOrder: 5, onResidualSubOrder: 4,
			onResidual(pokemon) {
				if (pokemon.status === 'slp' || pokemon.hasAbility('comatose')) this.heal(pokemon.baseMaxhp / 10);
			},
		}),
		rebixberry: row('Rebix Berry', 'enigmaberry', 'Restores 1/3 of its max HP when the holder switches out. Single use.', {
			isBerry: true, naturalGift: { basePower: 80, type: 'Dragon' },
			onSwitchOut(pokemon) {
				if (pokemon.hp && pokemon.hp < pokemon.maxhp) pokemon.eatItem();
			},
			onEat(pokemon) { this.heal(pokemon.baseMaxhp / 3); },
		}),
		auberberry: row('Auber Berry', 'lansatberry', "The first change another Pokemon makes to the holder's stat stages is reversed. Single use.", {
			isBerry: true, naturalGift: { basePower: 100, type: 'Psychic' },
			onChangeBoost(boost, target, source, effect) {
				if (!source || source === target || (effect && effect.id === 'zpower') || !Object.values(boost).some(Boolean) || !target.eatItem()) return;
				for (const stat in boost) boost[stat] *= -1;
			},
			onEat() {},
		}),
		volcanicseed: row('Volcanic Seed', 'electricseed', "If the terrain is Volcanic Terrain, raises holder's accuracy by 1 stage. Single use.", {
			fling: { basePower: 10 }, boosts: { accuracy: 1 },
			onSwitchInPriority: -1,
			onStart(pokemon) {
				if (!pokemon.ignoringItem() && this.field.isTerrain('volcanicterrain')) pokemon.useItem();
			},
			onTerrainChange(pokemon) {
				if (this.field.isTerrain('volcanicterrain')) pokemon.useItem();
			},
		}),
		lavacake: row('Lava Cake', 'charcoal', 'Volcanic Terrain does not hurt the holder, and heals it by 1/16 of its max HP each turn if it is grounded.', { fling: { basePower: 20 } }),
		ngunishield: row('Nguni Shield', 'assaultvest', "Holder's Defense is 1.5x, but it can only select damaging moves.", {
			fling: { basePower: 80 },
			onModifyDefPriority: 1,
			onModifyDef() { return this.chainModify(1.5); },
			onDisableMove(pokemon) {
				for (const { id } of pokemon.moveSlots) if (this.dex.moves.get(id).category === 'Status' && id !== 'mefirst') pokemon.disableMove(id);
			},
		}),
		bagofcaltrops: row('Bag of Caltrops', 'ironball', 'When the holder faints, a layer of Spikes is set on the opposing side.', {
			onFaint(pokemon) {
				this.add('-activate', pokemon, 'item: Bag of Caltrops');
				pokemon.side.foe.addSideCondition('spikes', pokemon);
			},
		}),
		toughcandy: row('Tough Candy', 'focussash', 'After the holder survives a hit, it survives any other this turn with at least 1 HP. Single use.', {
			onDamagingHit(damage, target) {
				if (target.hp && target.useItem()) target.addVolatile('endure');
			},
		}),
		meatonbone: row('Meat on Bone', 'thickclub', "Holder's attacks that hit once do 1 more damage for every 5 levels it has.", {
			fling: { basePower: 80 },
			// After everything that multiplies: the engine does that to what the last one here gives back.
			onModifyDamagePriority: -100,
			onModifyDamage(damage, source, target, move) {
				if (!move.multihit) return this.finalModify(damage) + Math.floor(source.level / 5);
			},
		}),
		chewyfat: row('Chewy Fat', 'razorfang', 'After the holder hits with a biting move, it restores 1/8 of its max HP.', {
			fling: { basePower: 20 },
			onAfterMoveSecondarySelfPriority: -1,
			onAfterMoveSecondarySelf(source, target, move) {
				if (move.flags['bite'] && source.hp) this.heal(source.baseMaxhp / 8, source, source, this.dex.items.get('chewyfat'));
			},
		}),
		rechargepolicy: row('Recharge Policy', 'weaknesspolicy', "When the holder must recharge, its Defense and Sp. Def are raised by 2 stages. Single use.", {
			fling: { basePower: 60 }, boosts: { def: 2, spd: 2 },
			onUpdate(pokemon) {
				if (pokemon.volatiles['mustrecharge']) pokemon.useItem();
			},
		}),
		speedometer: row('Speedometer', 'metronome', "Holder's critical hit ratio is raised by 1 stage each time a foe switches out, up to 3. Lost when it switches out.", {
			fling: { basePower: 30 },
			onFoeSwitchOut() {
				this.effectState.seen = Math.min(3, (this.effectState.seen || 0) + 1);
			},
			onModifyCritRatio(critRatio) { return critRatio + (this.effectState.seen || 0); },
		}),
		silverround: row('Silver Round', 'silverpowder', "After the holder's Spiny Salvo, it fires a Silver Bullet at the same target. Single use.", {
			fling: { basePower: 20 }, itemUser: ['Spionee'],
			onAfterMoveSecondarySelf(source, target, move) {
				if (move.id !== 'spinysalvo' || !target || !target.hp || !source.hp || !source.useItem()) return;
				this.actions.useMove('silverbullet', source, { target });
			},
		}),
	});
};

/** What official moves have to know of Volcanic Terrain; and four that were CAP's alone are for some of these too. */
function patch({ Moves, Abilities }, change) {
	const lava = battle => battle.field.isTerrain('volcanicterrain');
	change(Moves, 'naturepower', 'onTryHit', own => function (target, pokemon, ...rest) {
		if (!lava(this)) return own.call(this, target, pokemon, ...rest);
		this.actions.useMove('lavaplume', pokemon, { target });
		return null;
	});
	change(Moves, 'secretpower', 'onModifyMove', own => function (move, ...rest) {
		if (lava(this)) move.secondaries = [{ chance: 30, status: 'brn' }];
		else own.call(this, move, ...rest);
	});
	change(Moves, 'camouflage', 'onHit', own => function (target, ...rest) {
		if (!lava(this)) return own.call(this, target, ...rest);
		if (target.getTypes().join() === 'Fire' || !target.setType('Fire')) return false;
		this.add('-start', target, 'typechange', 'Fire');
	});
	change(Moves, 'terrainpulse', 'onModifyType', own => function (move, pokemon, ...rest) {
		if (!lava(this)) own.call(this, move, pokemon, ...rest);
		else if (pokemon.isGrounded()) move.type = 'Fire';
	});
	for (const id of ['rebound', 'mountaineer', 'persistent']) Abilities[id] = { ...Abilities[id], isNonstandard: null };
	Moves.paleowave = { ...Moves.paleowave, isNonstandard: null };
}

const wrap = {
	POKEMON: {
		/** Harbinger: bad poison for poison. Toxic Spikes keep to their layers. */
		setStatus: own => function (status, source = null, effect = null, ...rest) {
			const { event } = this.battle;
			const from = source || (event && event.source);
			const cause = effect || this.battle.effect;
			if ((status === 'psn' || (status && status.id === 'psn')) && from && from !== this && from.hasAbility('harbinger') && !(cause && cause.id === 'toxicspikes')) status = 'tox';
			return own.call(this, status, source, effect, ...rest);
		},
	},
};

/** What Dawn's entry has otherwise, or not at all (see the top); test/partner.test.js compares the rest. */
const DIFFERS = {
	mysticfang: ['secondary'],
	sandyclaw: ['flags'],
	holytear: ['flags'],
	bathbomb: ['secondary'],
	blossomingblast: ['secondary'],
	regrowth: ['secondary'],
	danceoff: ['secondary'],
	volcanicslide: ['secondary'],
	debrisburst: ['secondary'],
};

/** What other games have the code of. */
const SHARED = { pepperspray: 'untamed', momentum: 'untamed', sugarrush: 'xenoverse', petrify: 'uranium', acceleration: 'uranium', hubris: 'insurgence' };

module.exports = { ABILITIES, MOVES, STONES, SHARED, items, DIFFERS, patch, wrap };
