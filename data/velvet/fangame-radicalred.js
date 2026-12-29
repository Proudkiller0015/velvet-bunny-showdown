'use strict';
/**
 * Fangames: what Pokémon Radical Red has in its own format beyond partner-radicalred.js and the numbers in
 * fangame-radicalred.json: its own abilities and moves, and what it changes in official ones.
 *
 * Credit: Pokémon Radical Red by soupercell, koala4 and their team. What each does is from the game's texts in its
 * public Pokédex (github.com/JwowSquared/Radical-Red-Pokedex: numbers and descriptions); the code is ours.
 *
 * How a text is read here:
 *   Frostbite          is there for freezing, everywhere: Magma Armor "prevents frostbite" (frostbite.js).
 *   Accuracy           what lowered it no more says so: Sand Attack, Smokescreen and Flash lower Attack, Mud-Slap,
 *                      Mud Bomb, Muddy Water, Octazooka, Mirror Shot, Leaf Tornado and Night Daze only hurt.
 *   Protean, Libero    change the type for every move, and Intrepid Sword works on every entry: no "once".
 *   Battle Bond        is the transformation into Ash-Greninja.
 *   Corrosion          "Poison can hit Steel types": its attacks as well.
 *   Chloroblast        "hurts the user a little", as Wood Hammer: a third of the damage.
 *   Bull Rush, Quill Rush   the first turn is over when it has moved.
 *
 * Left out: Fairy Wind's 30% and Forbidden Spell, for nothing says of what; Bad Dreams' way around the Sleep Clause.
 */

const says = (shortDesc, desc = shortDesc) => ({ shortDesc, desc });
/** As an official ability by another name. */
const as = (id, ...hooks) => Object.fromEntries(hooks.map(hook => [hook, function (...args) { return this.dex.abilities.get(id)[hook].apply(this, args); }]));
const BONES = ['boneclub', 'bonemerang', 'bonerush', 'shadowbone'];
const kicks = move => /kick$/.test(move.id) || ['lowsweep', 'tripleaxel', 'triplearrows'].includes(move.id);
const HAZARDS = ['spikes', 'stealthrock', 'gmaxsteelsurge'];
const X1_2 = [4915, 4096];
const X1_3 = [5325, 4096];

const dust = {
	onModifySecondaries(secondaries) {
		return secondaries.filter(effect => !!(effect.self || effect.dustproof));
	},
	onDamage(damage, target, source, effect) {
		if (effect && HAZARDS.includes(effect.id)) return false;
	},
	flags: { breakable: 1 },
};
const rush = {
	flags: {},
	onModifySpe(spe, pokemon) {
		if (!pokemon.activeMoveActions) return this.chainModify(1.5);
	},
	onBasePowerPriority: 19,
	onBasePower(basePower, pokemon) {
		if (pokemon.activeMoveActions <= 1) return this.chainModify(X1_2);
	},
	...says('In its first turn out, this Pokemon has 1.5x Speed and its attacks 1.2x power.'),
};

