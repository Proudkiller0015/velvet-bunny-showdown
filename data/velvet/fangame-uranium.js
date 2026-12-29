'use strict';
/**
 * Partner: Fangame: what Pokémon Uranium has in its own format beyond partner-uranium.js and the numbers in
 * fangame-uranium.json: the three sea monsters' own moves and abilities, sleep of up to six turns, Rest, Sleep Talk and Aftermath as they are in the game, and
 * its two type-changing abilities with the sixth generation's power.
 *
 * Credit: Pokémon Uranium (~JV~, Involuntary-Twitch and the Uranium team). Ported from the gen6uranium and
 * gen9uranium mods of Pokéathlon (github.com/pokeathlon/pokemon-showdown), under the MIT License
 * (partner-licenses.txt).
 */

/** Their strongest moves fail for a team of two or three of them. */
const alone = name => function (target, source) {
	const monsters = source.side.pokemon.filter(ally => ['baitatao', 'leviathao', 'krakanao'].includes(ally.baseSpecies.id));
	if (monsters.length < 2) return;
	this.add('-fail', source, `move: ${name}`);
	this.hint('This move fails if you have more than one of Baitatao, Leviathao and Krakanao in your team.');
	this.attrLastMove('[still]');
	return null;
};
const ALONE = ' Fails if the user\'s team has more than one of Baitatao, Leviathao and Krakanao.';
const FLAGS = { protect: 1, mirror: 1, metronome: 1 };

const MOVES = {
	vaporize: {
		num: -2302, name: 'Vaporize', type: 'Fire', category: 'Special', basePower: 100, accuracy: 95, pp: 10, flags: FLAGS,
		desc: `Super effective on Water types.${ALONE}`, shortDesc: 'Super effective on Water.',
		onTryHit: alone('Vaporize'),
		onEffectiveness(typeMod, target, type) {
			if (type === 'Water') return 1;
		},
	},
	oceanswrath: {
		num: -2303, name: "Ocean's Wrath", type: 'Water', category: 'Special', basePower: 100, accuracy: 75, pp: 15, flags: FLAGS,
		volatileStatus: 'partiallytrapped',
		desc: `Prevents the target from switching for four or five turns (seven if the user is holding Grip Claw) and takes 1/8 of its maximum HP (1/6 with Binding Band) at the end of each.${ALONE}`,
		shortDesc: 'Traps and damages the target for 4-5 turns.',
		onTryHit: alone("Ocean's Wrath"),
	},
	glacialspear: {
		num: -2304, name: 'Glacial Spear', type: 'Ice', category: 'Physical', basePower: 100, accuracy: 95, pp: 10, flags: FLAGS,
		ignoreAbility: true, willCrit: true,
		desc: `Ends Reflect and Light Screen on the target's side before the damage is calculated. Always a critical hit. Ignores the target's Ability.${ALONE}`,
		shortDesc: 'Destroys screens, always crits, ignores abilities.',
		onTryHit(target, source) {
			if (alone('Glacial Spear').call(this, target, source) === null) return null;
			for (const screen of ['reflect', 'lightscreen', 'auroraveil']) target.side.removeSideCondition(screen);
		},
	},
	engulf: {
		num: -2305, name: 'Engulf', type: 'Dark', category: 'Physical', basePower: 100, accuracy: 95, pp: 10, flags: { ...FLAGS, contact: 1 },
		secondary: { chance: 100, boosts: { def: -1, evasion: -1 } },
		desc: `Has a 100% chance to lower the target's Defense and evasiveness by 1 stage.${ALONE}`,
		shortDesc: "100% to lower the target's Def. and Evasion by 1.",
		onTryHit: alone('Engulf'),
	},
};
/** The official move each is animated as (scripts/build-fangame.js). */
const LIKE = { vaporize: 'steameruption', oceanswrath: 'whirlpool', glacialspear: 'iciclecrash', engulf: 'crunch' };

