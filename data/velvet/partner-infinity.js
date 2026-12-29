'use strict';
/**
 * Partner: what the Pokemon of Pokémon Infinity use that Showdown does not have (partner.js lays it into
 * the section's dex): its own Pokemon and Egho forms, and the Digimon it has as guests, which play
 * under the Digimon game.
 *
 * Credit: Pokémon Infinity (Atomic Reactor and the Pokémon Infinity team). The mechanics are ported from the
 * gen9infinity mod of Pokéathlon (github.com/pokeathlon/pokemon-showdown, data/mods/gen9infinity), under
 * the MIT License below; data and sprites from the Dawn / Chromatic server, from what it has public, with
 * its owner's OK.
 *
 * Dawn's numbers are used where the two differ. What it leaves out or has wrong is the mod's (DIFFERS;
 * test/partner.test.js compares the rest):
 *   Thorn Whip, Vanish, Deja-vu, HM04, HM05 and TM53 have no entry there.
 *   Brain Freeze is another fan game's move there (Ice, physical), so Infinity's is Brain Freeze-Infinity,
 *   named the way Dawn names Searing Slash-Infinity.
 *   Omni Blast has 5 power there, a slip for the 100 it has in the game.
 *   Hyper-Stink-Shot is "unblockable", which it cannot be with the protect flag it has there.
 *   Kablow! sets its hazards once, however many Pokemon it hits.
 * Left out: TM24, MissingNo.'s move with 0 PP, which nobody could ever use.
 *
 * ---- The licence of what is ported:
 *
 * The MIT License (MIT)
 *
 * Copyright (c) 2011-2026 Guangcong Luo and other contributors http://pokemonshowdown.com/
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of
 * this software and associated documentation files (the "Software"), to deal in
 * the Software without restriction, including without limitation the rights to
 * use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
 * the Software, and to permit persons to whom the Software is furnished to do so,
 * subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
 * FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
 * COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
 * IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
 * CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */

const SCREENS = ['reflect', 'lightscreen', 'auroraveil', 'safeguard', 'mist'];
// With those of other fan games, for Everything.
const HAZARDS = ['spikes', 'toxicspikes', 'stealthrock', 'stickyweb', 'gmaxsteelsurge', 'hotcoals', 'permafrost', 'livewire', 'stealthcoal', 'velvetscales', 'scorchedashes'];
/** The moves that are Earthquake to a Pokemon using Dig and to Grassy Terrain. */
const QUAKES = ['terraforce', 'anvilsmash', 'webwrecker'];

/** Big Bang and Omni Blast. */
function anyOfThree(target, source) {
	target.trySetStatus(this.sample(['brn', 'frz', 'par']), source);
}

const ABILITIES = {
	purefocus: {
		name: 'Pure Focus', num: -3001, rating: 5,
		desc: "This Pokemon's Special Attack is doubled.",
		shortDesc: "This Pokemon's Special Attack is doubled.",
		onModifySpAPriority: 5,
		onModifySpA() { return this.chainModify(2); },
		flags: {},
	},
};

