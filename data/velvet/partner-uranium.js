'use strict';
/**
 * Partner: what the Pokemon of Pokémon Uranium use that Showdown does not have (partner.js lays it into the
 * section's dex): 206 of them, 13 Mega Stones, the weathers Fallout and Thunderstorm. The Nuclear type
 * itself is in partner-types.js.
 *
 * Credit: Pokémon Uranium by ~JV~, Involuntary-Twitch and the Uranium team; stats, learnsets and sprites
 * from what the Dawn / Chromatic server has public, with its owner's OK, and the sprites it lacks from the
 * Pokémon Uranium Wiki. Mechanics ported from Pokéathlon's Showdown server (MIT; partner-licenses.txt).
 *
 * Where the partner server's text differs from Pokéathlon's code, its text holds, and where neither says,
 * the game does (test/partner-uranium.test.js holds each):
 *   Lazy           asleep for two turns, as after Rest, and only on switching in: one that copies it stays up.
 *   Blood Lust     a sixth of the damage of a contact move, at every hit. (There: of every attack.)
 *   Elementalist   1.5x for the ally's Fire, Water and Electric moves too. (There: they count as STAB.)
 *   Lead Skin      damaging Nuclear moves and Fallout; Nuclear Waste still poisons, as in the game.
 *   Disenchant     Fairy-type attacks, so not Charm.
 *   Metal Cruncher 70%, which its row says; its text says 50%, the game 85%.
 *   Laser Pulse    90 power, its type drawn at each use, and never made another by an ability.
 *   Fallout        half, a quarter, an eighth and so on of the maximum HP, by the weakness to Nuclear, at
 *                  the end of the first and the third turn; Nuclear Pokemon take 3/4 of super effective hits.
 *   Thunderstorm   the same by the weakness to Electric, and Electric moves 1.5x. Thunder does not miss.
 *                  Nothing lengthens either.
 *   Sticky Terrain priority moves fail against Pokemon on the ground, and nothing more.
 */

/** The game's Normal-to-something abilities. */
const ate = type => ({
	onModifyTypePriority: -1,
	onModifyType(move, pokemon) {
		const own = ['judgment', 'multiattack', 'naturalgift', 'revelationdance', 'technoblast', 'terrainpulse', 'weatherball'];
		if (move.type === 'Normal' && (!own.includes(move.id) || this.activeMove?.isMax) && !(move.isZ && move.category !== 'Status') &&
			!(move.name === 'Tera Blast' && pokemon.terastallized)) {
			move.type = type;
			move.typeChangerBoosted = this.effect;
		}
	},
	onBasePowerPriority: 23,
	onBasePower(basePower, pokemon, target, move) {
		if (move.typeChangerBoosted === this.effect) return this.chainModify([4915, 4096]);
	},
	flags: {},
	rating: 4,
	desc: `This Pokemon's Normal-type moves become ${type}-type moves and have their power multiplied by 1.2. This effect comes after other effects that change a move's type.`,
	shortDesc: `This Pokemon's Normal-type moves become ${type} type and have 1.2x power.`,
});

