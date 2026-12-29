'use strict';
/**
 * Partner: what the Pokemon of Rejuvenation / Reborn use that Showdown does not have (partner.js lays it
 * into the section's dex). The 64 Aevian forms, Solrock-Fusion, Lunatone-Fusion, Florges-Reborn, the 33
 * Giga formes (Megas of official Pokemon, "Mega-R") and Silvally-Null.
 * Their abilities, moves and items were descriptions only on the Dawn / Chromatic server, so the code is
 * ours. The Crests are in partner-crests.js.
 *
 * Credit: Aevian forms and Crests from Pokémon Rejuvenation (Jan and the Rejuvenation team); data and
 * sprites from the Dawn / Chromatic server, from what it has public, with its owner's OK. Florges-Reborn is
 * from Pokémon Reborn (Amethyst and the Reborn team).
 *
 * What the descriptions left open, and the reading used here (test/partner.test.js holds each):
 *   Resuscitation  revives at full HP with its status cured; stat changes stay. Once: the Zombie form
 *                  faints for good. Its queued move still happens, as the partner server's manual says.
 *   Reflector      keeps its own type and adds the foe's; each type gained resists its own kind.
 *                  In doubles it reads the foe directly opposite.
 *   Inexorable     "before the target": Bolt Beak's test, so a foe that has just switched in counts.
 *   Mirror Beam    the most effective of the types Reflector gave and Steel; ties go to the reflected.
 *   Arenite Wall   five turns (eight with Light Clay), any super effective hit, critical hits included
 *                  (the manual). Whatever takes Aurora Veil down takes it down too.
 *   Coal Furnace   immune to Rock, and only the next Fire attack is stronger, as in Rejuvenation.
 *   Hotshot        balls, bombs and shots by name ("Shadow Ball", "Mud Shot"), and nothing it uses or
 *                  that is used on it misses.
 *   Foam Spray     the Defense of its partner falls too.
 *   Water Barrage  1/16, 2/16, 3/16 in that order, going on where it was after a switch.
 *   Silvally-Null  has no type, and its Multi-Attack none either, with an Up-Grade or its Crest.
 *   Cauterize      the manual's move (Florges-Reborn's); the data row of that name is another one.
 */

const CRESTS = require('./partner-crests.js');

const ZOMBIE = { parasaevian: 'Paras-Aevian-Z', parasectaevian: 'Parasect-Aevian-Z' };
const SUN = ['sunnyday', 'desolateland'];
const HAIL = ['hail', 'snowscape'];
/** Levitate under another name. */
const FLOATING = ['solaridol', 'lunaridol', 'gravitycontrol'];

/** Solar Idol and Lunar Idol: Levitate (isGrounded, below), a stat in its weather, and 1.5x to its type's moves. */
function idol(type, stat, weather) {
	const typed = function (value, attacker, defender, move) {
		if (move && move.type === type) return this.chainModify(1.5);
	};
	const inWeather = function (value, attacker, defender, move) {
		if (weather.includes(attacker.effectiveWeather())) this.chainModify(1.5);
		return typed.call(this, value, attacker, defender, move);
	};
	return {
		onModifyAtkPriority: 5,
		onModifyAtk: stat === 'atk' ? inWeather : typed,
		onModifySpAPriority: 5,
		onModifySpA: stat === 'spa' ? inWeather : typed,
		flags: { breakable: 1 },
		rating: 4,
	};
}

/** Reflector: the foe's types on top of the bearer's own. */
function reflect(battle, pokemon, foe) {
	if (!foe || foe.fainted || pokemon.terastallized) return;
	const own = pokemon.getTypes();
	const gained = foe.getTypes().filter(type => type !== '???' && type !== 'Stellar' && !own.includes(type));
	if (!gained.length || !pokemon.setType([...own, ...gained])) return;
	pokemon.abilityState.reflected = gained;
	battle.add('-start', pokemon, 'typechange', pokemon.getTypes().join('/'), '[from] ability: Reflector');
}
function facing(pokemon) {
	const row = pokemon.side.foe.active;
	const opposite = row[row.length - 1 - pokemon.position];
	return opposite && !opposite.fainted ? opposite : pokemon.adjacentFoes()[0];
}

