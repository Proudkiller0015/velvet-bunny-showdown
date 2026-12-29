'use strict';
/**
 * Partner: Fangame: what Pokémon Blazing Emerald has in its own format beyond partner-blazingemerald.js and the
 * numbers in fangame-blazingemerald.json: the seven moves and nine abilities only its official Pokemon have, and
 * what it changes in the effects of official moves and abilities.
 *
 * Credit: Pokémon Blazing Emerald by Struedelmuffin; the effects as its public spreadsheet (by TheWiserLemon) and
 * its wiki (pokemon-blazing-emerald.fandom.com) describe them. The code is ours.
 *
 * Its names for what is official are not taken over: Regalia is Pixilate, Glacialize Refrigerate, Air Control
 * Aerilate, Charged Wool Galvanize, Power Fist Iron Fist, Nefarious Prankster, Visionary Scrappy, Symbios
 * Symbiosis, Drain Kiss Draining Kiss. Salvo has no text there: Siege Drive, as the projectiles it is named for.
 * Insatiable says "more" and no number: half again, as its other abilities for a kind of move.
 */

const FLAGS = { protect: 1, mirror: 1, metronome: 1 };
const CONTACT = { ...FLAGS, contact: 1 };

const MOVES = {
	beguile: {
		num: -2306, name: 'Beguile', type: 'Fairy', category: 'Physical', basePower: 60, accuracy: 100, pp: 10, flags: CONTACT,
		desc: 'The target faints if it is infatuated.', shortDesc: 'KOes the target if it is infatuated.',
		onModifyMove(move, pokemon, target) {
			if (target && target.volatiles['attract']) move.damageCallback = (source, victim) => victim.hp;
		},
	},
	starstormbe: {
		num: -2307, name: 'Starstorm-BE', type: 'Fairy', category: 'Special', basePower: 110, accuracy: 100, pp: 5, flags: { mirror: 1, metronome: 1 },
		desc: 'Hits through Protect, Detect and the like.', shortDesc: 'Bypasses protection.',
	},
	audacity: {
		num: -2308, name: 'Audacity', type: 'Fighting', category: 'Status', basePower: 0, accuracy: true, pp: 5, flags: { snatch: 1 }, target: 'self',
		desc: "Raises the user's Attack and Speed by 2 stages and its evasiveness by 6. The user faints in three turns, as by Perish Song. Fails if it is already going to.",
		shortDesc: 'User: +2 Atk and Spe, +6 evasion. Faints in 3 turns.',
		onTryHit(target) {
			return !target.volatiles['perishsong'];
		},
		onHit(target) {
			this.boost({ atk: 2, spe: 2, evasion: 6 }, target, target);
			target.addVolatile('perishsong');
			this.add('-start', target, 'perish3', '[silent]');
		},
	},
	pummel: {
		num: -2309, name: 'Pummel', type: 'Fighting', category: 'Physical', basePower: 90, accuracy: 100, pp: 10, flags: { ...CONTACT, punch: 1 },
		secondary: { chance: 10, self: { boosts: { atk: 1 } } },
		desc: "Has a 10% chance to raise the user's Attack by 1 stage.", shortDesc: "10% chance to raise the user's Attack by 1.",
	},
	taiga: {
		num: -2310, name: 'Taiga', type: 'Ice', category: 'Physical', basePower: 120, accuracy: 95, pp: 5, flags: CONTACT, critRatio: 2,
		desc: 'Has a higher chance for a critical hit.', shortDesc: 'High critical hit ratio.',
	},
	twirlenade: {
		num: -2311, name: 'Twirlenade', type: 'Normal', category: 'Status', basePower: 0, accuracy: true, pp: 5, flags: { snatch: 1, dance: 1 }, target: 'self',
		boosts: { spe: 2, evasion: 1 }, volatileStatus: 'confusion',
		desc: "Raises the user's Speed by 2 stages and its evasiveness by 1, and confuses it.", shortDesc: 'User: +2 Speed, +1 evasion, confused.',
	},
	replicate: {
		num: -2312, name: 'Replicate', type: 'Psychic', category: 'Status', basePower: 0, accuracy: true, pp: 1, noPPBoosts: true,
		flags: { bypasssub: 1, failencore: 1, nosleeptalk: 1, noassist: 1, failcopycat: 1, failmimic: 1, failinstruct: 1, nosketch: 1 },
		desc: 'This move is replaced for the rest of the battle by the last move the target used, with its full PP. Fails if the user knows that move or is transformed, or if the target has not moved.',
		shortDesc: 'Becomes the last move the target used.',
		onHit(target, source) {
			const move = target.lastMove;
			const at = source.moves.indexOf('replicate');
			if (source.transformed || !move || at < 0 || source.moves.includes(move.id) || move.flags['nosketch']) return false;
			const slot = { move: move.name, id: move.id, pp: move.pp, maxpp: move.pp, target: move.target, disabled: false, used: false };
			source.moveSlots[at] = source.baseMoveSlots[at] = slot;
			this.add('-activate', source, 'move: Sketch', move.name);
		},
	},
};
/** The official move each is animated as (scripts/build-fangame.js). */
const LIKE = { beguile: 'playrough', starstormbe: 'moonblast', audacity: 'swordsdance', pummel: 'closecombat', taiga: 'iciclecrash', twirlenade: 'teeterdance', replicate: 'sketch' };