const MOVES = {
	thornwhip: {
		num: -3001, name: 'Thorn Whip', type: 'Grass', category: 'Physical', basePower: 50, accuracy: 95, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		critRatio: 2,
		desc: 'Has a higher chance for a critical hit.',
		shortDesc: 'High critical hit ratio.',
	},
	dryneedles: {
		num: -3002, name: 'Dry Needles', type: 'Grass', category: 'Physical', basePower: 18, accuracy: 95, pp: 20,
		flags: { protect: 1, mirror: 1 },
		multihit: [2, 5],
		maxMove: { basePower: 100 },
		desc: 'Hits two to five times. Has a 35% chance to hit two or three times and a 15% chance to hit four or five times.',
		shortDesc: 'Hits 2-5 times in one turn.',
	},
	barbedtackle: {
		num: -3003, name: 'Barbed Tackle', type: 'Poison', category: 'Physical', basePower: 45, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'psn' },
		desc: 'Has a 30% chance to poison the target.',
		shortDesc: '30% chance to poison the target.',
	},
	cactussmash: {
		num: -3004, name: 'Cactus Smash', type: 'Grass', category: 'Physical', basePower: 115, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		recoil: [33, 100],
		secondary: { chance: 35, status: 'psn' },
		desc: 'Has a 35% chance to poison the target. If the target lost HP, the user takes recoil damage equal to 33% the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 33% recoil. 35% chance to poison the target.',
	},
	nostrilflare: {
		num: -3005, name: 'Nostril Flare', type: 'Fire', category: 'Special', basePower: 55, accuracy: 100, pp: 20, priority: 2,
		flags: { protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	nailflick: {
		num: -3006, name: 'Nail Flick', type: 'Normal', category: 'Physical', basePower: 50, accuracy: 90, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		critRatio: 2,
		desc: 'Has a higher chance for a critical hit.',
		shortDesc: 'High critical hit ratio.',
	},
	dracoblitz: {
		num: -3007, name: 'Draco Blitz', type: 'Dragon', category: 'Physical', basePower: 120, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, defrost: 1 },
		recoil: [33, 100],
		secondary: { chance: 10, status: 'brn' },
		desc: 'Has a 10% chance to burn the target. If the target lost HP, the user takes recoil damage equal to 33% the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 33% recoil. 10% chance to burn the target.',
	},
	cinderbreath: {
		num: -3008, name: 'Cinder Breath', type: 'Fire', category: 'Special', basePower: 55, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 100, boosts: { accuracy: -1 } },
		desc: "Has a 100% chance to lower the target's accuracy by 1 stage.",
		shortDesc: "100% chance to lower the target's accuracy by 1.",
	},
	foggystrike: {
		num: -3009, name: 'Foggy Strike', type: 'Water', category: 'Physical', basePower: 55, accuracy: true, pp: 15,
		flags: { protect: 1, mirror: 1 },
		desc: 'This move does not check accuracy.',
		shortDesc: 'Does not check accuracy.',
	},
	nimbusfist: {
		num: -3010, name: 'Nimbus Fist', type: 'Water', category: 'Physical', basePower: 35, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1, punch: 1 },
		secondary: { chance: 100, boosts: { accuracy: -1 } },
		desc: "Has a 100% chance to lower the target's accuracy by 1 stage.",
		shortDesc: "100% chance to lower the target's accuracy by 1.",
	},
	typhoon: {
		num: -3011, name: 'Typhoon', type: 'Flying', category: 'Special', basePower: 80, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, wind: 1 },
		secondary: { chance: 30, boosts: { accuracy: -1 } },
		desc: "Has a 30% chance to lower the target's accuracy by 1 stage.",
		shortDesc: "30% chance to lower the target's accuracy by 1.",
	},
	flashflood: {
		num: -3012, name: 'Flash Flood', type: 'Water', category: 'Special', basePower: 40, accuracy: 100, pp: 30, priority: 1,
		flags: { protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	focusedram: {
		num: -3013, name: 'Focused Ram', type: 'Psychic', category: 'Physical', basePower: 100, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		recoil: [1, 4],
		desc: 'If the target lost HP, the user takes recoil damage equal to 1/4 the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 1/4 recoil.',
	},
	thunderslash: {
		num: -3014, name: 'Thunder Slash', type: 'Electric', category: 'Physical', basePower: 90, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		critRatio: 2,
		desc: 'Has a higher chance for a critical hit.',
		shortDesc: 'High critical hit ratio.',
	},
	searingslashinfinity: {
		num: -3015, name: 'Searing Slash-Infinity', type: 'Fire', category: 'Physical', basePower: 95, accuracy: 95, pp: 10,
		flags: { protect: 1, mirror: 1, slicing: 1, contact: 1 },
		critRatio: 2,
		secondary: { chance: 10, status: 'brn' },
		desc: 'Has a higher chance for a critical hit. Has a 10% chance to burn the target.',
		shortDesc: 'High critical hit ratio. 10% chance to burn the target.',
	},
	venomswipe: {
		num: -3016, name: 'Venom Swipe', type: 'Poison', category: 'Physical', basePower: 90, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'psn' },
		desc: 'Has a 30% chance to poison the target.',
		shortDesc: '30% chance to poison the target.',
	},
	faengrush: {
		num: -3017, name: 'Faeng Rush', type: 'Fairy', category: 'Physical', basePower: 80, accuracy: 100, pp: 15,
		flags: { bite: 1, contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, volatileStatus: 'flinch' },
		desc: 'Has a 30% chance to make the target flinch.',
		shortDesc: '30% chance to make the target flinch.',
	},
	ambush: {
		num: -3018, name: 'Ambush', type: 'Dark', category: 'Physical', basePower: 50, accuracy: 100, pp: 10, priority: 3,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 100, volatileStatus: 'flinch' },
		desc: "Has a 100% chance to make the target flinch. Fails unless it is the user's first turn on the field.",
		shortDesc: 'Hits first. First turn out only. 100% flinch chance.',
		onTry(source) {
			if (source.activeMoveActions > 1) {
				this.hint('Ambush only works on your first turn out.');
				return false;
			}
		},
	},
	groomguard: {
		num: -3019, name: 'Groom Guard', type: 'Normal', category: 'Status', basePower: 0, accuracy: true, pp: 15,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { spd: 3 },
		zMove: { effect: 'clearnegativeboost' },
		desc: "Raises the user's Special Defense by 3 stages.",
		shortDesc: "Raises the user's Sp. Def by 3.",
	},
	tartantrum: {
		num: -3020, name: 'Tar-Tantrum', type: 'Rock', category: 'Physical', basePower: 115, accuracy: 90, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, punch: 1 },
		secondary: { chance: 30, boosts: { spe: -1 } },
		desc: "Has a 30% chance to lower the target's Speed by 1 stage.",
		shortDesc: "30% chance to lower the target's Speed by 1.",
	},
	vanish: {
		num: -3021, name: 'Vanish', type: 'Ghost', category: 'Status', basePower: 0, accuracy: true, pp: 5,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { evasion: 2 },
		zMove: { effect: 'clearnegativeboost' },
		desc: "Raises the user's evasiveness by 2 stages.",
		shortDesc: "Raises the user's evasiveness by 2.",
	},
	eevoboost: {
		num: -3022, name: 'Eevoboost', type: 'Normal', category: 'Status', basePower: 0, accuracy: true, pp: 2, priority: -1,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 },
		desc: "Raises the user's Attack, Defense, Special Attack, Special Defense and Speed by 1 stage.",
		shortDesc: 'Raises all stats by 1 (not acc/eva).',
	},
	bonesweep: {
		num: -3023, name: 'Bone Sweep', type: 'Ground', category: 'Physical', basePower: 90, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, contact: 1 },
		target: 'allAdjacent',
		desc: 'No additional effect.',
		shortDesc: 'No additional effect. Hits adjacent Pokemon.',
	},
	brainfreezeinfinity: {
		num: -3024, name: 'Brain Freeze-Infinity', type: 'Psychic', category: 'Special', basePower: 85, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, status: 'frz' },
		desc: 'Has a 10% chance to freeze the target.',
		shortDesc: '10% chance to freeze the target.',
	},
	pressurize: {
		num: -3025, name: 'Pressurize', type: 'Rock', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1 },
		target: 'self',
		boosts: { spd: 2 },
		zMove: { effect: 'clearnegativeboost' },
		desc: "Raises the user's Special Defense by 2 stages.",
		shortDesc: "Raises the user's Sp. Def by 2.",
	},
	decapattack: {
		num: -3026, name: 'Decap Attack', type: 'Bug', category: 'Physical', basePower: 120, accuracy: 100, pp: 10,
		flags: { bullet: 1, contact: 1, protect: 1, mirror: 1 },
		recoil: [33, 100],
		desc: 'If the target lost HP, the user takes recoil damage equal to 33% the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 33% recoil.',
	},
	kablow: {
		num: -3027, name: 'Kablow!', type: 'Steel', category: 'Physical', basePower: 155, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1, metronome: 1, noparentalbond: 1 },
		target: 'allAdjacent',
		selfdestruct: 'always',
		desc: 'The user faints after using this move. If it hits, one layer of Spikes and one of Toxic Spikes are set on the opposing side.',
		shortDesc: 'Hits adjacent Pokemon. User faints. Sets Spikes, Toxic Spikes.',
		// One layer of each, however many it hits.
		onHit(target, source, move) {
			if (move.laid) return;
			move.laid = true;
			for (const side of source.side.foeSidesWithConditions()) {
				side.addSideCondition('spikes', source, move);
				side.addSideCondition('toxicspikes', source, move);
			}
		},
	},
	cosmicray: {
		num: -3028, name: 'Cosmic Ray', type: 'Cosmic', category: 'Special', basePower: 95, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, distance: 1, pulse: 1 },
		target: 'any',
		secondary: { chance: 15, volatileStatus: 'flinch' },
		desc: 'Has a 15% chance to make the target flinch.',
		shortDesc: '15% chance to make the target flinch.',
	},
	dejavu: {
		num: -3029, name: 'Deja-vu', type: 'Psychic', category: 'Special', basePower: 105, accuracy: true, pp: 10,
		flags: { protect: 1, mirror: 1 },
		desc: 'This move does not check accuracy.',
		shortDesc: 'Does not check accuracy.',
	},
	brainstorm: {
		num: -3030, name: 'Brain Storm', type: 'Psychic', category: 'Special', basePower: 70, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 70, self: { boosts: { spa: 1 } } },
		desc: "Has a 70% chance to raise the user's Special Attack by 1 stage.",
		shortDesc: "70% chance to raise the user's Sp. Atk by 1.",
	},
	astralshot: {
		num: -3031, name: 'Astral Shot', type: 'Cosmic', category: 'Special', basePower: 50, accuracy: 100, pp: 30, priority: 1,
		flags: { protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	cometshower: {
		num: -3032, name: 'Comet Shower', type: 'Cosmic', category: 'Physical', basePower: 80, accuracy: 95, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 25, volatileStatus: 'flinch' },
		desc: 'Has a 25% chance to make the target flinch.',
		shortDesc: '25% chance to make the target flinch.',
	},
	bigbang: {
		num: -3033, name: 'Big Bang', type: 'Cosmic', category: 'Physical', basePower: 105, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacent',
		secondary: { chance: 50, onHit: anyOfThree },
		desc: 'Has a 50% chance to burn, freeze or paralyze the target.',
		shortDesc: '50% chance to burn, freeze, or paralyze target.',
	},
	hm04: {
		num: -3034, name: 'HM04', type: '???', category: 'Physical', basePower: 58, accuracy: 50, pp: 19, noPPBoosts: true,
		flags: { recharge: 1, protect: 1, mirror: 1 },
		self: { volatileStatus: 'mustrecharge' },
		desc: 'If this move is successful, the user must recharge on the following turn and cannot select a move. It has no type.',
		shortDesc: 'User cannot move next turn.',
	},
	hm05: {
		num: -3035, name: 'HM05', type: '???', category: 'Special', basePower: 102, accuracy: 38, pp: 9, noPPBoosts: true,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},
	tm53: {
		num: -3036, name: 'TM53', type: '???', category: 'Special', basePower: 160, accuracy: 53, pp: 30,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},

	// ---- Those of its Digimon alone.
	pepperbreath: {
		num: -3037, name: 'Pepper Breath', type: 'Fire', category: 'Special', basePower: 65, accuracy: 100, pp: 20,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'brn' },
		desc: 'Has a 30% chance to burn the target.',
		shortDesc: '30% chance to burn the target.',
	},
	boombubble: {
		num: -3038, name: 'Boom Bubble', type: 'Normal', category: 'Physical', basePower: 40, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, volatileStatus: 'flinch' },
		desc: 'Has a 30% chance to make the target flinch.',
		shortDesc: '30% chance to make the target flinch.',
	},
	airslam: {
		num: -3039, name: 'Air Slam', type: 'Flying', category: 'Physical', basePower: 85, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 30, status: 'par' },
		desc: 'Has a 30% chance to paralyze the target.',
		shortDesc: '30% chance to paralyze the target.',
	},
	heavensknuckle: {
		num: -3040, name: "Heaven's Knuckle", type: 'Fairy', category: 'Physical', basePower: 90, accuracy: 85, pp: 20,
		flags: { protect: 1, mirror: 1, punch: 1, metronome: 1 },
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},
	poisonbubbles: {
		num: -3041, name: 'Poison Bubbles', type: 'Poison', category: 'Physical', basePower: 40, accuracy: 100, pp: 35,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 30, status: 'psn' },
		desc: 'Has a 30% chance to poison the target.',
		shortDesc: '30% chance to poison the target.',
	},
	fincutter: {
		num: -3042, name: 'Fin Cutter', type: 'Water', category: 'Physical', basePower: 70, accuracy: 100, pp: 30,
		flags: { protect: 1, mirror: 1, slicing: 1 },
		critRatio: 2,
		desc: 'Has a higher chance for a critical hit.',
		shortDesc: 'High critical hit ratio.',
	},
	evilwing: {
		num: -3043, name: 'Evil Wing', type: 'Flying', category: 'Physical', basePower: 85, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 30, status: 'par' },
		desc: 'Has a 30% chance to paralyze the target.',
		shortDesc: '30% chance to paralyze the target.',
	},
	devilsdeed: {
		num: -3044, name: "Devil's Deed", type: 'Dark', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { snatch: 1, dance: 1, metronome: 1 },
		target: 'self',
		boosts: { atk: 1, spe: 1 },
		zMove: { effect: 'clearnegativeboost' },
		desc: "Raises the user's Attack and Speed by 1 stage.",
		shortDesc: "Raises the user's Attack and Speed by 1.",
	},
	pagefault: {
		num: -3045, name: 'Page Fault', type: 'Poison', category: 'Physical', basePower: 120, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1, failinstruct: 1 },
		target: 'randomNormal',
		self: { volatileStatus: 'lockedmove' },
		desc: 'The user spends two or three turns locked into this move and becomes confused immediately after its move on the last turn of the effect if it is not already. This move targets an opposing Pokemon at random on each turn.',
		shortDesc: 'Lasts 2-3 turns. Confuses the user afterwards.',
	},
	cablecrusher: {
		num: -3046, name: 'Cable Crusher', type: 'Poison', category: 'Physical', basePower: 70, accuracy: true, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		volatileStatus: 'partiallytrapped',
		desc: 'Prevents the target from switching for four or five turns (seven turns if the user is holding Grip Claw). Causes damage to the target equal to 1/8 of its maximum HP (1/6 if the user is holding Binding Band), rounded down, at the end of each turn during effect.',
		shortDesc: 'Traps and damages the target for 4-5 turns.',
	},
	bugblaster: {
		num: -3047, name: 'Bug Blaster', type: 'Poison', category: 'Special', basePower: 70, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 20, boosts: { atk: -1 } },
		desc: "Has a 20% chance to lower the target's Attack by 1 stage.",
		shortDesc: "20% chance to lower the target's Attack by 1.",
	},
	virusskater: {
		num: -3048, name: 'Virus Skater', type: 'Poison', category: 'Physical', basePower: 70, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 100, self: { boosts: { spe: 1 } } },
		desc: "Has a 100% chance to raise the user's Speed by 1 stage.",
		shortDesc: "100% chance to raise the user's Speed by 1.",
	},
	webwrecker: {
		num: -3049, name: 'Web Wrecker', type: 'Dark', category: 'Special', basePower: 120, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacent',
		desc: 'Deals double damage to a target using Dig, and half as much to a grounded one on Grassy Terrain.',
		shortDesc: 'Hits adjacent Pokemon. Double damage on Dig.',
	},
	blueblaster: {
		num: -3050, name: 'Blue Blaster', type: 'Ice', category: 'Special', basePower: 60, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 100, boosts: { spe: -1 } },
		desc: "Has a 100% chance to lower the target's Speed by 1 stage.",
		shortDesc: "100% chance to lower the target's Speed by 1. Hits adjacent foes.",
	},
	concertcrush: {
		num: -3051, name: 'Concert Crush', type: 'Dark', category: 'Status', basePower: 0, accuracy: 100, pp: 10,
		flags: { protect: 1, reflectable: 1, mirror: 1, sound: 1, bypasssub: 1, metronome: 1 },
		target: 'allAdjacent',
		boosts: { atk: -1, spa: -1 },
		zMove: { boost: { def: 1 } },
		desc: 'Lowers the Attack and Special Attack of all adjacent Pokemon by 1 stage.',
		shortDesc: "Lowers adjacent Pokemon's Attack and Sp. Atk by 1.",
	},
	darknetwork: {
		num: -3052, name: 'Dark Network', type: 'Poison', category: 'Special', basePower: 130, accuracy: 90, pp: 5,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		self: { boosts: { spa: -2 } },
		desc: "Lowers the user's Special Attack by 2 stages.",
		shortDesc: "Lowers the user's Sp. Atk by 2.",
	},
	novablast: {
		num: -3053, name: 'Nova Blast', type: 'Fire', category: 'Special', basePower: 75, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, pulse: 1 },
		secondary: { chance: 15, status: 'brn' },
		desc: 'Has a 15% chance to burn the target.',
		shortDesc: '15% chance to burn the target.',
	},
	iceslash: {
		num: -3054, name: 'Ice Slash', type: 'Ice', category: 'Physical', basePower: 70, accuracy: 100, pp: 30,
		flags: { protect: 1, mirror: 1, slicing: 1 },
		critRatio: 2,
		desc: 'Has a higher chance for a critical hit.',
		shortDesc: 'High critical hit ratio.',
	},
	lionsword: {
		num: -3055, name: 'Lion Sword', type: 'Steel', category: 'Physical', basePower: 75, accuracy: true, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		desc: 'This move does not check accuracy.',
		shortDesc: 'Does not check accuracy.',
	},
	deathnail: {
		num: -3056, name: 'Death Nail', type: 'Ghost', category: 'Physical', basePower: 85, accuracy: 95, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: "If this attack does not miss, the effects of Reflect, Light Screen and Aurora Veil end for the target's side of the field before damage is calculated.",
		shortDesc: 'Destroys screens, unless the target is immune.',
		// Before the hit, through a substitute too.
		onTryHit(pokemon) {
			for (const screen of ['reflect', 'lightscreen', 'auroraveil', 'arenitewall']) pokemon.side.removeSideCondition(screen);
		},
	},
	darkshot: {
		num: -3057, name: 'Dark Shot', type: 'Ghost', category: 'Special', basePower: 80, accuracy: true, pp: 15,
		flags: { protect: 1, pulse: 1, mirror: 1 },
		desc: 'This move does not check accuracy.',
		shortDesc: 'Does not check accuracy.',
	},
	mugencannon: {
		num: -3058, name: 'Mugen Cannon', type: 'Steel', category: 'Special', basePower: 90, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, boosts: { accuracy: -1 } },
		desc: "Has a 30% chance to lower the target's accuracy by 1 stage.",
		shortDesc: "30% chance to lower the target's accuracy by 1.",
	},
	beamshield: {
		num: -3059, name: 'Beam Shield', type: 'Fairy', category: 'Status', basePower: 0, accuracy: true, pp: 10, priority: 4,
		flags: { noassist: 1, failcopycat: 1 },
		target: 'self',
		stallingMove: true,
		volatileStatus: 'beamshield',
		desc: 'The user is protected from most attacks made by other Pokemon during this turn, and Pokemon making contact with the user lose 1/8 of their maximum HP, rounded down. This move has a 1/X chance of being successful, where X starts at 1 and triples each time this move is successfully used.',
		shortDesc: 'Protects from moves. Contact: loses 1/8 max HP.',
		onPrepareHit(pokemon) {
			return !!this.queue.willAct() && this.runEvent('StallMove', pokemon);
		},
		onHit(pokemon) {
			pokemon.addVolatile('stall');
		},
		// Spiky Shield's.
		condition: {
			duration: 1,
			onStart(target) {
				this.add('-singleturn', target, 'move: Protect');
			},
			onTryHitPriority: 3,
			onTryHit(target, source, move) {
				if (this.checkMoveBypassesProtect(move, source, target)) return;
				if (move.smartTarget) move.smartTarget = false;
				else this.add('-activate', target, 'move: Protect');
				// Outrage's count starts again.
				if (source.volatiles['lockedmove'] && source.volatiles['lockedmove'].duration === 2) delete source.volatiles['lockedmove'];
				if (this.checkMoveMakesContact(move, source, target)) this.damage(source.baseMaxhp / 8, source, target);
				return this.NOT_FAIL;
			},
			onHit(target, source, move) {
				if (move.isZOrMaxPowered && this.checkMoveMakesContact(move, source, target)) this.damage(source.baseMaxhp / 8, source, target);
			},
		},
	},
	excalibur: {
		num: -3060, name: 'Excalibur', type: 'Fairy', category: 'Physical', basePower: 105, accuracy: true, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		desc: 'This move does not check accuracy.',
		shortDesc: 'Does not check accuracy.',
	},
	hornbuster: {
		num: -3061, name: 'Horn Buster', type: 'Bug', category: 'Physical', basePower: 90, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 100, self: { boosts: { spe: 1 } } },
		desc: "Has a 100% chance to raise the user's Speed by 1 stage.",
		shortDesc: "100% chance to raise the user's Speed by 1.",
	},
	iceblast: {
		num: -3062, name: 'Ice Blast', type: 'Ice', category: 'Special', basePower: 70, accuracy: 100, pp: 20,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, status: 'frz' },
		desc: "Has a 10% chance to freeze the target. This move's type effectiveness against Water is changed to be super effective no matter what this move's type is.",
		shortDesc: '10% chance to freeze. Super effective on Water.',
		onEffectiveness(typeMod, target, type) {
			if (type === 'Water') return 1;
		},
	},
	nuclearpunch: {
		num: -3063, name: 'Nuclear Punch', type: 'Steel', category: 'Physical', basePower: 105, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, punch: 1, metronome: 1 },
		secondary: { chance: 20, self: { boosts: { atk: 1 } } },
		desc: "Has a 20% chance to raise the user's Attack by 1 stage.",
		shortDesc: "20% chance to raise the user's Attack by 1.",
	},
	icewolfclaw: {
		num: -3064, name: 'Ice Wolf Claw', type: 'Ice', category: 'Special', basePower: 35, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		multihit: [2, 5],
		zMove: { basePower: 140 },
		maxMove: { basePower: 130 },
		desc: 'Hits two to five times. Has a 35% chance to hit two or three times and a 15% chance to hit four or five times.',
		shortDesc: 'Hits 2-5 times in one turn.',
	},
	garurukick: {
		num: -3065, name: 'Garuru-Kick', type: 'Ice', category: 'Physical', basePower: 70, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		selfSwitch: true,
		desc: 'If this move is successful and the user has not fainted, the user switches out even if it is trapped and is replaced immediately by a selected party member.',
		shortDesc: 'User switches out after damaging the target.',
	},
	gigadestroyer: {
		num: -3066, name: 'Giga Destroyer', type: 'Fire', category: 'Special', basePower: 55, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1 },
		multihit: 2,
		desc: 'Hits twice.',
		shortDesc: 'Hits 2 times in one turn.',
	},
	hyperstinkshot: {
		num: -3067, name: 'Hyper-Stink-Shot', type: 'Poison', category: 'Special', basePower: 95, accuracy: 90, pp: 5,
		flags: { mirror: 1, bypasssub: 1 },
		breaksProtect: true,
		desc: "Hits through protection and substitutes, and breaks the target's protection for this turn.",
		shortDesc: 'Hits through and breaks protection. Ignores subs.',
	},
	yuckytongue: {
		num: -3068, name: 'Yucky Tongue', type: 'Dark', category: 'Physical', basePower: 80, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 45, status: 'par' },
		desc: 'Has a 45% chance to paralyze the target.',
		shortDesc: '45% chance to paralyze the target.',
	},
	doublescissorclaw: {
		num: -3069, name: 'Double Scissor Claw', type: 'Steel', category: 'Physical', basePower: 105, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 50, boosts: { def: -1 } },
		desc: "Has a 50% chance to lower the target's Defense by 1 stage.",
		shortDesc: "50% chance to lower the target's Defense by 1.",
	},
	omniblast: {
		num: -3070, name: 'Omni Blast', type: 'Electric', category: 'Special', basePower: 100, accuracy: 95, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 20, onHit: anyOfThree },
		desc: 'Has a 20% chance to burn, freeze or paralyze the target.',
		shortDesc: '20% chance to burn, freeze, or paralyze target.',
	},
	terraforce: {
		num: -3071, name: 'Terra Force', type: 'Fire', category: 'Special', basePower: 120, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacent',
		desc: 'Deals double damage to a target using Dig, and half as much to a grounded one on Grassy Terrain.',
		shortDesc: 'Hits adjacent Pokemon. Double damage on Dig.',
	},
	supremecannon: {
		num: -3072, name: 'Supreme Cannon', type: 'Ice', category: 'Special', basePower: 95, accuracy: 90, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1, wind: 1 },
		target: 'allAdjacentFoes',
		secondary: { chance: 25, status: 'frz' },
		desc: 'Has a 25% chance to freeze the target.',
		shortDesc: '25% chance to freeze the target. Hits adjacent foes.',
	},
	transcendentsword: {
		num: -3073, name: 'Transcendent Sword', type: 'Steel', category: 'Physical', basePower: 240, accuracy: 100, pp: 1, noPPBoosts: true,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		desc: "Lowers the target's evasiveness by 1 stage. If this move is successful, the effects of Reflect, Light Screen, Aurora Veil, Safeguard and Mist end for the target's side, and those of Spikes, Toxic Spikes, Stealth Rock and Sticky Web for both sides, and any terrain is cleared. It has 1 PP.",
		shortDesc: '-1 evasion; clears terrain and hazards. 1 PP.',
		// Defog's work.
		onHit(target, source, move) {
			if (!target.volatiles['substitute'] || move.infiltrates) this.boost({ evasion: -1 });
			for (const screen of SCREENS) target.side.removeSideCondition(screen);
			for (const side of [target.side, source.side]) {
				for (const hazard of HAZARDS) {
					if (side.removeSideCondition(hazard)) this.add('-sideend', side, this.dex.conditions.get(hazard).name, '[from] move: Transcendent Sword', `[of] ${source}`);
				}
			}
			this.field.clearTerrain();
		},
	},
	infinityarrow: {
		num: -3074, name: 'Infinity Arrow', type: 'Electric', category: 'Physical', basePower: 65, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 100, status: 'par' },
		desc: 'Has a 100% chance to paralyze the target.',
		shortDesc: '100% chance to paralyze the target.',
	},
	nailcrusher: {
		num: -3075, name: 'Nail Crusher', type: 'Steel', category: 'Physical', basePower: 90, accuracy: 100, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 50, boosts: { def: -1 } },
		desc: "Has a 50% chance to lower the target's Defense by 1 stage.",
		shortDesc: "50% chance to lower the target's Defense by 1.",
	},
	dinokick: {
		num: -3076, name: 'Dino Kick', type: 'Fighting', category: 'Physical', basePower: 70, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'If the target is holding an item that can be removed from it, power is multiplied by 1.5. If the user has not fainted, the target loses its held item.',
		shortDesc: '1.5x damage if foe holds an item. Removes item.',
		onBasePower(basePower, source, target, move) {
			const item = target.getItem();
			if (!this.singleEvent('TakeItem', item, target.itemState, target, target, move, item)) return;
			if (item.id) return this.chainModify(1.5);
		},
		onAfterHit(target, source) {
			if (!source.hp) return;
			// From the user, for Sticky Hold, which knows Knock Off by name.
			const item = target.takeItem(source);
			if (item) this.add('-enditem', target, item.name, '[from] move: Dino Kick', `[of] ${source}`);
		},
	},
	compostbomber: {
		num: -3077, name: 'Compost Bomber', type: 'Poison', category: 'Special', basePower: 95, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		target: 'allAdjacent',
		secondary: { chance: 50, status: 'psn' },
		desc: 'Has a 50% chance to poison the target.',
		shortDesc: '50% chance to poison the target. Hits adjacent Pokemon.',
	},
	necromagic: {
		num: -3078, name: 'Necro Magic', type: 'Psychic', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, heal: 1, metronome: 1 },
		drain: [1, 2],
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up.',
		shortDesc: 'User recovers 50% of the damage dealt.',
	},
	anvilsmash: {
		num: -3079, name: 'Anvil Smash', type: 'Ground', category: 'Physical', basePower: 100, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, nonsky: 1, metronome: 1 },
		target: 'allAdjacent',
		desc: 'Deals double damage to a target using Dig, and half as much to a grounded one on Grassy Terrain.',
		shortDesc: 'Hits adjacent Pokemon. Double damage on Dig.',
	},
	vulcanshammer: {
		num: -3080, name: "Vulcan's Hammer", type: 'Rock', category: 'Physical', basePower: 100, accuracy: 100, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, defrost: 1, metronome: 1 },
		thawsTarget: true,
		secondary: { chance: 30, status: 'brn' },
		desc: 'Has a 30% chance to burn the target. The target thaws out if it is frozen.',
		shortDesc: '30% chance to burn the target.',
	},
};

