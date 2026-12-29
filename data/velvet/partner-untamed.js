'use strict';
/**
 * Partner: what the Pokemon of Project Untamed use that Showdown does not have (partner.js lays it into
 * the section's dex): the Pokemon of its Mazah region, their Megas, its Mazah forms and Furfrou trims, and
 * the Megas it gives to official Pokemon.
 *
 * Credit: Project Untamed (the Project Untamed team). How an ability or move behaves is as Dawn's texts say
 * and, where those are silent, as the game does it; the code is ours. Data and sprites from the Dawn /
 * Chromatic server, from what it has public, with its owner's OK.
 *
 * Dawn's numbers stand where the game has others (in brackets, the game's):
 *   Crystal Jaw    special and 1.3x (special only).          Micro Strike  1.2x (1.3x).
 *   Healing Sun    1/16 (1/8).                               Blademaster   1.2x (1.3x).
 *   Party Popper   all of the HP (half).                     Jungle Fury   critical hits +1 (+2).
 *   Carpenter      Steel, Grass and Rock moves (all moves of a Pokemon of those types).
 *   Pepper Spray   burns and flinches, then two turns of rest (an attack that burns).
 *   Excite         allies too (the user alone).              Siren Song    90% accurate, 20 PP (100%, 10 PP).
 *   Titan's Wrath  the higher of the two attacking stats (the highest stat of all).
 *   Frost Kick and Chilling Wail freeze (frostbite, which is what a freeze is in the game).
 *
 * The game's own where Dawn's data has a gap: 37 unevolved Pokemon have only Attract, Facade, Protect and
 * Substitute there, and learn what they do in the game as well (`borrowed` in art/partner/untamed.json).
 *
 * What was left open, and the reading used here (test/partner-untamed.test.js holds each):
 *   Frostbite      Dawn has it as a status beside freezing: it is this server's own, which does as the
 *                  game's (frostbite.js). Biting Cold and Sub-Zero Chill give it.
 *   Seance         any Pokemon's ability, a foe's as well, as in the game; once, for then it has another one.
 *   Fervor         when its contact move hits. Momentum counts as the item Metronome does.
 *   Grim Tears     no use on the abilities that are proof against it in the game (GRIMPROOF).
 *   Party Popper   however it faints. Kept until one that is hurt comes in, and it cures no status.
 *   Slippery Peel  like a Red Card: not if its holder faints from the hit.
 *   Freeze Over    the snow its Icy Rock brings lasts five turns, not eight, as in the game.
 *   Overwrite      Dawn has no text: the holder takes the type of the first move it knows, as in the game.
 *   Premonition    the second hit lands at the end of the next turn on whoever is in that place. One at a
 *                  time, none after a move that hit several or that knocked its target out, and none if its
 *                  user has fainted by then.
 *   Zealous Dance  1.5x for its user's Fire moves until the end of the next turn, by the game's text and sums.
 *   Steam Burst    2.25x in rain, before the rain's own half. Rebalancing: +1 for an ally, -2 for a foe.
 *   Pepper Spray   cannot be picked for the two turns after it.
 */

const Frostbite = require('./frostbite.js');

const SUN = ['sunnyday', 'desolateland'];
const SNOW = ['hail', 'snowscape'];
/** The game's abilities that Grim Tears cannot get past. */
const GRIMPROOF = ['unnerve', 'soundproof', 'insomnia', 'oblivious'];
/** Those Seance leaves, besides the ones Receiver does. */
const UNSPOKEN = ['protean', 'colorchange'];

/** Moves of some kind with more power. */
const boosted = (priority, is, by) => ({
	onBasePowerPriority: priority,
	onBasePower(basePower, attacker, defender, move) {
		if (is.call(this, move, attacker, defender)) return this.chainModify(by);
	},
});
const X1_2 = [4915, 4096];
const X1_3 = [5325, 4096];

/** Strelavison's form by its HP. */
function swarm(pokemon) {
	if (pokemon.baseSpecies.baseSpecies !== 'Strelavison' || pokemon.transformed || !pokemon.hp) return;
	const forme = pokemon.hp > pokemon.maxhp / 4 ? 'Strelavison-Swarm' : 'Strelavison';
	if (pokemon.species.name !== forme) pokemon.formeChange(forme, this.effect, false, '0', '[msg]');
}

