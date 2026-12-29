'use strict';
/**
 * Rebalanced: what is changed in more than its numbers (those are in ruleset-rebalanced.json), and what it has that
 * Showdown does not (ruleset.js lays it into the mod gen9rebalanced).
 *
 * Credit: the Dawn / Chromatic server and the makers of SV Rebalanced, with its owner's OK. What everything does
 * is in the changelog its forum links; the code is ours. Where the changelog and the server's own numbers are not
 * the same, the numbers win (Snap Trap has 100 power, not 60). Read so:
 *   Frostbite        in place of freeze, wherever that comes from: 1/16 of max HP a turn, and special attacks do half.
 *                    Ice types can't have it. It is the status RP has as well (frostbite.js), which the client draws.
 *   Heavy Kicks      has no text anywhere. The moves it is for are marked as kicks, as those of Iron Fist are as
 *                    punches, and it has Iron Fist's rating: so it does what Iron Fist does, 1.2x.
 *   Steam Engine     Water and Fire moves do nothing to it, and it still has its six stages of Speed from them.
 *   Water Compaction the same with Water and its two stages of Defense.
 *   Mold Breaker's   Mycelium Might is no longer slow with status moves: the changelog calls it a clone.
 *   Illuminate       a clone of Compound Eyes, and so no longer sees past evasion.
 *   Teal Mask        1.1x for Ogerpon in its Teal Mask, as the other masks are here.
 */

const KICKS = 'This Pokemon\'s kicking moves have their power multiplied by 1.2.';

const ABILITIES = {
	heavykicks: {
		num: -2200, name: 'Heavy Kicks', rating: 3, flags: {},
		desc: KICKS, shortDesc: 'This Pokemon\'s kicking moves have 1.2x power.',
		onBasePowerPriority: 23,
		onBasePower(basePower, attacker, defender, move) {
			if (move.flags['kick']) return this.chainModify([4915, 4096]);
		},
	},
};

const MOVES = {
	stealthshards: {
		num: -2200, name: 'Stealth Shards', type: 'Steel', category: 'Physical', basePower: 65, accuracy: 90, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		target: 'adjacentFoe',
		self: {
			onHit(source) {
				for (const side of source.side.foeSidesWithConditions()) side.addSideCondition('gmaxsteelsurge');
			},
		},
		desc: 'If this move is successful, it sets up a hazard on the opposing side of the field, damaging each opposing Pokemon that switches in. Foes lose 1/32, 1/16, 1/8, 1/4, or 1/2 of their maximum HP, rounded down, based on their weakness to the Steel type. Can be removed as Stealth Rock can.',
		shortDesc: 'Sets a Steel-type Stealth Rock on the foe\'s side.',
	},
};

const ITEMS = Items => ({
	strikevest: {
		num: 4930, name: 'Strike Vest', spritenum: Items.assaultvest.spritenum, fling: { basePower: 80 },
		onModifyDefPriority: 1,
		onModifyDef() {
			return this.chainModify(1.5);
		},
		onDisableMove: Items.assaultvest.onDisableMove,
		desc: 'Holder\'s Defense is 1.5x, but it can only select damaging moves.', shortDesc: 'Holder\'s Defense is 1.5x, but it can only select damaging moves.',
	},
	rayquazite: {
		num: 4931, name: 'Rayquazite', spritenum: Items.salamencite.spritenum,
		megaStone: { Rayquaza: 'Rayquaza-Mega' }, itemUser: ['Rayquaza'],
		onTakeItem(item, source) {
			return source.baseSpecies.baseSpecies !== 'Rayquaza';
		},
		desc: 'If held by a Rayquaza, this item allows it to Mega Evolve in battle.', shortDesc: 'If held by a Rayquaza, this item allows it to Mega Evolve in battle.',
	},
	tealmask: {
		num: 4932, name: 'Teal Mask', spritenum: Items.wellspringmask.spritenum, fling: { basePower: 60 }, itemUser: ['Ogerpon'],
		onBasePowerPriority: 15,
		onBasePower(basePower, user) {
			if (user.baseSpecies.name === 'Ogerpon' || user.baseSpecies.name === 'Ogerpon-Teal-Tera') return this.chainModify(1.1);
		},
		onTakeItem(item, source) {
			return source.baseSpecies.baseSpecies !== 'Ogerpon';
		},
		desc: 'If held by an Ogerpon in its Teal Mask, its attacks have 1.1x power.', shortDesc: 'Ogerpon: 1.1x power attacks.',
	},
});

