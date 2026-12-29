'use strict';
/**
 * Partner: what the Pokemon of Pokémon Blazing Emerald use that Showdown does not have (partner.js lays it into
 * the section's dex): 54 of them, most of them its Hoennian forms, and the weather Eclipse. ???, the type of
 * Shimmer Shot and Vitellion, is Infinity's Neutral.
 *
 * Credit: Pokémon Blazing Emerald by Struedelmuffin; stats, learnsets and sprites from what the Dawn / Chromatic
 * server has public, with its owner's OK, and the sprites it lacks from tpp-progress
 * (github.com/thatswhatyouget/tpp-progress, MIT). The code is ours.
 *
 * Dawn's numbers hold. Where it has no text for an effect, the game's own does (its changelog and move lists,
 * and nuzlocke.app's data):
 *   Eclipse         +30 to the chance of a Dark, Ghost or Psychic move's added effect; a sleeping Pokemon of none
 *                   of these types loses 1/4 of its HP each turn, one that is of them loses none to Curse;
 *                   Weather Ball is Dark, Moonlight and Synthesis fail, Wicked Lash needs no turn to charge.
 *                   Five turns, and nothing lengthens them.
 *   Geosplinter     Protect, and Power Trick on top.
 *   Knucklefins     the target is tormented.
 *   Kindleseed      Leech Seed on what it hits, but for a Grass type.
 *   Bramblebash     Rage, until the user's next move.
 *   Abyssal Lure    Special Attack by two stages for a knockout.
 *   Toxifume        Special Attack by one stage as it charges.
 *   Knight's Vow    the user's own status goes too.
 *   Vol             any move at all: its flags are Metronome's.
 *   Swindle         money, so nothing here.
 *   Fruitrition     a quarter more of what a move heals its own user, not of the user's HP.
 *   Cheap Shot and Frostbite have no entry there: the game's numbers. (Frostbite-BE, the way Dawn names
 *                   Thunderclap-BE: Vega and others have a Frostbite of their own.)
 *   Fang Barrage    refused by the OHKO Clause, as any one-hit KO; Showdown gives them all 30%, not its 40%.
 */

const NIGHT = ['Dark', 'Ghost', 'Psychic'];
const ofNight = pokemon => pokemon.hasType(NIGHT);

