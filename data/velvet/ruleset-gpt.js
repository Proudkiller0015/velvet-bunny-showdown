'use strict';
/**
 * GPT: what it has that Showdown does not, and what it changes in more than numbers (those are in ruleset-gpt.json;
 * ruleset.js lays both into the mod gen9gpt). It is National Dex, with Megas and Z-Moves.
 *
 * Credit: the Dawn / Chromatic server and the makers of GPT, from what it has public; the code is ours. What
 * New Moon does, and all that goes with it, is Pokemon Insurgence's (partner-insurgence.js).
 *
 * Many of its abilities have a line of text there, many moves only their numbers. Read so:
 *   Zen Aura, Wind's Fury, Pixie Power   1.5x to the type, as Rocky Payload has it; Zenith Blade and Shadow Embrace 1.3x.
 *   Hurricane Zone 2    one stage each after every Flying move that worked, status moves too.
 *   Lunar Power         "+1" is 1.5x for as long as New Moon is there.
 *   Reflective Body     damaging moves without contact; they come back as with Magic Bounce, with its own stats.
 *   Dracorevive         an attack that would take the rest leaves it, and it is healed to half its HP. Once a battle.
 *   Last Respects       70 power, and 50 more for each fainted ally, as it is 50 and 50 officially.
 * Not said anywhere, and marked in its text (GUESS):
 *   Nightmare Fuel, Toxic Drive, Elder Wrath   the makings of Zen Aura, on a Dark, a Poison and a Dragon type.
 *   Dracoshield         the makings and the rating of Heatproof: half the damage from Dragon.
 *   Unseen Fist Plus    Unseen Fist; what the plus is, nobody says.
 *   The four terrains   1.3x to their type for whoever stands on them, as every official one.
 *   Mastered Triple Kick   10, 20 and 30 power, as Triple Kick; Mastered Twineedle poisons, as Twineedle.
 *   Corrosive Burst, Harmony Beam, Venom Rush   attacks with these numbers: whether there is more, nobody says.
 * Thunderstorm and Geode Burst are other games' as well, with other numbers and effects.
 * Without any description, and left out: UNKNOWN. Who has another ability is in with that one.
 */

const insurgence = require('./partner-insurgence.js');

const UNKNOWN = {
	abilities: ['battleinstinct', 'siegearmor', 'dragonkingsfeast', 'intimidatinggrit', 'soulharvest', 'overclock', 'auraoverflow', 'regalpresence', 'dragonsgate', 'solarflare', 'dragonsfury', 'martialarts', 'ancientsurge', 'primordialaura', 'aquaskim', 'roughrider'],
	moves: ['celestialcannon', 'emberveil', 'websnare', 'ancientbeam', 'ancientroar', 'masteredbodyslam'],
	items: ['bigpizza', 'eclipseamulet', 'gustcharm', 'metallicblade', 'mouthguard', 'thevoltorb'],
};
const GUESS = ' (Our guess: it is described nowhere.)';

/** `by` times the power of a type's attacks, from both stats. */
function stronger(types, by) {
	const boost = function (value, attacker, defender, move) {
		if (types.includes(move.type)) return this.chainModify(by);
	};
	return { flags: {}, onModifyAtkPriority: 5, onModifyAtk: boost, onModifySpAPriority: 5, onModifySpA: boost };
}
const said = (desc, shortDesc = desc) => ({ desc, shortDesc });
const typed = (num, name, types, by, guess = '') => ({
	num, name, rating: 3.5, ...stronger(types, by),
	...said(`This Pokemon's offensive stat is multiplied by ${by} while using a ${types.join('- or ')}-type attack.${guess}`, `This Pokemon's offensive stat is ${by}x with ${types.join(' and ')} attacks.${guess && ' (A guess.)'}`),
});
const surge = (num, name, terrain) => ({
	num, name: `${name} Surge`, rating: 4, flags: {},
	onStart(source) { this.field.setTerrain(terrain); },
	...said(`On switch-in, this Pokemon summons ${name} Terrain.`),
});
const onKO = (num, name, stat, label) => ({
	num, name, rating: 3, flags: {},
	onSourceAfterFaint(length, target, source, effect) {
		if (effect && effect.effectType === 'Move') this.boost({ [stat]: length }, source);
	},
	...said(`This Pokemon's ${label} is raised by 1 stage if it attacks and knocks out another Pokemon.`, `This Pokemon's ${label} is raised by 1 stage if it attacks and KOes another Pokemon.`),
});

