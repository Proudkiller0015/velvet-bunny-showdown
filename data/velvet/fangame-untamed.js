'use strict';
/**
 * Fangames: what Project Untamed has in its own format beyond partner-untamed.js and the numbers in
 * fangame-untamed.json: its rules, three items, two abilities, and what it changes in official moves, abilities
 * and items. As in its intended mode ("Casual"), not in Chaos, and without what only binds the player or only
 * the computer.
 *
 * Credit: Project Untamed (the Project Untamed team). The effects are as the game's public files have them
 * (github.com/untamed-team/project-untamed); the code is ours.
 *
 * Its rules (FORMAT, and the conditions in patch):
 *   Types         Bug is super effective against Fairy, Ice resists Water.
 *   Statuses      A freeze is a frostbite (frostbite.js). Sleep always lasts two turns. Psychic types cannot be
 *                 confused. No flinching in the first turn but by Fake Out, and not twice in a row.
 *   Hazards       Stealth Rock takes 1/4 of what is in the air and 1/8 of what is not, whatever the type.
 *                 Overcoat is proof against it and Spikes. A Sticky Web is gone after slowing three.
 *   Weather       In Hail, Ice types take 3/4 from what is super effective.
 *   Aurora Veil   takes a fifth, with Reflect and Light Screen as well, and ends with the Hail.
 *   Evasion       raised, it helps nobody: Double Team and Minimize raise accuracy and Speed there.
 *   Gravity       gives what falls 4/3 of the power.
 *
 * Left out: Castform's Sandy form (no picture, and as its normal one but for the type), Presage's Shadow Sky.
 */

const says = (shortDesc, desc = shortDesc) => ({ shortDesc, desc });
const falls = new Set(['dracometeor', 'meteorassault', 'lowkick', 'seismictoss', 'heatcrash', 'grassknot', 'iciclecrash', 'avalanche', 'bodyslam', 'tackle', 'rockslide', 'rocktomb', 'smackdown', 'meteormash', 'heavyslam']);
const WEATHER = { icyrock: 'hail', damprock: 'raindance', heatrock: 'sunnyday', smoothrock: 'sandstorm' };