const ABILITIES = {
	ambush: {
		num: -1503,
		name: 'Ambush',
		rating: 3,
		flags: {},
		desc: "If the weather is Eclipse, the accuracy of this Pokemon's moves is multiplied by 1.5.",
		shortDesc: "During an Eclipse, this Pokemon's moves have 1.5x accuracy.",
		onSourceModifyAccuracyPriority: 9,
		onSourceModifyAccuracy(accuracy) {
			if (typeof accuracy === 'number' && this.field.isWeather('eclipse')) return this.chainModify(1.5);
		},
	},
	amalgam: {
		num: -1504,
		name: 'Amalgam',
		rating: 4,
		flags: {},
		desc: "This Pokemon's type changes to match the type of the move it is about to use. This effect comes after all effects that change a move's type. This effect can only happen once per switch-in, and only if this Pokemon is not Terastallized.",
		shortDesc: "This Pokemon's type changes to the type of the move it is using. Once per switch-in.",
		onPrepareHit(source, target, move) {
			if (this.effectState.changed || move.hasBounced || move.flags['futuremove'] || move.sourceEffect === 'snatch' || move.callsMove) return;
			const { type } = move;
			if (!type || type === '???' || source.getTypes().join() === type || !source.setType(type)) return;
			this.effectState.changed = true;
			this.add('-start', source, 'typechange', type, '[from] ability: Amalgam');
		},
	},
	barbednest: {
		num: -1505,
		name: 'Barbed Nest',
		rating: 3.5,
		flags: { breakable: 1 },
		desc: 'This Pokemon receives 1/2 damage from contact moves, but double damage from Fire moves. Pokemon making contact with this Pokemon lose 1/8 of their maximum HP, rounded down.',
		shortDesc: 'Contact: half damage, attacker loses 1/8 max HP. Takes 2x damage from Fire.',
		onSourceModifyDamage(damage, source, target, move) {
			return this.chainModify((move.type === 'Fire' ? 2 : 1) * (move.flags['contact'] ? 0.5 : 1));
		},
		onDamagingHitOrder: 1,
		onDamagingHit(damage, target, source, move) {
			if (this.checkMoveMakesContact(move, source, target, true)) this.damage(source.baseMaxhp / 8, source, target);
		},
	},
	crystalcase: {
		num: -1506,
		name: 'Crystal Case',
		rating: 3,
		flags: { breakable: 1 },
		desc: 'This Pokemon is immune to Water-type moves. The power of Fire-type moves is multiplied by 1.5 when used on this Pokemon, and its Special Attack is raised by 2 stages after it is damaged by one.',
		shortDesc: 'Immune to Water. Fire moves have 1.5x power on it, and give it +2 Sp. Atk.',
		onTryHit(target, source, move) {
			if (target !== source && move.type === 'Water') {
				this.add('-immune', target, '[from] ability: Crystal Case');
				return null;
			}
		},
		onSourceBasePowerPriority: 17,
		onSourceBasePower(basePower, attacker, defender, move) {
			if (move.type === 'Fire') return this.chainModify(1.5);
		},
		onDamagingHit(damage, target, source, move) {
			if (move.type === 'Fire') this.boost({ spa: 2 }, target);
		},
	},
	elusive: {
		num: -1507,
		name: 'Elusive',
		rating: 2,
		flags: { breakable: 1 },
		desc: 'All non-damaging moves that check accuracy have their accuracy changed to 50% when used on this Pokemon. This change is done before any other accuracy modifying effects.',
		shortDesc: 'Status moves with accuracy checks are 50% accurate when used on this Pokemon.',
		onModifyAccuracyPriority: 10,
		onModifyAccuracy(accuracy, target, source, move) {
			if (move.category === 'Status' && typeof accuracy === 'number') return 50;
		},
	},
	empathy: {
		num: -1508,
		name: 'Empathy',
		rating: 2,
		flags: {},
		desc: 'Pokemon making contact with this Pokemon have their Attack and Special Attack lowered by 1 stage.',
		shortDesc: 'Pokemon making contact with this Pokemon have their Attack and Sp. Atk lowered by 1.',
		onDamagingHit(damage, target, source, move) {
			if (!this.checkMoveMakesContact(move, source, target, true)) return;
			this.add('-ability', target, 'Empathy');
			this.boost({ atk: -1, spa: -1 }, source, target, null, true);
		},
	},
	fruitrition: {
		num: -1509,
		name: 'Fruitrition',
		rating: 2,
		flags: {},
		desc: 'Moves with which this Pokemon heals itself restore 1.25 times as much HP. Does not affect draining moves or Wish.',
		shortDesc: 'Self recovery moves heal an extra 25%.',
		onTryHeal(damage, target, source, effect) {
			if (effect && effect.effectType === 'Move' && effect.category === 'Status' && target === source) return this.chainModify(1.25);
		},
	},
	levinskin: {
		num: -1510,
		name: 'Levin Skin',
		rating: 2,
		flags: {},
		desc: "This Pokemon's Attack is raised by 2 stages after it is damaged by an Electric-type move.",
		shortDesc: "This Pokemon's Attack is raised by 2 after it is damaged by an Electric-type move.",
		onDamagingHit(damage, target, source, move) {
			if (move.type === 'Electric') this.boost({ atk: 2 }, target);
		},
	},
	resolute: {
		num: -1511,
		name: 'Resolute',
		rating: 3,
		flags: { breakable: 1 },
		desc: 'If this Pokemon is at full HP, it survives one hit with at least 1 HP. OHKO moves fail when used against this Pokemon.',
		shortDesc: 'If this Pokemon is at full HP, it survives one hit with at least 1 HP. Immune to OHKO.',
		onTryHit(pokemon, target, move) {
			if (move.ohko) {
				this.add('-immune', pokemon, '[from] ability: Resolute');
				return null;
			}
		},
		onDamagePriority: -30,
		onDamage(damage, target, source, effect) {
			if (target.hp === target.maxhp && damage >= target.hp && effect && effect.effectType === 'Move') {
				this.add('-ability', target, 'Resolute');
				return target.hp - 1;
			}
		},
	},
	siegedrive: {
		num: -1512,
		name: 'Siege Drive',
		rating: 3,
		flags: {},
		desc: "This Pokemon's bullet, bomb and other ballistic moves have their power multiplied by 1.5.",
		shortDesc: "This Pokemon's ballistic attacks have 1.5x power.",
		onBasePowerPriority: 23,
		onBasePower(basePower, attacker, defender, move) {
			if (move.flags['bullet']) return this.chainModify(1.5);
		},
	},
	skyscourge: {
		num: -1513,
		name: 'Sky Scourge',
		rating: 4,
		flags: {},
		desc: 'On switch-in, this Pokemon summons Eclipse for 5 turns.',
		shortDesc: 'On switch-in, this Pokemon summons Eclipse.',
		onStart() {
			this.field.setWeather('eclipse');
		},
	},
	tactician: {
		num: -1514,
		name: 'Tactician',
		rating: 4,
		flags: {},
		desc: "This Pokemon's attacks that are not very effective on a target deal double damage.",
		shortDesc: "This Pokemon's attacks that are not very effective on a target deal double damage.",
		onModifyDamage(damage, source, target, move) {
			if (target.getMoveHitData(move).typeMod < 0) return this.chainModify(2);
		},
	},
};

