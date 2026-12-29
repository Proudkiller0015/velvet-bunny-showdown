'use strict';
/**
 * Partner: what the Pokemon of Pokémon Radical Red use that Showdown does not have (partner.js lays it into the
 * section's dex): its Sevii forms, the Megas it has in place of Gigantamax, and Chillet, 40 in all.
 *
 * Credit: Pokémon Radical Red by soupercell, koala4 and their team; stats, learnsets and sprites from what the
 * Dawn / Chromatic server has public, with its owner's OK, and the sprites of thirteen Sevii forms and Chillet
 * from the Radical Red Pokédex (github.com/JwowSquared/Radical-Red-Pokedex). The code is ours: Dawn's texts
 * and the game's own Pokédex say what each does.
 *
 *   Parasitic Waste  an attack that can poison: any with a chance of it, and Dire Claw. One that drains already
 *                    drains what it did.
 *   ORAORAORAORA     where Parental Bond would strike twice, and so not a move that hits several times already.
 *   Mountaineer      Showdown's own (it is a CAP ability), as Dawn's text has it: Stealth Rock never, a Rock move
 *                    only on the turn it comes in. In the game it is immune to Rock moves for good.
 *   Draco Barrage    neutral to Fairy types, not super effective or resisted. Its recoil is a third.
 */

const ABILITIES = {
	oraoraoraora: {
		num: -1500,
		name: 'ORAORAORAORA',
		rating: 4,
		flags: {},
		desc: "This Pokemon's punching moves hit twice, the second time with half the power. Does not affect moves that hit more than once or need a turn to charge.",
		shortDesc: "This Pokemon's punching moves hit twice, with the second hit at half power.",
		onPrepareHit(source, target, move) {
			if (!move.flags['punch'] || move.category === 'Status' || move.multihit || move.flags['noparentalbond'] || move.flags['charge'] || move.flags['futuremove'] || move.spreadHit || move.isZ || move.isMax) return;
			move.multihit = 2;
			move.multihitType = 'oraoraoraora';
		},
		onBasePowerPriority: 7,
		onBasePower(basePower, source, target, move) {
			if (move.multihitType === 'oraoraoraora' && move.hit > 1) return this.chainModify(0.5);
		},
	},
	parasiticwaste: {
		num: -1501,
		name: 'Parasitic Waste',
		rating: 2.5,
		flags: {},
		desc: "This Pokemon's attacks that have a chance to poison or badly poison the target also heal it by 1/2 of the HP lost by the target, rounded half up.",
		shortDesc: 'Attacks that can poison also heal for 50% of the damage dealt.',
		onModifyMove(move) {
			if (move.category === 'Status' || move.drain) return;
			const effects = [...(move.secondaries || []), move];
			if (move.id === 'direclaw' || effects.some(effect => ['psn', 'tox'].includes(effect.status))) move.drain = [1, 2];
		},
	},
	selfsufficient: {
		num: -1502,
		name: 'Self Sufficient',
		rating: 3,
		flags: {},
		desc: 'At the end of every turn, this Pokemon restores 1/16 of its maximum HP, rounded down.',
		shortDesc: 'At the end of every turn, this Pokemon restores 1/16 of its max HP.',
		onResidualOrder: 28,
		onResidualSubOrder: 2,
		onResidual(pokemon) {
			this.heal(pokemon.baseMaxhp / 16);
		},
	},
};

const MOVES = {
	darkhole: {
		num: -1500, name: 'Dark Hole', type: 'Dark', category: 'Special', basePower: 100, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1, bypasssub: 1 },
		secondary: { chance: 40, status: 'slp' },
		desc: 'Has a 40% chance to cause the target to fall asleep. Hits through a substitute.',
		shortDesc: '40% chance to inflict sleep, bypasses substitute.',
	},
	dracobarrage: {
		num: -1501, name: 'Draco Barrage', type: 'Dragon', category: 'Special', basePower: 100, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		recoil: [1, 3],
		ignoreImmunity: { Dragon: true },
		desc: "This move becomes a physical attack if the user's Attack is greater than its Special Attack, including stat stage changes. If the target lost HP, the user takes recoil damage equal to 33% the HP lost by the target, rounded half up, but not less than 1 HP. This move can hit Fairy-type Pokemon.",
		shortDesc: "Physical if user's Atk > Sp. Atk. Has 33% recoil. Ignores immunities.",
		onModifyMove(move, pokemon) {
			if (pokemon.getStat('atk', false, true) > pokemon.getStat('spa', false, true)) move.category = 'Physical';
		},
	},
};

const megarr = (num, of, icon, name) => ({ num, name: `${name} RR`, of, into: `${of}-Mega-RR`, icon });
const STONES = {
	alcremiterr: megarr(4530, 'Alcremie', 'altarianite', 'Alcremite'),
	appletuniterr: megarr(4531, 'Appletun', 'sceptilite', 'Appletunite'),
	butterfriterr: megarr(4532, 'Butterfree', 'beedrillite', 'Butterfrite'),
	centiskiterr: megarr(4533, 'Centiskorch', 'blazikenite', 'Centiskite'),
	centiskitesevii: { num: 4534, name: 'Centiskite Sevii', of: 'Centiskorch-Sevii', icon: 'garchompite' },
	coalossiterr: megarr(4535, 'Coalossal', 'cameruptite', 'Coalossite'),
	copperajiterr: megarr(4536, 'Copperajah', 'steelixite', 'Copperajite'),
	drednawiterr: megarr(4537, 'Drednaw', 'swampertite', 'Drednawite'),
	flappliterr: megarr(4538, 'Flapple', 'scizorite', 'Flapplite'),
	garbodoriterr: megarr(4539, 'Garbodor', 'venusaurite', 'Garbodorite'),
	kingleriterr: megarr(4540, 'Kingler', 'charizarditey', 'Kinglerite'),
	laprasiterr: megarr(4541, 'Lapras', 'blastoisinite', 'Laprasite'),
	machampiterr: { num: 4542, name: 'Machampite RR', of: 'Machamp', into: 'Machamp-RR-Mega', icon: 'galladite' },
	orbeetliterr: megarr(4543, 'Orbeetle', 'medichamite', 'Orbeetlite'),
	sandaconditerr: megarr(4544, 'Sandaconda', 'tyranitarite', 'Sandacondite'),
	snorlaxiterr: megarr(4545, 'Snorlax', 'abomasite', 'Snorlaxite'),
	toxtricititerr: megarr(4546, 'Toxtricity', 'manectite', 'Toxtricitite'),
};

/** Schooling knows Wishiwashi by name: the Sevii one schools up into its own form. Mountaineer is no longer only CAP's. */
function patch({ Abilities }, change) {
	Abilities.mountaineer = { ...Abilities.mountaineer, isNonstandard: null };
	for (const key of ['onStart', 'onResidual']) {
		change(Abilities, 'schooling', key, own => function (pokemon) {
			if (pokemon.baseSpecies.id !== 'wishiwashisevii') return own.call(this, pokemon);
			if (pokemon.level < 20 || pokemon.transformed || !pokemon.hp) return;
			const into = pokemon.hp > pokemon.maxhp / 4 ? 'Wishiwashi-Sevii-School' : 'Wishiwashi-Sevii';
			if (pokemon.species.name !== into) pokemon.formeChange(into);
		});
	}
}

module.exports = { ABILITIES, MOVES, STONES, patch };