const ABILITIES = {
	dubious: {
		name: 'Dubious', num: -2315, rating: 3, flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, notransform: 1 },
		...says('Transforms into a random unfainted ally on switch-in, with Dark as another type.',
			'On switch-in, this Pokemon transforms into a random ally that has not fainted, is no Mega and has base stats of less than 580 in all, and has the Dark type besides.'),
		onSwitchIn(pokemon) {
			if (pokemon.transformed) return;
			const allies = pokemon.side.pokemon.filter(ally => ally !== pokemon && !ally.fainted && !ally.species.isMega && ally.species.bst < 580 && !NOT_COPIED.has(ally.baseSpecies.id));
			const ally = allies.length && this.sample(allies);
			if (!ally) return;
			const said = this.log.length;
			if (!pokemon.transformInto(ally, this.dex.abilities.get('dubious'))) return;
			// The client knows no Transform into who is not in battle: told as a change of forme.
			this.log.length = said;
			this.add('-ability', pokemon, 'Dubious');
			this.add('-formechange', pokemon, ally.species.name, '[silent]');
			if (!pokemon.hasType('Dark') && pokemon.addType('Dark')) this.add('-start', pokemon, 'typeadd', 'Dark');
		},
	},
	presage: {
		name: 'Presage', num: -2316, rating: 3, flags: {},
		...says('Changes the weather to suit its move, until the end of the turn.',
			"Before this Pokemon's move, the weather becomes the one that suits it until the end of the turn: Sun for a Fire move, Rain for Water, Hail for Ice, Sandstorm for Ground and Rock, none for Normal; a move that depends on a weather brings that one, and Weather Ball a random one."),
		onBeforeMovePriority: -10,
		onBeforeMove(pokemon, target, move) {
			let weather = SUITS[move.id];
			if (move.id === 'weatherball') weather = this.sample(['sunnyday', 'raindance', 'sandstorm', 'hail']);
			if (weather === undefined && move.category !== 'Status') weather = { Fire: 'sunnyday', Water: 'raindance', Ice: 'hail', Ground: 'sandstorm', Rock: 'sandstorm', Normal: '' }[move.type];
			if (weather === undefined || this.field.weather === weather) return;
			// What was there comes back at the end of the turn.
			this.effectState.before ||= { id: this.field.weather, state: this.field.weatherState };
			if (weather) this.field.setWeather(weather, pokemon, this.effect); else this.field.clearWeather();
		},
		onSwitchInPriority: -2,
		onStart(pokemon) {
			this.singleEvent('WeatherChange', this.effect, this.effectState, pokemon);
		},
		onWeatherChange(pokemon, source, effect) {
			this.dex.abilities.get('forecast').onWeatherChange.call(this, pokemon, source, effect);
		},
		onResidualOrder: 0,
		onResidual(pokemon) {
			back.call(this, this.effectState);
		},
		onEnd(pokemon) {
			back.call(this, this.effectState);
		},
	},
};
/** Presage's weather goes, and what was there before is back with the turns it had. */
function back(state) {
	const { before } = state;
	if (!before) return;
	delete state.before;
	this.field.clearWeather();
	if (!before.id) return;
	this.field.setWeather(before.id, before.state.source, this.dex.abilities.get('presage'));
	if (before.state.duration) this.field.weatherState.duration = before.state.duration;
}
const SUITS = {
	growth: 'sunnyday', morningsun: 'sunnyday', synthesis: 'sunnyday', moonlight: 'sunnyday', solarbeam: 'sunnyday', solarblade: 'sunnyday', scald: 'raindance',
	blizzard: 'hail', shoreup: 'sandstorm', hurricane: 'raindance', thunder: 'raindance', steamburst: 'raindance', pepperspray: 'sunnyday',
};
/** The starters, and who else would be one too many (the game's list). */
const NOT_COPIED = new Set('mollucotta expursum gastronaut quetzalil quexcell quetzillian porsite cettoeko bathygigas burbrawl hummipummel dragtaco chixulob specterzal dittomazah'.split(' '));

const ITEMS = {
	meleevest: {
		name: 'Melee Vest', num: 4227, spritenum: 581, fling: { basePower: 80 },
		...says("Holder's Defense is 1.5x, but it can only select damaging moves."),
		onModifyDefPriority: 1,
		onModifyDef() {
			return this.chainModify(1.5);
		},
		onDisableMove(pokemon) {
			this.dex.items.get('assaultvest').onDisableMove.call(this, pokemon);
		},
	},
	nyloberry: {
		name: 'Nylo Berry', num: 4228, spritenum: 448, isBerry: true, naturalGift: { basePower: 80, type: 'Psychic' }, fling: { basePower: 10 },
		...says('Restores all HP and puts the holder to sleep at 1/4 max HP or less. Single use.'),
		onUpdate(pokemon) {
			if (pokemon.hp <= pokemon.maxhp / 4 || (pokemon.hp <= pokemon.maxhp / 2 && pokemon.hasAbility('gluttony') && pokemon.abilityState.gluttony)) pokemon.eatItem();
		},
		onTryEatItem(item, pokemon) {
			if (pokemon.status || !pokemon.runStatusImmunity('slp') || pokemon.hasAbility(['insomnia', 'vitalspirit', 'comatose', 'sweetveil'])) return false;
			if (!this.runEvent('TryHeal', pokemon, null, this.effect, pokemon.baseMaxhp)) return false;
		},
		onEat(pokemon) {
			this.heal(pokemon.hasMove('sleeptalk') ? pokemon.baseMaxhp / 1.5 : pokemon.baseMaxhp);
			pokemon.trySetStatus('slp', pokemon);
		},
	},
	colognecase: {
		name: 'Cologne Case', num: 4229, spritenum: 29, fling: { basePower: 25 },
		...says("Holder's healing moves restore 1.3x HP and use twice the PP."),
		onTryHealPriority: 1,
		onTryHeal(damage, target, source, effect) {
			if (effect && (['drain', 'leechseed', 'ingrain', 'aquaring', 'strengthsap'].includes(effect.id) || (effect.effectType === 'Move' && effect.flags && effect.flags.heal))) return this.chainModify([5324, 4096]);
		},
		onDeductPP(pokemon) {
			if (this.activeMove && this.activeMove.flags['heal']) return 1;
		},
	},
};
/** What holds in every battle of the format. */
const FORMAT = {
	onTryAddVolatile(status, target, source, effect) {
		if (status.id === 'confusion' && target.hasType('Psychic')) {
			if (effect && effect.effectType === 'Move' && effect.category === 'Status') this.add('-immune', target);
			return null;
		}
		if (status.id === 'flinch') {
			if (this.turn <= 1 && !(effect && effect.id === 'fakeout')) return null;
			if (target.m.flinched && this.turn - target.m.flinched <= 1) return null;
			target.m.flinched = this.turn;
		}
	},
	onModifyMove(move, pokemon, target) {
		if (target && target !== pokemon && target.boosts && target.boosts.evasion > 0) move.ignoreEvasion = true;
	},
};