/** A move that spends a turn charging, unless `ready` says it need not. `start` is what the first turn does. */
const charged = ({ start = () => {}, ready = () => false }) => function (attacker, defender, move) {
	if (attacker.removeVolatile(move.id)) return;
	this.add('-prepare', attacker, move.name);
	start.call(this, attacker, move);
	if (ready(attacker)) {
		this.attrLastMove('[still]');
		this.addMove('-anim', attacker, move.name, defender);
		return;
	}
	if (!this.runEvent('ChargeMove', attacker, defender, move)) return;
	attacker.addVolatile('twoturnmove', defender);
	return null;
};
const lowers = (chance, stat, name, by = 1) => ({
	secondary: { chance, boosts: { [stat]: -by } },
	desc: `Has a ${chance}% chance to lower the target's ${name} by ${by} stage${by > 1 ? 's' : ''}.`,
	shortDesc: `${chance}% chance to lower the target's ${name.replace('Special Attack', 'Sp. Atk')} by ${by}.`,
});
const none = { desc: 'No additional effect.', shortDesc: 'No additional effect.' };

const MOVES = {
	abyssallure: {
		num: -1502, name: 'Abyssal Lure', type: 'Ghost', category: 'Special', basePower: 70, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		desc: "Raises the user's Special Attack by 2 stages if this move knocks out the target.",
		shortDesc: "Raises user's Sp. Atk by 2 if this KOes the target.",
		onAfterMoveSecondarySelf(pokemon, target, move) {
			if (!target || target.fainted || target.hp <= 0) this.boost({ spa: 2 }, pokemon, pokemon, move);
		},
	},
	blackout: {
		num: -1503, name: 'Blackout', type: 'Ghost', category: 'Physical', basePower: 70, accuracy: 90, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'slp' },
		desc: 'Has a 30% chance to cause the target to fall asleep.',
		shortDesc: '30% chance to put the target to sleep.',
	},
	boltblitz: {
		num: -1504, name: 'Bolt Blitz', type: 'Electric', category: 'Physical', basePower: 120, accuracy: 100, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1 },
		recoil: [1, 4],
		desc: 'If the target lost HP, the user takes recoil damage equal to 1/4 the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 1/4 recoil.',
	},
	bramblebash: {
		num: -1505, name: 'Bramblebash', type: 'Fighting', category: 'Physical', basePower: 65, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		self: { volatileStatus: 'rage' },
		desc: "Once this move is successfully used, the user's Attack is raised by 1 stage every time it is hit by another Pokemon's attack until it next uses a move.",
		shortDesc: "Raises the user's Attack by 1 if hit before its next move.",
	},
	carbonize: {
		num: -1506, name: 'Carbonize', type: 'Steel', category: 'Special', basePower: 90, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		critRatio: 2,
		secondary: { chance: 10, status: 'brn' },
		desc: 'Has a 10% chance to burn the target and a higher chance for a critical hit.',
		shortDesc: 'High critical hit ratio. 10% chance to burn.',
	},
	cataclysm: {
		num: -1507, name: 'Cataclysm', type: 'Dark', category: 'Special', basePower: 200, accuracy: 100, pp: 1, noPPBoosts: true,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, status: 'brn' },
		desc: 'Has a 10% chance to burn the target.',
		shortDesc: '10% chance to burn the target. 1 PP.',
	},
	cheapshot: {
		num: -1508, name: 'Cheap Shot', type: 'Dark', category: 'Physical', basePower: 95, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, volatileStatus: 'flinch' },
		desc: 'Has a 30% chance to make the target flinch.',
		shortDesc: '30% chance to make the target flinch.',
	},
	cloudburst: {
		num: -1509, name: 'Cloudburst', type: 'Flying', category: 'Special', basePower: 140, accuracy: 90, pp: 5,
		flags: { protect: 1, mirror: 1 },
		self: { boosts: { spa: -2 } },
		desc: "Lowers the user's Special Attack by 2 stages.",
		shortDesc: "Lowers the user's Sp. Atk by 2.",
	},
	cookiecut: {
		num: -1510, name: 'Cookie Cut', type: 'Fairy', category: 'Physical', basePower: 10, accuracy: 100, pp: 5, priority: 1,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 100, self: { boosts: { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 } } },
		desc: "Has a 100% chance to raise the user's Attack, Defense, Special Attack, Special Defense, and Speed by 1 stage.",
		shortDesc: '100% chance to raise all stats by 1 (not acc/eva).',
	},
	crystalize: {
		num: -1511, name: 'Crystalize', type: 'Ice', category: 'Special', basePower: 110, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 20, status: 'frz' },
		desc: 'Has a 20% chance to freeze the target.',
		shortDesc: '20% chance to freeze foe(s).',
	},
	darkbargain: {
		num: -1512, name: 'Dark Bargain', type: 'Dark', category: 'Status', basePower: 0, accuracy: true, pp: 5,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { spa: 2, spe: 2, accuracy: 2 },
		zMove: { effect: 'clearnegativeboost' },
		desc: "Raises the user's Special Attack, Speed and accuracy by 2 stages, and the user is cursed: it loses 1/4 of its maximum HP, rounded down, at the end of each turn while it is active.",
		shortDesc: "Boosts user's SpAtk, Speed, and Accuracy by 2; Curses self.",
		onHit(pokemon) {
			pokemon.addVolatile('curse', pokemon);
		},
	},
	dazzledust: {
		num: -1513, name: 'Dazzle Dust', type: 'Fairy', category: 'Special', basePower: 0, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: "Deals damage to the target equal to half of its current HP, rounded down, but not less than 1 HP.",
		shortDesc: "Does damage equal to 1/2 target's current HP.",
		damageCallback(pokemon, target) {
			return this.clampIntRange(Math.floor(target.getUndynamaxedHP() / 2), 1);
		},
	},
	devildarts: {
		num: -1514, name: 'Devil Darts', type: 'Fire', category: 'Physical', basePower: 45, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		multihit: 2,
		smartTarget: true,
		maxMove: { basePower: 130 },
		desc: "Hits twice. In Doubles, this move attempts to hit the target's ally once before hitting the target once, and hits the target twice if that is prevented.",
		shortDesc: 'Hits twice. Doubles: Tries to hit each foe once.',
	},
	electroburst: {
		num: -1515, name: 'Electroburst', type: 'Electric', category: 'Special', basePower: 90, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		...lowers(40, 'accuracy', 'accuracy'),
	},
	fangbarrage: {
		num: -1516, name: 'Fang Barrage', type: 'Poison', category: 'Physical', basePower: 0, accuracy: 40, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1 },
		ohko: true,
		zMove: { basePower: 180 },
		maxMove: { basePower: 130 },
		desc: "Deals damage to the target equal to the target's maximum HP. Ignores accuracy and evasiveness modifiers. This attack's accuracy is equal to (user's level - target's level + 30)%, and fails if the target is at a higher level. Pokemon with Sturdy or Resolute are immune.",
		shortDesc: 'OHKOs the target. Fails if user is a lower level.',
	},
	frostbitebe: {
		num: -1517, name: 'Frostbite-BE', type: 'Ice', category: 'Physical', basePower: 80, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, bite: 1 },
		secondary: { chance: 10, status: 'frz' },
		desc: 'Has a 10% chance to freeze the target.',
		shortDesc: '10% chance to freeze the target.',
	},
	geosplinter: {
		num: -1518, name: 'Geosplinter', type: 'Rock', category: 'Status', basePower: 0, accuracy: true, pp: 5, priority: 3,
		flags: { snatch: 1 },
		target: 'self',
		stallingMove: true,
		volatileStatus: 'geosplinter',
		zMove: { boost: { atk: 1 } },
		desc: "The user is protected from most attacks made by other Pokemon during this turn, and its Attack and Defense stats are swapped, or swapped back. Stat stage changes stay where they are. This move has a 1/X chance of being successful, where X starts at 1 and triples each time this move is successfully used. X resets to 1 if this move fails, if the user's last move used is not one like it, or if it was one of those moves and the user's protection was broken. Fails if the user moves last this turn.",
		shortDesc: "Protects the user; swaps its Attack and Defense.",
		onPrepareHit(pokemon) {
			return !!this.queue.willAct() && this.runEvent('StallMove', pokemon);
		},
		onHit(pokemon) {
			pokemon.addVolatile('stall');
			pokemon.addVolatile('powertrick');
		},
		condition: {
			duration: 1,
			onStart(target) {
				this.add('-singleturn', target, 'move: Protect');
			},
			onTryHitPriority: 3,
			onTryHit(...args) {
				return this.dex.data.Moves.protect.condition.onTryHit.apply(this, args);
			},
		},
	},
	grimstinger: {
		num: -1519, name: 'Grim Stinger', type: 'Dark', category: 'Physical', basePower: 70, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, contact: 1 },
		desc: 'Power triples if the target is asleep.',
		shortDesc: 'Power triples if the target is asleep.',
		basePowerCallback(pokemon, target, move) {
			return move.basePower * (target.status === 'slp' || target.hasAbility('comatose') ? 3 : 1);
		},
	},
	heavypunch: {
		num: -1520, name: 'Heavy Punch', type: 'Normal', category: 'Physical', basePower: 50, accuracy: 100, pp: 35,
		flags: { contact: 1, protect: 1, mirror: 1, punch: 1 },
		secondary: { chance: 30, volatileStatus: 'flinch' },
		desc: 'Has a 30% chance to make the target flinch.',
		shortDesc: '30% chance to make the target flinch.',
	},
	hivemind: {
		num: -1521, name: 'Hivemind', type: 'Bug', category: 'Special', basePower: 90, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		overrideDefensiveStat: 'def',
		desc: 'Deals damage to the target based on its Defense instead of Special Defense.',
		shortDesc: 'Damages target based on Defense, not Sp. Def.',
	},
	kindleseed: {
		num: -1522, name: 'Kindleseed', type: 'Fire', category: 'Special', basePower: 60, accuracy: 90, pp: 10,
		flags: { protect: 1, reflectable: 1 },
		desc: "This move summons Leech Seed on the target, unless it is a Grass type.",
		shortDesc: 'Summons Leech Seed.',
		onHit(target, source) {
			if (target.hasType('Grass')) return null;
			target.addVolatile('leechseed', source);
		},
	},
	knightsvow: {
		num: -1523, name: "Knight's Vow", type: 'Fairy', category: 'Status', basePower: 0, accuracy: true, pp: 15,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { def: 1, spd: 1 },
		zMove: { boost: { spd: 1 } },
		desc: "Raises the user's Defense and Special Defense by 1 stage and cures its non-volatile status condition.",
		shortDesc: "Raises the user's Def and Sp. Def by 1. Cures its status.",
		onHit(pokemon) {
			pokemon.cureStatus();
		},
	},
	knucklefins: {
		num: -1524, name: 'Knucklefins', type: 'Water', category: 'Physical', basePower: 90, accuracy: 90, pp: 15,
		flags: { protect: 1, contact: 1, mirror: 1, punch: 1 },
		volatileStatus: 'torment',
		desc: 'Prevents the target from selecting the same move for use two turns in a row. This effect ends when the target is no longer active.',
		shortDesc: "Target can't select the same move twice in a row.",
	},
	miresurge: {
		num: -1525, name: 'Miresurge', type: 'Normal', category: 'Special', basePower: 100, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		...lowers(50, 'spe', 'Speed'),
	},
	moonrazer: {
		num: -1526, name: 'Moonrazer', type: 'Fairy', category: 'Special', basePower: 85, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, status: 'slp' },
		desc: 'Has a 10% chance to cause the target to fall asleep.',
		shortDesc: '10% chance to put the target to sleep.',
	},
	overcharge: {
		num: -1527, name: 'Overcharge', type: 'Electric', category: 'Physical', basePower: 160, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 100, self: { status: 'par' } },
		desc: 'Has a 100% chance to paralyze the user.',
		shortDesc: '100% chance to paralyze the user.',
	},
	psylight: {
		num: -1528, name: 'Psylight', type: 'Psychic', category: 'Special', basePower: 95, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 10, volatileStatus: 'confusion' },
		desc: 'Has a 10% chance to confuse the target.',
		shortDesc: '10% chance to confuse the foe(s).',
	},
	ragingwaves: {
		num: -1529, name: 'Raging Waves', type: 'Water', category: 'Physical', basePower: 120, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1 },
		target: 'randomNormal',
		self: { volatileStatus: 'lockedmove' },
		desc: 'The user spends two or three turns locked into this move and becomes confused immediately after its move on the last turn of the effect if it is not already. This move targets an opposing Pokemon at random on each turn.',
		shortDesc: 'Lasts 2-3 turns. Confuses the user afterwards.',
	},
	ripen: {
		num: -1530, name: 'Ripen', type: 'Grass', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { spa: 2, def: 1 },
		zMove: { effect: 'clearnegativeboost' },
		desc: "Raises the user's Special Attack by 2 stages and its Defense by 1 stage.",
		shortDesc: "Raises the user's Sp. Atk by 2 and Defense by 1.",
	},
	rubblerush: {
		num: -1531, name: 'Rubble Rush', type: 'Rock', category: 'Physical', basePower: 140, accuracy: 80, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		recoil: [1, 3],
		desc: 'If the target lost HP, the user takes recoil damage equal to 1/3 the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 1/3 recoil.',
	},
	shadetrance: {
		num: -1532, name: 'Shade Trance', type: 'Dark', category: 'Status', basePower: 0, accuracy: 100, pp: 15,
		flags: { protect: 1, reflectable: 1, mirror: 1 },
		status: 'slp',
		zMove: { effect: 'clearnegativeboost' },
		desc: 'Causes the target to fall asleep.',
		shortDesc: 'Puts the target to sleep.',
	},
	shimmershot: {
		num: -1533, name: 'Shimmer Shot', type: 'Neutral', category: 'Special', basePower: 65, accuracy: 100, pp: 20,
		flags: { protect: 1, mirror: 1, bullet: 1 },
		secondary: { chance: 30, volatileStatus: 'confusion' },
		desc: 'Has a 30% chance to confuse the target.',
		shortDesc: '30% chance to confuse the target.',
	},
	siphon: {
		num: -1534, name: 'Siphon', type: 'Ghost', category: 'Special', basePower: 100, accuracy: 75, pp: 10,
		flags: { protect: 1, mirror: 1, heal: 1 },
		drain: [1, 2],
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up.',
		shortDesc: 'User recovers 50% of the damage dealt.',
	},
	sizzlebeak: {
		num: -1535, name: 'Sizzle Beak', type: 'Fire', category: 'Physical', basePower: 40, accuracy: 95, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 100, status: 'brn' },
		desc: 'Has a 100% chance to burn the target.',
		shortDesc: '100% chance to burn the target.',
	},
	snapguard: {
		num: -1536, name: 'Snap Guard', type: 'Normal', category: 'Status', basePower: 0, accuracy: true, pp: 20, priority: 1,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { def: 1, spd: 1 },
		zMove: { boost: { spd: 1 } },
		desc: "Raises the user's Defense and Special Defense by 1 stage.",
		shortDesc: "Usually goes first. Raises the user's Def and Sp. Def by 1.",
	},
	spectralsap: {
		num: -1537, name: 'Spectral Sap', type: 'Ghost', category: 'Physical', basePower: 65, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, bypasssub: 1 },
		stealsBoosts: true,
		desc: "The target's stat stages greater than 0 are stolen from it and applied to the user before dealing damage. Hits through a substitute.",
		shortDesc: "Steals target's boosts before dealing damage.",
	},
	stonesurge: {
		num: -1538, name: 'Stone Surge', type: 'Rock', category: 'Physical', basePower: 90, accuracy: 95, pp: 5,
		flags: { protect: 1, mirror: 1 },
		critRatio: 2,
		desc: 'Has a higher chance for a critical hit.',
		shortDesc: 'High critical hit ratio.',
	},
	swindle: {
		num: -1539, name: 'Swindle', type: 'Dark', category: 'Physical', basePower: 40, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1 },
		...none,
	},
	thunderclapbe: {
		num: -1540, name: 'Thunderclap-BE', type: 'Electric', category: 'Physical', basePower: 80, accuracy: 100, pp: 5, priority: 1,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	toxifume: {
		num: -1541, name: 'Toxifume', type: 'Poison', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { contact: 1, charge: 1, protect: 1, mirror: 1 },
		secondary: { chance: 100, status: 'tox' },
		desc: "This attack charges on the first turn and executes on the second. Raises the user's Special Attack by 1 stage on the first turn. If the user is holding a Power Herb, the move completes in one turn. Has a 100% chance to badly poison the target.",
		shortDesc: 'Raises Sp. Atk by 1 turn 1. Hits, badly poisons turn 2.',
		onTryMove: charged({ start(pokemon, move) { this.boost({ spa: 1 }, pokemon, pokemon, move); } }),
	},
	veiledsky: {
		num: -1542, name: 'Veiled Sky', type: 'Dark', category: 'Status', basePower: 0, accuracy: true, pp: 5,
		flags: {},
		weather: 'Eclipse',
		target: 'all',
		zMove: { boost: { spe: 1 } },
		desc: 'For 5 turns, the weather becomes Eclipse. During the effect, the added effects of Dark-, Ghost- and Psychic-type attacks are 30% likelier (10% becomes 40%). At the end of each turn, sleeping Pokemon lose 1/4 of their maximum HP, rounded down, unless they are a Dark, Ghost or Psychic type; those types take no damage from Curse. Weather Ball is Dark, Moonlight and Synthesis fail, and Wicked Lash does not need to charge. Fails if the current weather is Eclipse.',
		shortDesc: '5 turns. Dark, Ghost, Psychic: +30% effect chance.',
	},
	virugait: {
		num: -1543, name: 'Virugait', type: 'Poison', category: 'Physical', basePower: 75, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 100, self: { boosts: { spe: 1 } } },
		desc: "Has a 100% chance to raise the user's Speed by 1 stage.",
		shortDesc: "100% chance to raise the user's Speed by 1.",
	},
	vol: {
		num: -1544, name: 'Vol', type: 'Psychic', category: 'Status', basePower: 0, accuracy: true, pp: 50,
		flags: { failencore: 1, nosleeptalk: 1, noassist: 1, failcopycat: 1, failmimic: 1, failinstruct: 1 },
		target: 'self',
		callsMove: true,
		desc: 'A random move is selected for use, the way Metronome does it.',
		shortDesc: 'Picks a random move.',
		onHit(...args) {
			return this.dex.data.Moves.metronome.onHit.apply(this, args);
		},
	},
	weepywail: {
		num: -1545, name: 'Weepy Wail', type: 'Water', category: 'Special', basePower: 80, accuracy: 100, pp: 15,
		flags: { sound: 1, protect: 1, mirror: 1 },
		...lowers(100, 'spa', 'Special Attack'),
	},
	wickedlash: {
		num: -1546, name: 'Wicked Lash', type: 'Dark', category: 'Physical', basePower: 100, accuracy: 100, pp: 10,
		flags: { contact: 1, charge: 1, protect: 1, mirror: 1 },
		critRatio: 2,
		secondary: { chance: 30, volatileStatus: 'flinch' },
		desc: 'Has a 30% chance to make the target flinch and a higher chance for a critical hit. This attack charges on the first turn and executes on the second. If the user is holding a Power Herb or the weather is Eclipse, the move completes in one turn.',
		shortDesc: 'Charges turn 1. Hits turn 2. 30% flinch. High crit.',
		onTryMove: charged({ ready: pokemon => pokemon.effectiveWeather() === 'eclipse' }),
	},
	wildroar: {
		num: -1547, name: 'Wild Roar', type: 'Normal', category: 'Special', basePower: 100, accuracy: 90, pp: 15,
		flags: { sound: 1, protect: 1, mirror: 1, bypasssub: 1 },
		...lowers(100, 'atk', 'Attack'),
	},
};