const ABILITIES = {
	artillerist: {
		name: 'Artillerist', num: -1101, rating: 3,
		...boosted(19, move => move.flags['bullet'], 1.5),
		desc: "This Pokemon's ball and bomb moves have their power multiplied by 1.5.",
		shortDesc: "This Pokemon's ball and bomb moves have 1.5x power.",
		flags: {},
	},
	seance: {
		name: 'Seance', num: -1103, rating: 1,
		desc: 'When another Pokemon faints, this Pokemon takes on its Ability in place of this one. Color Change, Protean and the Abilities that Receiver cannot take are left alone.',
		shortDesc: 'This Pokemon copies the Ability of a Pokemon that faints.',
		onAnyFaint(target) {
			const holder = this.effectState.target;
			const ability = target.getAbility();
			if (holder === target || !holder.hp || ability.flags['noreceiver'] || ability.id === 'noability' || UNSPOKEN.includes(ability.id)) return;
			holder.setAbility(ability, target);
		},
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1 },
	},
	grimtears: {
		name: 'Grim Tears', num: -1104, rating: 3.5,
		desc: 'On switch-in, this Pokemon lowers the Special Attack of adjacent opposing Pokemon by 1 stage. Pokemon behind a substitute and those with the Insomnia, Oblivious, Soundproof or Unnerve Ability are immune.',
		shortDesc: 'On switch-in, this Pokemon lowers the Sp. Atk of adjacent opponents by 1 stage.',
		onStart(pokemon) {
			let shown = false;
			for (const target of pokemon.adjacentFoes()) {
				if (!shown) this.add('-ability', pokemon, 'Grim Tears', 'boost');
				shown = true;
				if (target.volatiles['substitute']) this.add('-immune', target);
				else if (target.hasAbility(GRIMPROOF)) this.add('-fail', target, 'unboost', 'Special Attack', `[from] ability: ${target.getAbility().name}`, `[of] ${target}`);
				else this.boost({ spa: -1 }, target, pokemon, null, true);
			}
		},
		flags: {},
	},
	fervor: {
		name: 'Fervor', num: -1105, rating: 4,
		desc: "This Pokemon's Speed is raised by 1 stage when it hits with a contact move. Once per switch-in.",
		shortDesc: 'Speed +1 after this Pokemon hits with a contact move. Once per switch-in.',
		onSourceDamagingHit(damage, target, source, move) {
			if (this.effectState.fervent || !this.checkMoveMakesContact(move, source, target)) return;
			this.effectState.fervent = true;
			this.boost({ spe: 1 }, source, source);
		},
		flags: {},
	},
	momentum: {
		name: 'Momentum', num: -1106, rating: 4,
		desc: "The damage of this Pokemon's moves is multiplied by 1.2 on the second turn in a row that it uses the same one, 1.4 on the third and so on, up to 2. A failed move, another move or switching out starts it over. It stacks with the item Metronome.",
		shortDesc: 'Damage of the same move used in a row is increased by 20% each time. Max 100%.',
		onTryMovePriority: -2,
		onTryMove(pokemon, target, move) {
			if (move.callsMove) return;
			const again = this.effectState.move === move.id && (pokemon.moveLastTurnResult || pokemon.volatiles['twoturnmove']);
			this.effectState.times = again ? Math.min(5, this.effectState.times + 1) : 0;
			this.effectState.move = move.id;
		},
		onModifyDamage(damage, source, target, move) {
			if (this.effectState.times) return this.chainModify([Math.floor(4096 * (1 + 0.2 * this.effectState.times)), 4096]);
		},
		flags: {},
	},
	crystaljaw: {
		name: 'Crystal Jaw', num: -1107, rating: 3,
		...boosted(19, move => move.flags['bite'], X1_3),
		desc: "This Pokemon's biting moves are special and have their power multiplied by 1.3.",
		shortDesc: "This Pokemon's biting moves become special and have 1.3x power.",
		onModifyMove(move) {
			if (move.flags['bite'] && move.category !== 'Status') move.category = 'Special';
		},
		flags: {},
	},
	baitedline: {
		name: 'Baited Line', num: -1108, rating: 3,
		desc: 'Prevents adjacent opposing Water-type Pokemon from choosing to switch out, unless they are holding a Shed Shell or are a Ghost type.',
		shortDesc: 'Prevents adjacent Water-type foes from choosing to switch.',
		onFoeTrapPokemon(pokemon) {
			if (pokemon.hasType('Water') && pokemon.isAdjacent(this.effectState.target)) pokemon.tryTrap(true);
		},
		onFoeMaybeTrapPokemon(pokemon, source) {
			source ||= this.effectState.target;
			if (source && pokemon.isAdjacent(source) && (!pokemon.knownType || pokemon.hasType('Water'))) pokemon.maybeTrapped = true;
		},
		flags: {},
	},
	partypopper: {
		name: 'Party Popper', num: -1109, rating: 3,
		desc: 'When this Pokemon faints, the next Pokemon to take its place that has lost HP has all of it restored.',
		shortDesc: 'When this Pokemon faints, the next hurt Pokemon will be fully healed.',
		onFaint(pokemon) {
			pokemon.side.addSlotCondition(pokemon, 'partypopper', pokemon);
		},
		condition: {
			onSwitchIn(target) {
				this.singleEvent('Swap', this.effect, this.effectState, target);
			},
			onSwap(target) {
				if (target.fainted || target.hp >= target.maxhp) return;
				target.heal(target.maxhp);
				this.add('-heal', target, target.getHealth, '[from] ability: Party Popper');
				target.side.removeSlotCondition(target, 'partypopper');
			},
		},
		flags: {},
	},
	microstrike: {
		name: 'Micro Strike', num: -1110, rating: 3,
		...boosted(19, (move, attacker, defender) => attacker.getWeight() < defender.getWeight(), X1_2),
		desc: "This Pokemon's attacks have their power multiplied by 1.2 against a target heavier than it is.",
		shortDesc: "This Pokemon's attacks have 1.2x power against heavier targets.",
		flags: {},
	},
	healingsun: {
		name: 'Healing Sun', num: -1111, rating: 1,
		desc: 'If Sunny Day is active, this Pokemon restores 1/16 of its maximum HP, rounded down, at the end of each turn. This effect is prevented if this Pokemon is holding a Utility Umbrella.',
		shortDesc: 'If Sunny Day is active, this Pokemon heals 1/16 of its max HP each turn.',
		onWeather(target, source, effect) {
			if (SUN.includes(effect.id) && !target.hasItem('utilityumbrella')) this.heal(target.baseMaxhp / 16);
		},
		flags: {},
	},
	thermocool: {
		name: 'Thermocool', num: -1112, rating: 2,
		...boosted(21, (move, attacker) => move.type === 'Ice' && SUN.includes(attacker.effectiveWeather()), 1.5),
		desc: "If Sunny Day is active, this Pokemon's Ice-type attacks have their power multiplied by 1.5.",
		shortDesc: "This Pokemon's Ice-type attacks have 1.5x power in Sun.",
		flags: {},
	},
	thermoheat: {
		name: 'Thermoheat', num: -1113, rating: 2,
		...boosted(21, function (move) { return move.type === 'Fire' && this.field.isWeather(SNOW); }, 1.5),
		desc: "If Hail or Snow is active, this Pokemon's Fire-type attacks have their power multiplied by 1.5.",
		shortDesc: "This Pokemon's Fire-type attacks have 1.5x power in Hail or Snow.",
		flags: {},
	},
	carpenter: {
		name: 'Carpenter', num: -1114, rating: 3.5,
		desc: "This Pokemon and its allies' Steel-, Grass- and Rock-type moves have their power multiplied by 1.3.",
		shortDesc: "This Pokemon and its allies' Steel, Grass and Rock moves have 1.3x power.",
		onAllyBasePowerPriority: 22,
		onAllyBasePower(basePower, attacker, defender, move) {
			if (['Steel', 'Grass', 'Rock'].includes(move.type)) return this.chainModify(X1_3);
		},
		flags: {},
	},
	slipperypeel: {
		name: 'Slippery Peel', num: -1115, rating: 2,
		desc: "If this Pokemon survives a hit from a move that makes contact, the attacker is forced to switch out to a random ally. Once per switch-in.",
		shortDesc: 'A Pokemon making contact with this Pokemon is forced out. Once per switch-in.',
		onAfterMoveSecondary(target, source, move) {
			if (this.effectState.slipped || !source || source === target || !source.hp || !target.hp || !this.checkMoveMakesContact(move, source, target)) return;
			if (!source.isActive || !this.canSwitch(source.side) || source.forceSwitchFlag || target.forceSwitchFlag) return;
			this.effectState.slipped = true;
			this.add('-activate', target, 'ability: Slippery Peel');
			if (this.runEvent('DragOut', source, target, move)) source.forceSwitchFlag = true;
		},
		flags: {},
	},
	blademaster: {
		name: 'Blademaster', num: -1116, rating: 3.5,
		...boosted(23, move => move.flags['slicing'], X1_2),
		desc: "This Pokemon's slicing moves have their power multiplied by 1.2 and their critical hit ratio raised by 1 stage.",
		shortDesc: "This Pokemon's slicing moves have 1.2x power and +1 critical hit ratio.",
		onModifyCritRatio(critRatio, source, target, move) {
			if (move.flags['slicing']) return critRatio + 1;
		},
		flags: {},
	},
	trickster: {
		// The rooms ask for it: patch() below.
		name: 'Trickster', num: -1117, rating: 3,
		desc: 'Magic Room, Trick Room and Wonder Room last 7 turns instead of 5 when used by this Pokemon.',
		shortDesc: 'When used, Room effects last 2 more turns.',
		flags: {},
	},
	warriorspirit: {
		name: 'Warrior Spirit', num: -1118, rating: 4,
		desc: "This Pokemon's attacks that are super effective against the target have their damage multiplied by 1.5.",
		shortDesc: "This Pokemon's super effective attacks do 1.5x damage.",
		onModifyDamage(damage, source, target, move) {
			if (target.getMoveHitData(move).typeMod > 0) return this.chainModify(1.5);
		},
		flags: {},
	},
	freezeover: {
		name: 'Freeze Over', num: -1119, rating: 3,
		desc: 'If this Pokemon is a Croacrozen, it changes to its Frozen form while Hail or Snow is active. On switch-in, it sets Snow for 5 turns if it is holding an Icy Rock.',
		shortDesc: 'If Croacrozen, Frozen form in Hail/Snow. Sets Snow if holding Icy Rock.',
		onSwitchInPriority: -2,
		onStart(pokemon) {
			if (pokemon.hasItem('icyrock') && this.field.setWeather('snowscape')) this.field.weatherState.duration = 5;
			this.singleEvent('WeatherChange', this.effect, this.effectState, pokemon);
		},
		onWeatherChange(pokemon) {
			if (pokemon.baseSpecies.baseSpecies !== 'Croacrozen' || pokemon.transformed || !pokemon.isActive || !pokemon.hp) return;
			const forme = SNOW.includes(pokemon.effectiveWeather()) ? 'Croacrozen-Frozen' : 'Croacrozen';
			if (pokemon.species.name !== forme) pokemon.formeChange(forme, this.effect, false, '0', '[msg]');
		},
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1 },
	},
	swarming: {
		name: 'Swarming', num: -1120, rating: 3,
		desc: 'On switch-in and at the end of every turn, if this Pokemon is a Strelavison, it is in its Swarm form if it has more than 1/4 of its maximum HP left, and alone if it has 1/4 or less.',
		shortDesc: 'If Strelavison, Swarm form while it has more than 1/4 max HP, else Solo form.',
		onSwitchInPriority: -1,
		onStart(pokemon) { swarm.call(this, pokemon); },
		onResidualOrder: 29,
		onResidual(pokemon) { swarm.call(this, pokemon); },
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1 },
	},
	junglefury: {
		name: 'Jungle Fury', num: -1121, rating: 1.5,
		desc: "If Grassy Terrain is active, this Pokemon's critical hit ratio is raised by 1 stage.",
		shortDesc: "If Grassy Terrain is active, this Pokemon's critical hit ratio is raised by 1.",
		onModifyCritRatio(critRatio) {
			if (this.field.isTerrain('grassyterrain')) return critRatio + 1;
		},
		flags: {},
	},
	overwrite: {
		name: 'Overwrite', num: -1122, rating: 4,
		desc: "On switch-in or Mega Evolution, this Pokemon's type becomes that of the first move it knows.",
		shortDesc: "This Pokemon's type becomes that of the first move it knows.",
		onStart(pokemon) {
			const [first] = pokemon.moveSlots;
			if (!first) return;
			const type = first.id.startsWith('hiddenpower') ? pokemon.hpType : this.dex.moves.get(first.id).type;
			if (type === '???' || pokemon.getTypes().join() === type || !pokemon.setType(type)) return;
			this.add('-start', pokemon, 'typechange', type, '[from] ability: Overwrite');
		},
		flags: {},
	},
	premonition: {
		name: 'Premonition', num: -1123, rating: 4.5,
		desc: "When this Pokemon hits a single target with an attack of one of its own types, the attack hits that place again at the end of the next turn, with half the power, one strike and no secondary effects. Only one such hit can be on its way at a time. This Pokemon's Doom Desire and Future Sight have 1.5x power, and fail if they would land in the same turn as the second hit.",
		shortDesc: "STAB moves hit again with 0.5x power a turn later. Future Sight, Doom Desire 1.5x.",
		onBasePowerPriority: 21,
		onBasePower(basePower, attacker, defender, move) {
			if (move.flags['futuremove']) return this.chainModify(1.5);
		},
		onAfterMoveSecondarySelf(source, target, move) {
			if (!target || target === source || !target.hp || move.category === 'Status' || move.flags['futuremove'] || move.spreadHit) return;
			if (!source.hasType(move.type) || !target.side.addSlotCondition(target, 'premonition', source, move)) return;
			Object.assign(target.side.slotConditions[target.position]['premonition'], { move: move.id, type: move.type, category: move.category });
			this.add('-ability', source, 'Premonition');
		},
		condition: {
			duration: 2,
			// Before Future Sight (3).
			onResidualOrder: 2,
			onEnd(target) {
				const { source, move, type, category } = this.effectState;
				if (!target || target.fainted || target === source || source.fainted) return;
				const later = target.side.slotConditions[target.position]['futuremove'];
				if (later && later.source === source && this.getOverflowedTurnCount() >= later.endingTurn) {
					delete target.side.slotConditions[target.position]['futuremove'];
					this.add('-fail', source, `move: ${this.dex.moves.get(later.move).name}`);
				}
				const from = this.dex.moves.get(move);
				this.add('-activate', target, 'ability: Premonition');
				target.removeVolatile('Protect');
				target.removeVolatile('Endure');
				// What gives it its strength, and nothing of what it does besides.
				const hit = { effectType: 'Move', priority: 0, type, category, ignoreImmunity: false };
				for (const key of ['id', 'name', 'accuracy', 'basePower', 'basePowerCallback', 'flags', 'critRatio', 'willCrit', 'overrideOffensiveStat', 'overrideOffensivePokemon', 'overrideDefensiveStat', 'onEffectiveness', 'ignoreDefensive', 'infiltrates']) {
					if (from[key] !== undefined) hit[key] = from[key];
				}
				hit.onBasePower = function (...args) {
					if (from.onBasePower) from.onBasePower.apply(this, args);
					return this.chainModify(0.5);
				};
				this.actions.trySpreadMoveHit([target], source, new this.dex.Move(hit), true);
				this.activeMove = null;
				this.checkWin();
			},
		},
		flags: {},
	},
};

