'use strict';
/**
 * Partner: the Pokemon that belong to no fan game, and what they use that Showdown does not have (partner.js
 * lays it into the section's dex). Four that the Dawn / Chromatic server made for formats of its own: Greendon,
 * Yellogre and Meta Knight-Brawl for its Rebalanced, Calyrex-Snail for its GPT.
 *
 * Credit: the Dawn / Chromatic server, with its owner's OK. Meta Knight is Nintendo's and HAL Laboratory's
 * (Masahiro Sakurai). There are no texts for any of this, only its numbers; the code and the readings are ours:
 *   As One (Wo-Chien)   Unnerve and the Ability of the Pokemon ridden, as with Glastrier and Spectrier:
 *                       Wo-Chien's Tablets of Ruin.
 *   Curse Of The Overgrown Shrine   hits every foe and leaves Grassy Terrain. Its target there is "all", field
 *                       and user included, as for a move that does no damage. Magic Bounce sends it back.
 *   Shuttle Loop        never misses, and no protection stops it: its flags leave that out.
 */

const ABILITIES = {
	asonewochien: {
		num: -1802,
		name: 'As One (Wo-Chien)',
		rating: 3.5,
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1 },
		desc: 'While this Pokemon is active, it prevents opposing Pokemon from using their Berries, and Pokemon without this Ability or Tablets of Ruin have their Attack multiplied by 0.75.',
		shortDesc: 'The combination of Unnerve and Tablets of Ruin.',
		onSwitchInPriority: 1,
		onStart(pokemon) {
			if (this.effectState.unnerved) return;
			this.add('-ability', pokemon, 'As One');
			this.add('-ability', pokemon, 'Unnerve');
			this.add('-ability', pokemon, 'Tablets of Ruin');
			this.effectState.unnerved = true;
		},
		onEnd() {
			this.effectState.unnerved = false;
		},
		onFoeTryEatItem() {
			return !this.effectState.unnerved;
		},
		onAnyModifyAtk(atk, source, target, move) {
			if (source.hasAbility(['As One (Wo-Chien)', 'Tablets of Ruin'])) return;
			move.ruinedAtk ||= this.effectState.target;
			if (move.ruinedAtk === this.effectState.target) return this.chainModify(0.75);
		},
	},
};

const MOVES = {
	curseoftheovergrownshrine: {
		num: -1800, name: 'Curse Of The Overgrown Shrine', type: 'Grass', category: 'Special', basePower: 100, accuracy: 100, pp: 10,
		flags: { protect: 1, reflectable: 1, nonsky: 1, metronome: 1 },
		target: 'allAdjacentFoes',
		terrain: 'grassyterrain',
		desc: 'If this move is successful, the terrain becomes Grassy Terrain.',
		shortDesc: 'Summons Grassy Terrain.',
	},
	greendonstrike: {
		num: -1801, name: 'Greendon Strike', type: 'Grass', category: 'Physical', basePower: 70, accuracy: 100, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		selfSwitch: true,
		desc: 'If this move is successful and the user has not fainted, the user switches out even if it is trapped and is replaced immediately by a selected party member. The user does not switch out if there are no unfainted party members, or if the target switched out using an Eject Button or through the effect of the Emergency Exit or Wimp Out Abilities.',
		shortDesc: 'User switches out after damaging the target.',
	},
	shuttleloop: {
		num: -1802, name: 'Shuttle Loop', type: 'Steel', category: 'Physical', basePower: 150, accuracy: true, pp: 5,
		flags: { mirror: 1, metronome: 1, slicing: 1 },
		desc: 'This move does not check accuracy. Protect and moves like it do not stop it.',
		shortDesc: 'Never misses. Hits through protection.',
	},
	yellogreblast: {
		num: -1803, name: 'Yellogre Blast', type: 'Electric', category: 'Special', basePower: 90, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 20, status: 'par' },
		desc: 'Has a 20% chance to paralyze the target.',
		shortDesc: '20% chance to paralyze the target.',
	},
};

/** What is not as Dawn's data has it. */
const DIFFERS = { curseoftheovergrownshrine: ['target'] };

/** Its own Attack is safe from Wo-Chien's Tablets of Ruin, as another holder's is. */
function patch({ Abilities }, change) {
	change(Abilities, 'tabletsofruin', 'onAnyModifyAtk', own => function (atk, source, ...rest) {
		return source.hasAbility('As One (Wo-Chien)') ? undefined : own.call(this, atk, source, ...rest);
	});
}

module.exports = { ABILITIES, MOVES, DIFFERS, patch };