/** An ability that gives some moves half again their power. */
const stronger = (num, name, which, says) => ({
	num, name, rating: 3, flags: {},
	desc: `${says} have their power multiplied by 1.5.`, shortDesc: `${says} have 1.5x power.`,
	onBasePowerPriority: 23,
	onBasePower(basePower, attacker, defender, move) {
		if (which(move)) return this.chainModify(1.5);
	},
});
/** Its Hidden Machines, and what it calls a beam. */
const HMS = ['cut', 'fly', 'surf', 'strength', 'flash', 'rocksmash', 'waterfall', 'dive'];
const BEAMS = ['signalbeam', 'darkpulse', 'aurorabeam', 'icebeam', 'hyperbeam', 'psybeam', 'bubblebeam'];
const COPIES = ['assist', 'mirrormove', 'metronome', 'mimic', 'copycat', 'mefirst'];

const ABILITIES = {
	lithe: {
		num: -2305, name: 'Lithe', rating: 2, flags: {},
		desc: "If this Pokemon has a non-volatile status condition, its Speed is doubled. This Pokemon ignores the paralysis effect of lowering Speed.",
		shortDesc: 'If statused, 2x Speed; ignores the Speed drop from paralysis.',
		onModifySpe(spe, pokemon) {
			if (!pokemon.status) return;
			// Quick Feet alone is spared the drop by the generation's own paralysis, a quarter of the Speed.
			return this.chainModify(pokemon.status === 'par' ? 8 : 2);
		},
	},
	foulshroud: {
		num: -2306, name: 'Foul Shroud', rating: 1.5, flags: { breakable: 1 },
		desc: "If the weather is Eclipse, the accuracy of moves used against this Pokemon is multiplied by 0.8.",
		shortDesc: "During an Eclipse, this Pokemon's evasiveness is 1.25x.",
		onModifyAccuracyPriority: -1,
		onModifyAccuracy(accuracy) {
			if (typeof accuracy === 'number' && this.field.isWeather('eclipse')) return this.chainModify([3277, 4096]);
		},
	},
	tenacious: {
		num: -2307, name: 'Tenacious', rating: 4, flags: { breakable: 1 },
		desc: "This Pokemon's Defense is doubled.", shortDesc: "This Pokemon's Defense is doubled.",
		onModifyDefPriority: 6,
		onModifyDef() {
			return this.chainModify(2);
		},
	},
	prowler: {
		num: -2308, name: 'Prowler', rating: 1.5, flags: {},
		desc: 'Moves this Pokemon uses by Assist, Mirror Move, Metronome or another move that copies have their damage doubled, and so do those it learned with Mimic.',
		shortDesc: "This Pokemon's copied moves deal double damage.",
		onModifyDamage(damage, source, target, move) {
			const slot = source.moveSlots.find(({ id }) => id === move.id);
			if (COPIES.includes(String(move.sourceEffect || '')) || (slot && slot.virtual && !source.transformed)) return this.chainModify(2);
		},
	},
	insatiable: stronger(-2309, 'Insatiable', move => !!move.drain, "This Pokemon's draining moves"),
	composed: stronger(-2310, 'Composed', move => !!move.flags['charge'] || !!move.flags['futuremove'], "This Pokemon's two-turn moves, Doom Desire and Future Sight"),
	laserfocus: stronger(-2311, 'Laser Focus', move => BEAMS.includes(move.id), "This Pokemon's Dark Pulse, Psybeam, and Aurora, Bubble, Hyper, Ice and Signal Beam"),
	luckystar: {
		num: -2312, name: 'Lucky Star', rating: 3, flags: {},
		desc: "This Pokemon's moves have their accuracy multiplied by 1.3.", shortDesc: "This Pokemon's moves have their accuracy multiplied by 1.3.",
		onSourceModifyAccuracyPriority: -1,
		onSourceModifyAccuracy(accuracy) {
			if (typeof accuracy === 'number') return this.chainModify([5325, 4096]);
		},
	},
	specialist: stronger(-2313, 'Specialist', move => HMS.includes(move.id), "This Pokemon's Cut, Fly, Surf, Strength, Flash, Rock Smash, Waterfall and Dive"),
};