const MOVES = {
	slimeshot: {
		num: -1101, name: 'Slime Shot', type: 'Ground', category: 'Special', basePower: 85, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, nonsky: 1, bullet: 1 },
		secondary: { chance: 10, boosts: { spe: -1 } },
		desc: "Has a 10% chance to lower the target's Speed by 1 stage.",
		shortDesc: "10% chance to lower the target's Speed by 1.",
	},
	excite: {
		num: -1102, name: 'Excite', type: 'Normal', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1 },
		target: 'allies',
		boosts: { spa: 1 },
		zMove: { boost: { spa: 1 } },
		desc: 'Raises the Special Attack of the user and all allies by 1 stage.',
		shortDesc: "Raises the user's and allies' Sp. Atk by 1.",
	},
	zealousdance: {
		num: -1103, name: 'Zealous Dance', type: 'Dragon', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, dance: 1 },
		secondary: { chance: 10, boosts: { spd: -1 } },
		self: { volatileStatus: 'zealousdance' },
		condition: {
			duration: 2,
			onStart(pokemon) {
				this.add('-start', pokemon, 'move: Zealous Dance');
			},
			onBasePowerPriority: 9,
			onBasePower(basePower, attacker, defender, move) {
				if (move.type === 'Fire') return this.chainModify(1.5);
			},
			onEnd(pokemon) {
				this.add('-end', pokemon, 'move: Zealous Dance', '[silent]');
			},
		},
		desc: "Has a 10% chance to lower the target's Special Defense by 1 stage. If this move is successful, the user's Fire-type attacks have their power multiplied by 1.5 until the end of the next turn.",
		shortDesc: "User's Fire moves 1.5x next turn. 10% chance Sp. Def -1.",
	},
	scouringwinds: {
		num: -1104, name: 'Scouring Winds', type: 'Flying', category: 'Special', basePower: 95, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1, wind: 1 },
		secondary: { chance: 10, boosts: { spd: -1 } },
		desc: "Has a 10% chance to lower the target's Special Defense by 1 stage.",
		shortDesc: "10% chance to lower the target's Sp. Def by 1.",
	},
	psysonic: {
		num: -1105, name: 'Psysonic', type: 'Psychic', category: 'Special', basePower: 90, accuracy: true, pp: 10,
		flags: { protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		target: 'allAdjacentFoes',
		desc: 'This move does not check accuracy.',
		shortDesc: 'Does not check accuracy. Hits adjacent foes.',
	},
	psycrush: {
		num: -1106, name: 'Psycrush', type: 'Psychic', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		overrideOffensiveStat: 'spd',
		desc: "Damage is calculated using the user's Special Defense stat as its Special Attack, including stat stage changes.",
		shortDesc: "Uses user's Sp. Def as Sp. Atk in damage calculation.",
	},
	sweettooth: {
		num: -1107, name: 'Sweet Tooth', type: 'Fairy', category: 'Physical', basePower: 50, accuracy: 100, pp: 25,
		flags: { bite: 1, contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, volatileStatus: 'flinch' },
		desc: 'Has a 30% chance to make the target flinch.',
		shortDesc: '30% chance to make the target flinch.',
	},
	scatterdust: {
		num: -1108, name: 'Scatter Dust', type: 'Bug', category: 'Special', basePower: 80, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 10, boosts: { spe: -1 } },
		desc: "Has a 10% chance to lower the target's Speed by 1 stage.",
		shortDesc: "10% chance to lower the foe(s) Speed by 1.",
	},
	bitingcold: {
		num: -1109, name: 'Biting Cold', type: 'Ice', category: 'Status', basePower: 0, accuracy: 85, pp: 15,
		flags: { protect: 1, mirror: 1, dance: 1 },
		status: 'frb',
		zMove: { boost: { atk: 1 } },
		desc: 'Gives the target frostbite: its Special Attack is halved and it loses 1/16 of its maximum HP at the end of each turn. Ice types are immune.',
		shortDesc: 'Inflicts Frostbite on the target.',
	},
	joltkick: {
		num: -1110, name: 'Jolt Kick', type: 'Electric', category: 'Physical', basePower: 85, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, kick: 1 },
		critRatio: 2,
		secondary: { chance: 10, status: 'par' },
		desc: 'Has a higher chance for a critical hit and a 10% chance to paralyze the target.',
		shortDesc: 'High critical hit ratio. 10% chance to paralyze.',
	},
	forcewave: {
		num: -1111, name: 'Force Wave', type: 'Fighting', category: 'Special', basePower: 90, accuracy: 95, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'adjacentFoe',
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},
	haunt: {
		num: -1112, name: 'Haunt', type: 'Ghost', category: 'Physical', basePower: 75, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, heal: 1 },
		drain: [1, 2],
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up.',
		shortDesc: 'User recovers 50% of the damage dealt.',
	},
	chillingwail: {
		num: -1113, name: 'Chilling Wail', type: 'Ghost', category: 'Special', basePower: 90, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, sound: 1 },
		secondary: { chance: 20, status: 'frz' },
		desc: 'Has a 20% chance to freeze the target.',
		shortDesc: '20% chance to freeze the target.',
	},
	venomstrike: {
		num: -1114, name: 'Venom Strike', type: 'Poison', category: 'Physical', basePower: 60, accuracy: 100, pp: 10, priority: 2,
		flags: { contact: 1, protect: 1, mirror: 1, bite: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	mysticblade: {
		num: -1115, name: 'Mystic Blade', type: 'Fairy', category: 'Physical', basePower: 85, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		critRatio: 2,
		desc: 'Has a higher chance for a critical hit.',
		shortDesc: 'High critical hit ratio.',
	},
	forgebreath: {
		num: -1116, name: 'Forge Breath', type: 'Steel', category: 'Special', basePower: 85, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, status: 'brn' },
		desc: 'Has a 10% chance to burn the target.',
		shortDesc: '10% chance to burn the target.',
	},
	geodeburst: {
		num: -1117, name: 'Geode Burst', type: 'Rock', category: 'Special', basePower: 110, accuracy: 80, pp: 5,
		flags: { protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},
	frostkick: {
		num: -1118, name: 'Frost Kick', type: 'Ice', category: 'Physical', basePower: 85, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, kick: 1 },
		critRatio: 2,
		secondary: { chance: 10, status: 'frz' },
		desc: 'Has a higher chance for a critical hit and a 10% chance to freeze the target.',
		shortDesc: 'High critical hit ratio. 10% chance to freeze.',
	},
	pepperspray: {
		num: -1119, name: 'Pepper Spray', type: 'Fire', category: 'Status', basePower: 0, accuracy: 100, pp: 15,
		flags: { protect: 1, reflectable: 1, mirror: 1 },
		desc: 'Burns the target and makes it flinch. The user cannot select this move for the next two turns.',
		shortDesc: 'Burns and flinches the target. 2 turn cooldown.',
		onHit(target, source, move) {
			const burned = target.trySetStatus('brn', source, move);
			const flinched = target.addVolatile('flinch', source, move);
			if (!burned && !flinched) return false;
		},
		onAfterMove(source) {
			source.addVolatile('pepperspray');
		},
		condition: {
			noCopy: true,
			duration: 3,
			onResidualOrder: 20,
			onDisableMove(pokemon) {
				if (pokemon.hasMove('pepperspray')) pokemon.disableMove('pepperspray');
			},
		},
		zMove: { boost: { atk: 1 } },
	},
	impactevent: {
		num: -1120, name: 'Impact Event', type: 'Fire', category: 'Physical', basePower: 200, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1, noparentalbond: 1 },
		target: 'allAdjacent',
		selfdestruct: 'always',
		desc: 'The user faints after using this move, even if this move fails for having no target. This move is prevented from executing if any active Pokemon has the Damp Ability.',
		shortDesc: 'Hits adjacent Pokemon. The user faints.',
	},
	subzerochill: {
		num: -1121, name: 'Sub-Zero Chill', type: 'Ice', category: 'Status', basePower: 0, accuracy: true, pp: 15,
		flags: { protect: 1, reflectable: 1, mirror: 1, metronome: 1 },
		status: 'frb',
		zMove: { boost: { atk: 1 } },
		desc: 'Gives the target frostbite: its Special Attack is halved and it loses 1/16 of its maximum HP at the end of each turn. Ice types are immune. This move does not check accuracy.',
		shortDesc: 'Inflicts Frostbite. Does not check accuracy.',
	},
	crimsonsurge: {
		num: -1122, name: 'Crimson Surge', type: 'Water', category: 'Special', basePower: 60, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		desc: 'Poisons the target, in place of any other major status condition it has.',
		shortDesc: 'Poisons the target, replacing its status.',
		onHit(target, source, move) {
			if (!target.hp || ['psn', 'tox'].includes(target.status)) return;
			const { status, statusState } = target;
			target.status = '';
			if (!target.setStatus('psn', source, move)) Object.assign(target, { status, statusState });
			else if (status === 'slp') target.removeVolatile('nightmare');
		},
	},
	titanswrath: {
		num: -1123, name: "Titan's Wrath", type: 'Normal', category: 'Special', basePower: 100, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		desc: "This move's type is the user's primary type. It is a physical attack if the user's Attack is greater than its Special Attack, including stat stage changes.",
		shortDesc: "Physical if user's Atk > Sp. Atk. Type based on the user's primary type.",
		onModifyType(move, pokemon) {
			const [type] = pokemon.getTypes();
			move.type = type;
		},
		onModifyMove(move, pokemon) {
			if (pokemon.getStat('atk', false, true) > pokemon.getStat('spa', false, true)) move.category = 'Physical';
		},
	},
	sirensong: {
		num: -1124, name: 'Siren Song', type: 'Water', category: 'Special', basePower: 90, accuracy: 90, pp: 20,
		flags: { protect: 1, mirror: 1, sound: 1, distance: 1, bypasssub: 1, nosketch: 1 },
		target: 'any',
		secondary: { chance: 10, status: 'slp' },
		desc: 'Has a 10% chance to cause the target to fall asleep.',
		shortDesc: '10% chance to put the target to sleep.',
	},
	rebalancing: {
		num: -1125, name: 'Rebalancing', type: 'Fighting', category: 'Status', basePower: 0, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, bypasssub: 1, allyanim: 1 },
		desc: "If the target is an ally, raises its highest stat, not counting HP and stat stages, by 1 stage. If it is an opponent, lowers its highest stat by 2 stages.",
		shortDesc: "Ally's highest stat +1, or foe's highest stat -2.",
		onHit(target, source) {
			const stat = target.getBestStat(true, true);
			if (!this.boost({ [stat]: target.isAlly(source) ? 1 : -2 }, target, source)) return false;
		},
		zMove: { boost: { atk: 1 } },
	},
	frigidmaw: {
		num: -1126, name: 'Frigid Maw', type: 'Ice', category: 'Physical', basePower: 100, accuracy: 100, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, bite: 1 },
		secondary: { chance: 100, boosts: { spe: -1 } },
		desc: "Has a 100% chance to lower the target's Speed by 1 stage.",
		shortDesc: "100% chance to lower the target's Speed by 1.",
	},
	manadrain: {
		num: -1127, name: 'Mana Drain', type: 'Dragon', category: 'Special', basePower: 100, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1, heal: 1 },
		drain: [1, 2],
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up.',
		shortDesc: 'User recovers 50% of the damage dealt.',
	},
	steamburst: {
		num: -1128, name: 'Steam Burst', type: 'Fire', category: 'Special', basePower: 75, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		desc: 'If Rain Dance is active, this move has its power multiplied by 2.25, before the weaker Fire attacks of the rain.',
		shortDesc: '2.25x power in rain.',
		onBasePower(basePower, source) {
			if (source.effectiveWeather() === 'raindance') return this.chainModify(2.25);
		},
	},
	quesoblast: {
		num: -1129, name: 'Queso Blast', type: '???', category: 'Physical', basePower: 30, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		multihit: [3, 5],
		desc: 'Hits three to five times. It has no type.',
		shortDesc: 'Hits 3-5 times in one turn. Typeless.',
	},
};

