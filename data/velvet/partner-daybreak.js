'use strict';
/**
 * Partner: what the Pokemon of Pokémon Daybreak use that Showdown does not have (partner.js lays it into the
 * section's dex). They are the 28 Dualeons (Eevee's evolutions with a second one's type), Sandridger, the
 * forms of the Armira region, and seven Megas, 46 in all; every ability of theirs but one is an official one.
 *
 * Credit: Pokémon Daybreak by Mizzy and its team; stats, learnsets and sprites from what the Dawn / Chromatic
 * server has public, with its owner's OK, and the sprites it lacks from the Pokémon Daybreak Wiki. The code is
 * ours: Dawn's data and the wiki's pages say what each move does.
 *
 *   Bullet Swing, Freezing Water and Turbo Drive have no entry there: they are the wiki's. Freezing Water makes
 *                 contact, as it says.
 *   Frost Rush    20% to flinch, and contact, as Dawn has it (10% and none in the game).
 *   Evolutions    by the stones Dawn names; the game has serums (Aquix, Electrix) and two ways to each Dualeon.
 *   Cryo Shell    rain or hail (here snow), and nothing with a Utility Umbrella, as Dawn's text has it.
 *   The game's Mega Milotic is not here: Dawn's under that name is Insurgence's.
 */

const ABILITIES = {
	cryoshell: {
		num: -1600,
		name: 'Cryo Shell',
		rating: 1,
		flags: {},
		desc: 'If Rain Dance or Snow is active, this Pokemon restores 1/16 of its maximum HP, rounded down, at the end of each turn. If this Pokemon is holding a Utility Umbrella, its HP does not get restored.',
		shortDesc: 'If Rain or Snow is active, this Pokemon heals 1/16 of its max HP each turn.',
		onWeather(target, source, effect) {
			if (!['raindance', 'primordialsea', 'hail', 'snowscape'].includes(effect.id) || target.hasItem('utilityumbrella')) return;
			this.heal(target.baseMaxhp / 16);
		},
	},
};

const FLINCH = { chance: 20, volatileStatus: 'flinch' };

const MOVES = {
	taserstrike: {
		num: -1600, name: 'Taser Strike', type: 'Electric', category: 'Physical', basePower: 100, accuracy: 100, pp: 5,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		ignoreAbility: true,
		desc: 'This move and its effects ignore the Abilities of other Pokemon.',
		shortDesc: 'Ignores the Abilities of other Pokemon.',
	},
	fairyrush: {
		num: -1601, name: 'Fairy Rush', type: 'Fairy', category: 'Physical', basePower: 100, accuracy: 75, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: FLINCH,
		desc: 'Has a 20% chance to make the target flinch.',
		shortDesc: '20% chance to make the target flinch.',
	},
	frostrush: {
		num: -1602, name: 'Frost Rush', type: 'Ice', category: 'Physical', basePower: 90, accuracy: 90, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: FLINCH,
		desc: 'Has a 20% chance to make the target flinch.',
		shortDesc: '20% chance to make the target flinch.',
	},
	blazingshuriken: {
		num: -1603, name: 'Blazing Shuriken', type: 'Fire', category: 'Physical', basePower: 30, accuracy: 100, pp: 30,
		flags: { protect: 1, mirror: 1 },
		multihit: [2, 5],
		zMove: { basePower: 140 },
		maxMove: { basePower: 130 },
		desc: 'Hits two to five times. Has a 35% chance to hit two or three times and a 15% chance to hit four or five times.',
		shortDesc: 'Hits 2-5 times in one turn.',
	},
	bulletswing: {
		num: -1604, name: 'Bullet Swing', type: 'Steel', category: 'Physical', basePower: 0, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		basePowerCallback(pokemon, target) {
			const times = Math.floor(pokemon.getStat('spe') / target.getStat('spe'));
			return [40, 60, 80, 120][times] || 150; // (a target without Speed: infinitely many times)
		},
		zMove: { basePower: 160 },
		maxMove: { basePower: 130 },
		desc: "The power of this move depends on (user's current Speed / target's current Speed), rounded down. Power is equal to 150 if the result is 4 or more, 120 if 3, 80 if 2, 60 if 1, 40 if less than 1.",
		shortDesc: 'More power the faster the user is than the target.',
	},
	freezingwater: {
		num: -1605, name: 'Freezing Water', type: 'Water', category: 'Special', basePower: 70, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 100, boosts: { atk: -1 } },
		desc: "Has a 100% chance to lower the target's Attack by 1 stage.",
		shortDesc: "100% chance to lower the target's Attack by 1.",
	},
	turbodrive: {
		num: -1606, name: 'Turbo Drive', type: 'Electric', category: 'Physical', basePower: 85, accuracy: 90, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'par' },
		desc: 'Has a 30% chance to paralyze the target.',
		shortDesc: '30% chance to paralyze the target.',
	},
};

const STONES = {
	tyranitaritearmira: { num: 4630, name: 'Tyranitarite Armira', of: 'Tyranitar-Armira', icon: 'tyranitarite' },
	sceptilitearmira: { num: 4631, name: 'Sceptilite Armira', of: 'Sceptile-Armira', icon: 'sceptilite' },
	garchompitearmira: { num: 4632, name: 'Garchompite Armira', of: 'Garchomp-Armira', icon: 'garchompite' },
	venusauritex: { num: 4633, name: 'Venusaurite X', of: 'Venusaur', into: 'Venusaur-Mega-X', icon: 'venusaurite' },
	blastoisinitex: { num: 4634, name: 'Blastoisinite X', of: 'Blastoise', into: 'Blastoise-Mega-X', icon: 'blastoisinite' },
	heliolite: { num: 4635, name: 'Heliolite', of: 'Heliolisk', icon: 'manectite' },
	laprasitedb: { num: 4636, name: 'Laprasite DB', of: 'Lapras', into: 'Lapras-Mega-DB', icon: 'blastoisinite' },
};

/** Moves with no entry in Dawn's data (test/partner.test.js). */
const DIFFERS = { bulletswing: true, freezingwater: true, turbodrive: true };

module.exports = { ABILITIES, MOVES, STONES, DIFFERS };