const ABILITIES = {
	acceleration: {
		num: -941,
		name: 'Acceleration',
		rating: 4,
		flags: {},
		desc: "The power of this Pokemon's priority moves is multiplied by 1.5.",
		shortDesc: "This Pokemon's priority moves have 1.5x power.",
		onBasePowerPriority: 30,
		onBasePower(basePower, attacker, defender, move) {
			if (move.priority > 0) return this.chainModify(1.5);
		},
	},
	atomizate: { num: -942, name: 'Atomizate', ...ate('Nuclear') },
	bloodlust: {
		num: -943,
		name: 'Blood Lust',
		rating: 3,
		flags: {},
		desc: 'When this Pokemon hits with a contact move, it recovers 1/6 of the HP the target lost. Liquid Ooze does not affect it.',
		shortDesc: 'This Pokemon recovers 1/6 of damage dealt when using a contact move.',
		onSourceDamagingHit(damage, target, source, move) {
			if (source !== target && this.checkMoveMakesContact(move, source, target)) this.heal(damage / 6, source, source);
		},
	},
	deepfreeze: {
		num: -944,
		name: 'Deep Freeze',
		rating: 2,
		flags: {},
		desc: '30% chance a Pokemon making contact with this Pokemon will be frozen.',
		shortDesc: '30% chance a Pokemon making contact with this Pokemon will be frozen.',
		onDamagingHit(damage, target, source, move) {
			if (this.checkMoveMakesContact(move, source, target) && this.randomChance(3, 10)) source.trySetStatus('frz', target);
		},
	},
	disenchant: {
		num: -945,
		name: 'Disenchant',
		rating: 3,
		flags: { breakable: 1 },
		desc: 'This Pokemon is immune to Fairy-type attacks.',
		shortDesc: 'This Pokemon is immune to Fairy-type attacks.',
		onTryHitPriority: 1,
		onTryHit(target, source, move) {
			if (target !== source && move.type === 'Fairy' && move.category !== 'Status') {
				this.add('-immune', target, '[from] ability: Disenchant');
				return null;
			}
		},
	},
	elementalist: {
		num: -946,
		name: 'Elementalist',
		rating: 3.5,
		flags: {},
		desc: "This Pokemon and its allies' Fire, Water, and Electric-type moves have their power multiplied by 1.5.",
		shortDesc: "This Pokemon and its allies' Fire, Water, and Electric moves have 1.5x power.",
		onAllyBasePowerPriority: 22,
		onAllyBasePower(basePower, attacker, defender, move) {
			if (['Fire', 'Water', 'Electric'].includes(move.type)) return this.chainModify(1.5);
		},
	},
	energizate: { num: -947, name: 'Energizate', ...ate('Electric') },
	geigersense: {
		num: -948,
		name: 'Geiger Sense',
		rating: 1,
		flags: {},
		desc: 'On switch-in, this Pokemon raises its Attack and Special Attack by 1 stage if another Nuclear-type Pokemon is on the field.',
		shortDesc: 'On switch-in, raises Attack and Sp. Atk if another Nuclear-type is on field.',
		onStart(pokemon) {
			if (this.getAllActive().some(other => other !== pokemon && other.hasType('Nuclear'))) this.boost({ atk: 1, spa: 1 }, pokemon);
		},
	},
	infuriate: {
		num: -949,
		name: 'Infuriate',
		rating: 1,
		flags: {},
		desc: 'If a physical attack from an opponent hits this Pokemon, its Attack is raised by 1 stage.',
		shortDesc: 'If a physical attack hits this Pokemon, its Attack is raised by 1 stage.',
		onDamagingHit(damage, target, source, move) {
			if (move.category === 'Physical' && !source.isAlly(target)) this.boost({ atk: 1 }, target);
		},
	},
	lazy: {
		num: -950,
		name: 'Lazy',
		rating: -1,
		flags: {},
		desc: 'On switch-in, this Pokemon falls asleep for 2 turns, unless it already has a status condition. Not when it gets this Ability while on the field.',
		shortDesc: 'On switch-in, this Pokemon falls asleep for 2 turns.',
		onSwitchIn(pokemon) {
			if (!pokemon.trySetStatus('slp', pokemon)) return;
			pokemon.statusState.time = 3;
			pokemon.statusState.startTime = 3;
		},
	},
	leadskin: {
		num: -951,
		name: 'Lead Skin',
		rating: 0.5,
		flags: { breakable: 1 },
		desc: 'This Pokemon is immune to damaging Nuclear-type moves and Fallout.',
		shortDesc: 'This Pokemon is immune to damaging Nuclear-type moves and Fallout.',
		onTryHit(target, source, move) {
			if (target !== source && move.type === 'Nuclear' && move.category !== 'Status') {
				this.add('-immune', target, '[from] ability: Lead Skin');
				return null;
			}
		},
		onImmunity(type) {
			if (type === 'fallout') return false;
		},
	},
	petrify: {
		num: -952,
		name: 'Petrify',
		rating: 3.5,
		flags: {},
		desc: 'On switch-in, this Pokemon lowers the Speed of adjacent opposing Pokemon by 1 stage. Pokemon behind a substitute are immune.',
		shortDesc: 'On switch-in, this Pokemon lowers the Speed of adjacent opponents by 1 stage.',
		onStart(pokemon) {
			let shown = false;
			for (const target of pokemon.adjacentFoes()) {
				if (!shown) this.add('-ability', pokemon, 'Petrify', 'boost');
				shown = true;
				if (target.volatiles['substitute']) this.add('-immune', target);
				else this.boost({ spe: -1 }, target, pokemon, null, true);
			}
		},
	},
	quickcharge: {
		num: -953,
		name: 'Quick Charge',
		rating: 3,
		flags: {},
		desc: 'The first move this Pokemon uses after switching in has its priority increased by 4.',
		shortDesc: "On this Pokemon's first turn, its moves have their priority increased by 4.",
		onModifyPriority(priority, pokemon) {
			if (pokemon.activeMoveActions === 0) return priority + 4;
		},
	},
	rebuild: {
		num: -954,
		name: 'Rebuild',
		rating: 3,
		flags: {},
		desc: "At the end of each turn in which it was not hit by a damaging move, this Pokemon restores 1/8 of its maximum HP, rounded down.",
		shortDesc: 'If unhit, this Pokemon heals 1/8 of its max HP each turn.',
		onDamagingHit() {
			this.effectState.hitOn = this.turn;
		},
		onResidualOrder: 5,
		onResidualSubOrder: 5,
		onResidual(pokemon) {
			if (this.effectState.hitOn !== this.turn) this.heal(pokemon.baseMaxhp / 8);
		},
	},
	sharpcoral: {
		num: -955,
		name: 'Sharp Coral',
		rating: 1,
		flags: { breakable: 1 },
		desc: "This Pokemon's Attack and Special Attack are doubled, and its Defense and Special Defense are halved.",
		shortDesc: "This Pokemon's Atk and SpA is doubled, Def and SpD is halved.",
		onModifyAtkPriority: 5,
		onModifyAtk() {
			return this.chainModify(2);
		},
		onModifySpAPriority: 5,
		onModifySpA() {
			return this.chainModify(2);
		},
		onModifyDefPriority: 5,
		onModifyDef() {
			return this.chainModify(0.5);
		},
		onModifySpDPriority: 5,
		onModifySpD() {
			return this.chainModify(0.5);
		},
	},
	soundboost: {
		num: -956,
		name: 'Sound Boost',
		rating: 3,
		flags: {},
		desc: "The power of this Pokemon's sound-based moves is multiplied by 1.3.",
		shortDesc: "This Pokemon's Sound-based moves are boosted by 1.3x.",
		onBasePowerPriority: 7,
		onBasePower(basePower, attacker, defender, move) {
			if (move.flags['sound']) return this.chainModify([5325, 4096]);
		},
	},
	stormbringer: {
		num: -957,
		name: 'Stormbringer',
		rating: 4,
		flags: {},
		desc: 'On switch-in, this Pokemon summons a Thunderstorm for 5 turns.',
		shortDesc: 'On switch-in, this Pokemon summons Thunderstorm.',
		onStart(source) {
			this.field.setWeather('thunderstorm');
		},
	},
};