const ABILITIES = {
	hurricanezone: { num: -2210, name: 'Hurricane Zone', rating: 0, flags: {}, ...said('No competitive use.') },
	hurricanezone2: {
		num: -2211, name: 'Hurricane Zone 2', rating: 5, flags: {},
		onAfterMove(source, target, move) {
			if (move.type === 'Flying' && source.hp && source.moveThisTurnResult) this.boost({ spa: 1, spe: 1 }, source);
		},
		...said('This Pokemon\'s Special Attack and Speed are raised by 1 stage after it successfully uses a Flying-type move.', 'Sp. Atk +1 and Speed +1 after it uses a Flying-type move.'),
	},
	zenaura: typed(-2212, 'Zen Aura', ['Psychic'], 1.5),
	windsfury: typed(-2213, 'Wind\'s Fury', ['Flying'], 1.5),
	pixiepower: typed(-2214, 'Pixie Power', ['Fairy'], 1.5),
	zenithblade: typed(-2215, 'Zenith Blade', ['Psychic', 'Fighting'], 1.3),
	shadowembrace: typed(-2216, 'Shadow Embrace', ['Ghost'], 1.3),
	nightmarefuel: typed(-2217, 'Nightmare Fuel', ['Dark'], 1.5, GUESS),
	toxicdrive: typed(-2218, 'Toxic Drive', ['Poison'], 1.5, GUESS),
	elderwrath: typed(-2219, 'Elder Wrath', ['Dragon'], 1.5, GUESS),
	technicianplus: {
		num: -2220, name: 'Technician Plus', rating: 3.5, flags: {},
		onBasePowerPriority: 30,
		onBasePower(basePower, attacker, defender, move) {
			if (this.modify(basePower, this.event.modifier) <= 60) return this.chainModify(2);
		},
		...said('This Pokemon\'s moves of 60 power or less have their power multiplied by 2, including Struggle. This effect comes after a move\'s effect changes its own power.', 'This Pokemon\'s moves of 60 power or less have 2x power, including Struggle.'),
	},
	magneticarmor: {
		num: -2221, name: 'Magnetic Armor', rating: 4, flags: { breakable: 1 },
		onSourceModifyDamage(damage, source, target, move) {
			if (move.category === 'Physical') return this.chainModify(0.5);
		},
		...said('This Pokemon receives 1/2 damage from physical attacks.'),
	},
	dracoshield: {
		num: -2222, name: 'Dracoshield', rating: 2, flags: { breakable: 1 },
		onSourceModifyAtkPriority: 6,
		onSourceModifyAtk(atk, attacker, defender, move) {
			if (move.type === 'Dragon') return this.chainModify(0.5);
		},
		onSourceModifySpAPriority: 5,
		onSourceModifySpA(atk, attacker, defender, move) {
			if (move.type === 'Dragon') return this.chainModify(0.5);
		},
		...said(`If a Pokemon uses a Dragon-type attack against this Pokemon, that Pokemon's offensive stat is halved when calculating the damage to this Pokemon.${GUESS}`, 'Dragon damage to this Pokemon is halved. (A guess.)'),
	},
	grimreaperscloak: {
		num: -2223, name: 'Grim Reaper\'s Cloak', rating: 4, flags: {},
		onStart(pokemon) {
			let shown = false;
			for (const target of pokemon.adjacentFoes()) {
				if (!shown) this.add('-ability', pokemon, 'Grim Reaper\'s Cloak', 'boost');
				shown = true;
				if (target.volatiles['substitute']) this.add('-immune', target);
				else this.boost({ atk: -1, spa: -1 }, target, pokemon, null, true);
			}
		},
		...said('On switch-in, this Pokemon lowers the Attack and Special Attack of opposing Pokemon by 1 stage.', 'On switch-in, this Pokemon lowers the Attack and Special Attack of opponents by 1 stage.'),
	},
	regalforce: {
		num: -2224, name: 'Regal Force', rating: 1.5, flags: {},
		onModifyAtkPriority: 5,
		onModifyAtk(atk, pokemon) {
			if (pokemon.hp >= pokemon.maxhp) return this.chainModify(1.5);
		},
		onSourceModifyAccuracyPriority: -1,
		onSourceModifyAccuracy(accuracy, target, source) {
			if (typeof accuracy === 'number' && source.hp >= source.maxhp) return this.chainModify(1.5);
		},
		...said('If this Pokemon is at full HP, its Attack and the accuracy of its moves are multiplied by 1.5.', 'At full HP, this Pokemon\'s Attack and accuracy are 1.5x.'),
	},
	reflectivebody: {
		num: -2225, name: 'Reflective Body', rating: 5, flags: { breakable: 1 },
		onTryHitPriority: 1,
		onTryHit(target, source, move) {
			if (target === source || move.hasBounced || move.category === 'Status' || move.flags['contact']) return;
			const back = this.dex.getActiveMove(move.id);
			back.hasBounced = true;
			this.add('-activate', target, 'ability: Reflective Body');
			this.actions.useMove(back, target, { target: source });
			return null;
		},
		...said('This Pokemon is not hit by attacks that do not make contact, and instead uses the attack against its user. An attack that came back is not reflected again.', 'This Pokemon blocks non-contact attacks and bounces them back to the user.'),
	},
	shadowveil: {
		num: -2226, name: 'Shadow Veil', rating: 2, flags: {},
		onBasePowerPriority: 21,
		onBasePower(basePower, attacker, defender, move) {
			if (move.type === 'Ghost' && this.field.isWeather('sandstorm')) return this.chainModify(1.5);
		},
		...said('If Sandstorm is active, this Pokemon\'s Ghost-type attacks have their power multiplied by 1.5.', 'This Pokemon\'s Ghost attacks do 1.5x in Sandstorm.'),
	},
	fierysurge: surge(-2227, 'Fiery', 'fieryterrain'),
	roughsurge: surge(-2228, 'Rough', 'roughterrain'),
	rockysurge: surge(-2229, 'Rocky', 'rockyterrain'),
	aquaticsurge: surge(-2230, 'Aquatic', 'aquaticterrain'),
	rapidvoltage: onKO(-2231, 'Rapid Voltage', 'spe', 'Speed'),
	berserkdragon: onKO(-2232, 'Berserk Dragon', 'spa', 'Special Attack'),
	quickblade: {
		num: -2233, name: 'Quick Blade', rating: 4, flags: {},
		onModifyPriority(priority, pokemon, target, move) {
			if (move && move.flags['slicing']) return priority + 1;
		},
		...said('This Pokemon\'s slicing moves have their priority increased by 1.'),
	},
	infernoshield: {
		num: -2234, name: 'Inferno Shield', rating: 2, flags: {},
		onDamagingHit(damage, target, source, move) {
			if (this.checkMoveMakesContact(move, source, target) && this.randomChance(5, 10)) source.trySetStatus('brn', target);
		},
		...said('50% chance a Pokemon making contact with this Pokemon will be burned.'),
	},
	flameboost: {
		num: -2235, name: 'Flame Boost', rating: 2.5, flags: {},
		onDamagingHit(damage, target, source, move) {
			if (move.type === 'Fire') this.boost({ spa: 1 }, target);
		},
		...said('This Pokemon\'s Special Attack is raised by 1 stage after it is damaged by a Fire-type move.', 'This Pokemon\'s Sp. Atk is raised by 1 stage after it is damaged by a Fire-type move.'),
	},
	lunarpower: {
		num: -2236, name: 'Lunar Power', rating: 2, flags: {},
		onModifySpAPriority: 5,
		onModifySpA(spa, pokemon) {
			if (pokemon.effectiveWeather() === 'newmoon') return this.chainModify(1.5);
		},
		onModifySpDPriority: 6,
		onModifySpD(spd, pokemon) {
			if (pokemon.effectiveWeather() === 'newmoon') return this.chainModify(1.5);
		},
		...said('If New Moon is active, this Pokemon\'s Special Attack and Special Defense are multiplied by 1.5.', 'If New Moon is active, this Pokemon\'s Sp. Atk and Sp. Def are 1.5x.'),
	},
	dracorevive: {
		num: -2237, name: 'Dracorevive', rating: 5, flags: {},
		onDamagePriority: -30,
		onDamage(damage, target, source, effect) {
			if (damage < target.hp || !effect || effect.effectType !== 'Move' || target.m.dracorevived) return;
			target.m.dracorevived = true;
			this.effectState.reviving = true;
			return target.hp - 1;
		},
		onDamagingHitOrder: 1,
		onDamagingHit(damage, target) {
			if (!this.effectState.reviving) return;
			this.effectState.reviving = false;
			this.add('-activate', target, 'ability: Dracorevive');
			this.heal(Math.max(Math.floor(target.maxhp / 2) - target.hp, 1), target, target);
		},
		...said('If an attack would knock out this Pokemon, it is revived with 1/2 of its maximum HP. Once per battle.', 'If an attack would KO it, it is revived at 50% HP. Once per battle.'),
	},
	unseenfistplus: {
		num: -2238, name: 'Unseen Fist Plus', rating: 2, flags: {},
		onModifyMove(move) {
			if (move.flags['contact']) delete move.flags['protect'];
		},
		...said(`This Pokemon's contact moves ignore the target's protection, except Max Guard.${GUESS}`, 'This Pokemon\'s contact moves ignore a target\'s protection. (A guess.)'),
	},
	...Object.fromEntries(['noctem', 'shadowdance', 'absolution'].map(id => [id, insurgence.ABILITIES[id]])),
};

