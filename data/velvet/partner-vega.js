'use strict';
/**
 * Partner: what the Pokemon of Pokémon Vega use that Showdown does not have (partner.js lays it into the
 * section's dex). It is a FireRed hack: their abilities are official ones, and what is new is its moves.
 * Typhoon is one of them too, but it is Infinity's Typhoon on the partner server, so it is here as well.
 *
 * Credit: Pokémon Altair, Sirius and Vega (the Pokémon Vega Team, anonymous), in English by Dr. Akimbo and
 * the others of the translation; data and sprites from the Dawn / Chromatic server, from what it has
 * public, with its owner's OK. The code is ours.
 *
 * Dawn's numbers and texts stand. What they leave open is as the game has it, by its wiki
 * (pokemon-vega.fandom.com):
 *   No entry there       Angry Swarm, Dizzy Whirl, Icy Kiss, Latent Power, Magnum Punch, Metal Blast,
 *                        Sharpshoot and Smogscreen. The chance of Angry Swarm's effect is in no source:
 *                        30%, as with Smogscreen, the move most like it.
 *   Frostbite-Vega       "Frost Bite" is another move there, one that freezes and nothing else. This is the
 *                        attack Vega has, named the way Dawn names Deluge-Vega.
 *   Glide-Vega, Sand Blast-Vega
 *                        without the "-Vega" there, but "glide" and "sandblast" are short for Grassy Glide
 *                        and G-Max Sandblast everywhere in Showdown.
 *   Sharpshoot           its critical hits do 3x where others did 2x: 2.25x now that they do 1.5x.
 *   Tone-Deaf            has an effect without a word on what: 10% to lower Sp. Def and 10% to confuse, and
 *                        it goes for a foe at random.
 *   Shadow Clamp, Magnet Force, Icy Kiss, Magnum Punch, Smogscreen, Angry Swarm, Icebolt Wave
 *                        "this or that" is one of them at random.
 *   Corner, Magma Ring   the target is free again when the user leaves, as after Thousand Waves.
 *   Gravity Wave         Low Kick's table. Cursed Wrath: Flail's, and it breaks through
 *                        Protect, which it cannot with the protect flag it has there. Vengeance: Revenge.
 *                        Rock Tumble: Rollout, Defense Curl and all.
 *   Forecast             Terubim's, which turns into its three forms as Castform does.
 */

/** A secondary effect that is one of several, at random. */
const either = (chance, ...ways) => ({ chance, onHit(target, source, move) { this.sample(ways).call(this, target, source, move); } });
const inflict = status => function (target, source) { target.trySetStatus(status, source); };
const lower = stat => function (target, source) { this.boost({ [stat]: -1 }, target, source); };
const confuse = function (target, source) { target.addVolatile('confusion', source); };
const flinch = function (target, source) { target.addVolatile('flinch', source); };
/** What a move does to its own user, by chance. (The engine only knows a chance for stat changes.) */
const atOwnRisk = (chance, status) => ({ onHit(source) { if (this.random(100) < chance) source.trySetStatus(status, source); } });
/** No way out for the target while the user is there. */
const trap = function (target, source, move) { if (source.isActive) target.addVolatile('trapped', source, move, 'trapper'); };