const ABILITIES = {
	resuscitation: {
		name: 'Resuscitation',
		num: -901,
		desc: 'If this Pokemon is a Paras-Aevian or a Parasect-Aevian, the first time it would faint, by any means, it turns into its Zombie Form at full HP with its status condition cured. If it had not moved yet that turn, it still does.',
		shortDesc: 'Paras/Parasect-Aevian: the first time it faints, it returns as its Zombie Form at full HP.',
		rating: 5,
		onBeforeFaint(pokemon) {
			const zombie = !pokemon.transformed && ZOMBIE[pokemon.species.id];
			if (!zombie) return;
			this.add('-activate', pokemon, 'ability: Resuscitation');
			pokemon.formeChange(zombie, this.effect, true);
			// The faint never happened: no longer in the queue for one, and back on its feet.
			pokemon.faintQueued = false;
			pokemon.hp = pokemon.maxhp;
			pokemon.clearStatus();
			this.add('-heal', pokemon, pokemon.getHealth, '[silent]');
			pokemon.m.resuscitated = true;
			return false;
		},
		// Nothing fainted, so nobody is paid for it (Moxie, Beast Boost...), whose event still runs.
		onAfterFaintPriority: 100,
		onAfterFaint(length, target) {
			if (!target.m.resuscitated) return;
			target.m.resuscitated = false;
			return false;
		},
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1, notransform: 1 },
	},
	reflector: {
		name: 'Reflector',
		num: -902,
		desc: "On switch-in, this Pokemon gains the types of the opposing Pokemon on top of its own, except any it already has. Each type it gained resists attacks of that same type. If it uses Reflect Type, it goes back to its own type and mirrors the target.",
		shortDesc: "On switch-in, adds the foe's types to its own and resists attacks of those types.",
		rating: 3,
		onStart(pokemon) {
			reflect(this, pokemon, facing(pokemon));
		},
		onAfterMove(source, target, move) {
			if (move.id !== 'reflecttype' || !target || target === source || source.terastallized) return;
			source.setType(source.species.types);
			source.abilityState.reflected = null;
			reflect(this, source, target);
		},
		onEffectiveness(typeMod, target, type, move) {
			const mirrored = target && target.abilityState.reflected;
			if (mirrored && type === move.type && mirrored.includes(type) && target.hasType(type)) return -1;
		},
		flags: { failroleplay: 1, noentrain: 1, notrace: 1, failskillswap: 1 },
	},
	inexorable: {
		name: 'Inexorable',
		num: -903,
		desc: "This Pokemon's Dragon-type attacks have their power multiplied by 1.3 if it moves before the target.",
		shortDesc: "This Pokemon's Dragon attacks have 1.3x power if it moves before the target.",
		rating: 3,
		onBasePowerPriority: 21,
		onBasePower(basePower, pokemon, target, move) {
			if (move.type === 'Dragon' && target && (target.newlySwitched || this.queue.willMove(target))) return this.chainModify([5325, 4096]);
		},
		flags: {},
	},
	memoryleak: {
		name: 'Memory Leak',
		num: -904,
		desc: "In Double Battles, when this Pokemon's stat stages are raised by anything but its ally, its ally's are raised by the same amount.",
		shortDesc: "Double Battles: this Pokemon's stat boosts are shared with its ally.",
		rating: 0,
		onAfterBoost(boost, target, source, effect) {
			if (effect && effect.id === 'memoryleak') return;
			if (source && source !== target && source.isAlly(target)) return;
			const raised = {};
			for (const [stat, by] of Object.entries(boost)) if (by > 0) raised[stat] = by;
			if (!Object.keys(raised).length) return;
			for (const ally of target.adjacentAllies()) this.boost(raised, ally, target, this.dex.abilities.get('memoryleak'));
		},
		flags: {},
	},
	defragment: {
		name: 'Defragment',
		num: -905,
		desc: "On switch-in, this Pokemon's Defense or Special Defense is raised by 1 stage based on the higher combined offensive stat of all opposing Pokemon. Defense is raised if their Attack is higher or equal, and Special Defense if their Special Attack is higher.",
		shortDesc: "On switch-in, Defense or Sp. Def is raised 1 stage based on the foes' higher attacking stat.",
		rating: 3.5,
		onStart(pokemon) {
			let atk = 0;
			let spa = 0;
			for (const foe of pokemon.foes()) {
				atk += foe.getStat('atk', false, true);
				spa += foe.getStat('spa', false, true);
			}
			if (atk && atk >= spa) this.boost({ def: 1 });
			else if (spa) this.boost({ spd: 1 });
		},
		flags: {},
	},
	swornduty: {
		name: 'Sworn Duty',
		num: -906,
		desc: "On switch-in, this Pokemon restores 1/4 of its ally's maximum HP, rounded down.",
		shortDesc: "On switch-in, this Pokemon restores 1/4 of its ally's maximum HP.",
		rating: 0,
		onSwitchInPriority: -2,
		onStart(pokemon) {
			for (const ally of pokemon.adjacentAllies()) this.heal(ally.baseMaxhp / 4, ally, pokemon);
		},
		flags: {},
	},
	solaridol: {
		...idol('Fire', 'atk', SUN),
		name: 'Solar Idol',
		num: -907,
		desc: "This Pokemon's offensive stat is multiplied by 1.5 while using a Fire-type attack. If Sunny Day is active, its Attack is multiplied by 1.5. It is immune to Ground-type attacks and to Spikes, Toxic Spikes, Sticky Web and terrain, as with Levitate.",
		shortDesc: 'Fire attacks 1.5x; in sun, Attack 1.5x; immune to Ground.',
	},
	lunaridol: {
		...idol('Ice', 'spa', HAIL),
		name: 'Lunar Idol',
		num: -908,
		desc: "This Pokemon's offensive stat is multiplied by 1.5 while using an Ice-type attack. If Hail or Snow is active, its Special Attack is multiplied by 1.5. It is immune to Ground-type attacks and to Spikes, Toxic Spikes, Sticky Web and terrain, as with Levitate.",
		shortDesc: 'Ice attacks 1.5x; in hail or snow, Sp. Atk 1.5x; immune to Ground.',
	},
	invigorate: {
		name: 'Invigorate',
		num: -909,
		desc: 'Healing that affects this Pokemon or its ally restores 1.2 times as much HP.',
		shortDesc: 'This Pokemon and its ally recover 1.2x HP from any healing.',
		rating: 2,
		onAllyTryHealPriority: 1,
		onAllyTryHeal() {
			return this.chainModify([4915, 4096]);
		},
		flags: {},
	},

	// ---- The Giga formes'.
	desserttray: {
		name: 'Dessert Tray', num: -921, rating: 2,
		desc: 'At the end of each turn, this Pokemon and its ally restore 1/16 of their maximum HP, rounded down.',
		shortDesc: 'This Pokemon and its ally heal 1/16 of their max HP each turn.',
		onResidualOrder: 5,
		onResidualSubOrder: 4,
		onResidual(pokemon) { for (const ally of pokemon.alliesAndSelf()) this.heal(ally.baseMaxhp / 16, ally, pokemon); },
		flags: {},
	},
	saccharinenectar: {
		name: 'Saccharine Nectar', num: -922, rating: 2,
		desc: 'The first time this Pokemon enters the battle or gains this Ability, it lowers the Speed of all adjacent opponents by 1 stage.',
		shortDesc: 'Once per battle, on switch-in, lowers the Speed of adjacent foes by 1.',
		onStart(pokemon) {
			if (pokemon.m.saccharineNectar) return;
			pokemon.m.saccharineNectar = true;
			this.add('-ability', pokemon, 'Saccharine Nectar', 'boost');
			for (const foe of pokemon.adjacentFoes()) this.boost({ spe: -1 }, foe, pokemon);
		},
		flags: {},
	},
	waterbarrage: {
		name: 'Water Barrage', num: -923, rating: 4,
		desc: 'At the end of each turn, opposing Pokemon that are not Water types lose 1/16 of their maximum HP, then 2/16 the next turn, then 3/16, and again from 1/16.',
		shortDesc: 'Non-Water foes lose 1/16, 2/16, 3/16 of their max HP at the end of turns, in a cycle.',
		onResidualOrder: 28,
		onResidualSubOrder: 2,
		onResidual(pokemon) {
			if (!pokemon.hp) return;
			const part = pokemon.m.waterBarrage = (pokemon.m.waterBarrage || 0) % 3 + 1;
			for (const foe of pokemon.foes()) if (!foe.hasType('Water')) this.damage(foe.baseMaxhp * part / 16, foe, pokemon);
		},
		flags: {},
	},
	wildflare: {
		name: 'Wild Flare', num: -924, rating: 4,
		desc: 'At the end of each turn, opposing Pokemon that are not Fire types lose 1/16 of their maximum HP, or 1/8 if they are burned.',
		shortDesc: 'Non-Fire foes lose 1/16 of their max HP each turn, 1/8 if burned.',
		onResidualOrder: 28,
		onResidualSubOrder: 2,
		onResidual(pokemon) {
			if (!pokemon.hp) return;
			for (const foe of pokemon.foes()) if (!foe.hasType('Fire')) this.damage(foe.baseMaxhp / (foe.status === 'brn' ? 8 : 16), foe, pokemon);
		},
		flags: {},
	},
	pollenflight: {
		name: 'Pollenflight', num: -925, rating: 4,
		desc: 'At the end of each turn, opposing Pokemon that are not Grass types and not affected by Leech Seed lose 1/16 of their maximum HP, and this Pokemon restores as much.',
		shortDesc: 'Drains 1/16 of the max HP of foes that are not Grass types or seeded each turn.',
		onResidualOrder: 28,
		onResidualSubOrder: 2,
		onResidual(pokemon) {
			if (!pokemon.hp) return;
			for (const foe of pokemon.foes()) {
				if (foe.hasType('Grass') || foe.volatiles['leechseed']) continue;
				const taken = this.damage(foe.baseMaxhp / 16, foe, pokemon);
				if (taken) this.heal(taken, pokemon, pokemon);
			}
		},
		flags: {},
	},
	hotshot: {
		name: 'Hotshot', num: -926, rating: 4,
		desc: "This Pokemon's ball, bomb and shot moves have their power multiplied by 1.3. Every move used by or against this Pokemon will always hit.",
		shortDesc: "Its ball, bomb and shot moves have 1.3x power. Moves by and against it always hit.",
		onBasePowerPriority: 19,
		onBasePower(basePower, attacker, defender, move) {
			if (/\b(Ball|Bomb|Shot)$/.test(move.name)) return this.chainModify([5325, 4096]);
		},
		// No Guard's way.
		onAnyInvulnerabilityPriority: 1,
		onAnyInvulnerability(target, source, move) {
			if (move && (source === this.effectState.target || target === this.effectState.target)) return 0;
		},
		onAnyAccuracy(accuracy, target, source, move) {
			if (move && (source === this.effectState.target || target === this.effectState.target)) return true;
			return accuracy;
		},
		flags: {},
	},
	coalfurnace: {
		name: 'Coal Furnace', num: -927, rating: 3,
		desc: "This Pokemon is immune to Rock-type moves. After it is hit by one, its next Fire-type attack has its power multiplied by 1.5.",
		shortDesc: 'Immune to Rock. When hit by a Rock move, its next Fire attack has 1.5x power.',
		onTryHit(target, source, move) {
			if (target === source || move.type !== 'Rock') return;
			if (!target.addVolatile('coalfurnace')) this.add('-immune', target, '[from] ability: Coal Furnace');
			return null;
		},
		onEnd(pokemon) { pokemon.removeVolatile('coalfurnace'); },
		condition: {
			noCopy: true,
			onStart(target) { this.add('-start', target, 'ability: Coal Furnace'); },
			onBasePowerPriority: 19,
			onBasePower(basePower, attacker, defender, move) {
				if (move.type === 'Fire' && attacker.hasAbility('coalfurnace')) return this.chainModify(1.5);
			},
			onAfterMove(source, target, move) {
				if (move.type === 'Fire' && move.category !== 'Status') source.removeVolatile('coalfurnace');
			},
			onEnd(target) { this.add('-end', target, 'ability: Coal Furnace', '[silent]'); },
		},
		flags: { breakable: 1 },
	},
	quakeproof: {
		name: 'Quakeproof', num: -928, rating: 3,
		desc: 'This Pokemon and its allies take half damage from Ground-type attacks.',
		shortDesc: 'This Pokemon and its allies take 1/2 damage from Ground attacks.',
		onAnyModifyDamage(damage, source, target, move) {
			if (move.type === 'Ground' && target.isAlly(this.effectState.target)) return this.chainModify(0.5);
		},
		flags: { breakable: 1 },
	},
	extrafluffymane: {
		name: 'Extra-Fluffy Mane', num: -929, rating: 4,
		desc: 'This Pokemon and its allies take 3/4 damage from attacks. A Pokemon making contact with this Pokemon is trapped and hurt as by Bind.',
		shortDesc: 'It and its allies take 3/4 damage. Pokemon making contact with it are bound.',
		onAnyModifyDamage(damage, source, target, move) {
			if (target.isAlly(this.effectState.target)) return this.chainModify(0.75);
		},
		onDamagingHit(damage, target, source, move) {
			if (this.checkMoveMakesContact(move, source, target) && source.hp && target.hp) source.addVolatile('partiallytrapped', target, this.dex.moves.get('bind'));
		},
		flags: { breakable: 1 },
	},
	souleater: {
		name: 'Soul Eater', num: -930, rating: 3.5,
		desc: 'This Pokemon is immune to Ghost-type moves and restores 1/4 of its maximum HP, rounded down, when hit by a Ghost-type move.',
		shortDesc: 'This Pokemon heals 1/4 of its max HP when hit by Ghost moves; Ghost immunity.',
		onTryHit(target, source, move) {
			if (target === source || move.type !== 'Ghost') return;
			if (!this.heal(target.baseMaxhp / 4)) this.add('-immune', target, '[from] ability: Soul Eater');
			return null;
		},
		flags: { breakable: 1 },
	},
	deadeye: {
		name: 'Deadeye', num: -931, rating: 2.5,
		desc: "This Pokemon's critical hit ratio is raised by 1 stage, and its critical hits deal 1.5x damage on top of theirs.",
		shortDesc: 'Critical hit ratio +1, and its critical hits have 1.5x damage.',
		onModifyCritRatio(critRatio) { return critRatio + 1; },
		onModifyDamage(damage, source, target, move) {
			if (target.getMoveHitData(move).crit) return this.chainModify(1.5);
		},
		flags: {},
	},
	foamspray: {
		name: 'Foam Spray', num: -932, rating: 2,
		desc: 'When this Pokemon is hit by an attack, the Defense of all adjacent Pokemon, its ally included, is lowered by 1 stage.',
		shortDesc: 'When hit by an attack, lowers the Defense of all adjacent Pokemon by 1.',
		onDamagingHit(damage, target) {
			let shown = false;
			for (const other of target.adjacentFoes().concat(target.adjacentAllies())) {
				if (!shown) this.add('-ability', target, 'Foam Spray');
				shown = true;
				this.boost({ def: -1 }, other, target, null, true);
			}
		},
		flags: {},
	},
	protectiverime: {
		name: 'Protective Rime', num: -933, rating: 3,
		desc: "After this Pokemon uses a sound-based move, Aurora Veil is set on its side for 2 turns, in any weather. Its allies are immune to its sound-based moves.",
		shortDesc: 'Its sound moves set Aurora Veil for 2 turns and do not affect its allies.',
		onAllyTryHit(target, source, move) {
			if (source !== this.effectState.target || target === source || !move.flags['sound'] || move.target === 'self') return;
			this.add('-immune', target, '[from] ability: Protective Rime', `[of] ${source}`);
			return null;
		},
		onAfterMove(source, target, move) {
			if (!move.flags['sound'] || source.side.sideConditions['auroraveil'] || !source.side.addSideCondition('auroraveil', source)) return;
			// This turn's end and the next one's.
			source.side.sideConditions['auroraveil'].duration = 2;
		},
		flags: {},
	},
	chifocus: {
		name: 'Chi Focus', num: -934, rating: 3,
		desc: "The critical hit ratio of this Pokemon and its allies is raised by 2 stages.",
		shortDesc: 'Critical hit ratio of this Pokemon and its allies +2.',
		onAllyModifyCritRatio(critRatio) { return critRatio + 2; },
		flags: {},
	},
	gravitycontrol: {
		name: 'Gravity Control', num: -935, rating: 3,
		desc: 'On switch-in, this Pokemon sets Gravity for 5 turns. It is immune to Ground, and Gravity does not bring it down. Ingrain, Smack Down, Thousand Arrows and Iron Ball do.',
		shortDesc: 'On switch-in, sets Gravity. This Pokemon levitates, even in Gravity.',
		onStart(pokemon) {
			if (this.field.pseudoWeather['gravity']) return;
			this.add('-ability', pokemon, 'Gravity Control');
			this.field.addPseudoWeather('gravity', pokemon, this.dex.moves.get('gravity'));
		},
		flags: { breakable: 1 },
	},
	junglebeat: {
		name: 'Jungle Beat', num: -936, rating: 4,
		desc: "This Pokemon's Grass-type moves become sound-based. Its sound-based moves have their power multiplied by 1.3. It takes half damage from sound-based moves.",
		shortDesc: 'Its Grass moves are sound moves. Its sound moves have 1.3x power; takes 1/2 from sound.',
		onModifyMove(move) {
			if (move.type === 'Grass') Object.assign(move.flags, { sound: 1, bypasssub: 1 });
		},
		onBasePowerPriority: 7,
		onBasePower(basePower, attacker, defender, move) {
			if (move.flags['sound']) return this.chainModify([5325, 4096]);
		},
		onSourceModifyDamage(damage, source, target, move) {
			if (move.flags['sound']) return this.chainModify(0.5);
		},
		flags: { breakable: 1 },
	},
};

