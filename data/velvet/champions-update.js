'use strict';
/**
 * Pokemon Champions' first balance update (announced 17-18 Nov 2026, live in the game on 2 Dec 2026),
 * brought to RP by the owner on 18 Nov 2026: "add the new regulation update buffs without the
 * nerfs/downsides". The official Champions formats get it from Showdown when Showdown does.
 *
 *   Moves      Screech, Steel Wing, Metal Sound and Frost Breath: 100% accuracy.
 *              Rock Slide: 95% accuracy. Champions also cut its flinch chance to 20%; RP keeps 30%
 *              (the owner: "like rockslide 95 accuracy without nerfing flinch").
 *   Abilities  Flash Fire: the Fire boost lasts through Mega Evolution.
 *              Stalwart: also hits through Substitute (it already ignored redirection).
 *   Learners   LEARNS below, exactly the update's list; balance-patch-1.js buildBuffs hands them out.
 *
 * Regulation M-D (Champions v1.3.0, live 2 Dec 2026), owner the same day: "add buffs" (its buffs, not
 * its nerfs: Dondozo and the Rock Slide flinch stay as they are here).
 *   Abilities  Toxic Boost: 2x physical power while poisoned (was 1.5x), and bad poison stays at its first
 *              turn's 1/16 instead of growing (the owner, 2 Dec 2026).
 *              Special Order (new): +1 Sp. Atk on entry. It is Mega Tatsugiri's ability, replacing
 *              Commander, which does nothing in singles. Mega Heatran's Water Compaction is the same as
 *              the owner's 26 Nov call (unnerfs.js).
 *
 * The RP Draft stays on its frozen season data (velvet-draft-s1).
 */

const ACCURACY = { screech: 100, steelwing: 100, metalsound: 100, frostbreath: 100, rockslide: 95 };

exports.moves = (data) => {
	for (const [id, accuracy] of Object.entries(ACCURACY)) {
		if (data[id]) data[id] = { ...data[id], accuracy };
	}
	return data;
};

exports.abilities = (data) => {
	if (data.toxicboost) {
		data.toxicboost = {
			...data.toxicboost,
			onBasePower(basePower, attacker, defender, move) {
				if ((attacker.status === 'psn' || attacker.status === 'tox') && move.category === 'Physical') {
					return this.chainModify(2);
				}
			},
			// Badly poisoned: the first turn's 1/16 every turn, never more.
			onDamage(damage, target, source, effect) {
				if (effect && effect.id === 'tox') return this.clampIntRange(target.baseMaxhp / 16, 1);
			},
			shortDesc: "While poisoned, physical attacks have 2x power. Bad poison doesn't worsen.",
			desc: "While this Pokemon is poisoned, the power of its physical attacks is doubled. If it is badly poisoned, it loses 1/16 of its maximum HP each turn, as on the first turn, instead of more each turn.",
		};
	}
	data.specialorder = {
		onStart(pokemon) {
			this.boost({ spa: 1 }, pokemon);
		},
		flags: {},
		name: "Special Order",
		rating: 4,
		num: 320,
		shortDesc: "On switch-in or Mega Evolution, this Pokemon's Sp. Atk is raised by 1 stage.",
		desc: "On switch-in, or when it Mega Evolves, this Pokemon's Special Attack is raised by 1 stage.",
	};
	if (data.flashfire) {
		const flashfire = data.flashfire;
		const boost = function (/** @type {number} */ stat, /** @type {any} */ attacker, /** @type {any} */ defender, /** @type {any} */ move) {
			// The boost an earlier form kept (onEnd below) counts as well as the ability itself.
			if (move.type === 'Fire' && (attacker.hasAbility('flashfire') || this.effectState.carried)) {
				this.debug('Flash Fire boost');
				return this.chainModify(1.5);
			}
		};
		data.flashfire = {
			...flashfire,
			onEnd(pokemon) {
				// Mega Evolution: formeChange has already made the species the Mega and is replacing the ability
				// (the base ability is still Flash Fire). The boost stays, as in Champions.
				if (pokemon.species.isMega && pokemon.baseAbility === 'flashfire' && pokemon.volatiles['flashfire']) {
					pokemon.volatiles['flashfire'].carried = true;
					return;
				}
				pokemon.removeVolatile('flashfire');
			},
			condition: {
				...flashfire.condition,
				onModifyAtk: boost,
				onModifySpA: boost,
			},
			shortDesc: "This Pokemon's Fire attacks do 1.5x damage if hit by one Fire move; Fire immunity. Kept after Mega Evolution.",
			desc: "This Pokemon is immune to Fire-type moves. The first time it is hit by a Fire-type move, its attacking stat is multiplied by 1.5 while using a Fire-type attack as long as it remains active and has this Ability. If this Pokemon Mega Evolves, the boost stays. If this Pokemon is frozen, it cannot be defrosted by Fire-type attacks.",
		};
	}
	if (data.stalwart) {
		const stalwart = data.stalwart;
		data.stalwart = {
			...stalwart,
			onModifyMove(move, pokemon, target) {
				if (stalwart.onModifyMove) stalwart.onModifyMove.call(this, move, pokemon, target);
				// Through Substitute only: not through screens, as Infiltrator would be.
				move.flags = { ...move.flags, bypasssub: 1 };
			},
			shortDesc: "This Pokemon's moves ignore redirection and the target's Substitute.",
			desc: "This Pokemon's moves cannot be redirected to a different target by any effect, and they hit the target through its Substitute.",
		};
	}
	return data;
};

/** Mega Tatsugiri: Special Order, as in Regulation M-D. */
const SPECIES_ABILITIES = {
	tatsugiricurlymega: { 0: 'Special Order' },
	tatsugiridroopymega: { 0: 'Special Order' },
	tatsugiristretchymega: { 0: 'Special Order' },
};

exports.pokedex = (data) => {
	for (const [id, abilities] of Object.entries(SPECIES_ABILITIES)) {
		if (data[id]) data[id] = { ...data[id], abilities: { ...abilities } };
	}
	return data;
};

/** Who learns what, exactly as the update lists it. */
exports.LEARNS = {
	psychup: [
		'alakazam', 'starmie', 'mrmime', 'mawile', 'altaria', 'castform', 'absol', 'roserade', 'weavile',
		'rotom', 'rotomheat', 'rotomwash', 'rotomfrost', 'rotomfan', 'rotommow',
		'liepard', 'musharna', 'audino', 'cofagrigus', 'slurpuff', 'drampa', 'annihilape',
	],
	slackoff: ['emboar'],
	roost: ['beedrill', 'hydreigon'],
	tailwind: ['emolga'],
	wonderroom: ['umbreon'],
	playrough: ['vaporeon', 'jolteon', 'flareon', 'espeon', 'umbreon', 'leafeon', 'glaceon'],
};

exports.CHANGED_MOVES = Object.keys(ACCURACY);
exports.CHANGED_ABILITIES = ['flashfire', 'stalwart', 'toxicboost'];
exports.NEW_ABILITIES = ['specialorder'];
exports.CHANGED_SPECIES = Object.keys(SPECIES_ABILITIES);