const MOVES = {
	angryswarm: {
		num: -1300, name: 'Angry Swarm', type: 'Bug', category: 'Special', basePower: 80, accuracy: 95, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: either(30, confuse, lower('accuracy')),
		desc: "Has a 30% chance to either confuse the target or lower its accuracy by 1 stage.",
		shortDesc: '30% chance to confuse or to lower accuracy by 1.',
	},
	aquabolt: {
		num: -1301, name: 'Aqua Bolt', type: 'Water', category: 'Special', basePower: 70, accuracy: 90, pp: 20,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'par' },
		desc: 'Has a 30% chance to paralyze the target.',
		shortDesc: '30% chance to paralyze the target.',
	},
	bugnoise: {
		num: -1302, name: 'Bug Noise', type: 'Bug', category: 'Special', basePower: 120, accuracy: 90, pp: 10,
		flags: { sound: 1, protect: 1, mirror: 1 },
		self: atOwnRisk(20, 'par'),
		desc: 'Has a 20% chance to paralyze the user.',
		shortDesc: '20% chance to paralyze the user.',
	},
	burrow: {
		num: -1303, name: 'Burrow', type: 'Ground', category: 'Physical', basePower: 75, accuracy: 90, pp: 20,
		flags: { protect: 1, mirror: 1, nonsky: 1 },
		secondary: { chance: 30, boosts: { spe: -2 } },
		desc: "Has a 30% chance to lower the target's Speed by 2 stages.",
		shortDesc: "30% chance to lower the target's Speed by 2.",
	},
	corner: {
		num: -1304, name: 'Corner', type: 'Dark', category: 'Physical', basePower: 55, accuracy: true, pp: 15,
		flags: { protect: 1, mirror: 1 },
		onHit: trap,
		desc: 'Prevents the target from switching out while the user is active. This move does not check accuracy.',
		shortDesc: 'Does not check accuracy. Target cannot switch out.',
	},
	crashimpact: {
		num: -1305, name: 'Crash Impact', type: 'Normal', category: 'Physical', basePower: 140, accuracy: 80, pp: 5,
		flags: { protect: 1, mirror: 1, contact: 1 },
		secondary: { self: { volatileStatus: 'confusion' } },
		desc: 'If this move is successful, the user becomes confused.',
		shortDesc: 'Confuses the user.',
	},
	cursedwrath: {
		num: -1306, name: 'Cursed Wrath', type: 'Ghost', category: 'Special', basePower: 0, accuracy: 100, pp: 15,
		flags: { mirror: 1 },
		breaksProtect: true,
		basePowerCallback(pokemon) {
			const ratio = Math.max(Math.floor(pokemon.hp * 48 / pokemon.maxhp), 1);
			const [, power] = [[2, 200], [5, 150], [10, 100], [17, 80], [33, 40], [Infinity, 20]].find(([below]) => ratio < below);
			this.debug(`BP: ${power}`);
			return power;
		},
		zMove: { basePower: 160 },
		maxMove: { basePower: 130 },
		desc: "The power of this move is 20 if the user has 70 to 100% of its maximum HP left, 40 if 35 to 69%, 80 if 20 to 34%, 100 if 10 to 19%, 150 if 5 to 9%, and 200 if less than that. If this move is successful, it breaks through the target's Baneful Bunker, Detect, King's Shield, Protect, or Spiky Shield for this turn, allowing other Pokemon to attack the target normally.",
		shortDesc: 'More power the less HP the user has left. Breaks protection.',
	},
	darkcutter: {
		num: -1307, name: 'Dark Cutter', type: 'Dark', category: 'Special', basePower: 55, accuracy: 95, pp: 25,
		flags: { wind: 1, protect: 1, mirror: 1 },
		critRatio: 2,
		desc: 'Has a higher chance for a critical hit.',
		shortDesc: 'High critical hit ratio.',
	},
	darkhand: {
		num: -1308, name: 'Dark Hand', type: 'Dark', category: 'Status', basePower: 0, accuracy: true, pp: 30,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { accuracy: 2 },
		zMove: { boost: { atk: 1 } },
		desc: "Raises the user's accuracy by 2 stages.",
		shortDesc: "Raises the user's accuracy by 2.",
	},
	darkresolve: {
		num: -1309, name: 'Dark Resolve', type: 'Dark', category: 'Special', basePower: 120, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		self: { status: 'psn' },
		desc: 'If this move is successful, the user is poisoned.',
		shortDesc: 'Poisons the user.',
	},
	darkroar: {
		num: -1310, name: 'Dark Roar', type: 'Dark', category: 'Special', basePower: 40, accuracy: 100, pp: 30, priority: 1,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	dazzlepowder: {
		num: -1311, name: 'Dazzle Powder', type: 'Grass', category: 'Status', basePower: 0, accuracy: 75, pp: 10,
		flags: { powder: 1, protect: 1, reflectable: 1, mirror: 1 },
		volatileStatus: 'confusion',
		zMove: { boost: { spa: 1 } },
		desc: 'Causes the target to become confused.',
		shortDesc: 'Confuses the target.',
	},
	deepyawn: {
		num: -1312, name: 'Deep Yawn', type: 'Normal', category: 'Status', basePower: 0, accuracy: 100, pp: 15,
		flags: { protect: 1, reflectable: 1, mirror: 1, sound: 1 },
		status: 'slp',
		zMove: { boost: { spe: 1 } },
		desc: 'Causes the target to fall asleep.',
		shortDesc: 'Causes the target to fall asleep.',
	},
	delugevega: {
		num: -1313, name: 'Deluge-Vega', type: 'Water', category: 'Special', basePower: 140, accuracy: 90, pp: 5,
		flags: { protect: 1, mirror: 1 },
		self: { boosts: { spa: -2 } },
		desc: "Lowers the user's Special Attack by 2 stages.",
		shortDesc: "Lowers the user's Sp. Atk by 2.",
	},
	devastate: {
		num: -1314, name: 'Devastate', type: 'Dark', category: 'Physical', basePower: 120, accuracy: 85, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 10, boosts: { def: -1 } },
		desc: "Has a 10% chance to lower the target's Defense by 1 stage.",
		shortDesc: "10% chance to lower the target's Defense by 1.",
	},
	diamondblast: {
		num: -1315, name: 'Diamond Blast', type: 'Rock', category: 'Special', basePower: 100, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, nonsky: 1 },
		secondary: { chance: 20, self: { boosts: { spd: -1 } } },
		desc: "Has a 20% chance to lower the user's Special Defense by 1 stage.",
		shortDesc: "20% chance to lower the user's Sp. Def by 1.",
	},
	dizzywhirl: {
		num: -1316, name: 'Dizzy Whirl', type: 'Normal', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { spe: 1, evasion: 2, accuracy: -1 },
		zMove: { effect: 'clearnegativeboost' },
		desc: "Raises the user's Speed by 1 stage and its evasiveness by 2 stages. Lowers the user's accuracy by 1 stage.",
		shortDesc: "Raises user's Speed by 1, evasion by 2; accuracy -1.",
	},
	doubleshot: {
		num: -1317, name: 'Double Shot', type: 'Fighting', category: 'Physical', basePower: 35, accuracy: 100, pp: 35,
		flags: { contact: 1, protect: 1, mirror: 1 },
		multihit: 2,
		secondary: { chance: 20, self: { boosts: { accuracy: 1 } } },
		desc: "Hits twice. Each hit has a 20% chance to raise the user's accuracy by 1 stage.",
		shortDesc: "Hits 2 times. Each hit: 20% to raise user's accuracy by 1.",
	},
	doublespin: {
		num: -1318, name: 'Double Spin', type: 'Normal', category: 'Physical', basePower: 35, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		multihit: 2,
		secondary: { chance: 10, self: { boosts: { atk: 1 } } },
		maxMove: { basePower: 80 },
		desc: "Hits twice. Each hit has a 10% chance to raise the user's Attack by 1 stage.",
		shortDesc: "Hits 2 times. Each hit: 10% to raise user's Attack by 1.",
	},
	dragonbeat: {
		num: -1319, name: 'Dragon Beat', type: 'Dragon', category: 'Special', basePower: 120, accuracy: 90, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 40, boosts: { atk: 2 } },
		desc: "Has a 40% chance to raise the target's Attack by 2 stages.",
		shortDesc: "40% chance to raise the target's Attack by 2.",
	},
	energize: {
		num: -1320, name: 'Energize', type: 'Electric', category: 'Status', basePower: 0, accuracy: true, pp: 40,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { atk: 1, spa: 1 },
		zMove: { boost: { atk: 1 } },
		desc: "Raises the user's Attack and Special Attack by 1 stage.",
		shortDesc: "Raises the user's Attack and Sp. Atk by 1.",
	},
	frostbitevega: {
		num: -1321, name: 'Frostbite-Vega', type: 'Ice', category: 'Special', basePower: 80, accuracy: 95, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 40, self: { boosts: { spa: 1 } } },
		desc: "Has a 40% chance to raise the user's Special Attack by 1 stage.",
		shortDesc: "40% chance to raise the user's Sp. Atk by 1.",
	},
	geoimpact: {
		num: -1322, name: 'Geo Impact', type: 'Steel', category: 'Special', basePower: 120, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 60, boosts: { spa: 2 } },
		desc: "Has a 60% chance to raise the target's Special Attack by 2 stages.",
		shortDesc: "60% chance to raise the target's Sp. Atk by 2.",
	},
	gigaspark: {
		num: -1323, name: 'Giga Spark', type: 'Electric', category: 'Physical', basePower: 120, accuracy: 85, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1 },
		self: { chance: 20, boosts: { spd: -1 } },
		secondary: { chance: 10, status: 'par' },
		desc: "Has a 10% chance to paralyze the target and a 20% chance to lower the user's Special Defense by 1 stage.",
		shortDesc: '10% chance to paralyze. 20% to lower user Sp. Def by 1.',
	},
	glidevega: {
		num: -1324, name: 'Glide-Vega', type: 'Flying', category: 'Physical', basePower: 50, accuracy: 100, pp: 30,
		flags: { protect: 1, mirror: 1, contact: 1 },
		secondary: { chance: 50, self: { boosts: { accuracy: 1 } } },
		desc: "Has a 50% chance to raise the user's accuracy by 1 stage.",
		shortDesc: "50% chance to raise the user's accuracy by 1.",
	},
	grandboulder: {
		num: -1325, name: 'Grand Boulder', type: 'Rock', category: 'Physical', basePower: 120, accuracy: 75, pp: 5,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 30, volatileStatus: 'flinch' },
		desc: 'Has a 30% chance to make the target flinch.',
		shortDesc: '30% chance to make the foe(s) flinch.',
	},
	gravitywave: {
		num: -1326, name: 'Gravity Wave', type: 'Psychic', category: 'Special', basePower: 0, accuracy: 100, pp: 20,
		flags: { protect: 1, mirror: 1 },
		basePowerCallback(pokemon, target) {
			const weight = target.getWeight(); // in tenths of a kilogram
			const [, power] = [[2000, 120], [1000, 100], [500, 80], [250, 60], [100, 40], [0, 20]].find(([from]) => weight >= from);
			this.debug(`BP: ${power}`);
			return power;
		},
		zMove: { basePower: 160 },
		maxMove: { basePower: 130 },
		desc: "This move's power is 20 if the target weighs less than 10 kg, 40 if less than 25 kg, 60 if less than 50 kg, 80 if less than 100 kg, 100 if less than 200 kg, and 120 if greater than or equal to 200 kg.",
		shortDesc: 'More power the heavier the target.',
	},
	guardianleaf: {
		num: -1327, name: 'Guardian Leaf', type: 'Grass', category: 'Physical', basePower: 75, accuracy: 95, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 20, self: { boosts: { def: 1 } } },
		desc: "Has a 20% chance to raise the user's Defense by 1 stage.",
		shortDesc: "20% chance to raise the user's Defense by 1.",
	},
	hypnopulse: {
		num: -1328, name: 'Hypnopulse', type: 'Psychic', category: 'Special', basePower: 55, accuracy: 90, pp: 25,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, status: 'slp' },
		desc: 'Has a 10% chance to cause the target to fall asleep.',
		shortDesc: '10% chance to put the target to sleep.',
	},
	iceboltwave: {
		num: -1329, name: 'Icebolt Wave', type: 'Dragon', category: 'Special', basePower: 120, accuracy: 80, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: either(10, inflict('brn'), inflict('frz'), inflict('par')),
		desc: 'Has a 10% chance to either burn, freeze, or paralyze the target.',
		shortDesc: '10% chance to paralyze or burn or freeze target.',
	},
	iciclepunch: {
		num: -1330, name: 'Icicle Punch', type: 'Ice', category: 'Physical', basePower: 100, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, punch: 1 },
		secondary: { chance: 10, status: 'frz' },
		desc: 'Has a 10% chance to freeze the target.',
		shortDesc: '10% chance to freeze the target.',
	},
	icykiss: {
		num: -1331, name: 'Icy Kiss', type: 'Ice', category: 'Physical', basePower: 60, accuracy: 95, pp: 25,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: either(10, inflict('frz'), lower('def')),
		desc: "Has a 10% chance to either freeze the target or lower its Defense by 1 stage.",
		shortDesc: '10% chance to freeze or to lower Defense by 1.',
	},
	latentpower: {
		num: -1332, name: 'Latent Power', type: 'Psychic', category: 'Special', basePower: 130, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		boosts: { evasion: 2 },
		desc: "Raises the target's evasiveness by 2 stages.",
		shortDesc: "Raises the target's evasiveness by 2.",
	},
	lifedrain: {
		num: -1333, name: 'Life Drain', type: 'Ghost', category: 'Special', basePower: 60, accuracy: 100, pp: 40,
		flags: { protect: 1, mirror: 1 },
		drain: [1, 2],
		onDamagePriority: -20,
		onDamage(damage, target) {
			if (damage >= target.hp) return target.hp - 1;
		},
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up. Leaves the target with at least 1 HP.',
		shortDesc: 'Heals 50% of damage dealt. Leaves target with 1 HP.',
	},
	machbolt: {
		num: -1334, name: 'Mach Bolt', type: 'Electric', category: 'Special', basePower: 40, accuracy: 100, pp: 30, priority: 1,
		flags: { protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	magmaring: {
		num: -1335, name: 'Magma Ring', type: 'Fire', category: 'Special', basePower: 55, accuracy: true, pp: 15, priority: -1,
		flags: { protect: 1, mirror: 1 },
		onHit: trap,
		desc: 'Prevents the target from switching out while the user is active. This move does not check accuracy.',
		shortDesc: 'Goes last. Never misses. Target cannot switch out.',
	},
	magnetforce: {
		num: -1336, name: 'Magnet Force', type: 'Steel', category: 'Special', basePower: 90, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: either(30, lower('atk'), lower('spa')),
		desc: "Has a 30% chance to lower either the target's Attack or its Special Attack by 1 stage.",
		shortDesc: "30% chance to lower target's Attack or Sp. Atk by 1.",
	},
	magnumpunch: {
		num: -1337, name: 'Magnum Punch', type: 'Fighting', category: 'Special', basePower: 95, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, punch: 1 },
		secondary: either(10, flinch, lower('def')),
		desc: "Has a 10% chance to either make the target flinch or lower its Defense by 1 stage.",
		shortDesc: '10% chance to flinch or to lower Defense by 1.',
	},
	megashock: {
		num: -1338, name: 'Megashock', type: 'Electric', category: 'Special', basePower: 70, accuracy: 100, pp: 20,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, boosts: { def: -2 } },
		desc: "Has a 30% chance to lower the target's Defense by 2 stages.",
		shortDesc: "30% chance to lower the target's Defense by 2.",
	},
	metalblast: {
		num: -1339, name: 'Metal Blast', type: 'Steel', category: 'Physical', basePower: 120, accuracy: 80, pp: 10,
		flags: { protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},
	metalpincer: {
		num: -1340, name: 'Metal Pincer', type: 'Steel', category: 'Physical', basePower: 30, accuracy: 100, pp: 40,
		flags: { contact: 1, protect: 1, mirror: 1 },
		multihit: 3,
		maxMove: { basePower: 80 },
		desc: 'Hits three times.',
		shortDesc: 'Hits 3 times.',
	},
	novainferno: {
		num: -1341, name: 'Nova Inferno', type: 'Dragon', category: 'Special', basePower: 180, accuracy: 95, pp: 5,
		flags: { protect: 1, mirror: 1 },
		self: { boosts: { spe: -1, def: -1, spd: -1 } },
		desc: "Lowers the user's Speed, Defense, and Special Defense by 1 stage.",
		shortDesc: "Lowers the user's Defense, Sp. Def, Speed by 1.",
	},
	paleobreath: {
		num: -1342, name: 'Paleobreath', type: 'Rock', category: 'Special', basePower: 55, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 50, self: { boosts: { spa: 1 } } },
		desc: "Has a 50% chance to raise the user's Special Attack by 1 stage.",
		shortDesc: "50% chance to raise the user's Sp. Atk by 1.",
	},
	poisonleaf: {
		num: -1343, name: 'Poison Leaf', type: 'Poison', category: 'Physical', basePower: 70, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 10, status: 'psn' },
		desc: 'Has a 10% chance to poison the target.',
		shortDesc: '10% chance to poison the target.',
	},
	possess: {
		num: -1344, name: 'Possess', type: 'Ghost', category: 'Special', basePower: 120, accuracy: 70, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, volatileStatus: 'confusion' },
		desc: 'Has a 30% chance to confuse the target.',
		shortDesc: '30% chance to confuse the target.',
	},
	psyburn: {
		num: -1345, name: 'Psyburn', type: 'Psychic', category: 'Special', basePower: 120, accuracy: 70, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, self: { boosts: { spd: 1 } } },
		desc: "Has a 30% chance to raise the user's Special Defense by 1 stage.",
		shortDesc: "30% chance to raise the user's Sp. Def by 1.",
	},
	psychopunch: {
		num: -1346, name: 'Psycho Punch', type: 'Psychic', category: 'Physical', basePower: 75, accuracy: 100, pp: 20,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, volatileStatus: 'confusion' },
		desc: 'Has a 10% chance to confuse the target.',
		shortDesc: '10% chance to confuse the target.',
	},
	psygatling: {
		num: -1347, name: 'Psygatling', type: 'Psychic', category: 'Physical', basePower: 120, accuracy: 90, pp: 5,
		flags: { bullet: 1, protect: 1, mirror: 1 },
		self: atOwnRisk(30, 'brn'),
		desc: 'Has a 30% chance to burn the user.',
		shortDesc: '30% chance to burn the user.',
	},
	ragingflame: {
		num: -1348, name: 'Raging Flame', type: 'Fire', category: 'Physical', basePower: 110, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, self: { volatileStatus: 'confusion' } },
		desc: 'Has a 10% chance to confuse the user.',
		shortDesc: '10% chance to confuse the user.',
	},
	raid: {
		num: -1349, name: 'Raid', type: 'Bug', category: 'Physical', basePower: 100, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: {
			chance: 20,
			onHit(target, source) {
				switch (target.effectiveWeather()) {
				case 'sunnyday': case 'desolateland': target.trySetStatus('brn', source); break;
				case 'raindance': case 'primordialsea': target.trySetStatus('par', source); break;
				case 'hail': case 'snowscape': target.trySetStatus('frz', source); break;
				case 'sandstorm': flinch(target, source); break;
				}
			},
		},
		zMove: { basePower: 160 },
		maxMove: { basePower: 130 },
		desc: 'Has a 20% chance to burn the target in harsh sunlight, to paralyze it in rain, to freeze it in hail or snow, or to make it flinch in a sandstorm. No additional effect without weather.',
		shortDesc: '20%: burn in sun, par in rain, freeze in snow, flinch in sand.',
	},
	rapidgrowth: {
		num: -1350, name: 'Rapid Growth', type: 'Grass', category: 'Special', basePower: 100, accuracy: 85, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 20, self: { boosts: { spa: 1 } } },
		desc: "Has a 20% chance to raise the user's Special Attack by 1 stage.",
		shortDesc: "20% chance to raise the user's Sp. Atk by 1.",
	},
	razeearth: {
		num: -1351, name: 'Raze Earth', type: 'Ground', category: 'Special', basePower: 120, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, nonsky: 1 },
		recoil: [1, 4],
		desc: 'If the target lost HP, the user takes recoil damage equal to 1/4 the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 1/4 recoil.',
	},
	rocktumble: {
		num: -1352, name: 'Rock Tumble', type: 'Rock', category: 'Physical', basePower: 60, accuracy: 85, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		onModifyMove(move, pokemon, target) {
			if (pokemon.volatiles['rocktumble'] || pokemon.status === 'slp' || !target) return;
			pokemon.addVolatile('rocktumble');
			// Called by another move, it goes on at the one it hit.
			if (move.sourceEffect) pokemon.lastMoveTargetLoc = pokemon.getLocOf(target);
		},
		basePowerCallback(pokemon, target, move) {
			const going = pokemon.volatiles['rocktumble'];
			let power = move.basePower;
			if (going) {
				power *= 2 ** going.hits;
				// A hit keeps it going, five in all; after a miss it ends with the turn.
				if (pokemon.status !== 'slp' && ++going.hits < 5) going.duration = 2;
			}
			if (pokemon.volatiles['defensecurl']) power *= 2;
			this.debug(`BP: ${power}`);
			return power;
		},
		condition: {
			duration: 1,
			onLockMove: 'rocktumble',
			onStart() { this.effectState.hits = 0; },
			onResidual(target) {
				if (target.lastMove && target.lastMove.id === 'struggle') delete target.volatiles['rocktumble'];
			},
		},
		desc: 'If this move is successful, the user is locked into this move and cannot make another move until it misses, 5 turns have passed, or the attack cannot be used. Power doubles with each successful hit of this move and doubles again if Defense Curl was used previously by the user.',
		shortDesc: 'Power doubles with each hit. Repeats for 5 turns.',
	},
	sandblastvega: {
		num: -1353, name: 'Sand Blast-Vega', type: 'Ground', category: 'Special', basePower: 100, accuracy: 85, pp: 15,
		flags: { protect: 1, mirror: 1, nonsky: 1 },
		secondary: { chance: 30, boosts: { accuracy: -1 } },
		desc: "Has a 30% chance to lower the target's accuracy by 1 stage.",
		shortDesc: "30% chance to lower the target's accuracy by 1.",
	},
	shadowclamp: {
		num: -1354, name: 'Shadow Clamp', type: 'Ghost', category: 'Physical', basePower: 90, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: either(30, confuse, inflict('slp')),
		desc: 'Has a 30% chance to either confuse the target or cause it to fall asleep.',
		shortDesc: '30% chance to confuse or sleep the target.',
	},
	sharpshoot: {
		num: -1355, name: 'Sharpshoot', type: 'Dark', category: 'Physical', basePower: 40, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1 },
		critModifier: 2.25,
		desc: 'A critical hit with this move deals 2.25x damage instead of 1.5x.',
		shortDesc: 'Critical hits deal 2.25x damage instead of 1.5x.',
	},
	shinebomb: {
		num: -1356, name: 'Shine Bomb', type: 'Electric', category: 'Physical', basePower: 65, accuracy: 100, pp: 30,
		flags: { bullet: 1, protect: 1, mirror: 1 },
		secondary: { chance: 10, boosts: { accuracy: -1 } },
		desc: "Has a 10% chance to lower the target's accuracy by 1 stage.",
		shortDesc: "10% chance to lower the target's accuracy by 1.",
	},
	smogscreen: {
		num: -1357, name: 'Smogscreen', type: 'Poison', category: 'Special', basePower: 55, accuracy: 95, pp: 25,
		flags: { protect: 1, mirror: 1 },
		secondary: either(30, inflict('psn'), lower('accuracy')),
		desc: "Has a 30% chance to either poison the target or lower its accuracy by 1 stage.",
		shortDesc: '30% chance to poison or to lower accuracy by 1.',
	},
	sonicsand: {
		num: -1358, name: 'Sonic Sand', type: 'Ground', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, nonsky: 1 },
		secondary: { chance: 10, boosts: { spd: -2 } },
		desc: "Has a 10% chance to lower the target's Special Defense by 2 stages.",
		shortDesc: "10% chance to lower the target's Sp. Def by 2.",
	},
	soulbreak: {
		num: -1359, name: 'Soul Break', type: 'Ghost', category: 'Special', basePower: 50, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 50, volatileStatus: 'confusion' },
		desc: 'Has a 50% chance to confuse the target.',
		shortDesc: '50% chance to confuse the target.',
	},
	spintail: {
		num: -1360, name: 'Spin Tail', type: 'Normal', category: 'Physical', basePower: 80, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 10, self: { boosts: { spe: 1 } } },
		desc: "Has a 10% chance to raise the user's Speed by 1 stage.",
		shortDesc: "10% chance to raise the user's Speed by 1.",
	},
	stardust: {
		num: -1361, name: 'Stardust', type: 'Steel', category: 'Special', basePower: 90, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		desc: 'No additional effect.',
		shortDesc: 'No additional effect. Hits adjacent foes.',
	},
	starfreeze: {
		num: -1362, name: 'Starfreeze', type: 'Ice', category: 'Physical', basePower: 120, accuracy: 70, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'par' },
		desc: 'Has a 30% chance to paralyze the target.',
		shortDesc: '30% chance to paralyze the target.',
	},
	tonedeaf: {
		num: -1363, name: 'Tone-Deaf', type: 'Normal', category: 'Special', basePower: 100, accuracy: 100, pp: 20,
		flags: { protect: 1, mirror: 1, sound: 1 },
		target: 'randomNormal',
		secondaries: [{ chance: 10, boosts: { spd: -1 } }, { chance: 10, volatileStatus: 'confusion' }],
		desc: "Has a 10% chance to lower the target's Special Defense by 1 stage and a 10% chance to confuse it. The target is a random adjacent foe.",
		shortDesc: '10% to lower Sp. Def by 1, 10% to confuse. Random foe.',
	},
	toxinspray: {
		num: -1364, name: 'Toxin Spray', type: 'Poison', category: 'Special', basePower: 120, accuracy: 70, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'psn' },
		desc: 'Has a 30% chance to poison the target.',
		shortDesc: '30% chance to poison the target.',
	},
	vengeance: {
		num: -1365, name: 'Vengeance', type: 'Dark', category: 'Physical', basePower: 60, accuracy: 100, pp: 10, priority: -4,
		flags: { contact: 1, protect: 1, mirror: 1 },
		basePowerCallback(pokemon, target, move) {
			return pokemon.attackedBy.some(hit => hit.source === target && hit.damage > 0 && hit.thisTurn) ? move.basePower * 2 : move.basePower;
		},
		desc: 'Power doubles if the user was hit by the target this turn.',
		shortDesc: 'Goes last. Power doubles if user is damaged by the target.',
	},
	wavesplash: {
		num: -1366, name: 'Wave Splash', type: 'Water', category: 'Physical', basePower: 100, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, self: { boosts: { evasion: 1 } } },
		desc: "Has a 10% chance to raise the user's evasiveness by 1 stage.",
		shortDesc: "10% chance to raise the user's evasiveness by 1.",
	},
	wildgrowth: {
		num: -1367, name: 'Wild Growth', type: 'Grass', category: 'Physical', basePower: 100, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, self: { boosts: { spe: -1 } } },
		desc: "Has a 30% chance to lower the user's Speed by 1 stage.",
		shortDesc: "30% chance to lower the user's Speed by 1.",
	},
};