const MOVES = {
	irritation: {
		num: -901, name: 'Irritation', type: 'Bug', category: 'Special', basePower: 60, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		desc: 'Power doubles if the target has a non-volatile status condition.',
		shortDesc: 'Power doubles if the target has a status ailment.',
		basePowerCallback(pokemon, target, move) {
			return target.status || target.hasAbility('comatose') ? move.basePower * 2 : move.basePower;
		},
	},
	poisonsweep: {
		num: -902, name: 'Poison Sweep', type: 'Poison', category: 'Physical', basePower: 60, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, boosts: { spe: -1 } },
		desc: "Has a 30% chance to lower the target's Speed by 1 stage.",
		shortDesc: "30% chance to lower the target's Speed by 1.",
	},
	slashandburn: {
		num: -903, name: 'Slash and Burn', type: 'Grass', category: 'Physical', basePower: 90, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		secondary: { chance: 10, status: 'brn' },
		desc: 'Has a 10% chance to burn the target.',
		shortDesc: '10% chance to burn the target.',
	},
	stackingshot: {
		num: -904, name: 'Stacking Shot', type: 'Fighting', category: 'Physical', basePower: 40, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, punch: 1 },
		desc: 'Power doubles with each consecutive successful use, up to a maximum of 160 on the third. It resets to 40 if the move misses, fails or is not used in a turn.',
		shortDesc: 'Power doubles with each consecutive hit, up to 160.',
		basePowerCallback(pokemon, target, move) {
			if (!pokemon.volatiles['stackingshot'] || move.hit === 1) pokemon.addVolatile('stackingshot');
			return this.clampIntRange(move.basePower * pokemon.volatiles['stackingshot'].multiplier, 1, 160);
		},
		condition: {
			duration: 2,
			onStart() {
				this.effectState.multiplier = 1;
			},
			onRestart() {
				if (this.effectState.multiplier < 4) this.effectState.multiplier *= 2;
				this.effectState.duration = 2;
			},
		},
	},
	magmadrift: {
		num: -905, name: 'Magma Drift', type: 'Fire', category: 'Special', basePower: 90, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, nonsky: 1 },
		target: 'allAdjacent',
		desc: 'Hits all adjacent Pokemon, the ally included. Hits a target using Dive for double damage.',
		shortDesc: 'Hits adjacent Pokemon. Double damage on Dive.',
	},
	arenitewall: {
		num: -906, name: 'Arenite Wall', type: 'Ground', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1 },
		target: 'allySide',
		sideCondition: 'arenitewall',
		zMove: { boost: { def: 1 } },
		desc: "For 5 turns, the user and its party members take 0.5x damage from super effective attacks, critical hits and Infiltrator included, on top of any other screen. Lasts for 8 turns if the user is holding Light Clay. Removed by Brick Break, Psychic Fangs, Raging Bull and Defog. Fails unless the weather is Sandstorm.",
		shortDesc: 'For 5 turns, super effective damage to allies halved. Sandstorm only.',
		onTry() {
			return this.field.isWeather('sandstorm');
		},
		condition: {
			name: 'Arenite Wall',
			duration: 5,
			durationCallback(target, source) {
				return source && source.hasItem('lightclay') ? 8 : 5;
			},
			onAnyModifyDamage(damage, source, target, move) {
				if (target !== source && this.effectState.target.hasAlly(target) && target.getMoveHitData(move).typeMod > 0) return this.chainModify(0.5);
			},
			onSideStart(side) {
				this.add('-sidestart', side, 'move: Arenite Wall');
			},
			onSideResidualOrder: 26,
			onSideResidualSubOrder: 10,
			onSideEnd(side) {
				this.add('-sideend', side, 'move: Arenite Wall');
			},
		},
	},
	quicksilverspear: {
		num: -907, name: 'Quicksilver Spear', type: 'Steel', category: 'Physical', basePower: 80, accuracy: 75, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 100, boosts: { spe: -1 } },
		desc: "Has a 100% chance to lower the target's Speed by 1 stage.",
		shortDesc: "100% chance to lower the target's Speed by 1.",
	},
	deluge: {
		num: -908, name: 'Deluge', type: 'Water', category: 'Physical', basePower: 60, accuracy: 100, pp: 15, priority: -4,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'Power doubles if the user was hit by the target this turn.',
		shortDesc: 'Power doubles if user is damaged by the target.',
		basePowerCallback(pokemon, target, move) {
			return pokemon.attackedBy.some(p => p.source === target && p.damage > 0 && p.thisTurn) ? move.basePower * 2 : move.basePower;
		},
	},
	wakeupshock: {
		num: -909, name: 'Wake-Up Shock', type: 'Electric', category: 'Physical', basePower: 80, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'Power doubles if the target is asleep. If the user has not fainted, the target wakes up.',
		shortDesc: 'Power doubles if target is asleep, and wakes it.',
		basePowerCallback(pokemon, target, move) {
			return target.status === 'slp' || target.hasAbility('comatose') ? move.basePower * 2 : move.basePower;
		},
		onHit(target) {
			if (target.status === 'slp') target.cureStatus();
		},
	},
	mudbarrage: {
		num: -910, name: 'Mud Barrage', type: 'Ground', category: 'Special', basePower: 25, accuracy: 95, pp: 15,
		flags: { protect: 1, mirror: 1 },
		multihit: [2, 5],
		desc: 'Hits two to five times. Has a 35% chance to hit two or three times and a 15% chance to hit four or five times.',
		shortDesc: 'Hits 2-5 times in one turn.',
	},
	hexingslash: {
		num: -911, name: 'Hexing Slash', type: 'Ghost', category: 'Physical', basePower: 90, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		drain: [1, 2],
		secondary: { chance: 30, status: 'psn' },
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up. Has a 30% chance to poison the target.',
		shortDesc: 'User recovers 50% of the damage dealt. 30% psn.',
	},
	mirrorbeam: {
		num: -912, name: 'Mirror Beam', type: 'Steel', category: 'Special', basePower: 90, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		desc: "This move's type is whichever hits the target hardest out of Steel and the types the user has mirrored with Reflector. On a tie a mirrored type comes first.",
		shortDesc: "Type: the most effective of Reflector's types and Steel.",
		onModifyType(move, pokemon, target) {
			const mirrored = pokemon.hasAbility('reflector') && pokemon.abilityState.reflected;
			if (!mirrored || !target) return;
			let best = -Infinity;
			for (const type of [...mirrored.filter(t => pokemon.hasType(t)), 'Steel']) {
				const hit = this.dex.getImmunity(type, target) ? this.dex.getEffectiveness(type, target) : -100;
				if (hit > best) { best = hit; move.type = type; }
			}
		},
	},
	etherealtempest: {
		num: -913, name: 'Ethereal Tempest', type: 'Flying', category: 'Special', basePower: 90, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, wind: 1 },
		secondary: { chance: 10, status: 'par' },
		desc: 'Has a 10% chance to paralyze the target.',
		shortDesc: '10% chance to paralyze the target.',
	},
	vileassault: {
		num: -914, name: 'Vile Assault', type: 'Poison', category: 'Physical', basePower: 90, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'If an adjacent opposing Pokemon switches out this turn, this move hits it before it leaves the field, whoever the target was. Power is not increased.',
		shortDesc: 'If a foe is switching out, hits it before it leaves.',
		// Pursuit, less the doubled power.
		beforeTurnCallback(pokemon) {
			pokemon.addVolatile('vileassault', pokemon, this.dex.getActiveMove('vileassault'));
		},
		onModifyMove(move, source, target) {
			if (target && (target.beingCalledBack || target.switchFlag)) {
				move.accuracy = true;
				move.tracksTarget = true;
			}
		},
		condition: {
			duration: 1,
			onFoeBeforeSwitchOut(pokemon) {
				const source = this.effectState.source;
				if (!source.isAdjacent(pokemon) || !source.hp) return;
				if (source.volatiles['encore'] && source.volatiles['encore'].move !== 'vileassault') return;
				if (!this.queue.cancelMove(source)) return;
				// It Mega Evolves first if that was asked for, as with Pursuit.
				if (source.canMegaEvo || source.canUltraBurst || source.canTerastallize) {
					for (const [i, action] of this.queue.entries()) {
						if (action.pokemon !== source || !['megaEvo', 'terastallize'].includes(action.choice)) continue;
						if (action.choice === 'megaEvo') this.actions.runMegaEvo(source);
						else this.actions.terastallize(source);
						this.queue.list.splice(i, 1);
						break;
					}
				}
				pokemon.removeVolatile('destinybond');
				this.actions.runMove('vileassault', source, source.getLocOf(pokemon), { sourceEffect: this.effectState.sourceEffect });
			},
		},
	},
	injection: {
		num: -915, name: 'Injection', type: 'Steel', category: 'Special', basePower: 75, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, heal: 1, metronome: 1 },
		drain: [1, 2],
		zMove: { basePower: 120 },
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up.',
		shortDesc: 'User recovers 50% of the damage dealt.',
	},
	radiantclaw: {
		num: -916, name: 'Radiant Claw', type: 'Fairy', category: 'Physical', basePower: 120, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		critRatio: 2,
		recoil: [1, 3],
		desc: 'Has a higher chance for a critical hit. If the target lost HP, the user takes recoil damage equal to 1/3 the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'High critical hit ratio. Has 1/3 recoil.',
	},
	solarflare: {
		num: -917, name: 'Solar Flare', type: 'Fire', category: 'Physical', basePower: 100, accuracy: 95, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 50, self: { boosts: { atk: 1 } } },
		desc: "Has a 50% chance to raise the user's Attack by 1 stage.",
		shortDesc: "50% chance to raise the user's Attack by 1.",
	},
	hoarfrostmoon: {
		num: -918, name: 'Hoarfrost Moon', type: 'Ice', category: 'Special', basePower: 90, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 50, self: { boosts: { spa: 1 } } },
		desc: "Has a 50% chance to raise the user's Special Attack by 1 stage. Hits both foes.",
		shortDesc: "50% chance to raise user's Sp. Atk by 1. Hits foes.",
	},
	cauterize: {
		num: -919, name: 'Cauterize', type: 'Fire', category: 'Special', basePower: 90, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, allyanim: 1 },
		desc: 'If the target is an ally, this move restores 1/2 of its maximum HP, rounded down, instead of dealing damage.',
		shortDesc: 'If the target is an ally, heals 50% of its max HP.',
		// Pollen Puff's way.
		onTryHit(target, source, move) {
			if (source.isAlly(target)) {
				move.basePower = 0;
				move.infiltrates = true;
			}
		},
		onTryMove(source, target) {
			if (target && source.isAlly(target) && source.volatiles['healblock']) {
				this.attrLastMove('[still]');
				this.add('cant', source, 'move: Heal Block', 'move: Cauterize');
				return false;
			}
		},
		onHit(target, source) {
			if (source.isAlly(target) && !this.heal(Math.floor(target.baseMaxhp * 0.5))) return this.NOT_FAIL;
		},
	},
};
// Theirs are not marked for Metronome, except the two that are: it keeps to the official moves.

