'use strict';
/**
 * Fangames: what Sanctified has in its own format beyond partner-sanctified.js and the numbers in
 * fangame-sanctified.json: the moves and items only its official Pokemon use, and what it changes in official
 * moves and items.
 *
 * Credit: the Spiral server's Sanctified project, by what the Dawn / Chromatic server has public of it, with its
 * owner's OK. Those are descriptions; the code is ours.
 *
 *   Windchill           freezes: the status is frz, as in the section.
 *   Lock-on Shock       "switching foes": those that came in this turn.
 *   Wave Pierce         a protection is broken; the screens go before it hits, unless the target is immune.
 *   Soul Dew            is its older self, for Latias and Latios (Stealth - E.W. is for the Sanctified ones).
 *   Frost Orb           is the one thing that gives a frostbite (frostbite.js).
 *   The contest Berries go by the move's own contest type.
 *
 * Left out, for nothing public says what they do: the abilities Bounce Guard, Wonder Field, Monolith and Combustible
 * (their Pokemon keep the official one, or go without) and the moves Enchanting Rhythm and Gum Blast.
 */

const says = (shortDesc, desc = shortDesc) => ({ shortDesc, desc });
const attack = (num, name, type, category, basePower, accuracy, pp, rest) => ({ num, name, type, category, basePower, accuracy, pp, priority: 0, target: 'normal', secondary: null, ...rest });

const MOVES = {
	poisonhorn: attack(-2316, 'Poison Horn', 'Poison', 'Physical', 120, 85, 10, {
		flags: { contact: 1, protect: 1, mirror: 1 }, secondary: { chance: 10, status: 'psn' }, ...says('10% chance to poison the target.'),
	}),
	windchill: attack(-2317, 'Windchill', 'Flying', 'Status', 0, 75, 10, {
		flags: { protect: 1, reflectable: 1, mirror: 1, metronome: 1, wind: 1 }, status: 'frz', ...says('Freezes the target. Ice types are immune.'),
	}),
	buffup: attack(-2318, 'Buff Up', 'Normal', 'Status', 0, true, 10, {
		target: 'self', flags: { snatch: 1, dance: 1 }, boosts: { atk: 3 }, ...says("Raises the user's Attack by 3."),
	}),
	forestsvoice: attack(-2319, "Forest's Voice", 'Grass', 'Special', 90, 100, 10, {
		flags: { sound: 1, protect: 1, mirror: 1, bypasssub: 1 }, secondary: { chance: 100, self: { onHit() { this.field.setTerrain('grassyterrain'); } } }, ...says('Sets Grassy Terrain.'),
	}),
	beastrampage: attack(-2320, 'Beast Rampage', 'Fighting', 'Physical', 120, 100, 15, {
		flags: { contact: 1, protect: 1, mirror: 1 }, recoil: [1, 4], ...says('Has 1/4 recoil.'),
	}),
	lockonshock: attack(-2321, 'Lock-on Shock', 'Electric', 'Physical', 65, 100, 10, {
		flags: { contact: 1, protect: 1, mirror: 1, bypasssub: 1 }, infiltrates: true,
		onBasePower(basePower, source, target) {
			if (!target.activeTurns) return this.chainModify(1.5);
		},
		...says('1.5x power on a foe that came in this turn. Ignores Substitutes and screens.'),
	}),
	wavepierce: attack(-2322, 'Wave Pierce', 'Water', 'Special', 80, 100, 10, {
		flags: { contact: 1, mirror: 1 }, breaksProtect: true, overrideDefensiveStat: 'def',
		onTryHit(pokemon) {
			for (const screen of ['reflect', 'lightscreen', 'auroraveil']) pokemon.side.removeSideCondition(screen);
		},
		...says("Destroys screens and protection. Damage by the target's Defense.", "Goes through and breaks a protection, removes Reflect, Light Screen and Aurora Veil unless the target is immune, and deals damage by the target's Defense instead of its Special Defense."),
	}),
	emperorvine: attack(-2323, 'Emperor Vine', 'Grass', 'Physical', 90, 100, 5, {
		flags: { protect: 1, mirror: 1 }, self: { boosts: { atk: -1, spa: 1 } }, ...says("Lowers the user's Attack by 1 and raises its Sp. Atk by 1."),
	}),
};
/** Two official ones the generation's tables here do not have yet: Mega Lucario Z's and Mega Tatsugiri's. */
const ABILITIES = {
	auraguard: {
		name: 'Aura Guard', num: 319, rating: 3.5, flags: { breakable: 1 },
		onSourceModifyDamage(damage, source, target, move) {
			if (this.checkMoveMakesContact(move, source, target)) return this.chainModify(0.5);
		},
		...says('This Pokemon receives 1/2 damage from contact moves.'),
	},
	specialorder: {
		name: 'Special Order', num: 320, rating: 3, flags: {},
		onStart(pokemon) {
			this.boost({ spa: 1 }, pokemon);
		},
		...says("On switch-in or Mega Evolution, this Pokemon's Sp. Atk is raised by 1 stage."),
	},
};
/** The official move each is drawn as. */
const LIKE = {
	poisonhorn: 'poisonjab', windchill: 'icywind', buffup: 'swordsdance', forestsvoice: 'hypervoice', beastrampage: 'closecombat', lockonshock: 'wildcharge', wavepierce: 'hydropump', emperorvine: 'powerwhip',
};