const ABILITIES = {
	frozenmist: { name: 'Frozen Mist', num: -2317, rating: 3.5, ...dust, ...says('No damage from hazards, no secondary effects of attacks.') },
	badcompany: {
		name: 'Bad Company', num: -2318, rating: 3, flags: {},
		onTryBoost(boost, target, source) {
			if (source && target !== source) return;
			for (const stat in boost) if (boost[stat] < 0) delete boost[stat];
		},
		onDamage(damage, target, source, effect) {
			if (effect && effect.id === 'recoil') {
				if (!this.activeMove) throw new Error('Battle.activeMove is null');
				if (this.activeMove.id !== 'struggle') return null;
			}
		},
		...says('This Pokemon does not lower its own stats and takes no recoil.'),
	},
	fatalprecision: {
		name: 'Fatal Precision', num: -2319, rating: 3, flags: {},
		onSourceModifyAccuracyPriority: -9,
		onAnyAccuracy(accuracy, target, source, move) {
			if (move && source === this.effectState.target && target.runEffectiveness(move) > 0) return true;
			return accuracy;
		},
		onModifyDamage(damage, source, target, move) {
			if (target.getMoveHitData(move).typeMod > 0) return this.chainModify(X1_2);
		},
		...says("This Pokemon's super effective attacks can't miss and deal 1.2x damage."),
	},
	blubberdefense: { name: 'Blubber Defense', num: -2320, rating: 3.5, flags: { breakable: 1 }, ...as('multiscale', 'onSourceModifyDamage'), ...says('If this Pokemon is at full HP, damage taken from attacks is halved.') },
	bullrush: { name: 'Bull Rush', num: -2321, rating: 3, ...rush },
	quillrush: { name: 'Quill Rush', num: -2322, rating: 3, ...rush },
	felineprowess: {
		name: 'Feline Prowess', num: -2323, rating: 5, flags: {},
		onModifySpAPriority: 5,
		onModifySpA() {
			return this.chainModify(2);
		},
		...says("This Pokemon's Special Attack is doubled."),
	},
	wanderingsoul: { name: 'Wandering Soul', num: -2324, rating: 2.5, flags: {}, ...as('wanderingspirit', 'onDamagingHit'), ...says('Pokemon making contact with this Pokemon have their Ability swapped with this one.') },
	cashsplash: {
		name: 'Cash Splash', num: -2325, rating: 4.5, flags: { breakable: 1 },
		onSourceModifyAtkPriority: 5, onSourceModifySpAPriority: 5,
		...as('waterbubble', 'onSourceModifyAtk', 'onSourceModifySpA', 'onModifyAtk', 'onModifySpA'),
		...says("This Pokemon's Water power is 2x; Fire power against it is halved."),
	},
	phoenixdown: {
		name: 'Phoenix Down', num: -2326, rating: 5, flags: { notransform: 1, failskillswap: 1 },
		onDamagePriority: -100,
		onDamage(damage, target) {
			if (damage < target.hp || target.m.phoenix) return;
			target.m.phoenix = true;
			this.add('-ability', target, 'Phoenix Down');
			const half = Math.floor(target.maxhp / 2);
			if (target.hp <= half) { target.hp = half + 1; return 1; }
			return target.hp - half;
		},
		...says('Once per battle, this Pokemon is back at half its HP instead of fainting.'),
	},
	bonezone: {
		name: 'Bone Zone', num: -2327, rating: 3, flags: {},
		onModifyMove(move) {
			if (!BONES.includes(move.id)) return;
			move.ignoreImmunity = true;
			move.onEffectiveness = typeMod => Math.max(typeMod, 0);
		},
		...says("This Pokemon's bone moves hit through immunities and resistances."),
	},
	alchemicpower: { name: 'Alchemic Power', num: -2328, rating: 0, flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1 }, ...as('powerofalchemy', 'onAllyFaint'), ...says('This Pokemon copies the Ability of an ally that faints.') },
	valiantshield: {
		name: 'Valiant Shield', num: -2329, rating: 3.5, flags: {},
		onStart(pokemon) {
			this.boost({ def: 1 }, pokemon);
		},
		...says("On switch-in, this Pokemon's Defense is raised by 1 stage."),
	},
	striker: {
		name: 'Striker', num: -2330, rating: 3, flags: {},
		onBasePowerPriority: 23,
		onBasePower(basePower, attacker, defender, move) {
			if (kicks(move)) return this.chainModify(X1_3);
		},
		...says("This Pokemon's kicking moves have 1.3x power."),
	},
	blazingsoul: {
		name: 'Blazing Soul', num: -2331, rating: 3, flags: {},
		onModifyPriority(priority, pokemon, target, move) {
			if (move && move.type === 'Fire' && pokemon.hp === pokemon.maxhp) return priority + 1;
		},
		...says("If this Pokemon is at full HP, its Fire-type moves have +1 priority."),
	},
	sagepower: {
		name: 'Sage Power', num: -2332, rating: 4.5, flags: {},
		...as('gorillatactics', 'onStart', 'onBeforeMove', 'onModifyMove', 'onDisableMove', 'onEnd'),
		onModifySpAPriority: 1,
		onModifySpA(spa, pokemon) {
			if (!pokemon.volatiles['dynamax']) return this.chainModify(1.5);
		},
		...says("This Pokemon's Sp. Atk is 1.5x, but it can only select the first move it executes."),
	},
};