// The Mega Stones. Positive numbers: National Dex refuses an item with a negative one.
const STONES = {
	golisopitea: { num: 3901, name: 'Golisopite-A', of: 'Golisopod-Aevian', icon: 'golisopite' },
	glimmoranitea: { num: 3902, name: 'Glimmoranite-A', of: 'Glimmora-Aevian', icon: 'glimmoranite' },
	// The Giga formes, which are Megas in Rejuvenation.
	alcremieite: { num: 3980, name: 'Alcremieite', of: 'Alcremie', into: 'Alcremie-Mega-R', icon: 'audinite' },
	flappleite: { num: 3981, name: 'Flappleite', of: 'Flapple', into: 'Flapple-Mega-R', icon: 'sceptilite' },
	appletunite: { num: 3982, name: 'Appletunite', of: 'Appletun', into: 'Appletun-Mega-R', icon: 'sceptilite' },
	butterfreeite: { num: 3983, name: 'Butterfreeite', of: 'Butterfree', into: 'Butterfree-Mega-R', icon: 'pinsirite' },
	blastoiseiteg: { num: 3984, name: 'Blastoiseite G', of: 'Blastoise', into: 'Blastoise-Mega-R', icon: 'blastoisinite' },
	centiskorchite: { num: 3985, name: 'Centiskorchite', of: 'Centiskorch', into: 'Centiskorch-Mega-R', icon: 'blazikenite' },
	charizarditeg: { num: 3986, name: 'Charizardite G', of: 'Charizard', into: 'Charizard-Mega-R', icon: 'charizarditey' },
	cinderaceite: { num: 3987, name: 'Cinderaceite', of: 'Cinderace', into: 'Cinderace-Mega-R', icon: 'blazikenite' },
	coalossalite: { num: 3988, name: 'Coalossalite', of: 'Coalossal', into: 'Coalossal-Mega-R', icon: 'aerodactylite' },
	copperajahite: { num: 3989, name: 'Copperajahite', of: 'Copperajah', into: 'Copperajah-Mega-R', icon: 'aggronite' },
	corviknightite: { num: 3990, name: 'Corviknightite', of: 'Corviknight', into: 'Corviknight-Mega-R', icon: 'pidgeotite' },
	drednawite: { num: 3991, name: 'Drednawite', of: 'Drednaw', into: 'Drednaw-Mega-R', icon: 'houndoominite' },
	duraludonite: { num: 3992, name: 'Duraludonite', of: 'Duraludon', into: 'Duraludon-Mega-R', icon: 'aggronite' },
	eeveetite: { num: 3993, name: 'Eeveetite', of: 'Eevee', into: 'Eevee-Mega-R', icon: 'lopunnite' },
	garbodorite: { num: 3994, name: 'Garbodorite', of: 'Garbodor', into: 'Garbodor-Mega-R', icon: 'beedrillite' },
	gengariteg: { num: 3995, name: 'Gengarite G', of: 'Gengar', into: 'Gengar-Mega-R', icon: 'gengarite' },
	grimmsnarlite: { num: 3996, name: 'Grimmsnarlite', of: 'Grimmsnarl', into: 'Grimmsnarl-Mega-R', icon: 'houndoominite' },
	hattereneite: { num: 3997, name: 'Hattereneite', of: 'Hatterene', into: 'Hatterene-Mega-R', icon: 'medichamite' },
	inteleonite: { num: 3998, name: 'Inteleonite', of: 'Inteleon', into: 'Inteleon-Mega-R', icon: 'swampertite' },
	kinglerite: { num: 3999, name: 'Kinglerite', of: 'Kingler', into: 'Kingler-Mega-R', icon: 'swampertite' },
	laprasite: { num: 4000, name: 'Laprasite', of: 'Lapras', into: 'Lapras-Mega-R', icon: 'swampertite' },
	machampite: { num: 4001, name: 'Machampite', of: 'Machamp', into: 'Machamp-Mega-R', icon: 'galladite' },
	melmetalite: { num: 4002, name: 'Melmetalite', of: 'Melmetal', into: 'Melmetal-Mega-R', icon: 'aggronite' },
	meowthite: { num: 4003, name: 'Meowthite', of: 'Meowth', into: 'Meowth-Mega-R', icon: 'lopunnite' },
	orbeetleite: { num: 4004, name: 'Orbeetleite', of: 'Orbeetle', into: 'Orbeetle-Mega-R', icon: 'pinsirite' },
	pikachuite: { num: 4005, name: 'Pikachuite', of: 'Pikachu', into: 'Pikachu-Mega-R', icon: 'manectite' },
	rillaboomite: { num: 4006, name: 'Rillaboomite', of: 'Rillaboom', into: 'Rillaboom-Mega-R', icon: 'sceptilite' },
	sandacondaite: { num: 4007, name: 'Sandacondaite', of: 'Sandaconda', into: 'Sandaconda-Mega-R', icon: 'cameruptite' },
	snorlaxite: { num: 4008, name: 'Snorlaxite', of: 'Snorlax', into: 'Snorlax-Mega-R', icon: 'lopunnite' },
	toxtricityite: { num: 4009, name: 'Toxtricityite', of: 'Toxtricity', into: 'Toxtricity-Mega-R', icon: 'manectite' },
	urshifuite: { num: 4010, name: 'Urshifuite', of: 'Urshifu', into: 'Urshifu-Mega-R', icon: 'galladite' },
	urshifurapidstrikeite: { num: 4011, name: 'Urshifurapidstrikeite', of: 'Urshifu-Rapid-Strike', into: 'Urshifu-RS-Mega-R', icon: 'galladite' },
	venusauriteg: { num: 4012, name: 'Venusaurite G', of: 'Venusaur', into: 'Venusaur-Mega-R', icon: 'venusaurite' },
};