/** What is not as Dawn's data has it: these keys of a move, or all of it where there is no entry. */
const DIFFERS = { cheapshot: true, frostbitebe: true, darkbargain: ['secondary'] };

const ECLIPSE = {
	name: 'Eclipse',
	effectType: 'Weather',
	duration: 5,
	onModifySecondaries(secondaries, target, source, move) {
		if (NIGHT.includes(move.type)) return secondaries.map(effect => (effect.chance ? { ...effect, chance: Math.min(effect.chance + 30, 100) } : effect));
	},
	onDamage(damage, target, source, effect) {
		if (effect && effect.id === 'curse' && ofNight(target)) return false;
	},
	onFieldStart(field, source, effect) {
		if (effect && effect.effectType === 'Ability') this.add('-weather', 'Eclipse', `[from] ability: ${effect.name}`, `[of] ${source}`);
		else this.add('-weather', 'Eclipse');
	},
	onFieldResidualOrder: 1,
	onFieldResidual() {
		this.add('-weather', 'Eclipse', '[upkeep]');
		if (this.field.isWeather('eclipse')) this.eachEvent('Weather');
	},
	onWeather(target) {
		if ((target.status === 'slp' || target.hasAbility('comatose')) && !ofNight(target)) this.damage(target.baseMaxhp / 4);
	},
	onFieldEnd() {
		this.add('-weather', 'none');
	},
};

/** The weather, and the official moves that know of it. */
function patch({ Conditions, Moves }, change) {
	Conditions.eclipse = ECLIPSE;
	change(Moves, 'weatherball', 'onModifyType', own => function (move, pokemon, target) {
		if (pokemon.effectiveWeather() === 'eclipse') move.type = 'Dark';
		else own.call(this, move, pokemon, target);
	});
	change(Moves, 'weatherball', 'onModifyMove', own => function (move, pokemon, target) {
		if (pokemon.effectiveWeather() === 'eclipse') move.basePower *= 2;
		else own.call(this, move, pokemon, target);
	});
	for (const id of ['moonlight', 'synthesis']) {
		change(Moves, id, 'onHit', own => function (pokemon, ...rest) {
			if (pokemon.effectiveWeather() !== 'eclipse') return own.call(this, pokemon, ...rest);
			this.add('-fail', pokemon, 'heal');
			return this.NOT_FAIL;
		});
	}
}

module.exports = { ABILITIES, MOVES, DIFFERS, patch };