const chance = (percent, what) => ({ chance: percent, ...what });
const crits = 'Has a higher chance for a critical hit.';
/** What it changes in the effects of moves; their numbers are in the .json. */
const EFFECTS = {
	flash: { boosts: undefined, secondary: chance(100, { boosts: { accuracy: -1 } }), target: 'allAdjacentFoes', flags: FLAGS, desc: "Has a 100% chance to lower the target's accuracy by 1 stage.", shortDesc: "100% chance to lower the foe(s) accuracy by 1." },
	twister: { priority: 1, secondary: null, desc: 'Power doubles if the target is using Bounce, Fly, or Sky Drop, or is under the effect of Sky Drop. Usually goes first.', shortDesc: 'Hits foe(s). Usually goes first.' },
	twineedle: { secondary: chance(40, { status: 'psn' }), desc: 'Hits twice, with each hit having a 40% chance to poison the target.', shortDesc: 'Hits 2 times. Each hit has 40% chance to poison.' },
	thunderpunch: { secondary: chance(20, { status: 'par' }), desc: 'Has a 20% chance to paralyze the target.', shortDesc: '20% chance to paralyze the target.' },
	firepunch: { secondary: chance(20, { status: 'brn' }), desc: 'Has a 20% chance to burn the target.', shortDesc: '20% chance to burn the target.' },
	icepunch: { secondary: chance(20, { status: 'frz' }), desc: 'Has a 20% chance to freeze the target.', shortDesc: '20% chance to freeze the target.' },
	flamewheel: { secondary: chance(30, { status: 'brn' }), desc: 'Has a 30% chance to burn the target.', shortDesc: '30% chance to burn the target. Thaws user.' },
	heatwave: { secondary: chance(50, { status: 'brn' }), desc: 'Has a 50% chance to burn the target.', shortDesc: '50% chance to burn the foe(s).' },
	flareblitz: { secondary: null, desc: 'If the target lost HP, the user takes recoil damage equal to 33% the HP lost by the target, rounded half up, but not less than 1 HP.', shortDesc: 'Has 33% recoil. Thaws user.' },
	rocksmash: { secondary: chance(100, { boosts: { def: -1 } }), desc: "Has a 100% chance to lower the target's Defense by 1 stage.", shortDesc: "100% chance to lower the target's Defense by 1." },
	submission: { recoil: [1, 3], desc: 'If the target lost HP, the user takes recoil damage equal to 1/3 the HP lost by the target, rounded half up, but not less than 1 HP.', shortDesc: 'Has 1/3 recoil.' },
	hurricane: { secondary: null, desc: 'Can hit a target using Bounce, Fly, or Sky Drop. If the weather is rain, it does not check accuracy; if it is harsh sunlight, its accuracy is 50%.', shortDesc: "Can't miss in rain." },
	bonerush: { multihit: undefined, critRatio: 2, desc: crits, shortDesc: 'High critical hit ratio.' },
	aurorabeam: { secondary: chance(30, { boosts: { atk: -1 } }), desc: "Has a 30% chance to lower the target's Attack by 1 stage.", shortDesc: "30% chance to lower the target's Attack by 1." },
	freezedry: { secondary: null, desc: "This move's type effectiveness against Water is changed to be super effective no matter what this move's type is.", shortDesc: 'Super effective on Water.' },
	poisonfang: { secondary: chance(30, { status: 'tox' }), critRatio: 2, desc: `Has a 30% chance to badly poison the target and a higher chance for a critical hit.`, shortDesc: 'High critical hit ratio. 30% chance to badly poison.' },
	poisonjab: { secondary: chance(35, { status: 'psn' }), desc: 'Has a 35% chance to poison the target.', shortDesc: '35% chance to poison the target.' },
	poisontail: { secondary: chance(50, { status: 'psn' }), desc: 'Has a 50% chance to poison the target and a higher chance for a critical hit.', shortDesc: 'High critical hit ratio. 50% chance to poison.' },
	psybeam: { secondary: null, critRatio: 2, desc: crits, shortDesc: 'High critical hit ratio.' },
	triattack: {
		secondary: undefined, secondaries: ['brn', 'frz', 'par'].map(status => ({ chance: 10, status })),
		desc: 'Has a 10% chance to burn, a 10% chance to freeze and a 10% chance to paralyze the target.', shortDesc: '10% chance each to burn, freeze or paralyze.',
	},
	metalclaw: { secondary: chance(20, { self: { boosts: { atk: 1 } } }), desc: "Has a 20% chance to raise the user's Attack by 1 stage.", shortDesc: "20% chance to raise the user's Attack by 1." },
	steelwing: { secondary: chance(20, { self: { boosts: { def: 1 } } }), desc: "Has a 20% chance to raise the user's Defense by 1 stage.", shortDesc: "20% chance to raise the user's Defense by 1." },
	bubblebeam: { secondary: chance(30, { boosts: { spe: -1 } }), desc: "Has a 30% chance to lower the target's Speed by 1 stage.", shortDesc: "30% chance to lower the target's Speed by 1." },
	octazooka: { secondary: chance(100, { boosts: { accuracy: -1 } }), desc: "Has a 100% chance to lower the target's accuracy by 1 stage.", shortDesc: "100% chance to lower the target's accuracy by 1." },
	cut: { critRatio: 2, desc: crits, shortDesc: 'High critical hit ratio.' },
	disable: { priority: 1, shortDesc: "Usually goes first. For 4 turns, disables the target's last move used." },
	surf: { target: 'allAdjacentFoes', shortDesc: 'Hits adjacent foes. Double damage on Dive.' },
	beatup: { basePowerCallback: undefined, desc: 'Hits one time for the user and one time for each unfainted Pokemon without a non-volatile status condition in the user\'s party, with a power of 15 each.', shortDesc: 'All healthy allies aid in damaging the target.' },
	drainingkiss: { drain: [1, 2], desc: 'The user recovers 1/2 the HP lost by the target, rounded half up.', shortDesc: 'User recovers 50% of the damage dealt.' },
	// Those of its own that Dawn has otherwise.
	cookiecut: { priority: 2 },
	shimmershot: { target: 'allAdjacentFoes' },
	electroburst: { target: 'allAdjacentFoes' },
	stonesurge: { target: 'allAdjacentFoes' },
	wickedlash: { secondary: null, desc: 'This attack charges on the first turn and executes on the second; during an Eclipse it needs no charge. Has a higher chance for a critical hit.', shortDesc: 'Charges turn 1. Hits turn 2. High critical hit ratio.' },
};