/** What is not as Dawn's data has it: these keys of a move, or all of it where there is no entry. */
const DIFFERS = {
	thornwhip: true, vanish: true, dejavu: true, hm04: true, hm05: true, tm53: true, brainfreezeinfinity: true,
	omniblast: ['basePower'], hyperstinkshot: ['flags'], kablow: ['secondary'],
};

/** Dig and Grassy Terrain know the three above. */
function patch({ Moves }) {
	const { dig, grassyterrain } = Moves;
	const { onInvulnerability, onSourceModifyDamage } = dig.condition;
	Moves.dig = { ...dig, condition: {
		...dig.condition,
		onInvulnerability(target, source, move) {
			if (!QUAKES.includes(move.id)) return onInvulnerability.call(this, target, source, move);
		},
		onSourceModifyDamage(damage, source, target, move) {
			if (QUAKES.includes(move.id)) return this.chainModify(2);
			return onSourceModifyDamage.call(this, damage, source, target, move);
		},
	} };
	const { onBasePower } = grassyterrain.condition;
	Moves.grassyterrain = { ...grassyterrain, condition: {
		...grassyterrain.condition,
		onBasePower(basePower, attacker, defender, move) {
			if (QUAKES.includes(move.id) && defender.isGrounded() && !defender.isSemiInvulnerable()) return this.chainModify(0.5);
			return onBasePower.call(this, basePower, attacker, defender, move);
		},
	} };
}

module.exports = { ABILITIES, MOVES, DIFFERS, patch };