/** Half the damage of an attack, once. */
const halves = (num, name, icon, what, hit, rest) => ({
	num, name, icon, isBerry: true, naturalGift: { basePower: 80, type: 'Normal' },
	onSourceModifyDamage(damage, source, target, move) {
		if (!hit(move, target)) return;
		const through = target.volatiles['substitute'] && !move.flags['bypasssub'] && !(move.infiltrates && this.gen >= 6);
		if (through || !target.eatItem()) return;
		this.add('-enditem', target, this.effect, '[weaken]');
		return this.chainModify(0.5);
	},
	onEat() {},
	...says(`Halves damage taken from a ${what}. Single use.`), ...rest,
});
const against = type => (move, target) => move.type === type && target.getMoveHitData(move).typeMod > 0;
const holds = (pokemon, ...names) => names.includes(pokemon.baseSpecies.baseSpecies);

const ITEMS = Items => {
	const rows = {
		amuletcoin: { num: 4790, name: 'Amulet Coin', icon: 'bignugget', itemUser: ['Meowth', 'Meowth-Alola', 'Persian', 'Persian-Alola'], fling: { basePower: 30 },
			onModifyAtkPriority: 1,
			onModifyAtk(atk, pokemon) { if (['Meowth', 'Meowth-Alola', 'Persian', 'Persian-Alola'].includes(pokemon.species.name)) return this.chainModify(1.5); },
			...says('If held by a Meowth or Persian of Kanto or Alola, its Attack is 1.5x.') },
		puritypearl: { num: 4791, name: 'Purity Pearl', icon: 'whiteherb', itemUser: ['Spoink', 'Grumpig'], fling: { basePower: 30 },
			onTryHit(target, source, move) {
				if (target === source || move.type !== 'Dark' || !holds(target, 'Spoink', 'Grumpig')) return;
				this.add('-immune', target, '[from] item: Purity Pearl');
				return null;
			},
			...says('If held by a Spoink or a Grumpig, it is immune to Dark-type moves.') },
		cumberberry: halves(4792, 'Cumber Berry', 'kebiaberry', 'super effective Clean-type attack', against('Clean')),
		jogiberry: halves(4793, 'Jogi Berry', 'payapaberry', 'super effective Elastic-type attack', against('Elastic')),
		frostorb: { num: 4794, name: 'Frost Orb', icon: 'nevermeltice', fling: { basePower: 30, status: 'frb' },
			onResidualOrder: 28, onResidualSubOrder: 3,
			onResidual(pokemon) { pokemon.trySetStatus('frb', pokemon); },
			...says('At the end of each turn, this item attempts to frostbite the holder.') },
	};
	return Object.fromEntries(Object.entries(rows).map(([id, { icon, ...row }]) => [id, { ...row, spritenum: Items[icon].spritenum }]));
};