/** What is not as Dawn's data has it: these keys of a move, or all of it where there is no entry. */
const DIFFERS = {
	angryswarm: true, dizzywhirl: true, frostbitevega: true, icykiss: true, latentpower: true, magnumpunch: true,
	metalblast: true, sharpshoot: true, smogscreen: true,
	cursedwrath: ['flags'], magnetforce: ['secondary'], tonedeaf: ['secondary', 'target'],
};

const FORMS = {
	sunnyday: 'Terubim-Sunny', desolateland: 'Terubim-Sunny', raindance: 'Terubim-Rainy', primordialsea: 'Terubim-Rainy',
	hail: 'Terubim-Snowy', snowscape: 'Terubim-Snowy',
};
/** What another game has the code of. */
const SHARED = { typhoon: 'infinity' };

/** Forecast asks for a Castform by name. */
function patch({ Abilities }, change) {
	change(Abilities, 'forecast', 'onWeatherChange', original => function (pokemon) {
		if (pokemon.baseSpecies.baseSpecies !== 'Terubim' || pokemon.transformed) return original.apply(this, arguments);
		const form = FORMS[pokemon.effectiveWeather()] || 'Terubim';
		if (pokemon.isActive && pokemon.species.name !== form) pokemon.formeChange(form, this.effect, false, '0', '[msg]');
	});
}

module.exports = { MOVES, SHARED, DIFFERS, patch };
