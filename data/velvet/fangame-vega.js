'use strict';
/**
 * Fangames: what Pokémon Vega has in its own format beyond partner-vega.js and the numbers in
 * fangame-vega.json: Magma Rush, which only Heatran has, and the effects of moves that are not those of the third
 * generation, or not as the section has them.
 *
 * Credit: Pokémon Vega (the Pokémon Vega Team, anonymous), in English by Dr. Akimbo and others; what a move does as the
 * move texts and the wiki of the game say it (pokemon-vega.fandom.com). The code is ours.
 *
 * It is a FireRed hack: the third generation, but a move is physical or special by itself, not by its type (the
 * .json), and moves up to the fifth are in it. Hidden Power is special whatever its type.
 * Where only "may" is said and no number: Icicle Punch 10%, as the section has it for its freeze.
 */

const MOVES = {
	magmarush: {
		num: -2329, name: 'Magma Rush', type: 'Fire', category: 'Physical', basePower: 130, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		secondary: { chance: 30, self: { boosts: { spe: 2 } } },
		desc: "Has a 30% chance to raise the user's Speed by 2 stages.", shortDesc: "30% chance to raise the user's Speed by 2.",
	},
};
/** The official move each is animated as (scripts/build-fangame.js). */
const LIKE = { magmarush: 'flareblitz' };

const chance = (percent, what) => ({ chance: percent, ...what });
const user = boosts => chance(70, { self: { boosts } });
const recoil = { recoil: [1, 4], desc: 'If the target lost HP, the user takes recoil damage equal to 1/4 the HP lost by the target, rounded half up, but not less than 1 HP.', shortDesc: 'Has 1/4 recoil.' };
/** What it changes in the effects of moves; their numbers are in the .json. */
const EFFECTS = {
	waterfall: { secondary: chance(20, { volatileStatus: 'flinch' }), desc: 'Has a 20% chance to make the target flinch.', shortDesc: '20% chance to make the target flinch.' },
	crunch: { secondary: chance(20, { boosts: { def: -1 } }), desc: "Has a 20% chance to lower the target's Defense by 1 stage.", shortDesc: "20% chance to lower the target's Defense by 1." },
	acid: { secondary: chance(10, { boosts: { spd: -1 } }), desc: "Has a 10% chance to lower the target's Special Defense by 1 stage.", shortDesc: "10% chance to lower the foe(s) Sp. Def by 1." },
	extremespeed: { priority: 2 },
	surf: { target: 'allAdjacent', shortDesc: 'Hits adjacent Pokemon. Double damage on Dive.' },
	doubleedge: recoil,
	bravebird: recoil,
	woodhammer: recoil,
	volttackle: {
		...recoil, secondary: chance(10, { status: 'par' }),
		desc: `Has a 10% chance to paralyze the target. ${recoil.desc}`, shortDesc: 'Has 1/4 recoil. 10% chance to paralyze target.',
	},
	// Those of its own that Dawn has otherwise.
	typhoon: {
		secondary: undefined, secondaries: [user({ def: 2 }), user({ spa: -2 }), user({ spd: 1 }), user({ spe: -1 }), user({ accuracy: -2 })],
		desc: "Has a 70% chance for each of these: to raise the user's Defense by 2 stages, to lower its Special Attack by 2, to raise its Special Defense by 1, to lower its Speed by 1, to lower its accuracy by 2.",
		shortDesc: 'User: 70% each: +2 Def, -2 SpA, +1 SpD, -1 Spe, -2 acc.',
	},
	novainferno: {
		flags: { mirror: 1 },
		desc: "Lowers the user's Speed, Defense, and Special Defense by 1 stage. Hits through Protect and Detect.",
		shortDesc: "Lowers user's Def, Sp. Def, Spe by 1. Hits Protect.",
	},
	iciclepunch: { secondary: chance(10, { boosts: { evasion: -1 } }), desc: "Has a 10% chance to lower the target's evasiveness by 1 stage.", shortDesc: "10% chance to lower the target's evasiveness by 1." },
	lifedrain: { drain: undefined, desc: 'Leaves the target with at least 1 HP.', shortDesc: 'Always leaves the target with at least 1 HP.' },
	iceboltwave: {
		secondary: undefined, secondaries: ['par', 'frz', 'brn'].map(status => chance(10, { status })),
		desc: 'Has a 10% chance to paralyze, a 10% chance to freeze and a 10% chance to burn the target.', shortDesc: '10% chance each to paralyze, freeze or burn.',
	},
	sharpshoot: { critModifier: 3, desc: 'A critical hit with this move deals 3x damage instead of 2x.', shortDesc: 'Critical hits deal 3x damage instead of 2x.' },
	raid: {
		secondary: chance(20, {
			onHit(target, source) {
				const status = { sunnyday: 'brn', raindance: 'par', sandstorm: 'psn', hail: 'frz' }[target.effectiveWeather()];
				if (status) target.trySetStatus(status, source);
			},
		}),
		desc: 'Has a 20% chance to burn the target in harsh sunlight, to paralyze it in rain, to poison it in a sandstorm, or to freeze it in hail. No additional effect without weather.',
		shortDesc: '20%: burn in sun, par in rain, psn in sand, freeze in hail.',
	},
	hiddenpower: {
		category: 'Special',
		onModifyMove(move, pokemon) { move.type = pokemon.hpType || 'Dark'; },
	},
};

/** Damage worked out when it is used, without a type or a critical hit, as the generation has it: but with this game's numbers. */
const later = (id, name, basePower) => ({
	onTry(source, target) {
		if (!target.side.addSlotCondition(target, 'futuremove')) return false;
		const move = { name, category: 'Special', flags: { metronome: 1, futuremove: 1 }, type: '???' };
		const damage = this.actions.getDamage(source, target, { ...move, basePower, willCrit: false }, true);
		Object.assign(target.side.slotConditions[target.position]['futuremove'], {
			duration: 3, move: id, source, moveData: { ...move, id, accuracy: 100, basePower: 0, damage, effectType: 'Move' },
		});
		this.add('-start', source, name);
		return null;
	},
});
/** Counter and Mirror Coat go by what the move is; to the generation Hidden Power is always physical. */
const back = (move, category) => ({
	...move,
	condition: {
		...move.condition,
		onDamage(damage, target, source, effect) {
			if (effect.effectType !== 'Move' || source.isAlly(target) || effect.category !== category) return;
			this.effectState.slot = source.getSlot();
			this.effectState.damage = 2 * damage;
		},
	},
});

function patch({ Moves }) {
	for (const [id, now] of Object.entries(EFFECTS)) Moves[id] = { ...Moves[id], ...now };
	for (const id of Object.keys(Moves)) if (/^hiddenpower./.test(id)) Moves[id] = { ...Moves[id], category: 'Special' };
	Object.assign(Moves, {
		futuresight: { ...Moves.futuresight, ...later('futuresight', 'Future Sight', 100) },
		doomdesire: { ...Moves.doomdesire, ...later('doomdesire', 'Doom Desire', 140) },
		counter: back(Moves.counter, 'Physical'),
		mirrorcoat: back(Moves.mirrorcoat, 'Special'),
	});
}

module.exports = { MOVES, LIKE, patch };