function patch({ Moves, Items, Conditions }, change) {
	const set = (table, id, row) => { table[id] = { ...table[id], ...row }; };
	require('./frostbite.js').conditions(Conditions);

	set(Moves, 'poisontail', { secondary: { chance: 20, status: 'tox' }, ...says('High critical hit ratio. 20% chance to badly poison.') });
	set(Moves, 'xscissor', { critRatio: 2, ...says('High critical hit ratio.') });
	set(Moves, 'highhorsepower', { secondary: { chance: 10, volatileStatus: 'flinch' }, ...says('10% chance to flinch.') });
	set(Moves, 'dragonclaw', { secondary: { chance: 20, boosts: { atk: -1 } }, ...says("20% chance to lower the target's Attack by 1.") });
	set(Moves, 'direclaw', { secondary: { chance: 100, status: 'psn' }, ...says('100% chance to poison the target.') });
	set(Moves, 'behemothbash', { overrideOffensiveStat: 'def', ...says("Uses the user's Defense instead of its Attack.") });
	set(Moves, 'lifedew', { heal: [1, 3], ...says('Heals the user and its allies by 1/3 their max HP.') });
	set(Moves, 'lastrespects', { basePowerCallback: pokemon => 60 + 20 * pokemon.side.totalFainted, ...says('60 power, +20 for each time a party member fainted.') });
	set(Moves, 'punishment', { basePowerCallback: (pokemon, target) => Math.min(200, 65 + 30 * target.positiveBoosts()), ...says("65 power, +30 for each of the target's stat boosts. Max 200.") });
	set(Moves, 'roaroftime', { self: undefined, flags: { protect: 1, mirror: 1, metronome: 1, cantusetwice: 1, sound: 1, bypasssub: 1 }, ...says('Cannot be selected the turn after it is used.') });
	set(Moves, 'aeroblast', {
		secondary: { chance: 100, onHit(target, source, move) {
			if (target.hp) this.boost({ evasion: -1 }, target, source);
			const hazards = ['spikes', 'toxicspikes', 'stealthrock', 'stickyweb', 'gmaxsteelsurge'];
			for (const side of [target.side, source.side]) {
				for (const id of ['reflect', 'lightscreen', 'auroraveil', 'safeguard', 'mist', ...hazards]) {
					if (side.removeSideCondition(id)) this.add('-sideend', side, this.dex.conditions.get(id).name, '[from] move: Aeroblast', `[of] ${source}`);
				}
			}
			this.field.clearTerrain();
		} },
		...says('High critical hit ratio. -1 evasion; clears hazards, screens and terrain.'),
	});

	change(Items, 'shellbell', 'onAfterMoveSecondarySelf', () => function (pokemon, target, move) {
		if (move.totalDamage && !pokemon.forceSwitchFlag) this.heal(move.totalDamage / 4, pokemon);
	});
	set(Items, 'shellbell', says('After an attack, holder gains 1/4 of the damage in HP dealt to other Pokemon.'));
	const dew = function (stat, pokemon) {
		if (holds(pokemon, 'Latias', 'Latios')) return this.chainModify(1.5);
	};
	set(Items, 'souldew', { onBasePower: undefined, onModifySpAPriority: 1, onModifySpA: dew, onModifySpDPriority: 1, onModifySpD: dew, ...says('If held by a Latias or a Latios, its Sp. Atk and Sp. Def are 1.5x.') });
	for (const [id, kind] of [['belueberry', 'Tough'], ['durinberry', 'Clever'], ['watmelberry', 'Cute'], ['pamtreberry', 'Beautiful'], ['spelonberry', 'Cool']]) {
		const { onSourceModifyDamage, onEat } = halves(0, '', '', '', move => move.contestType === kind);
		set(Items, id, { onSourceModifyDamage, onEat, ...says(`Halves damage taken from a ${kind} contest move. Single use.`) });
	}
}

module.exports = { ABILITIES, MOVES, LIKE, ITEMS, patch };