/** Frostbite in every move that would freeze. Radical Red has it so too. */
function frostbites(Moves) {
	const set = (table, id, row) => { table[id] = { ...table[id], ...row }; };
	const warm = secondary => (secondary && secondary.status === 'frz' ? { ...secondary, status: 'frb' } : secondary);
	for (const [id, move] of Object.entries(Moves)) {
		if (move.status === 'frz') set(Moves, id, { status: 'frb' });
		if (move.secondary && move.secondary.status === 'frz') set(Moves, id, { secondary: warm(move.secondary) });
		if (move.secondaries && move.secondaries.some(s => s.status === 'frz')) set(Moves, id, { secondaries: move.secondaries.map(warm) });
	}
	for (const id of ['freezedry', 'icebeam', 'blizzard', 'powdersnow', 'icepunch', 'frostkick', 'chillingwail', 'icefang', 'freezeshock', 'iceburn', 'freezingglare']) {
		const chance = Moves[id] && Moves[id].secondary && Moves[id].secondary.chance;
		if (!chance || Moves[id].secondary.status !== 'frb') continue;
		const more = { freezedry: ' Super effective on Water.', blizzard: " Can't miss in Hail.", frostkick: ' High critical hit ratio.' }[id] || '';
		set(Moves, id, says(`${chance}% chance to frostbite the target.${more}`));
	}
	set(Moves, 'triattack', { secondary: { chance: 20, onHit(target, source) { target.trySetStatus(this.sample(['brn', 'par', 'frb']), source); } }, ...says('20% chance to paralyze, burn or frostbite the target.') });
}