/** Changes with a text: { id: [{ fields }, shortDesc, desc if it says more] }. */
const text = ([row, shortDesc, desc = shortDesc]) => ({ ...row, shortDesc, desc });

const MOVE_CHANGES = {
	airslash: [{ secondary: { chance: 20, volatileStatus: 'flinch' } }, '20% chance to make the target flinch.'],
	behemothbash: [{ overrideOffensiveStat: 'def' }, 'Uses user\'s Def stat as Atk in damage calculation.', 'Damage is calculated using the user\'s Defense stat as its Attack, including stat stage changes. Other effects that modify the Attack stat are used as normal.'],
	bittermalice: [{ secondary: { chance: 30, status: 'frb' } }, '30% chance to frostbite the target.'],
	doubleironbash: [{ secondary: { chance: 20, volatileStatus: 'flinch' } }, 'Hits twice. 20% chance to make the target flinch.'],
	ironhead: [{ secondary: { chance: 20, volatileStatus: 'flinch' } }, '20% chance to make the target flinch.'],
	ivycudgel: [{ critRatio: 1 }, 'Type depends on user\'s form.', 'If the user is an Ogerpon holding a mask, this move\'s type is Water for the Wellspring Mask, Fire for the Hearthflame Mask and Rock for the Cornerstone Mask.'],
	lastrespects: [{
		basePowerCallback: undefined,
		onBasePower(basePower, pokemon) {
			if (pokemon.side.faintedLastTurn) return this.chainModify(2);
		},
	}, '2x power if an ally fainted last turn.', 'Power doubles if one of the user\'s party members fainted last turn.'],
	powdersnow: [{ secondary: null, status: 'frb' }, 'Frostbites the target.'],
	ragefist: [{ basePowerCallback: undefined, self: { boosts: { atk: -2 } } }, 'Lowers the user\'s Attack by 2.'],
	razorwind: [{ onTryMove: undefined }, 'High critical hit ratio.'],
	roaroftime: [{ self: undefined }, 'Cannot be selected two turns in a row.'],
	seedflare: [{ secondary: { chance: 30, boosts: { spd: -1 } } }, '30% chance to lower the target\'s Sp. Def by 1.'],
	spacialrend: [{ critRatio: undefined, willCrit: true }, 'Always results in a critical hit.', 'This move is always a critical hit unless the target is under the effect of Lucky Chant or has the Battle Armor or Shell Armor Abilities.'],
	spicyextract: [{ boosts: { spa: 1, spe: 1 } }, 'Raises the user\'s Sp. Atk and Speed by 1.'],
	terastarstorm: [{
		onModifyType(move, pokemon) {
			if (pokemon.species.name === 'Terapagos-Stellar' && pokemon.terastallized && pokemon.getStat('atk', false, true) > pokemon.getStat('spa', false, true)) move.category = 'Physical';
		},
	}, 'Stellar type. Terapagos-Stellar: hits both foes.'],
	triplekick: [{ basePowerCallback: (pokemon, target, move) => 20 * move.hit }, 'Hits 3 times. Each hit can miss, but power rises.', 'Hits three times. Power increases to 40 for the second hit and 60 for the third. This move checks accuracy for each hit, and the attack ends if the target avoids a hit.'],
	wickedtorque: [{ secondary: { chance: 30, volatileStatus: 'flinch' } }, '30% chance to make the target flinch.'],
	wildcharge: [{ recoil: [33, 100], secondary: { chance: 10, status: 'par' } }, 'Has 33% recoil. 10% chance to paralyze target.'],
	xscissor: [{ critRatio: 2 }, 'High critical hit ratio.'],
};