const attack = (num, name, type, category, basePower, accuracy, pp, rest) => ({ num, name, type, category, basePower, accuracy, pp, priority: 0, target: 'normal', secondary: null, ...rest });
const MOVES = {
	soulrobbery: attack(-2324, 'Soul Robbery', 'Psychic', 'Special', 100, 100, 5, { flags: { protect: 1, mirror: 1, bypasssub: 1 }, stealsBoosts: true, ...says("Steals target's boosts before dealing damage.") }),
	aquafang: attack(-2325, 'Aqua Fang', 'Water', 'Physical', 80, 100, 10, { flags: { contact: 1, protect: 1, mirror: 1, bite: 1 }, ...says('No additional effect.') }),
	prismlaser: attack(-2326, 'Prism Laser', 'Psychic', 'Special', 160, 100, 4, { flags: { recharge: 1, protect: 1, mirror: 1 }, self: { volatileStatus: 'mustrecharge' }, ...says('User cannot move next turn.') }),
	sonicslash: attack(-2327, 'Sonic Slash', 'Flying', 'Physical', 0, 100, 10, {
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		basePowerCallback(pokemon, target, move) {
			return this.dex.moves.get('electroball').basePowerCallback.call(this, pokemon, target, move);
		},
		...says('More power the faster the user is than the target.'),
	}),
};
const LIKE = { soulrobbery: 'psychic', aquafang: 'crunch', prismlaser: 'photongeyser', sonicslash: 'airslash' };