/** Aurora Veil's fate for Arenite Wall: the moves and the ability that take screens down, or move them. */
function wallBreakers(moves, abilities, change) {
	for (const id of ['brickbreak', 'psychicfangs', 'ragingbull']) {
		change(moves, id, 'onTryHit', own => function (pokemon, ...rest) {
			pokemon.side.removeSideCondition('arenitewall');
			return own.call(this, pokemon, ...rest);
		});
	}
	change(moves, 'defog', 'onHit', own => function (target, ...rest) {
		target.side.removeSideCondition('arenitewall');
		return own.call(this, target, ...rest);
	});
	change(moves, 'courtchange', 'onHitField', own => function (target, source, ...rest) {
		const mine = source.side.sideConditions;
		const theirs = source.side.foe.sideConditions;
		const wall = mine['arenitewall'];
		const their = theirs['arenitewall'];
		if (!wall && !their) return own.call(this, target, source, ...rest);
		delete mine['arenitewall'];
		delete theirs['arenitewall'];
		if (wall) { theirs['arenitewall'] = wall; wall.target = source.side.foe; }
		if (their) { mine['arenitewall'] = their; their.target = source.side; }
		if (own.call(this, target, source, ...rest) === false) {
			this.add('-swapsideconditions');
			this.add('-activate', source, 'move: Court Change');
		}
	});
	change(abilities, 'screencleaner', 'onStart', own => function (pokemon, ...rest) {
		for (const side of [pokemon.side, ...pokemon.side.foeSidesWithConditions()]) side.removeSideCondition('arenitewall');
		return own.call(this, pokemon, ...rest);
	});
}