function patch({ Moves, Abilities, Items, Conditions, TypeChart }, change) {
	const set = (table, id, row) => { table[id] = { ...table[id], ...row }; };
	const inside = (table, id, key, wrap) => { table[id] = { ...table[id], condition: { ...table[id].condition, [key]: wrap(table[id].condition[key]) } }; };

	TypeChart.fairy = { ...TypeChart.fairy, damageTaken: { ...TypeChart.fairy.damageTaken, Bug: 1 } };
	TypeChart.ice = { ...TypeChart.ice, damageTaken: { ...TypeChart.ice.damageTaken, Water: 2 } };

	// Statuses.
	change(Conditions, 'slp', 'onStart', own => function (...args) {
		own.apply(this, args);
		this.effectState.startTime = this.effectState.time = 3;
	});
	frostbites(Moves);
	// The fangs' flinch is only for the first turn, in which nobody flinches.
	for (const [id, status, word] of [['icefang', 'frb', 'frostbite'], ['firefang', 'brn', 'burn'], ['thunderfang', 'par', 'paralyze']]) {
		set(Moves, id, { secondaries: undefined, secondary: { chance: 10, status }, ...says(`10% chance to ${word} the target.`) });
	}

	// In Hail and under Gravity.
	Conditions.hail = { ...Conditions.hail, onModifyDamage(damage, source, target, move) {
		if (this.field.isWeather('hail') && target.hasType('Ice') && target.getMoveHitData(move).typeMod > 0) return this.chainModify(0.75);
	} };
	inside(Moves, 'gravity', 'onBasePower', () => function (basePower, source, target, move) {
		if (falls.has(move.id) && !target.hasItem('floatstone')) return this.chainModify([5461, 4096]);
	});

	// Hazards.
	inside(Moves, 'stealthrock', 'onSwitchIn', () => function (pokemon) {
		if (pokemon.hasItem('heavydutyboots') || pokemon.hasAbility('overcoat')) return;
		this.damage(pokemon.maxhp / (pokemon.isGrounded() ? 8 : 4));
	});
	set(Moves, 'stealthrock', says('Hurts foes on switch-in: 1/4 if in the air, 1/8 if not.', 'Sets up a hazard on the opposing side of the field, damaging each opposing Pokemon that switches in by 1/4 of its maximum HP if it is not on the ground, and by 1/8 if it is. Types make no difference.'));
	inside(Moves, 'spikes', 'onSwitchIn', own => function (pokemon) {
		if (!pokemon.hasAbility('overcoat')) return own.call(this, pokemon);
	});
	inside(Moves, 'stickyweb', 'onSwitchIn', own => function (pokemon) {
		const before = pokemon.boosts.spe;
		own.call(this, pokemon);
		if (pokemon.boosts.spe === before) return;
		this.effectState.caught = (this.effectState.caught || 0) + 1;
		if (this.effectState.caught < 3) return;
		pokemon.side.removeSideCondition('stickyweb');
		this.add('-sideend', pokemon.side, 'Sticky Web');
	});
	set(Moves, 'stickyweb', says('Lowers Speed of grounded foes by 1 on switch-in. Gone after three.'));
	// Rapid Spin is only faster for having cleared something.
	for (const key of ['onAfterHit', 'onAfterSubDamage']) change(Moves, 'rapidspin', key, own => function (...args) {
		const pokemon = args[key === 'onAfterHit' ? 1 : 2];
		const bound = () => Object.keys(pokemon.side.sideConditions).length + ['leechseed', 'partiallytrapped'].filter(id => pokemon.volatiles[id]).length;
		const before = bound();
		own.apply(this, args);
		if (pokemon.hp && bound() < before) this.boost({ spe: 1 }, pokemon, pokemon);
	});
	set(Moves, 'rapidspin', { secondary: null, ...says('Frees user from hazards, binding, Leech Seed: then +1 Speed.') });
	change(Moves, 'defog', 'onHit', own => function (target, source, ...rest) {
		const calm = [target.side, source.side].map(side => side.removeSideCondition('tailwind')).some(Boolean);
		return own.call(this, target, source, ...rest) || calm;
	});
	set(Moves, 'defog', says("-1 evasion; clears both sides' hazards, target's screens, Tailwinds."));

	// What lasts.
	inside(Moves, 'tailwind', 'durationCallback', own => function (...args) { return own.apply(this, args) - 1; });
	set(Moves, 'tailwind', says("For 3 turns, allies' Speed is doubled."));
	inside(Moves, 'safeguard', 'durationCallback', own => function (target, source, effect) {
		return source && source.hasItem('lightclay') ? 7 : own.call(this, target, source, effect);
	});
	change(Conditions, 'lockedmove', 'onStart', own => function (...args) {
		own.apply(this, args);
		this.effectState.trueDuration = 4;
	});
	for (const id of ['outrage', 'petaldance', 'thrash']) set(Moves, id, says('Lasts 4 turns. Confuses the user afterwards.'));
	inside(Moves, 'auroraveil', 'onAnyModifyDamage', () => function (damage, source, target, move) {
		if (target === source || !this.effectState.target.hasAlly(target) || target.getMoveHitData(move).crit || move.infiltrates) return;
		return this.chainModify([3277, 4096]);
	});
	inside(Moves, 'auroraveil', 'onSideResidual', () => function (side) {
		if (!this.field.isWeather('hail')) side.removeSideCondition('auroraveil');
	});
	set(Moves, 'auroraveil', says('For 5 turns, damage to allies is 4/5. Hail only.'));

	// Moves.
	change(Moves, 'curse', 'onHit', () => function (target, source) {
		this.directDamage(source.maxhp / 8, source, source);
	});
	inside(Moves, 'curse', 'onResidual', () => function (pokemon) {
		this.damage(pokemon.baseMaxhp / 16);
	});
	set(Moves, 'curse', says("Ghost: user loses 1/8 HP, target 1/16 a turn. Else: +1 Atk/Def, -1 Spe."));
	set(Moves, 'doubleteam', { boosts: { accuracy: 1, spe: 1 }, ...says("Raises the user's accuracy and Speed by 1.") });
	set(Moves, 'minimize', { boosts: { accuracy: 2, spe: 1 }, ...says("Raises the user's accuracy by 2 and Speed by 1.") });
	for (const id of ['storedpower', 'powertrip']) set(Moves, id, {
		basePowerCallback(pokemon) {
			const stages = Object.values(pokemon.boosts).reduce((sum, n) => sum + n, 0);
			return this.clampIntRange(20 * (1 + stages), 20, 200);
		},
		...says("20 power, +20 for each stage up and -20 for each down. Max 200."),
	});
	set(Moves, 'punishment', { basePowerCallback: (pokemon, target) => 20 + 20 * target.positiveBoosts(), ...says("20 power, +20 for each of the target's stat boosts.") });
	set(Moves, 'trumpcard', {
		basePowerCallback(source, target, move) {
			const slot = source.getMoveData(move.sourceEffect || move.id) || source.getMoveData(move.id);
			return slot ? this.clampIntRange(40 + Math.round((1 - slot.pp / slot.maxpp) * 220), 40, 250) : 40;
		},
		...says('More power the fewer PP the move has left, up to 250.'),
	});
	set(Moves, 'magnitude', {
		onModifyMove(move) {
			const roll = this.random(20);
			move.magnitude = roll < 3 ? 7 : roll < 17 ? 8 : roll < 19 ? 9 : 10;
			move.basePower = { 7: 70, 8: 90, 9: 110, 10: 130 }[move.magnitude];
		},
		...says('Hits adjacent Pokemon. Power 70 to 130, most often 90.'),
	});
	set(Moves, 'destinybond', {
		onTry(source) {
			return source.hp >= source.maxhp;
		},
		...says('If an opponent knocks out the user, it also faints. Only at full HP.'),
	});
	set(Moves, 'aquaring', {
		onHit(pokemon) {
			if (pokemon.status === 'brn') pokemon.cureStatus();
		},
		...says('User recovers 1/16 max HP per turn. Cures its burn.'),
	});
	set(Moves, 'miracleeye', {
		condition: {
			duration: 2, noCopy: true,
			onStart(pokemon) {
				this.add('-start', pokemon, 'Miracle Eye');
			},
			onNegateImmunity: true,
			onEffectivenessPriority: -10,
			onEffectiveness(typeMod, target, type) {
				return target && target.getTypes()[0] === type ? 1 : 0;
			},
			onEnd(pokemon) {
				this.add('-end', pokemon, 'Miracle Eye', '[silent]');
			},
		},
		...says('Until the end of the next turn, attacks are super effective on the target.'),
	});
	set(Moves, 'pepperspray', {
		type: 'Grass', category: 'Special', basePower: 85, accuracy: 100, pp: 15, flags: { protect: 1, metronome: 1, defrost: 1 },
		status: undefined, volatileStatus: undefined, condition: undefined, self: undefined, onHit: undefined, onAfterMove: undefined, onTryMove: undefined, onTry: undefined, secondary: { chance: 30, status: 'brn' },
		...says('30% chance to burn the target.'),
	});
	set(Moves, 'titanswrath', {
		onModifyMove(move, pokemon) {
			const best = Object.entries(pokemon.storedStats).sort((a, b) => b[1] - a[1])[0][0];
			move.overrideOffensiveStat = best;
			move.category = best === 'atk' || best === 'def' ? 'Physical' : 'Special';
		},
		...says("Uses the user's highest stat. Type based on the user's primary type.", "Damage is calculated with the user's highest stat, its stat stage included. It is a physical attack if that is Attack or Defense and a special one otherwise. Its type is the user's primary type."),
	});
	// Terrains have no hold on the moves that have their own of them.
	for (const [id, ...except] of [['grassyterrain', 'grassyglide'], ['electricterrain', 'risingvoltage'], ['psychicterrain', 'expandingforce']]) {
		if (Moves[id].condition.onBasePower) inside(Moves, id, 'onBasePower', own => function (basePower, attacker, defender, move) {
			if (!except.includes(move.id)) return own.call(this, basePower, attacker, defender, move);
		});
	}

	// Abilities.
	const over = (id, row, ...text) => set(Abilities, id, { ...row, ...says(...text) });
	over('runaway', {
		onTrapPokemonPriority: -10,
		onTrapPokemon(pokemon) {
			pokemon.trapped = pokemon.maybeTrapped = false;
		},
	}, 'This Pokemon can always switch out.');
	over('corrosion', {
		onModifyMovePriority: -5,
		onModifyMove(move) {
			if (move.type !== 'Poison' || move.ignoreImmunity === true) return;
			move.ignoreImmunity = { ...move.ignoreImmunity, Poison: true };
		},
	}, 'Its Poison moves hit Steel types. It can poison Poison and Steel types.');
	over('normalize', {
		onModifyMovePriority: -5,
		onModifyMove(move) {
			if (move.ignoreImmunity !== true) move.ignoreImmunity = { ...move.ignoreImmunity, Normal: true };
		},
	}, "This Pokemon's moves become Normal type, have 1.2x power and hit Ghost types.");
	over('illuminate', {
		onTryBoost: undefined, onModifyMove: undefined,
		onSourceModifyAccuracyPriority: -1,
		onSourceModifyAccuracy(accuracy, target, source, move) {
			if (typeof accuracy === 'number' && move.category !== 'Status') return this.chainModify([4710, 4096]);
		},
	}, "This Pokemon's attacks have 1.15x accuracy.");
	const hides = (id, weathers, stat, word) => over(id, {
		onModifyAccuracy: undefined,
		[`onModify${stat}Priority`]: 6,
		[`onModify${stat}`]() {
			if (this.field.isWeather(weathers)) return this.chainModify([5325, 4096]);
		},
	}, word);
	hides('sandveil', ['sandstorm'], 'Def', 'If Sandstorm is active, Defense is 1.3x; immune to Sandstorm.');
	hides('snowcloak', ['hail'], 'SpD', 'If Hail is active, Sp. Def is 1.3x; immune to Hail.');
	over('galewings', {
		onModifyPriority(priority, pokemon, target, move) {
			if (move && move.type === 'Flying' && pokemon.hp > pokemon.maxhp / 2) return priority + 1;
		},
	}, 'Above 1/2 max HP, this Pokemon\'s Flying moves have +1 priority.');
	over('hypercutter', {
		onAnyModifyBoost(boosts, pokemon) {
			const cutter = this.effectState.target;
			if (pokemon === cutter || this.activePokemon !== cutter || pokemon !== this.activeTarget || !this.activeMove || this.activeMove.category !== 'Physical') return;
			if (boosts.def > 0) boosts.def = 0;
		},
	}, "Its physical attacks ignore the target's Defense boosts. Its Attack can't be lowered.");
	over('bigpecks', {
		onAnyModifyBoost(boosts, pokemon) {
			const holder = this.effectState.target;
			if (pokemon === holder || this.activePokemon !== pokemon || this.activeTarget !== holder || !this.activeMove || this.activeMove.category !== 'Physical') return;
			if (boosts.atk > 0) boosts.atk = 0;
		},
	}, "Ignores the foe's Attack boosts when hit. Its Defense can't be lowered.");
	over('raindish', {
		onWeather(target, source, effect) {
			if (target.effectiveWeather() === effect.id && ['raindance', 'primordialsea'].includes(effect.id)) this.heal(target.baseMaxhp / 8);
		},
	}, 'If Rain Dance is active, this Pokemon heals 1/8 of its max HP each turn.');
	over('icebody', {
		onWeather(target, source, effect) {
			if (effect.id === 'hail') this.heal(target.baseMaxhp / 8);
		},
	}, 'If Hail is active, this Pokemon heals 1/8 of its max HP each turn; immune to Hail.');
	change(Abilities, 'harvest', 'onResidual', own => function (...args) {
		if (this.field.isWeather(['sunnyday', 'desolateland']) || this.randomChance(1, 2)) return own.apply(this, args);
	});
	over('harvest', {}, 'If last item used is a Berry, 25% chance to restore it each end of turn. 100% in Sun.');
	change(Abilities, 'stamina', 'onDamagingHit', own => function (damage, target, source, move) {
		if (this.checkMoveMakesContact(move, source, target)) return own.call(this, damage, target, source, move);
	});
	over('stamina', {}, "This Pokemon's Defense is raised by 1 stage after it is hit by a contact move.");
	over('flareboost', {
		onDamage(damage, target, source, effect) {
			if (effect && effect.id === 'brn') return false;
		},
	}, "While burned, this Pokemon's special attacks have 1.5x power, and no burn damage.");
	over('synchronize', {
		onAfterSetStatus(status, target, source, effect) {
			if (!source || source === target || (effect && effect.id === 'toxicspikes') || status.id === 'slp') return;
			this.add('-activate', target, 'ability: Synchronize');
			source.trySetStatus(status, target, { status: status.id, id: 'synchronize' });
		},
	}, 'If another Pokemon burns/poisons/paralyzes/frostbites this Pokemon, it also gets that status.');
	over('healer', {
		onResidual(pokemon) {
			if (!pokemon.activeTurns || pokemon.activeTurns % 2) return;
			const ill = [...pokemon.adjacentAllies(), pokemon].find(mon => mon.status);
			if (!ill) return;
			this.add('-activate', pokemon, 'ability: Healer');
			ill.cureStatus();
		},
	}, "Cures an ally's or its own status every other turn.");
	over('moody', {
		onResidual(pokemon) {
			if (!pokemon.activeTurns) return;
			const last = this.effectState.mood;
			if (last) this.boost({ [last]: -2 }, pokemon, pokemon);
			const mood = this.sample(['atk', 'def', 'spa', 'spd', 'spe'].filter(stat => stat !== last));
			this.boost({ [mood]: 2 }, pokemon, pokemon);
			this.effectState.mood = mood;
		},
	}, 'Raises a random stat by 2 every turn and takes back the last one.');
	change(Abilities, 'truant', 'onBeforeMove', own => function (pokemon, target, move) {
		if (pokemon.volatiles['truant'] && move.flags['heal']) { pokemon.removeVolatile('truant'); return; }
		return own.call(this, pokemon, target, move);
	});
	over('truant', {}, 'Every other turn, this Pokemon can only use healing moves.');
	over('forecast', {
		onStart(pokemon) {
			const weather = !pokemon.ignoringItem() && WEATHER[pokemon.item];
			if (weather && this.field.setWeather(weather, pokemon)) this.field.weatherState.duration = 5;
			this.singleEvent('WeatherChange', this.effect, this.effectState, pokemon);
		},
	}, "Castform's type is that of the weather. With a weather rock, it brings that weather for 5 turns.");
	over('stall', {
		onFractionalPriority: undefined,
		onResidualOrder: 100,
		onResidual(pokemon) {
			if (!pokemon.activeTurns || !pokemon.hp || this.stalling) return;
			this.stalling = true;
			this.add('-ability', pokemon, 'Stall');
			this.fieldEvent('Residual');
			this.stalling = false;
		},
	}, 'The end of the turn happens a second time, but for the turn it comes in.');

	// The section's own, with the game's numbers where Dawn has others.
	over('microstrike', { onBasePower(basePower, attacker, defender) { if (attacker.getWeight() < defender.getWeight()) return this.chainModify([5325, 4096]); } }, "This Pokemon's attacks have 1.3x power against heavier targets.");
	over('blademaster', { onBasePower(basePower, attacker, defender, move) { if (move.flags['slicing']) return this.chainModify([5325, 4096]); } }, "This Pokemon's slicing moves have 1.3x power and +1 critical hit ratio.");
	over('junglefury', { onModifyCritRatio(ratio) { if (this.field.isTerrain('grassyterrain')) return ratio + 2; } }, "If Grassy Terrain is active, this Pokemon's critical hit ratio is raised by 2.");
	over('healingsun', { onWeather(target, source, effect) { if (['sunnyday', 'desolateland'].includes(effect.id) && !target.hasItem('utilityumbrella')) this.heal(target.baseMaxhp / (effect.id === 'desolateland' ? 6 : 8)); } }, 'If Sunny Day is active, this Pokemon heals 1/8 of its max HP each turn.');
	over('carpenter', { onAllyBasePower(basePower, attacker, defender, move) { if (attacker !== this.effectState.target && attacker.hasType(['Grass', 'Rock', 'Steel'])) return this.chainModify([5325, 4096]); } }, "Its Grass-, Rock- and Steel-type allies' attacks have 1.3x power.");
	Abilities.partypopper = { ...Abilities.partypopper, condition: { ...Abilities.partypopper.condition, onSwap(target) {
		if (target.fainted || target.hp >= target.maxhp) return;
		target.heal(target.maxhp / 2);
		this.add('-heal', target, target.getHealth, '[from] ability: Party Popper');
		target.side.removeSlotCondition(target, 'partypopper');
	} }, ...says('When this Pokemon faints, the next hurt Pokemon heals 1/2 of its max HP.') };
	change(Abilities, 'freezeover', 'onStart', () => function (pokemon) {
		if (pokemon.hasItem('icyrock') && this.field.setWeather('hail', pokemon)) this.field.weatherState.duration = 5;
		this.singleEvent('WeatherChange', this.effect, this.effectState, pokemon);
	});
	over('freezeover', {}, 'If Croacrozen, Frozen form in Hail. Sets Hail if holding Icy Rock.');

	// Items.
	for (const key of ['onModifyDef', 'onModifySpD']) change(Items, 'eviolite', key, own => function (stat, pokemon) {
		if (pokemon.hp >= pokemon.maxhp / 2) return own.call(this, stat, pokemon);
		if (pokemon.baseSpecies.nfe) return this.chainModify(1.2);
	});
	set(Items, 'eviolite', says("If holder's species can evolve, its Defense and Sp. Def are 1.5x; 1.2x below half its HP."));
	change(Items, 'quickclaw', 'onFractionalPriority', own => function (...args) {
		const first = own.apply(this, args);
		if (first) this.effectState.quick = this.turn;
		return first;
	});
	set(Items, 'quickclaw', { onBasePower() { if (this.effectState.quick === this.turn) return this.chainModify([4915, 4096]); }, ...says('Each turn, 20% chance to move first in its priority bracket, with 1.2x power.') });
}

module.exports = { ABILITIES, ITEMS, FORMAT, patch, frostbites };