const HIT = { protect: 1, mirror: 1, metronome: 1 };
const TOUCH = { contact: 1, ...HIT };
const attack = (num, name, type, category, basePower, accuracy, pp, flags, text, rest = {}) => ({ num, name, type, category, basePower, accuracy, pp, flags, ...rest, ...(Array.isArray(text) ? said(...text) : said(text)) });
const chance = (percent, what) => ({ secondary: { chance: percent, ...what } });
const terrain = (num, name, type, flags = { nonsky: 1, metronome: 1 }) => ({
	num, name: `${name} Terrain`, type, category: 'Status', basePower: 0, accuracy: true, pp: 10, flags, target: 'all',
	terrain: `${name.toLowerCase()}terrain`,
	condition: {
		effectType: 'Terrain',
		duration: 5,
		durationCallback: source => (source && source.hasItem('terrainextender') ? 8 : 5),
		onBasePowerPriority: 6,
		onBasePower(basePower, attacker, defender, move) {
			if (move.type === type && attacker.isGrounded() && !attacker.isSemiInvulnerable()) return this.chainModify([5325, 4096]);
		},
		onFieldStart(field, source, effect) {
			if (effect && effect.effectType === 'Ability') this.add('-fieldstart', `move: ${name} Terrain`, `[from] ability: ${effect.name}`, `[of] ${source}`);
			else this.add('-fieldstart', `move: ${name} Terrain`);
		},
		onFieldResidualOrder: 27,
		onFieldResidualSubOrder: 7,
		onFieldEnd() { this.add('-fieldend', `move: ${name} Terrain`); },
	},
	...said(`For 5 turns, the terrain becomes ${name} Terrain. During the effect, the power of ${type}-type attacks made by grounded Pokemon is multiplied by 1.3.${GUESS}`, `5 turns. Grounded: +${type} power. (A guess.)`),
});
const PLAIN = 'No additional effect.';
const MAYBE = 'No additional effect that is known.';