const STONES = {
	lagunite: { num: 4130, name: 'Lagunite', of: 'Laguna', icon: 'glalitite' },
	roadraptorite: { num: 4131, name: 'Roadraptorite', of: 'Roadraptor', icon: 'manectite' },
	noctavispite: { num: 4132, name: 'Noctavispite', of: 'Noctavispa', icon: 'beedrillite' },
	ledinite: { num: 4133, name: 'Ledinite', of: 'Ledian', icon: 'pinsirite' },
	lupacabrite: { num: 4134, name: 'Lupacabrite', of: 'Lupacabra', icon: 'houndoominite' },
	zolupinite: { num: 4135, name: 'Zolupinite', of: 'Zolupine', icon: 'gengarite' },
	mroseradite: { num: 4136, name: 'M-Roseradite', of: 'Roserade-Mazah', icon: 'banettite' },
	trevenantite: { num: 4137, name: 'Trevenantite', of: 'Trevenant', icon: 'venusaurite' },
	specterzite: { num: 4138, name: 'Specterzite', of: 'Specterzal', icon: 'sablenite' },
	atelanglite: { num: 4139, name: 'Atelanglite', of: 'Atelangler', icon: 'blastoisinite' },
	gohilite: { num: 4140, name: 'Gohilite', of: 'Gohila', icon: 'ampharosite' },
	frizzardite: { num: 4141, name: 'Frizzardite', of: 'Frizzard', icon: 'abomasite' },
	zarcoilite: { num: 4142, name: 'Zarcoilite', of: 'Zarcoil', icon: 'charizarditex' },
	beakraftite: { num: 4143, name: 'Beakraftite', of: 'Beakraft', icon: 'pidgeotite' },
	beakraftitef: { num: 4144, name: 'Beakraftite-F', of: 'Beakraft-F', icon: 'pidgeotite' },
	chixulobyte: { num: 4145, name: 'Chixulobyte', of: 'Chixulob', icon: 'cameruptite' },
	suchobite: { num: 4146, name: 'Suchobite', of: 'Suchobile', icon: 'garchompite' },
	miloticite: { num: 4147, name: 'Miloticite', of: 'Milotic', into: 'Milotic-Mega-U', icon: 'swampertite' },
	flygoniteu: { num: 4148, name: 'Flygonite U', of: 'Flygon', into: 'Flygon-Mega-U', icon: 'sceptilite' },
	magcargoite: { num: 4149, name: 'Magcargoite', of: 'Magcargo', into: 'Magcargo-Mega-U', icon: 'blazikenite' },
	cacturniteu: { num: 4150, name: 'Cacturnite-U', of: 'Cacturne', into: 'Cacturne-Mega-U', icon: 'sceptilite' },
	frosmothite: { num: 4151, name: 'Frosmothite', of: 'Frosmoth', icon: 'diancite' },
	porygonzite: { num: 4152, name: 'Porygonzite', of: 'Porygon-Z', icon: 'metagrossite' },
	xatunite: { num: 4153, name: 'Xatunite', of: 'Xatu', icon: 'alakazite' },
	beheeyemite: { num: 4154, name: 'Beheeyemite', of: 'Beheeyem', icon: 'galladite' },
};