/** What official moves, abilities and conditions have to know. */
function patch(tables, change) {
	const { Moves, Abilities } = tables;
	// Magma Drift finds a target under water, as Surf does.
	const dive = Moves.dive;
	Moves.dive = {
		...dive,
		condition: {
			...dive.condition,
			onInvulnerability(target, source, move) {
				if (move.id === 'magmadrift') return;
				return dive.condition.onInvulnerability.call(this, target, source, move);
			},
			onSourceModifyDamage(damage, source, target, move) {
				if (move.id === 'magmadrift') return this.chainModify(2);
				return dive.condition.onSourceModifyDamage.call(this, damage, source, target, move);
			},
		},
	};
	// Smack Down and Thousand Arrows bring those down that float by an ability of ours, as they do Levitate.
	const smack = Moves.smackdown.condition;
	Moves.smackdown = { ...Moves.smackdown, condition: { ...smack, onStart(pokemon) {
		if (!pokemon.hasAbility(FLOATING) || pokemon.hasItem('ironball') || pokemon.volatiles['ingrain']) return smack.onStart.call(this, pokemon);
		this.add('-start', pokemon, 'Smack Down');
	} } };
	wallBreakers(Moves, Abilities, change);
	CRESTS.patch(tables, change);
	// Silvally-Null has no type, whatever it holds.
	const NULL = 'silvallynull';
	change(tables.Conditions, 'silvally', 'onType', own => function (types, pokemon) {
		return pokemon.species.id === NULL && !pokemon.transformed ? ['???'] : own.call(this, types, pokemon);
	});
	change(Moves, 'multiattack', 'onModifyType', own => function (move, pokemon) {
		if (pokemon.species.id === NULL) move.type = '???';
		else own.call(this, move, pokemon);
	});
}

/** The two Idols float, and so does Gravity Control, in any gravity. */
const POKEMON = {
	isGrounded(negateImmunity) {
		const grounded = Object.getPrototypeOf(this).isGrounded.call(this, negateImmunity);
		if (!grounded) return grounded;
		if (!this.hasAbility(FLOATING) || this.battle.suppressingAbility(this)) return grounded;
		// What pulls a Levitate user down pulls these down.
		if (('gravity' in this.battle.field.pseudoWeather && !this.hasAbility('gravitycontrol')) || 'ingrain' in this.volatiles || 'smackdown' in this.volatiles) return grounded;
		if (!this.ignoringItem() && this.item === 'ironball') return grounded;
		return false;
	},
};

module.exports = {
	ABILITIES, MOVES, STONES, patch,
	/** The Crests: an Up-Grade's picture, which they have there. */
	items: Items => CRESTS.items('rejuvenationreborn', Items.upgrade.spritenum),
	POKEMON: { ...CRESTS.POKEMON, ...POKEMON },
	ACTIONS: CRESTS.ACTIONS,
	BATTLE: CRESTS.BATTLE,
};