const MOVES = {
	aquaticterrain: terrain(-2210, 'Aquatic', 'Water', { nonsky: 1 }),
	fieryterrain: terrain(-2211, 'Fiery', 'Fire', { nonsky: 1 }),
	roughterrain: terrain(-2212, 'Rough', 'Ground', { nonsky: 1 }),
	rockyterrain: terrain(-2213, 'Rocky', 'Rock'),
	zephyrstrike: attack(-2214, 'Zephyr Strike', 'Flying', 'Physical', 100, 90, 10, TOUCH, ['Damage is calculated using the user\'s Speed stat as its Attack, including stat stage changes.', 'Uses user\'s Spe stat as Atk in damage calculation.'], { overrideOffensiveStat: 'spe' }),
	necroticgrasp: attack(-2215, 'Necrotic Grasp', 'Ghost', 'Physical', 80, 100, 10, TOUCH, '30% chance to curse and poison the target.', chance(30, { volatileStatus: 'curse', status: 'psn' })),
	aquabarrage: attack(-2216, 'Aqua Barrage', 'Water', 'Special', 25, 95, 10, { ...HIT, bullet: 1 }, 'Hits 2-5 times in one turn.', { multihit: [2, 5] }),
	astralnexus: attack(-2217, 'Astral Nexus', 'Psychic', 'Special', 80, true, 15, HIT, 'This move does not check accuracy.'),
	aurorablast: attack(-2218, 'Aurora Blast', 'Ghost', 'Special', 95, 100, 10, HIT, '50% chance to lower the target\'s Speed by 1.', chance(50, { boosts: { spe: -1 } })),
	quakeslam: attack(-2219, 'Quake Slam', 'Fighting', 'Physical', 90, 100, 15, { ...HIT, bypasssub: 1 }, 'Hits through a substitute.'),
	rootbind: attack(-2220, 'Root Bind', 'Grass', 'Special', 80, 90, 5, HIT, 'Traps and damages the target for 4-5 turns.', { volatileStatus: 'partiallytrapped' }),
	sandstep: {
		num: -2221, name: 'Sand Step', type: 'Ground', category: 'Status', basePower: 0, accuracy: true, pp: 10, flags: {}, target: 'all',
		weather: 'sandstorm', selfSwitch: true, ...said('Starts Sandstorm. User switches out.'),
	},
	spacialcataclysm: attack(-2222, 'Spacial Cataclysm', 'Dragon', 'Special', 140, 100, 5, { ...HIT, distance: 1, pulse: 1 }, 'High critical hit ratio. Lowers the target\'s Def, Sp. Def by 1.', { target: 'any', critRatio: 2, ...chance(100, { boosts: { def: -1, spd: -1 } }) }),
	temporalannihilation: attack(-2223, 'Temporal Annihilation', 'Dragon', 'Special', 150, 100, 5, { ...HIT, distance: 1, pulse: 1 }, '30% chance to make the target flinch.', { target: 'any', ...chance(30, { volatileStatus: 'flinch' }) }),
	venomrush: attack(-2224, 'Venom Rush', 'Poison', 'Physical', 85, 100, 10, HIT, MAYBE),
	invertedforce: attack(-2225, 'Inverted Force', 'Psychic', 'Physical', 90, 100, 10, HIT, 'Lowers the user\'s Attack and Defense by 1.', { self: { boosts: { atk: -1, def: -1 } } }),
	voltfang: attack(-2226, 'Volt Fang', 'Electric', 'Physical', 95, 100, 15, { ...TOUCH, bite: 1 }, '30% chance to paralyze the target.', chance(30, { status: 'par' })),
	zekromkick: attack(-2227, 'Zekrom Kick', 'Dragon', 'Physical', 100, 100, 15, TOUCH, '30% chance to paralyze the target.', chance(30, { status: 'par' })),
	corrosiveburst: attack(-2228, 'Corrosive Burst', 'Poison', 'Special', 110, 90, 5, HIT, MAYBE),
	corruptionwave: attack(-2229, 'Corruption Wave', 'Dark', 'Special', 100, 95, 10, HIT, '30% chance to poison adjacent Pokemon.', { target: 'allAdjacent', ...chance(30, { status: 'psn' }) }),
	enchantedembrace: attack(-2230, 'Enchanted Embrace', 'Fairy', 'Physical', 80, 100, 20, TOUCH, '10% chance to infatuate the target.', chance(10, { volatileStatus: 'attract' })),
	etherealobliteration: attack(-2231, 'Ethereal Obliteration', 'Ghost', 'Physical', 140, 100, 15, { contact: 1, mirror: 1, metronome: 1 }, 'Hits through protection.'),
	harmonybeam: attack(-2232, 'Harmony Beam', 'Normal', 'Special', 85, 100, 15, HIT, MAYBE),
	ironblade: attack(-2233, 'Iron Blade', 'Steel', 'Physical', 100, 90, 10, { ...TOUCH, slicing: 1 }, 'High critical hit ratio.', { critRatio: 2 }),
	masteredclosecombat: attack(-2234, 'Mastered Close Combat', 'Fighting', 'Physical', 180, 100, 5, TOUCH, ['Lowers the user\'s Defense and Special Defense by 1 stage.', 'Lowers the user\'s Defense and Sp. Def by 1.'], { self: { boosts: { def: -1, spd: -1 } } }),
	masteredcrosspoison: attack(-2235, 'Mastered Cross Poison', 'Poison', 'Physical', 105, 100, 20, { ...TOUCH, slicing: 1 }, 'High critical hit ratio. 30% chance to poison.', { critRatio: 2, ...chance(30, { status: 'psn' }) }),
	masteredeggbomb: attack(-2236, 'Mastered Egg Bomb', 'Normal', 'Special', 120, 100, 10, { ...HIT, bullet: 1 }, '30% chance to lower the target\'s Speed by 1.', chance(30, { boosts: { spe: -1 } })),
	masteredicehammer: attack(-2237, 'Mastered Ice Hammer', 'Ice', 'Physical', 150, 100, 10, { ...TOUCH, punch: 1 }, 'Lowers the user\'s Speed by 1.', { self: { boosts: { spe: -1 } } }),
	masteredoctazooka: attack(-2238, 'Mastered Octazooka', 'Water', 'Special', 100, 100, 10, { ...HIT, bullet: 1 }, '50% chance to lower the target\'s accuracy by 1.', chance(50, { boosts: { accuracy: -1 } })),
	masteredpoisonjab: attack(-2239, 'Mastered Poison Jab', 'Poison', 'Physical', 120, 100, 20, TOUCH, '30% chance to badly poison the target.', chance(30, { status: 'tox' })),
	masteredtriplekick: attack(-2240, 'Mastered Triple Kick', 'Fighting', 'Physical', 10, 90, 10, TOUCH, 'Hits 3 times. Each hit can miss, but power rises.', { multihit: 3, multiaccuracy: true, basePowerCallback: (pokemon, target, move) => 10 * move.hit }),
	masteredtwineedle: attack(-2241, 'Mastered Twineedle', 'Bug', 'Physical', 50, 100, 20, HIT, 'Hits 2 times. Each hit has 40% chance to poison.', { multihit: 2, ...chance(40, { status: 'psn' }) }),
	masteredwaterpulse: attack(-2242, 'Mastered Water Pulse', 'Water', 'Special', 90, 100, 20, { ...HIT, distance: 1, pulse: 1 }, '40% chance to confuse the target.', { target: 'any', ...chance(40, { volatileStatus: 'confusion' }) }),
	masteredzapcannon: attack(-2243, 'Mastered Zap Cannon', 'Electric', 'Special', 120, 90, 5, { ...HIT, bullet: 1 }, '100% chance to paralyze the target.', chance(100, { status: 'par' })),
	gearforce: attack(-2244, 'Gear Force', 'Steel', 'Physical', 75, 85, 15, TOUCH, ['Hits twice. If the first hit breaks the target\'s substitute, it will take damage for the second hit.', 'Hits 2 times in one turn.'], { multihit: 2 }),
	forcefulhurricane: attack(-2245, 'Forceful Hurricane', 'Flying', 'Special', 143, 100, 10, { ...HIT, distance: 1, wind: 1 }, ['Has a 30% chance to confuse the target. This move can hit a target using Bounce, Fly, or Sky Drop, or is under the effect of Sky Drop. If the weather is Primordial Sea or Rain Dance, this move does not check accuracy. If the weather is Desolate Land or Sunny Day, this move\'s accuracy is 50%.', '30% chance to confuse target. Can\'t miss in rain.'], {
		target: 'any', ...chance(30, { volatileStatus: 'confusion' }),
		onModifyMove(move, pokemon, target) {
			const weather = target && target.effectiveWeather();
			if (['raindance', 'primordialsea'].includes(weather)) move.accuracy = true;
			else if (['sunnyday', 'desolateland'].includes(weather)) move.accuracy = 50;
		},
	}),
	thunderstorm: attack(-969, 'Thunderstorm', 'Electric', 'Special', 100, 95, 15, HIT, ['No additional effect. Hits all adjacent foes.', 'No additional effect. Hits adjacent foes.'], { target: 'allAdjacentFoes' }),
	geodeburst: attack(-1117, 'Geode Burst', 'Rock', 'Special', 100, 100, 15, HIT, PLAIN),
	newmoon: insurgence.MOVES.newmoon,
};