function patch({ Abilities, Moves, Items, Conditions }, change) {
	for (const [id, row] of Object.entries(MOVE_CHANGES)) Moves[id] = { ...Moves[id], ...text(row) };

	// Corrosive Gas is Knock Off, of the special side.
	Moves.corrosivegas = {
		...Moves.corrosivegas,
		onHit: undefined,
		onBasePower: Moves.knockoff.onBasePower,
		onAfterHit(target, source) {
			const item = target.takeItem();
			if (item) this.add('-enditem', target, item.name, '[from] move: Corrosive Gas', `[of] ${source}`);
		},
		desc: 'If the target is holding an item that can be removed from it, ignoring the Sticky Hold Ability, this move\'s power is multiplied by 1.5. If the user has not fainted, the target loses its held item.',
		shortDesc: '1.5x damage if foe holds an item. Removes item.',
	};
	Moves.direclaw = {
		...Moves.direclaw,
		secondary: {
			chance: 50,
			onHit(target, source) {
				target.trySetStatus(this.sample(['psn', 'par']), source);
			},
		},
		desc: 'Has a 50% chance to poison or paralyze the target.', shortDesc: '50% chance to poison or paralyze target.',
	};
	Moves.electroshot = {
		...Moves.electroshot,
		onTryMove(attacker, defender, move) {
			if (attacker.removeVolatile(move.id)) return;
			this.add('-prepare', attacker, move.name);
			if (['raindance', 'primordialsea'].includes(attacker.effectiveWeather())) {
				this.attrLastMove('[still]');
				this.addMove('-anim', attacker, move.name, defender);
				return;
			}
			if (!this.runEvent('ChargeMove', attacker, defender, move)) return;
			attacker.addVolatile('twoturnmove', defender);
			return null;
		},
		desc: 'This attack charges on the first turn and executes on the second. If the user is holding a Power Herb or the weather is Primordial Sea or Rain Dance, the move completes in one turn.',
		shortDesc: 'Charges turn 1, hits turn 2. No charge in rain.',
	};
	Moves.filletaway = {
		...Moves.filletaway,
		onTry(source) {
			if (source.hp <= source.maxhp / 3 || source.maxhp === 1) return false;
		},
		onHit(pokemon) {
			this.directDamage(pokemon.maxhp / 3);
		},
		desc: 'Raises the user\'s Attack, Special Attack, and Speed by 2 stages in exchange for the user losing 1/3 of its maximum HP, rounded down. Fails if the user would faint or if its Attack, Special Attack, and Speed stat stages would not change.',
		shortDesc: '+2 Attack, Sp. Atk, Speed for 1/3 user\'s max HP.',
	};

	change(Abilities, 'galewings', 'onModifyPriority', () => (priority, pokemon, target, move) => (move && move.type === 'Flying' ? priority + 1 : undefined));
	change(Abilities, 'gorillatactics', 'onModifyAtk', () => function (atk, pokemon) {
		if (!pokemon.volatiles['dynamax']) return this.chainModify(1.3);
	});
	change(Abilities, 'hadronengine', 'onModifySpA', () => function () {
		if (this.field.isTerrain('electricterrain')) return this.chainModify(1.2);
	});
	change(Abilities, 'orichalcumpulse', 'onModifyAtk', () => function (atk, pokemon) {
		if (['sunnyday', 'desolateland'].includes(pokemon.effectiveWeather())) return this.chainModify(1.2);
	});
	for (const [id, stat] of [['swordofruin', 'Def'], ['beadsofruin', 'SpD'], ['tabletsofruin', 'Atk'], ['vesselofruin', 'SpA']]) {
		const { name } = Abilities[id];
		const ruined = `ruined${stat}`;
		// (Whose stat it is comes first, in all four.)
		change(Abilities, id, `onAnyModify${stat}`, () => function (value, whose, other, move) {
			const holder = this.effectState.target;
			if (whose.hasAbility(name)) return;
			if (!move[ruined] || !move[ruined].hasAbility(name)) move[ruined] = holder;
			if (move[ruined] === holder) return this.chainModify(0.8);
		});
	}
	const immune = (id, types, boosts, more) => {
		Abilities[id] = {
			...Abilities[id], flags: { ...Abilities[id].flags, breakable: 1 },
			onDamagingHit: undefined,
			onTryHit(target, source, move) {
				if (target === source || !types.includes(move.type)) return;
				if (!this.boost(boosts)) this.add('-immune', target, `[from] ability: ${this.effect.name}`);
				return null;
			},
			...more,
		};
	};
	immune('steamengine', ['Water', 'Fire'], { spe: 6 }, {
		desc: 'This Pokemon is immune to Fire- and Water-type moves and raises its Speed by 6 stages when hit by one.', shortDesc: 'Speed +6 if hit by a Fire or Water move; Fire and Water immunity.',
	});
	immune('watercompaction', ['Water'], { def: 2 }, {
		desc: 'This Pokemon is immune to Water-type moves and raises its Defense by 2 stages when hit by one.', shortDesc: 'Defense +2 if hit by a Water move; Water immunity.',
	});
	const clone = (id, of) => {
		const { num, name, rating } = Abilities[id];
		Abilities[id] = { ...Abilities[of], num, name, rating };
	};
	clone('illuminate', 'compoundeyes');
	clone('myceliummight', 'moldbreaker');
	Abilities.myceliummight.onStart = function (pokemon) {
		this.add('-ability', pokemon, 'Mycelium Might');
	};
	const says = (table, texts) => {
		for (const [id, [shortDesc, desc = shortDesc]] of Object.entries(texts)) table[id] = { ...table[id], shortDesc, desc };
	};
	says(Abilities, {
		galewings: ['This Pokemon\'s Flying-type moves have their priority increased by 1.'],
		gorillatactics: ['This Pokemon\'s Attack is 1.3x, but it can only select the first move it executes.'],
		hadronengine: ['On switch-in, summons Electric Terrain. During Electric Terrain, Sp. Atk is 1.2x.'],
		orichalcumpulse: ['On switch-in, summons Sunny Day. During Sunny Day, Attack is 1.2x.'],
		swordofruin: ['Active Pokemon without this Ability have their Defense multiplied by 0.8.'],
		beadsofruin: ['Active Pokemon without this Ability have their Special Defense multiplied by 0.8.'],
		tabletsofruin: ['Active Pokemon without this Ability have their Attack multiplied by 0.8.'],
		vesselofruin: ['Active Pokemon without this Ability have their Special Attack multiplied by 0.8.'],
		illuminate: ['This Pokemon\'s moves have their accuracy multiplied by 1.3.'],
		myceliummight: ['This Pokemon\'s moves and their effects ignore the Abilities of other Pokemon.'],
		magmaarmor: ['This Pokemon cannot be frostbitten.', 'This Pokemon cannot be frostbitten. Gaining this Ability while frostbitten cures it.'],
	});

	for (const mask of ['wellspringmask', 'hearthflamemask', 'cornerstonemask']) {
		const { forcedForme } = Items[mask];
		Items[mask] = {
			...Items[mask],
			onBasePower(basePower, user) {
				if (user.baseSpecies.name.startsWith(forcedForme)) return this.chainModify(1.1);
			},
			desc: `If held by an ${forcedForme}, its attacks have 1.1x power.`, shortDesc: `${forcedForme}: 1.1x power attacks.`,
		};
	}
	Items.souldew = {
		...Items.souldew,
		onBasePower: undefined,
		onModifySpAPriority: 1,
		onModifySpA(spa, pokemon) {
			if ([380, 381].includes(pokemon.baseSpecies.num)) return this.chainModify(1.5);
		},
		onModifySpDPriority: 2,
		onModifySpD(spd, pokemon) {
			if ([380, 381].includes(pokemon.baseSpecies.num)) return this.chainModify(1.5);
		},
		desc: 'If held by a Latias or a Latios, its Special Attack and Special Defense are 1.5x.', shortDesc: 'If held by a Latias/Latios, its Sp. Atk and Sp. Def are 1.5x.',
	};

	// Frostbite for freeze: whatever froze gives frostbite, the status itself is frostbite.js's.
	require('./frostbite.js').conditions(Conditions);
	Conditions.frz = Conditions.frb;
	require('./frostbite.js').items(Items);
	Abilities.magmaarmor = {
		...Abilities.magmaarmor,
		onUpdate(pokemon) {
			if (pokemon.status !== 'frb') return;
			this.add('-activate', pokemon, 'ability: Magma Armor');
			pokemon.cureStatus();
		},
		onSetStatus(status) {
			return status.id === 'frb' ? false : undefined;
		},
	};
	for (const [id, move] of Object.entries(Moves)) {
		const list = move.secondaries || (move.secondary ? [move.secondary] : []);
		if (move.status !== 'frz' && !list.some(one => one.status === 'frz')) continue;
		const thaw = one => (one.status === 'frz' ? { ...one, status: 'frb' } : one);
		Moves[id] = { ...move, ...(move.status === 'frz' ? { status: 'frb' } : {}), ...(move.secondary ? { secondary: thaw(move.secondary) } : {}), ...(move.secondaries ? { secondaries: move.secondaries.map(thaw) } : {}) };
		const { chance } = list.find(one => one.status === 'frz') || {};
		if (chance && !MOVE_CHANGES[id] && list.length === 1) says(Moves, { [id]: [`${chance}% chance to frostbite the target.`] });
	}
	says(Moves, {
		freezedry: ['10% chance to frostbite. Super effective on Water.', 'Has a 10% chance to frostbite the target. This move\'s type effectiveness against Water is changed to be super effective no matter what this move\'s type is.'],
		icefang: ['10% chance to frostbite. 10% chance to flinch.', 'Has a 10% chance to frostbite the target and a 10% chance to make it flinch.'],
		triattack: ['20% chance to paralyze or burn or frostbite target.', 'Has a 20% chance to either burn, frostbite, or paralyze the target.'],
	});
}

/** For the client: an official move whose animation it has. */
const LIKE = { stealthshards: 'smartstrike' };

module.exports = { ABILITIES, MOVES, ITEMS, LIKE, patch };