const MOVES = {
	// ---- Nuclear.
	atomicpunch: {
		num: -941, name: 'Atomic Punch', type: 'Nuclear', category: 'Physical', basePower: 80, accuracy: 95, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, punch: 1 },
		secondary: { chance: 15, status: 'par' },
		desc: 'Has a 15% chance to paralyze the target.',
		shortDesc: '15% chance to paralyze the target.',
	},
	expunge: {
		num: -942, name: 'Expunge', type: 'Nuclear', category: 'Special', basePower: 110, accuracy: 70, pp: 5,
		flags: { protect: 1, mirror: 1 },
		desc: "This move's type effectiveness against Nuclear is changed to be super effective no matter what this move's type is. If the weather is Fallout, its accuracy is 100%.",
		shortDesc: 'Super effective on Nuclear. 100% accurate in Fallout.',
		onModifyMove(move, pokemon, target) {
			if (target && target.effectiveWeather() === 'fallout') move.accuracy = 100;
		},
		onEffectiveness(typeMod, target, type) {
			if (type === 'Nuclear') return 1;
		},
	},
	fallout: {
		num: -943, name: 'Fallout', type: 'Nuclear', category: 'Status', basePower: 0, accuracy: true, pp: 10,
		flags: {},
		weather: 'fallout',
		target: 'all',
		zMove: { boost: { spe: 1 } },
		desc: 'For 5 turns, the weather becomes Fallout. At the end of the first and third turns, all active Pokemon lose 1/8 of their maximum HP times their weakness to Nuclear (1/4 for most, 1/2 for two weaknesses), unless they are a Nuclear or Steel type or have Lead Skin or Magic Guard. During the effect, Nuclear types take 3/4 damage from super effective attacks. Fails if the current weather is Fallout.',
		shortDesc: '5 turns. Hurts all but Nuclear and Steel types.',
	},
	fissionburst: {
		num: -944, name: 'Fission Burst', type: 'Nuclear', category: 'Physical', basePower: 150, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		selfdestruct: 'always',
		target: 'allAdjacent',
		desc: 'The user faints after using this move, even if this move fails for having no target. This move is prevented from executing if any active Pokemon has the Damp Ability.',
		shortDesc: 'Hits adjacent Pokemon. The user faints.',
	},
	gammaray: {
		num: -945, name: 'Gamma Ray', type: 'Nuclear', category: 'Special', basePower: 40, accuracy: 100, pp: 30,
		flags: { protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},
	halflife: {
		num: -946, name: 'Half-Life', type: 'Nuclear', category: 'Special', basePower: 0, accuracy: 90, pp: 10,
		flags: { protect: 1 },
		damageCallback(pokemon, target) {
			return this.clampIntRange(Math.floor(target.getUndynamaxedHP() / 2), 1);
		},
		desc: 'Deals damage to the target equal to half of its current HP, rounded down, but not less than 1 HP.',
		shortDesc: "Does damage equal to 1/2 the target's current HP.",
	},
	nuclearslash: {
		num: -947, name: 'Nuclear Slash', type: 'Nuclear', category: 'Physical', basePower: 55, accuracy: 90, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		critRatio: 2,
		desc: 'Has a higher chance for a critical hit.',
		shortDesc: 'High critical hit ratio.',
	},
	nuclearwaste: {
		num: -948, name: 'Nuclear Waste', type: 'Nuclear', category: 'Status', basePower: 0, accuracy: 85, pp: 10,
		flags: { protect: 1, reflectable: 1, mirror: 1 },
		status: 'tox',
		zMove: { boost: { def: 1 } },
		desc: 'Badly poisons the target.',
		shortDesc: 'Badly poisons the target.',
	},
	nuclearwind: {
		num: -949, name: 'Nuclear Wind', type: 'Nuclear', category: 'Special', basePower: 65, accuracy: 95, pp: 10,
		flags: { protect: 1, mirror: 1, wind: 1 },
		secondary: { chance: 5, weather: 'fallout' },
		desc: 'Has a 5% chance to change the weather to Fallout.',
		shortDesc: '5% chance to summon Fallout.',
	},
	protonbeam: {
		num: -950, name: 'Proton Beam', type: 'Nuclear', category: 'Special', basePower: 100, accuracy: 90, pp: 5,
		flags: { protect: 1, mirror: 1 },
		self: { boosts: { spa: -2 } },
		desc: "Lowers the user's Special Attack by 2 stages.",
		shortDesc: "Lowers the user's Sp. Atk by 2.",
	},
	quantumleap: {
		num: -951, name: 'Quantum Leap', type: 'Nuclear', category: 'Physical', basePower: 100, accuracy: 100, pp: 5,
		flags: { contact: 1, charge: 1, mirror: 1 },
		breaksProtect: true,
		onTryMove(attacker, defender, move) {
			if (attacker.removeVolatile(move.id)) return;
			this.add('-prepare', attacker, move.name);
			if (!this.runEvent('ChargeMove', attacker, defender, move)) return;
			attacker.addVolatile('twoturnmove', defender);
			return null;
		},
		condition: { duration: 2, onInvulnerability: false },
		desc: "If this move is successful, it breaks through the target's Baneful Bunker, Burning Bulwark, Detect, King's Shield, Protect, Silk Trap, or Spiky Shield for this turn, allowing other Pokemon to attack the target normally. This attack charges on the first turn and executes on the second. On the first turn, the user avoids all attacks. If the user is holding a Power Herb, the move completes in one turn.",
		shortDesc: 'Disappears turn 1. Hits turn 2. Breaks protection.',
	},
	radioacid: {
		num: -952, name: 'Radioacid', type: 'Nuclear', category: 'Special', basePower: 60, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'brn' },
		desc: 'Has a 30% chance to burn the target.',
		shortDesc: '30% chance to burn the target.',
	},

	// ---- The other types.
	causticbreath: {
		num: -953, name: 'Caustic Breath', type: 'Dragon', category: 'Special', basePower: 60, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 100, boosts: { def: -1, spd: -1 } },
		target: 'allAdjacentFoes',
		desc: "Has a 100% chance to lower the target's Defense and Special Defense by 1 stage.",
		shortDesc: "100% chance to lower the foes' Def and Sp. Def by 1.",
	},
	coralbreak: {
		num: -954, name: 'Coral Break', type: 'Water', category: 'Special', basePower: 80, accuracy: 95, pp: 15,
		flags: { protect: 1, mirror: 1 },
		overrideDefensiveStat: 'def',
		desc: 'Deals damage to the target based on its Defense instead of Special Defense.',
		shortDesc: 'Damages target based on Defense, not Sp. Def.',
	},
	drainlife: {
		num: -955, name: 'Drain Life', type: 'Dark', category: 'Physical', basePower: 75, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, heal: 1 },
		drain: [1, 2],
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up. If Big Root is held by the user, the HP recovered is 1.3x normal, rounded half down.',
		shortDesc: 'User recovers 50% of the damage dealt.',
	},
	flameimpact: {
		num: -956, name: 'Flame Impact', type: 'Fire', category: 'Physical', basePower: 65, accuracy: 100, pp: 15, priority: 2,
		flags: { contact: 1, protect: 1, mirror: 1, defrost: 1 },
		desc: 'The user thaws out if it is frozen.',
		shortDesc: 'Nearly always goes first. Thaws user.',
	},
	gemstoneglimmer: {
		num: -957, name: 'Gemstone Glimmer', type: 'Rock', category: 'Special', basePower: 75, accuracy: 95, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 25, boosts: { accuracy: -1 } },
		desc: "Has a 25% chance to lower the target's accuracy by 1 stage.",
		shortDesc: "25% chance to lower the target's accuracy by 1.",
	},
	getlucky: {
		num: -958, name: 'Get Lucky', type: 'Psychic', category: 'Special', basePower: 70, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		self: { volatileStatus: 'focusenergy' },
		desc: "Raises the user's chance for a critical hit by 2 stages, as Focus Energy does. It does not add to itself or to Focus Energy.",
		shortDesc: "Raises the user's critical hit ratio by 2.",
	},
	goldenfist: {
		num: -959, name: 'Golden Fist', type: 'Fighting', category: 'Physical', basePower: 70, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1, punch: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Scatters coins.',
	},
	infernalblade: {
		num: -960, name: 'Infernal Blade', type: 'Fire', category: 'Physical', basePower: 90, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, defrost: 1, slicing: 1 },
		secondary: { chance: 10, status: 'brn' },
		onEffectiveness(typeMod, target, type) {
			if (target && target.hasType('Fairy')) return type === 'Fairy' ? 1 : 0;
		},
		desc: 'Has a 10% chance to burn the target. This move is super effective against a Fairy-type target, whatever its other type is.',
		shortDesc: '10% chance to burn. Super effective on Fairy.',
	},
	instantcrush: {
		num: -961, name: 'Instant Crush', type: 'Psychic', category: 'Special', basePower: 60, accuracy: 100, pp: 10, priority: 1,
		flags: { protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	laserpulse: {
		num: -962, name: 'Laser Pulse', type: 'Normal', category: 'Special', basePower: 90, accuracy: 100, pp: 20,
		flags: { protect: 1, mirror: 1, pulse: 1 },
		onModifyType(move) {
			move.type = this.sample(['Fire', 'Ice', 'Electric']);
		},
		desc: "This move's type is Fire, Ice, or Electric, chosen at random each time it is used.",
		shortDesc: 'Type is a random pick of Fire, Ice, and Electric.',
	},
	metalcruncher: {
		num: -963, name: 'Metal Cruncher', type: 'Steel', category: 'Physical', basePower: 120, accuracy: 85, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, bite: 1 },
		secondary: { chance: 70, boosts: { def: -1 } },
		desc: "Has a 70% chance to lower the target's Defense by 1 stage.",
		shortDesc: "70% chance to lower the target's Defense by 1.",
	},
	metalwhip: {
		num: -964, name: 'Metal Whip', type: 'Steel', category: 'Physical', basePower: 50, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		volatileStatus: 'partiallytrapped',
		desc: 'Prevents the target from switching for four or five turns (seven turns if the user is holding Grip Claw). Causes damage to the target equal to 1/8 of its maximum HP (1/6 if the user is holding Binding Band), rounded down, at the end of each turn during effect. The effect ends if either the user or the target leaves the field, or if the target uses Mortal Spin, Rapid Spin, or Substitute successfully. This effect is not stackable or reset by using this or another binding move.',
		shortDesc: 'Traps and damages the target for 4-5 turns.',
	},
	skyfall: {
		num: -965, name: 'Sky Fall', type: 'Flying', category: 'Special', basePower: 85, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'par' },
		desc: 'Has a 30% chance to paralyze the target.',
		shortDesc: '30% chance to paralyze the target.',
	},
	stickyterrain: {
		num: -966, name: 'Sticky Terrain', type: 'Poison', category: 'Status', basePower: 0, accuracy: true, pp: 10,
		flags: { nonsky: 1 },
		terrain: 'stickyterrain',
		target: 'all',
		zMove: { boost: { spd: 1 } },
		desc: 'For 5 turns, the terrain becomes Sticky Terrain. During the effect, grounded Pokemon cannot be hit by moves with priority greater than 0, unless the target is an ally. Lasts for 8 turns if the user is holding Terrain Extender. Fails if the current terrain is Sticky Terrain.',
		shortDesc: '5 turns. Grounded: immune to priority moves.',
		condition: {
			effectType: 'Terrain',
			duration: 5,
			durationCallback(source) {
				return source && source.hasItem('terrainextender') ? 8 : 5;
			},
			onTryHitPriority: 4,
			onTryHit(target, source, effect) {
				if (effect && (effect.priority <= 0.1 || effect.target === 'self')) return;
				if (target.isSemiInvulnerable() || target.isAlly(source)) return;
				if (!target.isGrounded()) {
					if (this.dex.moves.get(effect.id).priority > 0) this.hint("Sticky Terrain doesn't affect airborne Pokémon.");
					return;
				}
				this.add('-activate', target, 'move: Sticky Terrain');
				return null;
			},
			onFieldStart(field, source, effect) {
				if (effect && effect.effectType === 'Ability') this.add('-fieldstart', 'move: Sticky Terrain', `[from] ability: ${effect.name}`, `[of] ${source}`);
				else this.add('-fieldstart', 'move: Sticky Terrain');
			},
			onFieldResidualOrder: 27,
			onFieldResidualSubOrder: 7,
			onFieldEnd() {
				this.add('-fieldend', 'move: Sticky Terrain');
			},
		},
	},
	subduction: {
		num: -967, name: 'Subduction', type: 'Ground', category: 'Physical', basePower: 140, accuracy: 90, pp: 5,
		flags: { protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		self: { volatileStatus: 'confusion' },
		secondary: { chance: 100, boosts: { spe: -2 } },
		target: 'allAdjacent',
		desc: 'Hits all adjacent Pokemon, with a 100% chance to lower their Speed by 2 stages. The user becomes confused.',
		shortDesc: 'Lowers the Speed of adjacent mons by 2. Confuses user.',
	},
	suddenstrike: {
		num: -968, name: 'Sudden Strike', type: 'Dark', category: 'Physical', basePower: 40, accuracy: 100, pp: 30, priority: 1,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	thunderstorm: {
		num: -969, name: 'Thunderstorm', type: 'Electric', category: 'Status', basePower: 0, accuracy: true, pp: 5,
		flags: {},
		weather: 'thunderstorm',
		target: 'all',
		zMove: { boost: { spe: 1 } },
		desc: 'For 5 turns, the weather becomes Thunderstorm. At the end of the first and third turns, all active Pokemon lose 1/8 of their maximum HP times their weakness to Electric, unless they are an Electric or Ground type, have Lightning Rod, Magic Guard, Motor Drive, or Volt Absorb, or are out of reach (Dig, Fly). During the effect, the damage of Electric-type attacks is multiplied by 1.5 and Thunder does not miss. Fails if the current weather is Thunderstorm.',
		shortDesc: '5 turns. +Electric power. Hurts non-Electric, -Ground.',
	},
};

/** A weather that strikes at the end of the first and the third of its five turns, as hard as `type` does. */
function weather(id, name, type, more, spares = () => false) {
	return {
		name,
		effectType: 'Weather',
		duration: 5,
		onFieldStart(field, source, effect) {
			if (effect && effect.effectType === 'Ability') this.add('-weather', name, `[from] ability: ${effect.name}`, `[of] ${source}`);
			else this.add('-weather', name);
		},
		onFieldResidualOrder: 1,
		onFieldResidual() {
			this.add('-weather', name, '[upkeep]');
			if (this.field.isWeather(id)) this.eachEvent('Weather');
		},
		onWeather(target) {
			// The turn that is ending is already counted off: 4 and 2 are left.
			if (this.effectState.duration % 2 || spares(target)) return;
			const typeMod = this.clampIntRange(target.runEffectiveness(this.dex.getActiveMove(id)), -6, 6);
			this.damage(target.baseMaxhp * 2 ** typeMod / 8);
		},
		onFieldEnd() {
			this.add('-weather', 'none');
		},
		...more,
	};
}
const FALLOUT = weather('fallout', 'Fallout', 'Nuclear', {
	// (Not onWeatherModifyDamage, which comes before the effectiveness is known.)
	onModifyDamage(damage, attacker, defender, move) {
		if (defender.hasType('Nuclear') && defender.getMoveHitData(move).typeMod > 0) return this.chainModify(0.75);
	},
});
const THUNDERSTORM = weather('thunderstorm', 'Thunderstorm', 'Electric', {
	onWeatherModifyDamage(damage, attacker, defender, move) {
		if (move.type === 'Electric') return this.chainModify(1.5);
	},
}, target => target.isSemiInvulnerable() || target.hasAbility(['lightningrod', 'motordrive', 'voltabsorb']));

/** The weathers, who they spare by type (Lead Skin and Nuclear say so themselves), Thunder in a Thunderstorm, and Damp. */
function patch({ Conditions, TypeChart, Moves, Abilities }, change) {
	Conditions.fallout = FALLOUT;
	Conditions.thunderstorm = THUNDERSTORM;
	for (const [type, from] of [['steel', 'fallout'], ['electric', 'thunderstorm'], ['ground', 'thunderstorm']]) {
		TypeChart[type] = { ...TypeChart[type], damageTaken: { ...TypeChart[type].damageTaken, [from]: 3 } };
	}
	change(Moves, 'thunder', 'onModifyMove', own => function (move, pokemon, target) {
		if (target && target.effectiveWeather() === 'thunderstorm') move.accuracy = true;
		else own.call(this, move, pokemon, target);
	});
	change(Abilities, 'damp', 'onAnyTryMove', own => function (target, source, effect) {
		return own.call(this, target, source, effect.id === 'fissionburst' ? Object.assign(Object.create(effect), { id: 'selfdestruct' }) : effect);
	});
}

const STONES = {
	arbokite: { num: 4013, name: 'Arbokite', of: 'Arbok', icon: 'gengarite' },
	archillesite: { num: 4014, name: 'Archillesite', of: 'Archilles', icon: 'charizarditey' },
	baariettite: { num: 4015, name: 'Baariettite', of: 'Baariette', icon: 'absolite' },
	dramsamite: { num: 4016, name: 'Dramsamite', of: 'Dramsama', icon: 'gardevoirite' },
	drilgannite: { num: 4017, name: 'Drilgannite', of: 'Drilgann', icon: 'cameruptite' },
	electruxolite: { num: 4018, name: 'Electruxolite', of: 'Electruxo', icon: 'swampertite' },
	inflagetite: { num: 4019, name: 'Inflagetite', of: 'Inflagetah', icon: 'blazikenite' },
	kiricornite: { num: 4020, name: 'Kiricornite', of: 'Kiricorn', icon: 'diancite' },
	metalynxite: { num: 4021, name: 'Metalynxite', of: 'Metalynx', icon: 'steelixite' },
	nuclearbaariettite: { num: 4022, name: 'Nuclear Baariettite', of: 'Baariette-Nuclear', icon: 'venusaurite' },
	syrentite: { num: 4023, name: 'Syrentite', of: 'Syrentide', icon: 'blastoisinite' },
	unidentifiedfallenobject: { num: 4024, name: 'Unidentified Fallen Object', of: 'S51-A', icon: 'metagrossite' },
	whimsite: { num: 4025, name: 'Whimsite', of: 'Whimsicott', icon: 'sceptilite' },
};

module.exports = { ABILITIES, MOVES, STONES, patch };