const seed = (num, name, icon, stat, label) => ({
	num, name: `${name} Seed`, spritenum: icon.spritenum, fling: { basePower: 10 }, boosts: { [stat]: 1 },
	onSwitchInPriority: -1,
	onStart(pokemon) {
		if (!pokemon.ignoringItem() && this.field.isTerrain(`${name.toLowerCase()}terrain`)) pokemon.useItem();
	},
	onTerrainChange(pokemon) {
		if (this.field.isTerrain(`${name.toLowerCase()}terrain`)) pokemon.useItem();
	},
	...said(`If the terrain is ${name} Terrain, raises holder's ${label} by 1 stage. Single use.`),
});
const ITEMS = Items => ({
	aquaticseed: seed(4933, 'Aquatic', Items.mistyseed, 'spd', 'Sp. Def'),
	fieryseed: seed(4934, 'Fiery', Items.psychicseed, 'spd', 'Sp. Def'),
	rockyseed: seed(4935, 'Rocky', Items.electricseed, 'def', 'Defense'),
	roughseed: seed(4936, 'Rough', Items.grassyseed, 'def', 'Defense'),
	darkrock: insurgence.items(Items).darkrock,
});

function patch(tables, change) {
	const { Abilities, Moves, Items, Conditions } = tables;
	// New Moon, and what it does to official moves and abilities. Not Insurgence's Castform, nor its two stones.
	const { forecast } = Abilities;
	const had = { Items: new Set(Object.keys(Items)), Conditions: new Set(Object.keys(Conditions)) };
	insurgence.patch(tables, change);
	Abilities.forecast = forecast;
	for (const id of Object.keys(Items)) if (!had.Items.has(id)) delete Items[id];
	for (const id of Object.keys(Conditions)) if (!had.Conditions.has(id) && id !== 'newmoon') delete Conditions[id];

	require('./partner-misc.js').patch(tables, change); // for Calyrex-Snail

	Moves.lastrespects = {
		...Moves.lastrespects,
		basePowerCallback: pokemon => 70 + 50 * pokemon.side.totalFainted,
		...said('Power is equal to 70+(X*50), where X is the total number of times any Pokemon has fainted on the user\'s side, and X cannot be greater than 100.', '+50 power for each time a party member fainted.'),
	};
	Moves.terastarstorm = {
		...Moves.terastarstorm,
		onModifyType(move, pokemon) {
			if (pokemon.species.name === 'Terapagos-Stellar' && pokemon.terastallized && pokemon.getStat('atk', false, true) > pokemon.getStat('spa', false, true)) move.category = 'Physical';
		},
		...said('Stellar type. Terapagos-Stellar: hits both foes.'),
	};
}