/**
 * What is not as Dawn's data has it: these keys of a move, or all of it where there is no entry.
 * Zealous Dance has Scouring Winds' flags there, wind and no dance. Biting Cold's frostbite is a secondary
 * effect of a move without damage. Rebalancing has no row of its own (it stands inside Zealous Dance's, with
 * no word on what it does), nor has Supernova, which is Impact Event's first name.
 */
const DIFFERS = { zealousdance: ['flags'], bitingcold: ['secondary'], rebalancing: true };

/** What another game has the code of. */
const SHARED = { amplifier: 'insurgence' };

/** Frostbite, and the rooms that Trickster keeps up. */
function patch({ Conditions, Items, Moves }) {
	Frostbite.conditions(Conditions);
	Frostbite.items(Items);
	for (const id of ['magicroom', 'trickroom', 'wonderroom']) {
		const room = Moves[id];
		const { durationCallback, onFieldStart } = room.condition;
		Moves[id] = { ...room, condition: {
			...room.condition,
			durationCallback(source, effect) {
				const turns = durationCallback.call(this, source, effect);
				if (!source || !source.hasAbility('trickster')) return turns;
				this.add('-activate', source, 'ability: Trickster', `[move] ${room.name}`);
				return turns + 2;
			},
			onFieldStart(target, source, ...rest) {
				if (!source || !source.hasAbility('trickster')) return onFieldStart.call(this, target, source, ...rest);
				// The client counts two turns more for this word.
				this.add('-fieldstart', `move: ${room.name}`, `[of] ${source}`, '[persistent]');
				if (id === 'magicroom') for (const mon of this.getAllActive()) this.singleEvent('End', mon.getItem(), mon.itemState, mon);
			},
		} };
	}
}

module.exports = { ABILITIES, MOVES, STONES, SHARED, DIFFERS, patch };