const ABILITIES = {
	scaleburst: {
		num: -2302, name: 'Scale Burst', rating: 3, flags: {},
		desc: 'When an attack brings this Pokemon from more than 1/3 of its maximum HP to 1/3 or less, its Attack, Special Attack and Speed are raised by 1 stage and its Defense and Special Defense lowered by 1.',
		shortDesc: "At 1/3 or less of its max HP: +1 Atk, SpA, Spe and -1 Def, SpD.",
		onAfterMoveSecondary(target, source, move) {
			if (!source || source === target || !target.hp || !move.totalDamage) return;
			const last = target.getLastAttackedBy();
			if (!last) return;
			const damage = move.multihit ? move.totalDamage : last.damage;
			if (target.hp <= target.maxhp / 3 && target.hp + damage > target.maxhp / 3) this.boost({ atk: 1, spa: 1, spe: 1, def: -1, spd: -1 }, target, target);
		},
	},
	colossalresilience: {
		num: -2303, name: 'Colossal Resilience', rating: 4, flags: { breakable: 1 },
		desc: 'This Pokemon receives 1/2 damage from special attacks.', shortDesc: 'This Pokemon receives 1/2 damage from special attacks.',
		onSourceModifyDamage(damage, source, target, move) {
			if (move.category === 'Special') return this.chainModify(0.5);
		},
	},
	tentaclesnare: {
		num: -2304, name: 'Tentacle Snare', rating: 4, flags: {},
		desc: "This Pokemon's contact moves lower the target's Speed by 1 stage.", shortDesc: "This Pokemon's contact moves lower the foe's Speed by 1 stage.",
		onSourceDamagingHit(damage, target, source, move) {
			if (!this.checkMoveMakesContact(move, source, target, true)) return;
			this.add('-ability', source, 'Tentacle Snare');
			this.boost({ spe: -1 }, target, source, null, true);
		},
	},
};

function patch({ Conditions, Moves, Abilities, Items }, change) {
	change(Conditions, 'slp', 'onStart', own => function (target, ...rest) {
		own.call(this, target, ...rest);
		this.effectState.startTime = this.effectState.time = this.random(2, 8);
	});
	// Rest called by Sleep Talk heals again and starts the sleep anew.
	change(Moves, 'rest', 'onTry', own => function (source, ...rest) {
		if (source.status === 'slp' && source.hp < source.maxhp) return;
		return own.call(this, source, ...rest);
	});
	change(Moves, 'rest', 'onHit', own => function (target, source, move) {
		if (target.status !== 'slp') return own.call(this, target, source, move);
		this.add('-status', target, 'slp', '[from] move: Rest');
		Object.assign(target.statusState, { time: 3, startTime: 3, source: target });
		this.heal(target.maxhp);
	});
	Moves.rest = { ...Moves.rest, shortDesc: 'User sleeps 2 turns and restores HP and status. Works by Sleep Talk.', desc: 'The user falls asleep for the next two turns and restores all of its HP, curing itself of any non-volatile status condition in the process. If Sleep Talk calls it, the user is healed and sleeps two turns more.' };
	// Not for one bound to a move, by a Choice item or an Encore.
	Moves.sleeptalk = {
		...Moves.sleeptalk, flags: { failencore: 1, nosleeptalk: 1, nosketch: 1 },
		onTryHit(pokemon) {
			return !pokemon.volatiles['choicelock'] && !pokemon.volatiles['encore'];
		},
		desc: 'One of the user\'s known moves, besides this move, is selected for use at random. Fails if the user is not asleep, or if it is held to one move by a Choice item or Encore.',
		shortDesc: 'User must be asleep. Uses another known move. Fails with a Choice item.',
	};
	Abilities.aftermath = {
		...Abilities.aftermath,
		onDamagingHit(damage, target, source, move) {
			if (this.checkMoveMakesContact(move, source, target, true)) this.damage(source.baseMaxhp / 4, source, target);
		},
		desc: 'Pokemon making contact with this Pokemon lose 1/4 of their maximum HP, rounded down, whether it faints or not.',
		shortDesc: 'Pokemon making contact with this Pokemon lose 1/4 of their max HP.',
	};
	for (const id of ['atomizate', 'energizate']) {
		const { desc, shortDesc } = Abilities[id];
		Abilities[id] = {
			...Abilities[id], desc: desc.replace('1.2', '1.3'), shortDesc: shortDesc.replace('1.2', '1.3'),
			onBasePower(basePower, pokemon, target, move) {
				if (move.typeChangerBoosted === this.effect) return this.chainModify([5325, 4096]);
			},
		};
	}
	// Nuclear moves are for Nuclear types: Ratsy does not sketch them.
	for (const id in Moves) if (Moves[id].type === 'Nuclear') Moves[id] = { ...Moves[id], flags: { ...Moves[id].flags, nosketch: 1 } };
	// The Stick is Barand's here.
	Items.stick = {
		...Items.stick, itemUser: ['Barand', 'Barand-Nuclear'],
		onModifyCritRatio(critRatio, user) {
			if (/^Barand(-|$)/.test(user.baseSpecies.baseSpecies)) return critRatio + 2;
		},
		desc: "If held by a Barand, its critical hit ratio is raised by 2 stages.", shortDesc: "If held by a Barand, its critical hit ratio is raised by 2 stages.",
	};
}

module.exports = { ABILITIES, MOVES, LIKE, patch };