function patch(tables, change) {
	const { Moves, Abilities, Items, Conditions } = tables;
	const set = (table, id, row, ...text) => { table[id] = { ...table[id], ...row, ...(text.length ? says(...text) : {}) }; };
	require('./frostbite.js').conditions(Conditions);
	require('./frostbite.js').items(Items);
	require('./fangame-untamed.js').frostbites(Moves);

	set(Moves, 'blizzard', {}, "10% chance to frostbite foe(s). Can't miss in Snow.");

	// Moves with another effect, or none.
	for (const id of ['sandattack', 'smokescreen']) set(Moves, id, { boosts: { atk: -1 } }, "Lowers the target's Attack by 1.");
	set(Moves, 'flash', { category: 'Special', basePower: 60, boosts: undefined, flags: { protect: 1, mirror: 1, metronome: 1 }, secondary: { chance: 50, boosts: { atk: -1 } } }, "50% chance to lower the target's Attack by 1.");
	for (const id of ['mudslap', 'mudbomb', 'muddywater', 'octazooka', 'mirrorshot', 'leaftornado', 'nightdaze', 'steamroller']) set(Moves, id, { secondary: null }, 'No additional effect.');
	set(Moves, 'steamroller', {}, 'Damage doubles and no accuracy check if target used Minimize.');
	set(Moves, 'muddywater', {}, 'No additional effect. Hits adjacent foes.');
	set(Moves, 'rockslide', { secondary: { chance: 20, volatileStatus: 'flinch' } }, '20% chance to make the foe(s) flinch.');
	set(Moves, 'dragonrush', { secondary: { chance: 30, volatileStatus: 'flinch' } }, '30% chance to make the target flinch.');
	set(Moves, 'razorshell', { secondary: null, critRatio: 2 }, 'High critical hit ratio.');
	set(Moves, 'frostbreath', { secondary: { chance: 30, status: 'frb' } }, 'Always results in a critical hit. 30% chance to frostbite.');
	set(Moves, 'freezedry', { secondary: { chance: 10, status: 'frb' } }, '10% chance to frostbite. Super effective on Water.');
	set(Moves, 'freezingglare', { secondary: { chance: 30, status: 'frb' } }, '30% chance to frostbite the target.');
	set(Moves, 'bleakwindstorm', { secondary: { chance: 20, status: 'frb' } }, "20% chance to frostbite foe(s). Can't miss in rain.");
	set(Moves, 'chargebeam', { secondary: { chance: 100, self: { boosts: { spa: 1 } } } }, "100% chance to raise the user's Sp. Atk by 1.");
	set(Moves, 'headcharge', { secondary: { chance: 10, boosts: { def: -1 } } }, "Has 1/4 recoil. 10% chance to lower the target's Defense by 1.");
	set(Moves, 'shellsidearm', { ignoreAbility: true, secondary: { chance: 10, status: 'psn' } }, '10% psn. Physical+contact if it would be stronger. Ignores Abilities.');
	set(Moves, 'zippyzap', { willCrit: true, secondary: null }, 'Usually goes first. Always results in a critical hit.');
	set(Moves, 'bittermalice', {
		secondary: { chance: 30, status: 'frb' },
		basePowerCallback: (pokemon, target, move) => (target.status || target.hasAbility('comatose') ? move.basePower * 2 : move.basePower),
	}, '2x power if the target has a status. 30% chance to frostbite.');
	set(Moves, 'chloroblast', { chloroblastRecoil: undefined, recoil: [33, 100] }, 'Has 33% recoil.');
	set(Moves, 'diamondstorm', { category: 'Special' });
	set(Moves, 'roaroftime', { self: undefined, forceSwitch: true, flags: { protect: 1, mirror: 1, metronome: 1 } }, 'Forces the target to switch to a random ally.');
	set(Moves, 'triplekick', { basePowerCallback: (pokemon, target, move) => 20 * move.hit }, 'Hits 3 times. Each hit can miss, but power rises.');
	set(Moves, 'beatup', { basePower: 25, basePowerCallback: undefined, onModifyMove: undefined, multihit: [2, 5] }, 'Hits 2-5 times in one turn.');
	set(Moves, 'skullbash', {
		onTryMove(attacker, defender, move) {
			if (attacker.removeVolatile(move.id)) return;
			this.add('-prepare', attacker, move.name);
			this.boost({ def: 1, atk: 1 }, attacker, attacker, move);
			if (!this.runEvent('ChargeMove', attacker, defender, move)) return;
			attacker.addVolatile('twoturnmove', defender);
			return null;
		},
	}, 'Raises user\'s Attack and Defense by 1 on turn 1. Hits turn 2.');
	// They rest only if the target is still there.
	for (const [id, status, chance, word] of [['blastburn', 'brn', 60, 'burn'], ['hydrocannon', 'frb', 60, 'frostbite'], ['frenzyplant', 'tox', 80, 'badly poison'], ['meteorassault', 'par', 60, 'paralyze']]) {
		set(Moves, id, {
			self: undefined, secondary: { chance, status },
			onAfterMoveSecondarySelf(pokemon, target) {
				if (target && target.hp) pokemon.addVolatile('mustrecharge');
			},
		}, `${chance}% chance to ${word}. User recharges unless the target fainted.`);
	}
	// Of their own type, they cannot miss.
	for (const [id, type] of [['thunderwave', 'Electric'], ['willowisp', 'Fire']]) {
		set(Moves, id, { onModifyMove(move, pokemon) { if (pokemon.hasType(type)) move.accuracy = true; } }, `${type === 'Fire' ? 'Burns' : 'Paralyzes'} the target. Can't miss if the user is ${type} type.`);
	}

	// Abilities.
	set(Abilities, 'shielddust', dust, 'No damage from hazards, no secondary effects of attacks.');
	set(Abilities, 'magmaarmor', {
		onUpdate(pokemon) {
			if (pokemon.status !== 'frb') return;
			this.add('-activate', pokemon, 'ability: Magma Armor');
			pokemon.cureStatus();
		},
		onSetStatus(status, target, source, effect) {
			if (status.id !== 'frb') return;
			if (effect && effect.status) this.add('-immune', target, '[from] ability: Magma Armor');
			return false;
		},
	}, 'This Pokemon cannot be frostbitten.');
	for (const [hook, priority] of [['onModifyAtk', 5], ['onModifySpA', 5]]) set(Abilities, 'defeatist', {
		[`${hook}Priority`]: priority,
		[hook](stat, pokemon) {
			if (pokemon.hp <= pokemon.maxhp / 3) return this.chainModify(0.5);
		},
	}, 'While this Pokemon has 1/3 or less of its max HP, its Attack and Sp. Atk are halved.');
	set(Abilities, 'flowergift', {
		onAllyModifySpD: undefined,
		onModifySpe(spe, pokemon) {
			if (['sunnyday', 'desolateland'].includes(pokemon.effectiveWeather())) return this.chainModify(1.5);
		},
	}, 'If user is Cherrim and Sunny Day is active, its Speed and the Atk of it and its allies are 1.5x.');
	set(Abilities, 'illuminate', {
		onTryBoost: undefined, onModifyMove: undefined, flags: {},
		onSourceModifyAccuracyPriority: -1,
		onSourceModifyAccuracy(accuracy) {
			if (typeof accuracy === 'number') return this.chainModify(X1_2);
		},
	}, "This Pokemon's moves have their accuracy multiplied by 1.2.");
	set(Abilities, 'illusion', {
		onBasePowerPriority: 19,
		onBasePower(basePower, pokemon) {
			if (pokemon.illusion) return this.chainModify(X1_3);
		},
	}, 'This Pokemon appears as the last one in the party, with 1.3x power, until it takes direct damage.');
	set(Abilities, 'watercompaction', {
		onSourceModifyDamage(damage, source, target, move) {
			if (move.type === 'Water') return this.chainModify(0.5);
		},
	}, 'Water damage taken is halved, and raises its Defense by 2.');
	set(Abilities, 'icebody', {
		onDamagingHit(damage, target, source, move) {
			if (this.checkMoveMakesContact(move, source, target) && this.randomChance(3, 10)) source.trySetStatus('frb', target);
		},
	}, 'Heals 1/16 of its max HP each turn in Snow. 30% chance to frostbite on contact.');
	set(Abilities, 'liquidvoice', {
		onBasePowerPriority: 23,
		onBasePower(basePower, pokemon, target, move) {
			if (move.flags['sound']) return this.chainModify(X1_2);
		},
	}, "This Pokemon's sound-based moves become Water type and have 1.2x power.");
	for (const hook of ['onModifyAtk', 'onModifySpA']) set(Abilities, 'transistor', { [hook](stat, attacker, defender, move) { if (move.type === 'Electric') return this.chainModify(1.5); } }, "This Pokemon's Electric-type attacks have 1.5x power.");
	set(Abilities, 'rivalry', {
		onBasePower(basePower, attacker, defender) {
			if (attacker.gender && attacker.gender === defender.gender) return this.chainModify(1.25);
		},
	}, "This Pokemon's attacks do 1.25x on same gender targets.");
	set(Abilities, 'mountaineer', {
		isNonstandard: null,
		onDamage(damage, target, source, effect) {
			if (effect && effect.id === 'stealthrock') return false;
		},
		onTryHit(target, source, move) {
			if (move.type !== 'Rock' || target === source) return;
			this.add('-immune', target, '[from] ability: Mountaineer');
			return null;
		},
	}, 'This Pokemon is immune to Rock-type attacks and Stealth Rock.');
	set(Abilities, 'corrosion', {
		onModifyMovePriority: -5,
		onModifyMove(move) {
			if (move.type === 'Poison' && move.ignoreImmunity !== true) move.ignoreImmunity = { ...move.ignoreImmunity, Poison: true };
		},
	}, 'Its Poison moves hit Steel types. It can poison Poison and Steel types.');
	for (const [id, name] of [['protean', 'Protean'], ['libero', 'Libero']]) set(Abilities, id, {
		onSwitchIn: undefined,
		onPrepareHit(source, target, move) {
			if (move.hasBounced || move.flags['futuremove'] || move.sourceEffect === 'snatch' || move.callsMove) return;
			const { type } = move;
			if (type && type !== '???' && source.getTypes().join() !== type && source.setType(type)) this.add('-start', source, 'typechange', type, `[from] ability: ${name}`);
		},
	}, "This Pokemon's type changes to the type of the move it is using.");
	set(Abilities, 'intrepidsword', { onStart(pokemon) { this.boost({ atk: 1 }, pokemon); } }, "On switch-in, this Pokemon's Attack is raised by 1 stage.");
	set(Abilities, 'battlebond', {
		onSourceAfterFaint(length, target, source, effect) {
			if (!effect || effect.effectType !== 'Move' || source.species.id !== 'greninja' || source.transformed || !source.hp || !source.side.foePokemonLeft()) return;
			this.add('-activate', source, 'ability: Battle Bond');
			source.formeChange('Greninja-Ash', this.effect, true);
		},
	}, 'After KOing a Pokemon: becomes Ash-Greninja.');
	change(Abilities, 'disguise', 'onUpdate', () => function (pokemon) {
		if (!['mimikyu', 'mimikyutotem'].includes(pokemon.species.id) || !this.effectState.busted) return;
		pokemon.formeChange(pokemon.species.id === 'mimikyutotem' ? 'Mimikyu-Busted-Totem' : 'Mimikyu-Busted', this.effect, true);
	});
	set(Abilities, 'disguise', {}, 'The first hit it takes is blocked, and it takes 0 damage instead.');
}

module.exports = { ABILITIES, MOVES, LIKE, patch };