function patch({ Moves, Abilities }, change) {
	for (const [id, now] of Object.entries(EFFECTS)) Moves[id] = { ...Moves[id], ...now };
	Moves.gust = {
		...Moves.gust, onAfterHit: Moves.rapidspin.onAfterHit, onAfterSubDamage: Moves.rapidspin.onAfterSubDamage,
		desc: "If this move is successful, Leech Seed, binding moves and the hazards on the user's side end for it. Power doubles if the target is using Bounce, Fly, or Sky Drop.", shortDesc: 'Frees user from hazards/bind/Leech Seed.',
	};
	Moves.psywave = {
		...Moves.psywave,
		onHit() {
			this.add('-clearallboost');
			for (const pokemon of this.getAllActive()) pokemon.clearBoosts();
		},
		desc: "Deals damage to the target equal to (user's level) * (X + 50) / 100, where X is a random number from 0 to 100, but not less than 1 HP. Resets the stat stages of everybody on the field.",
		shortDesc: 'Damage 0.5-1.5x user\'s level. Eliminates all stat changes.',
	};
	Moves.knightsvow = {
		...Moves.knightsvow,
		onHit(target, source) {
			for (const ally of source.side.pokemon) ally.cureStatus();
		},
		desc: "Raises the user's Defense and Special Defense by 1 stage and cures every Pokemon in the user's party of its non-volatile status condition.",
		shortDesc: "Raises user's Def, Sp. Def by 1. Cures the party's status.",
	};

	for (const [id, type] of Object.entries({ pixilate: 'Fairy', refrigerate: 'Ice', aerilate: 'Flying', galvanize: 'Electric' })) {
		Abilities[id] = {
			...Abilities[id],
			onBasePower(basePower, pokemon, target, move) {
				if (move.typeChangerBoosted === this.effect) return this.chainModify([4915, 4096]);
			},
			desc: `This Pokemon's Normal-type moves become ${type}-type moves and have their power multiplied by 1.2. This effect comes after other effects that change a move's type, but before Ion Deluge and Electrify's effects.`,
			shortDesc: `This Pokemon's Normal-type moves become ${type} type and have 1.2x power.`,
		};
	}
	Abilities.sturdy = { ...Abilities.sturdy, onDamage: undefined, desc: 'OHKO moves fail when used against this Pokemon.', shortDesc: 'OHKO moves fail when used against this Pokemon.' };
	Abilities.roughskin = {
		...Abilities.roughskin,
		onDamagingHit(damage, target, source, move) {
			if (move.flags['contact']) this.damage(source.baseMaxhp / 16, source, target, null, true);
		},
		desc: 'Pokemon making contact with this Pokemon lose 1/16 of their maximum HP, rounded down.', shortDesc: 'Pokemon making contact with this Pokemon lose 1/16 of their max HP.',
	};
	Abilities.effectspore = {
		...Abilities.effectspore,
		onDamagingHit(damage, target, source, move) {
			if (!this.checkMoveMakesContact(move, source, target) || !source.runStatusImmunity('powder')) return;
			const status = ['slp', 'par', 'psn'][Math.floor(this.random(100) / 3.34)];
			if (status) source.trySetStatus(status, target);
		},
		desc: '10% chance a Pokemon making contact with this Pokemon will be poisoned, paralyzed, or fall asleep.', shortDesc: '10% chance of poison/paralysis/sleep on others making contact with this Pokemon.',
	};
	change(Abilities, 'truant', 'onBeforeMove', own => function (pokemon, ...rest) {
		const moves = own.call(this, pokemon, ...rest);
		if (moves === false) this.heal(pokemon.baseMaxhp / 8, pokemon, pokemon);
		return moves;
	});
	Object.assign(Abilities.truant, { desc: 'This Pokemon skips every other turn instead of using a move, and restores 1/8 of its maximum HP on the turns it skips.', shortDesc: 'This Pokemon skips every other turn, and heals 1/8 of its max HP then.' });
	change(Abilities, 'forecast', 'onStart', own => function (pokemon, ...rest) {
		this.field.setWeather(this.sample(['sunnyday', 'raindance', 'hail']), pokemon);
		return own.call(this, pokemon, ...rest);
	});
	Object.assign(Abilities.forecast, { desc: 'On switch-in, this Pokemon summons Sunny Day, Rain Dance or Hail at random. If it is a Castform, its type is that of the weather, except Sandstorm.', shortDesc: 'On switch-in: sun, rain or hail at random. Castform\'s type changes with it.' });
}

module.exports = { ABILITIES, MOVES, LIKE, patch };