// ---- For the client (scripts/build-fangame.js).

/** An official move whose animation each has. */
const LIKE = {
	aquaticterrain: 'raindance', fieryterrain: 'sunnyday', roughterrain: 'sandstorm', rockyterrain: 'sandstorm', zephyrstrike: 'bravebird', necroticgrasp: 'shadowclaw', aquabarrage: 'waterpulse',
	astralnexus: 'psystrike', aurorablast: 'aurorabeam', quakeslam: 'headlongrush', rootbind: 'gigadrain', sandstep: 'sandstorm', spacialcataclysm: 'spacialrend', temporalannihilation: 'roaroftime',
	venomrush: 'poisonjab', invertedforce: 'zenheadbutt', voltfang: 'thunderfang', zekromkick: 'highjumpkick', corrosiveburst: 'sludgebomb', corruptionwave: 'sludgewave', enchantedembrace: 'playrough',
	etherealobliteration: 'shadowforce', harmonybeam: 'swift', ironblade: 'smartstrike', masteredclosecombat: 'closecombat', masteredcrosspoison: 'crosspoison', masteredeggbomb: 'eggbomb',
	masteredicehammer: 'icehammer', masteredoctazooka: 'octazooka', masteredpoisonjab: 'poisonjab', masteredtriplekick: 'triplekick', masteredtwineedle: 'twineedle', masteredwaterpulse: 'waterpulse',
	masteredzapcannon: 'zapcannon', gearforce: 'geargrind', forcefulhurricane: 'hurricane',
};
/** How a terrain looks, as those of the other games: an official one's picture, its colour and that of its name. */
const FIELDS = {
	aquaticterrain: ['weather-mistyterrain.png', '#5AA8E0', '#0B3A5E'],
	fieryterrain: ['weather-mistyterrain.png', '#E8743A', '#5A1A08'],
	roughterrain: ['weather-grassyterrain.png', '#C9A25A', '#4A3208'],
	rockyterrain: ['weather-grassyterrain.png', '#A8987A', '#3A2E1A'],
};
const TEXT = {
	aquaticterrain: { start: '  Water covered the battlefield!', end: '  The water drained from the battlefield.' },
	fieryterrain: { start: '  Flames spread over the battlefield!', end: '  The flames on the battlefield went out.' },
	roughterrain: { start: '  The battlefield got rough!', end: '  The battlefield is even again.' },
	rockyterrain: { start: '  Rocks covered the battlefield!', end: '  The rocks disappeared from the battlefield.' },
	reflectivebody: { activate: '  {POKEMON} reflected the attack!' },
	dracorevive: { activate: '  {POKEMON} came back to life!' },
};

module.exports = { ABILITIES, MOVES, ITEMS, UNKNOWN, LIKE, FIELDS, TEXT, patch };
