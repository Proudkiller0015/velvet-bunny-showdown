'use strict';
/**
 * Partner: what the Pokemon of Pokémon Insurgence use that Showdown does not have (partner.js lays it into
 * the section's dex): the Delta forms, the armored and primal forms, and the game's own Megas.
 *
 * Credit: Pokémon Insurgence (thesuzerain and the Insurgence team); data and sprites from the Dawn /
 * Chromatic server, from what it has public, with its owner's OK. Parts of the mechanics are ported from
 * Pokéathlon's server (github.com/pokeathlon/pokemon-showdown, data/mods/gen9insurgence), which is
 * under the MIT License:
 *
 *   Copyright (c) 2011-2024 Guangcong Luo and other contributors http://pokemonshowdown.com/
 *   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
 *   associated documentation files (the "Software"), to deal in the Software without restriction, including
 *   without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 *   copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
 *   following conditions: The above copyright notice and this permission notice shall be included in all
 *   copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF
 *   ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR
 *   A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR
 *   ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 *   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 *
 * The partner server's numbers come first, then Pokéathlon's mechanics, then the game's wiki
 * (wiki.p-insurgence.com). Where they differ, or say nothing, the reading here (each has a test in
 * test/partner-insurgence.test.js):
 *   Foundry, Intoxicate   1.3x, the partner server's and the wiki's number (Pokéathlon has 1.2x).
 *   Amplifier, -I         1.3x and 1.25x: two abilities on the partner server.
 *   Achilles Heel         2x, never 4x, on two types as well (the wiki).
 *   Chlorofury            the Speed comes with nobody fainted too; Unleafed likewise, for one turn.
 *   Vaporization          Water attacks, and Water status moves with a target, fail for everybody.
 *   Vampiric              a quarter of the damage of each hit that makes contact.
 *   Ethereal Shroud       Ghost's immunities and resistances, without its weaknesses.
 *   Omnitype              all eighteen types whenever it is asked about, its own two for its attacks.
 *   Regurgitation         Muk-Delta itself has a Horsea in its mouth (Water), as on Pokéathlon.
 *   Phototroph            nothing in rain or New Moon, 1/8 in sun, 1/16 in anything else.
 *   Winter Joy            by the server's calendar.
 *   Lernean               the damage of all hits together is 1.15x and 0.075x more for each new head.
 *   Sunflorite F and M    the stone says which Mega it is, whatever the gender.
 *   New Moon              all that the wiki says it does to official moves and abilities, in this mod only.
 */

const SUN = ['sunnyday', 'desolateland'];
const RAIN = ['raindance', 'primordialsea'];
const HAIL = ['hail', 'snowscape'];
const TYPES18 = ['Bug', 'Dark', 'Dragon', 'Electric', 'Fairy', 'Fighting', 'Fire', 'Flying', 'Ghost', 'Grass', 'Ground', 'Ice', 'Normal', 'Poison', 'Psychic', 'Rock', 'Steel', 'Water'];
const NIGHT = 'newmoon';

// ---- Kinds of ability there are several of.

/** 1.5x to the attacks of a type, always or in a pinch, as Blaze has it. */
function stronger(type, pinch) {
	const boost = function (value, attacker, defender, move) {
		if (move.type === type && (!pinch || attacker.hp <= attacker.maxhp / 3)) return this.chainModify(1.5);
	};
	return { onModifyAtkPriority: 5, onModifyAtk: boost, onModifySpAPriority: 5, onModifySpA: boost, flags: {}, rating: 2 };
}
const pinch = (name, num, type) => ({
	...stronger(type, true), name, num,
	desc: `When this Pokemon has 1/3 or less of its maximum HP, rounded down, its offensive stat is multiplied by 1.5 while using a ${type}-type attack.`,
	shortDesc: `At 1/3 or less of its max HP, this Pokemon's offensive stat is 1.5x with ${type} attacks.`,
});

/** Moves of one type become another's, with 1.3x power, as Pixilate has it. */
const KEEPS_TYPE = ['judgment', 'multiattack', 'naturalgift', 'revelationdance', 'technoblast', 'terrainpulse', 'weatherball'];
const converts = (from, to) => ({
	onModifyTypePriority: -1,
	onModifyType(move, pokemon) {
		if (move.type !== from || KEEPS_TYPE.includes(move.id) || (move.isZ && move.category !== 'Status') || (move.id === 'terablast' && pokemon.terastallized)) return;
		move.type = to;
		move.typeChangerBoosted = this.effect;
	},
	onBasePowerPriority: 23,
	onBasePower(basePower, pokemon, target, move) {
		if (move.typeChangerBoosted === this.effect) return this.chainModify([5325, 4096]);
	},
	flags: {},
	rating: 4,
});

/** More power to the moves with a flag. */
const flagged = (flag, power) => ({
	onBasePowerPriority: 7,
	onBasePower(basePower, attacker, defender, move) {
		if (move.flags[flag]) return this.chainModify(power);
	},
	flags: {},
	rating: 3,
});

/** Boosts that are taken back after some turns, the turn they come in counting. */
const lent = (id, get) => ({
	onStart(pokemon) {
		pokemon.removeVolatile(id);
		pokemon.addVolatile(id);
	},
	condition: {
		noCopy: true,
		durationCallback(pokemon) { return get(pokemon.side.totalFainted).turns; },
		onStart(pokemon) {
			this.effectState.boosts = get(pokemon.side.totalFainted).boosts;
			this.boost(this.effectState.boosts, pokemon, pokemon, this.dex.abilities.get(id));
		},
		onEnd(pokemon) {
			const back = Object.fromEntries(Object.entries(this.effectState.boosts).map(([stat, by]) => [stat, -by]));
			this.boost(back, pokemon, pokemon, this.dex.abilities.get(id));
		},
	},
	flags: {},
});

/** Protean Maxima: the form for each type, and the ability that comes with it. */
const EEVEE = {
	Normal: ['Eevee-Mega', ''], Water: ['Eevee-Mega-V', 'waterabsorb'], Electric: ['Eevee-Mega-J', 'voltabsorb'], Fire: ['Eevee-Mega-F', 'flashfire'],
	Psychic: ['Eevee-Mega-E', 'magicbounce'], Dark: ['Eevee-Mega-U', 'synchronize'], Grass: ['Eevee-Mega-L', 'chlorophyll'],
	Ice: ['Eevee-Mega-G', 'snowcloak'], Fairy: ['Eevee-Mega-S', 'cutecharm'],
};
/** Lernean: the forms from five heads on. */
const HEADS = ['Hydreigon-Mega-Five', 'Hydreigon-Mega-Six', 'Hydreigon-Mega-Seven', 'Hydreigon-Mega-Eight', 'Hydreigon-Mega-Nine'];
/** The moves Lernean leaves as they are, beside those that hit several times or for a set amount. */
const ONE_HIT = ['selfdestruct', 'explosion', 'mistyexplosion', 'naturalgift', 'fling', 'struggle'];
/** Regurgitation: what is in Muk-Delta's mouth. */
const mouth = species => (/^mukdelta([a-z]+)$/.test(species.id) ? species.forme.slice('Delta-'.length) : 'Water');

const ABILITIES = {
	psychocall: pinch('Psycho Call', -1001, 'Psychic'),
	spiritcall: pinch('Spirit Call', -1002, 'Ghost'),
	shadowcall: pinch('Shadow Call', -1003, 'Dark'),
	shadowsynergy: {
		...stronger('Dark'), name: 'Shadow Synergy', num: -1004, rating: 3.5,
		desc: "This Pokemon's offensive stat is multiplied by 1.5 while using a Dark-type attack.",
		shortDesc: "This Pokemon's offensive stat is multiplied by 1.5 while using a Dark-type attack.",
	},
	hubris: {
		name: 'Hubris', num: -1005, rating: 3,
		desc: "This Pokemon's Special Attack is raised by 1 stage if it attacks and knocks out another Pokemon.",
		shortDesc: "This Pokemon's Sp. Atk is raised by 1 stage if it attacks and KOes another Pokemon.",
		onSourceAfterFaint(length, target, source, effect) {
			if (effect && effect.effectType === 'Move') this.boost({ spa: length }, source);
		},
		flags: {},
	},
	noctem: {
		name: 'Noctem', num: -1006, rating: 4,
		desc: 'On switch-in, this Pokemon summons New Moon: 5 turns, or 8 if it is holding a Dark Rock.',
		shortDesc: 'On switch-in, this Pokemon summons New Moon.',
		onStart(source) { this.field.setWeather(NIGHT); },
		flags: {},
	},
	shadowdance: {
		name: 'Shadow Dance', num: -1007, rating: 3,
		desc: "If New Moon is active, this Pokemon's Speed is doubled.",
		shortDesc: "If New Moon is active, this Pokemon's Speed is doubled.",
		onModifySpe(spe, pokemon) {
			if (pokemon.effectiveWeather() === NIGHT) return this.chainModify(2);
		},
		flags: {},
	},
	absolution: {
		name: 'Absolution', num: -1008, rating: 2,
		desc: "If New Moon is active, this Pokemon's Special Attack is multiplied by 1.5 and it loses 1/8 of its maximum HP, rounded down, at the end of each turn. If this Pokemon is holding a Utility Umbrella, its Special Attack remains the same and it does not lose any HP.",
		shortDesc: "If New Moon is active, this Pokemon's Sp. Atk is 1.5x; loses 1/8 max HP per turn.",
		onModifySpAPriority: 5,
		onModifySpA(spa, pokemon) {
			if (pokemon.effectiveWeather() === NIGHT && !pokemon.hasItem('utilityumbrella')) return this.chainModify(1.5);
		},
		onWeather(target, source, effect) {
			if (effect.id === NIGHT && !target.hasItem('utilityumbrella')) this.damage(target.baseMaxhp / 8, target, target);
		},
		flags: {},
	},
	heliophobia: {
		name: 'Heliophobia', num: -1009, rating: 3,
		desc: 'At the end of each turn, this Pokemon restores 1/8 of its maximum HP, rounded down, if New Moon is active, and loses 1/8 of its maximum HP, rounded down, if Sunny Day is active. Neither happens if it is holding a Utility Umbrella.',
		shortDesc: 'This Pokemon is healed 1/8 by New Moon each turn and hurt 1/8 by sun.',
		onWeather(target, source, effect) {
			if (target.hasItem('utilityumbrella')) return;
			if (effect.id === NIGHT) this.heal(target.baseMaxhp / 8);
			else if (SUN.includes(effect.id)) this.damage(target.baseMaxhp / 8, target, target);
		},
		flags: {},
	},
	supercell: {
		name: 'Supercell', num: -1010, rating: 3,
		desc: "If New Moon or Rain Dance is active, this Pokemon's Special Attack is multiplied by 1.5.",
		shortDesc: "If New Moon or Rain Dance is active, this Pokemon's Sp. Atk is 1.5x.",
		onModifySpAPriority: 5,
		onModifySpA(spa, pokemon) {
			if ([NIGHT, ...RAIN].includes(pokemon.effectiveWeather())) return this.chainModify(1.5);
		},
		flags: {},
	},
	regurgitation: {
		name: 'Regurgitation', num: -1011, rating: 3.5,
		desc: "After this Pokemon hits with an attack or a status move with a target, the target loses 1/6 of its maximum HP, times the effectiveness of the type of the Pokemon in Muk-Delta's mouth: Water, or the one its form is named after.",
		shortDesc: "After it hits a target: 1/6 of its max HP, times the effectiveness of the mouth's type.",
		onSourceHit(target, source, move) {
			if (target === source || source.isAlly(target) || !/^mukdelta/.test(source.species.id)) return;
			(move.regurgitated ||= new Set()).add(target);
		},
		onAfterMoveSecondarySelf(source, _, move) {
			for (const target of move.regurgitated || []) {
				if (!target.hp || !target.isActive || target.isSemiInvulnerable()) continue;
				const type = mouth(source.species);
				if (!this.dex.getImmunity(type, target)) { this.add('-immune', target, '[from] ability: Regurgitation'); continue; }
				this.add('-activate', source, 'ability: Regurgitation');
				this.damage(target.baseMaxhp / 6 * 2 ** this.dex.getEffectiveness(type, target), target, source);
			}
		},
		flags: {},
	},
	amplifier: {
		...flagged('sound', [5325, 4096]), name: 'Amplifier', num: -1012,
		desc: "This Pokemon's sound-based moves have their power multiplied by 1.3.",
		shortDesc: "This Pokemon's sound-based moves have 1.3x power.",
	},
	amplifieri: {
		...flagged('sound', 1.25), name: 'Amplifier-I', num: -1013,
		desc: "This Pokemon's sound-based moves have their power multiplied by 1.25.",
		shortDesc: "This Pokemon's sound-based moves have 1.25x power.",
	},
	unleafed: {
		...lent('unleafed', fainted => ({ turns: fainted + 1, boosts: { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 } })),
		name: 'Unleafed', num: -1014, rating: 3.5,
		desc: 'On switch-in or Mega Evolution, this Pokemon raises its Attack, Defense, Special Attack, Special Defense and Speed by 1 stage. They go back after X + 1 turns, counting this one, where X is the number of fainted Pokemon in its party.',
		shortDesc: 'On switch-in, all stats +1 for X+1 turns; X is the number of fainted allies.',
	},
	chlorofury: {
		...lent('chlorofury', fainted => ({ turns: 2, boosts: { spe: 1, ...(fainted ? { spa: fainted } : {}) } })),
		name: 'Chlorofury', num: -1015, rating: 3,
		desc: 'On switch-in or Mega Evolution, this Pokemon raises its Speed by 1 stage and its Special Attack by X stages, where X is the number of fainted Pokemon in its party. They go back after 2 turns, counting this one.',
		shortDesc: 'On switch-in, for 2 turns: Speed +1 and Sp. Atk +X, the number of fainted allies.',
	},
	winterjoy: {
		name: 'Winter Joy', num: -1016, rating: 3,
		desc: "This Pokemon's Attack and Special Attack are multiplied by 1.4 from November to February, and by 0.7 from May to August.",
		shortDesc: 'Atk and Sp. Atk are 1.4x from November to February, 0.7x from May to August.',
		onModifyAtkPriority: 5,
		onModifyAtk() { return this.chainModify(season()); },
		onModifySpAPriority: 5,
		onModifySpA() { return this.chainModify(season()); },
		flags: {},
	},
	spectraljaws: {
		...flagged('bite', [5325, 4096]), name: 'Spectral Jaws', num: -1017, rating: 3.5,
		desc: "This Pokemon's biting moves are special and have their power multiplied by 1.3.",
		shortDesc: "This Pokemon's biting moves are special and have 1.3x power.",
		onModifyMove(move) {
			if (move.flags['bite'] && move.category === 'Physical') move.category = 'Special';
		},
	},
	vaporization: {
		name: 'Vaporization', num: -1018, rating: 3.5,
		desc: 'While this Pokemon is active, Water-type attacks and Water-type status moves with a target fail, whoever uses them. At the end of each turn, all Water-type Pokemon lose 1/8 of their maximum HP, rounded down.',
		shortDesc: 'Water moves fail for everyone. Water types lose 1/8 of their max HP each turn.',
		onAnyTryMove(user, target, move) {
			if (move.type !== 'Water' || (move.category === 'Status' && ['self', 'all', 'allySide', 'foeSide', 'allyTeam', 'allies'].includes(move.target))) return;
			this.attrLastMove('[still]');
			this.add('cant', this.effectState.target, 'ability: Vaporization', move, `[of] ${user}`);
			return false;
		},
		onResidualOrder: 26,
		onResidualSubOrder: 1,
		onResidual(pokemon) {
			if (!pokemon.hp) return;
			for (const target of this.getAllActive()) if (target.hp && target.hasType('Water')) this.damage(target.baseMaxhp / 8, target, pokemon);
		},
		flags: { breakable: 1 },
	},
	irrelephant: {
		name: 'Irrelephant', num: -1019, rating: 4,
		desc: "This Pokemon's attacks ignore the immunities a type gives. A target that is not grounded by an item, an Ability or a move is still immune to Ground.",
		shortDesc: "This Pokemon's attacks ignore type immunities.",
		onModifyMovePriority: -5,
		onModifyMove(move) {
			if (move.category !== 'Status') move.unhindered = true;
		},
		flags: {},
	},
	pendulum: {
		name: 'Pendulum', num: -1020, rating: 4.5,
		desc: 'The damage of a move this Pokemon uses on consecutive turns is multiplied by 1.2, 1.4, 1.6, 1.8 and 2 at the most. It goes back to normal if the Pokemon switches out or uses another move.',
		shortDesc: 'Damage of moves used on consecutive turns is increased. Max 2x after 5 turns.',
		onStart(pokemon) { pokemon.addVolatile('pendulum'); },
		// The item Metronome's own way, on top of the item.
		condition: {
			noCopy: true,
			onStart() {
				this.effectState.lastMove = '';
				this.effectState.times = 0;
			},
			onTryMovePriority: -2,
			onTryMove(pokemon, target, move) {
				if (!pokemon.hasAbility('pendulum')) {
					pokemon.removeVolatile('pendulum');
					return;
				}
				if (move.callsMove) return;
				const again = this.effectState.lastMove === move.id;
				if (again && (pokemon.moveLastTurnResult || pokemon.volatiles['twoturnmove'])) this.effectState.times++;
				else this.effectState.times = pokemon.volatiles['twoturnmove'] ? 1 : 0;
				this.effectState.lastMove = move.id;
			},
			onModifyDamage() {
				return this.chainModify([[4096, 4915, 5734, 6553, 7372, 8192][Math.min(5, this.effectState.times)], 4096]);
			},
		},
		flags: {},
	},
	athenian: {
		name: 'Athenian', num: -1021, rating: 5,
		desc: "This Pokemon's Special Attack is doubled.",
		shortDesc: "This Pokemon's Special Attack is doubled.",
		onModifySpAPriority: 5,
		onModifySpA() { return this.chainModify(2); },
		flags: {},
	},
	venomous: {
		name: 'Venomous', num: -1022, rating: 2.5,
		desc: 'Whatever this Pokemon would poison is badly poisoned instead.',
		shortDesc: 'Whatever this Pokemon would poison is badly poisoned instead.',
		flags: {},
	},
	prismguard: {
		name: 'Prism Guard', num: -1023, rating: 2.5,
		desc: 'Pokemon that attack this Pokemon without making contact lose 1/8 of their maximum HP, rounded down.',
		shortDesc: 'Pokemon hitting this Pokemon without contact lose 1/8 of their max HP.',
		onDamagingHitOrder: 1,
		onDamagingHit(damage, target, source, move) {
			if (target !== source && !this.checkMoveMakesContact(move, source, target)) this.damage(source.baseMaxhp / 8, source, target);
		},
		flags: {},
	},
	foundry: {
		...converts('Rock', 'Fire'), name: 'Foundry', num: -1024,
		desc: "This Pokemon's Rock-type moves become Fire-type moves and have their power multiplied by 1.3. Its Stealth Rock sets Stealth Coal, which hurts Pokemon that switch in by their weakness to Fire and stands beside a Stealth Rock.",
		shortDesc: "This Pokemon's Rock moves become Fire type and have 1.3x power. Sets Stealth Coal.",
		onModifyMove(move) {
			if (move.id === 'stealthrock') move.sideCondition = 'stealthcoal';
		},
	},
	periodicorbit: {
		name: 'Periodic Orbit', num: -1025, rating: 3.5,
		desc: "This Pokemon's Wish heals after 1 turn and again after 3, and its Doom Desire and Future Sight hit after 2 turns and again after 5. No other can be set at that target until the second has hit.",
		shortDesc: "This Pokemon's Wish, Doom Desire and Future Sight happen twice.",
		onAfterMove(source, target, move) {
			if (move.id === 'wish') {
				const wish = source.side.slotConditions[source.position]['wish'];
				if (wish && wish.source === source && wish.startingTurn === this.getOverflowedTurnCount()) source.side.addSlotCondition(source, 'orbitalwish', source);
			}
			if (['futuresight', 'doomdesire'].includes(move.id) && target) {
				const first = target.side.slotConditions[target.position]['futuremove'];
				if (!first || first.source !== source || first.orbit || !target.side.addSlotCondition(target, 'orbitalfuturemove', source)) return;
				first.orbit = true;
				Object.assign(target.side.slotConditions[target.position]['orbitalfuturemove'], { move: first.move, source, moveData: { ...first.moveData } });
			}
		},
		flags: {},
	},
	vampiric: {
		name: 'Vampiric', num: -1026, rating: 3.5,
		desc: "This Pokemon restores 1/4 of the damage its attacks deal when they make contact. A Big Root changes nothing.",
		shortDesc: 'This Pokemon heals 1/4 of the damage dealt by its contact moves.',
		onSourceDamagingHit(damage, target, source, move) {
			if (target !== source && source.hp && this.checkMoveMakesContact(move, source, target)) this.heal(damage / 4, source, target);
		},
		flags: {},
	},
	etherealshroud: {
		name: 'Ethereal Shroud', num: -1027, rating: 3.5,
		desc: 'This Pokemon is immune to Normal- and Fighting-type attacks and takes half damage from Bug- and Poison-type attacks, on top of its own types. Scrappy and Foresight get past the immunity.',
		shortDesc: 'This Pokemon has the immunities and resistances of a Ghost type on top of its own.',
		onTryHit(target, source, move) {
			if (target === source) return;
			if (['trickortreat', 'forestscurse'].includes(move.id)) {
				this.add('-fail', target);
				return null;
			}
			if (move.category === 'Status' || !['Normal', 'Fighting'].includes(move.type)) return;
			if (move.unhindered || move.ignoreImmunity === true || (move.ignoreImmunity && move.ignoreImmunity[move.type]) || target.volatiles['foresight']) return;
			this.add('-immune', target, '[from] ability: Ethereal Shroud');
			return null;
		},
		onSourceBasePowerPriority: 18,
		onSourceBasePower(basePower, attacker, defender, move) {
			if (['Bug', 'Poison'].includes(move.type)) return this.chainModify(0.5);
		},
		flags: { breakable: 1 },
	},
	speedswap: {
		name: 'Speed Swap', num: -1028, rating: 4,
		desc: 'On switch-in, this Pokemon sets Trick Room for 5 turns, or 8 if it is holding a Trick Rock. If Trick Room is already up, it ends.',
		shortDesc: 'On switch-in, this Pokemon sets Trick Room, or ends it.',
		onStart(pokemon) {
			this.add('-ability', pokemon, 'Speed Swap');
			this.field.addPseudoWeather('trickroom', pokemon, this.dex.moves.get('trickroom'));
		},
		flags: {},
	},
	blazeboost: {
		name: 'Blaze Boost', num: -1029, rating: 4.5,
		desc: "Before this Pokemon uses a Fire-type attack, its Attack, Special Attack and Speed are raised by 1 stage. An Emolga-Delta then takes its Blaze form until it switches out, in which it has a 10% chance to burn a Pokemon that makes contact with it.",
		shortDesc: 'Before a Fire attack, its Atk, Sp. Atk and Speed go up by 1. Emolga-Delta changes form.',
		onBeforeMovePriority: 0.5,
		onBeforeMove(pokemon, target, move) {
			if (move.type !== 'Fire' || move.category === 'Status') return;
			this.add('-ability', pokemon, 'Blaze Boost', 'boost');
			this.boost({ atk: 1, spa: 1, spe: 1 }, pokemon, pokemon);
			if (pokemon.species.id === 'emolgadelta' && !pokemon.transformed) pokemon.formeChange('Emolga-Delta-Blaze', this.effect);
		},
		onDamagingHit(damage, target, source, move) {
			if (target.species.id !== 'emolgadeltablaze' || !this.checkMoveMakesContact(move, source, target)) return;
			if (this.randomChance(1, 10)) source.trySetStatus('brn', target);
		},
		flags: {},
	},
	sleet: {
		name: 'Sleet', num: -1030, rating: 4,
		desc: 'On switch-in, this Pokemon summons Hail. While it is active, Hail hurts for 1/5 of maximum HP instead of 1/16.',
		shortDesc: 'On switch-in, summons Hail. While active, Hail hurts for 1/5 of max HP.',
		onStart() { this.field.setWeather('hail'); },
		flags: {},
	},
	windforce: {
		name: 'Wind Force', num: -1031, rating: 3,
		desc: 'This Pokemon is immune to Flying-type moves and raises its Speed by 1 stage when hit by a Flying-type move.',
		shortDesc: "This Pokemon's Speed is raised 1 stage if hit by a Flying move; Flying immunity.",
		onTryHit(target, source, move) {
			if (target === source || move.type !== 'Flying') return;
			if (!this.boost({ spe: 1 })) this.add('-immune', target, '[from] ability: Wind Force');
			return null;
		},
		flags: { breakable: 1 },
	},
	intoxicate: {
		...converts('Normal', 'Poison'), name: 'Intoxicate', num: -1032,
		desc: "This Pokemon's Normal-type moves become Poison-type moves and have their power multiplied by 1.3. This effect comes after other effects that change a move's type, but before Ion Deluge and Electrify's effects.",
		shortDesc: "This Pokemon's Normal-type moves become Poison type and have 1.3x power.",
	},
	phototroph: {
		name: 'Phototroph', num: -1033, rating: 3,
		desc: 'At the end of each turn, this Pokemon restores 1/16 of its maximum HP, rounded down, or 1/8 if Sunny Day is active. Nothing happens in Rain Dance or New Moon.',
		shortDesc: 'Heals 1/16 of its max HP each turn, 1/8 in sun, nothing in rain or New Moon.',
		onResidualOrder: 5,
		onResidualSubOrder: 5,
		onResidual(pokemon) {
			const weather = pokemon.effectiveWeather();
			if (![NIGHT, ...RAIN].includes(weather)) this.heal(pokemon.baseMaxhp / (SUN.includes(weather) ? 8 : 16));
		},
		flags: {},
	},
	eventhorizon: {
		name: 'Event Horizon', num: -1034, rating: 4.5,
		desc: 'A Pokemon that makes contact with this Pokemon cannot switch out as long as this Pokemon is active.',
		shortDesc: 'A Pokemon that makes contact with this Pokemon is trapped.',
		onDamagingHit(damage, target, source, move) {
			if (target.hp && this.checkMoveMakesContact(move, source, target)) source.addVolatile('trapped', target, move, 'trapper');
		},
		flags: {},
	},
	omnitype: {
		name: 'Omnitype', num: -1035, rating: 4,
		desc: "This Pokemon counts as being of every type when it is attacked and for the immunities types have. Its own attacks have the same-type attack bonus of its own types only.",
		shortDesc: 'When defending, this Pokemon has every type.',
		onStart(pokemon) { this.add('-ability', pokemon, 'Omnitype'); },
		flags: { breakable: 1, failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1 },
	},
	ancientpresence: {
		name: 'Ancient Presence', num: -1036, rating: 4,
		desc: "This Pokemon's attacks all have the same-type attack bonus and are neutral against every target. Immunities that types give do not count; those of an item, an Ability or a move do.",
		shortDesc: "This Pokemon's attacks have STAB and are always neutral.",
		onModifyMovePriority: -5,
		onModifyMove(move) {
			if (move.category === 'Status' || move.id === 'struggle') return;
			move.forceSTAB = true;
			move.unhindered = true;
			move.onEffectiveness = () => 0;
		},
		flags: {},
	},
	proteanmaxima: {
		name: 'Protean Maxima', num: -1037, rating: 4.5,
		desc: "If this Pokemon is an Eevee-Mega, at the start of a turn it takes the form of the move it is about to use, with that form's type, stats and a second Ability: Water (Vaporeon, Water Absorb), Electric (Jolteon, Volt Absorb), Fire (Flareon, Flash Fire), Psychic (Espeon, Magic Bounce), Dark (Umbreon, Synchronize), Grass (Leafeon, Chlorophyll), Ice (Glaceon, Snow Cloak), Fairy (Sylveon, Cute Charm) or Normal, its own.",
		shortDesc: "Eevee-Mega: takes the eeveelution form of its move's type, and that form's Ability.",
		onStart(pokemon) {
			for (const [, id] of Object.values(EEVEE)) if (id && pokemon.volatiles[`ability:${id}`]) pokemon.removeVolatile(`ability:${id}`);
			const [, ability] = Object.values(EEVEE).find(([name]) => name === pokemon.species.name) || [];
			if (!ability || pokemon.transformed) return;
			pokemon.addVolatile(`ability:${ability}`);
			this.add('-activate', pokemon, `ability: ${this.dex.abilities.get(ability).name}`);
		},
		onUpdate(pokemon) {
			if (pokemon.transformed || !/^eeveemega[a-z]?$/.test(pokemon.species.id)) return;
			const action = this.queue.willMove(pokemon);
			const [form] = (action && action.move && EEVEE[this.dex.moves.get(action.move.id).type]) || [];
			if (!form || form === pokemon.species.name) return;
			this.add('-activate', pokemon, 'ability: Protean Maxima');
			pokemon.formeChange(form, this.effect, true);
		},
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1 },
	},
	lernean: {
		name: 'Lernean', num: -1038, rating: 4.5,
		desc: 'If this Pokemon is a Hydreigon-Mega, it has five heads and grows another one each time its HP falls below 80%, 60%, 40% and 20%. They stay when it heals. Its attacks hit once for each head; all hits together deal 1.15 times the damage of the attack, and 0.075 times more for each head after the fifth. Additional effects happen once. Attacks that hit several times or for a set amount are not changed.',
		shortDesc: 'Hydreigon-Mega: more heads as HP falls. Attacks hit once per head, for 1.15x to 1.45x in all.',
		onUpdate(pokemon) {
			const heads = HEADS.indexOf(pokemon.species.name);
			if (!pokemon.hp || pokemon.transformed || heads < 0) return;
			const now = [0.8, 0.6, 0.4, 0.2].filter(part => pokemon.hp < pokemon.maxhp * part).length;
			if (now > heads) pokemon.formeChange(HEADS[now], this.effect, true);
		},
		onPrepareHit(source, target, move) {
			const heads = HEADS.indexOf(source.species.name) + 5;
			if (heads < 5 || move.category === 'Status' || move.multihit || move.damage || move.damageCallback || move.ohko ||
				move.flags['futuremove'] || move.isZ || move.isMax || ONE_HIT.includes(move.id)) return;
			move.multihit = heads;
			move.lernean = { heads, self: move.self };
			if (move.self) delete move.self;
		},
		// On the damage, not the base power: rounding that for each head made nine of them 1.6x.
		onModifyDamage(damage, pokemon, target, move) {
			if (move.lernean) return this.chainModify((1.15 + 0.075 * (move.lernean.heads - 5)) / move.lernean.heads);
		},
		// What an attack does besides the damage comes with the last hit.
		onSourceModifySecondaries(secondaries, target, source, move) {
			if (move.lernean && move.hit < move.lernean.heads) return [];
		},
		onAfterMoveSecondarySelf(source, target, move) {
			if (move.lernean && move.lernean.self && source.hp) this.actions.moveHit(source, source, move, move.lernean.self, false, true);
		},
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1 },
	},
};

/** Winter Joy's year. */
function season() {
	const month = new Date().getMonth();
	return [10, 11, 0, 1].includes(month) ? 1.4 : [4, 5, 6, 7].includes(month) ? 0.7 : 1;
}

// ---- Moves.

/** A hazard of up to five layers that may give a status, and that some types take away. */
const minefield = (name, status, absorbs, odds, weather) => ({
	name,
	onSideStart(side) {
		this.add('-sidestart', side, `move: ${name}`);
		this.effectState.layers = 1;
	},
	onSideRestart(side) {
		if (this.effectState.layers >= 5) return false;
		this.add('-sidestart', side, `move: ${name}`);
		this.effectState.layers++;
	},
	onSwitchIn(pokemon) {
		if (!pokemon.isGrounded()) return;
		if (pokemon.hasType(absorbs)) {
			this.add('-sideend', pokemon.side, `move: ${name}`, `[of] ${pokemon}`);
			pokemon.side.removeSideCondition(name.toLowerCase());
		} else if (!pokemon.hasItem('heavydutyboots') && this.randomChance(Math.min(10, this.effectState.layers * odds * (this.field.isWeather(weather) ? 2 : 1)), 10)) {
			pokemon.trySetStatus(status, pokemon.side.foe.active[0]);
		}
	},
});
/** The target becomes one type. */
const turnsInto = type => function (target) {
	if (target.getTypes().join() === type || !target.setType(type)) return false;
	this.add('-start', target, 'typechange', type);
};
/** The first turn of a move that charges, less it if `ready`. */
const charging = ready => function (attacker, defender, move) {
	if (attacker.removeVolatile(move.id)) return;
	this.add('-prepare', attacker, move.name);
	if (ready(attacker)) {
		this.attrLastMove('[still]');
		this.addMove('-anim', attacker, move.name, defender);
		return;
	}
	if (!this.runEvent('ChargeMove', attacker, defender, move)) return;
	attacker.addVolatile('twoturnmove', defender);
	return null;
};
const inTheDark = pokemon => pokemon.effectiveWeather() === NIGHT;

/** The Delta form Morph finds for a Pokemon, one of them at random if there are several. */
function deltaOf(battle, species) {
	if (/\bDelta\b/.test(species.forme)) return null;
	const deltas = (battle.dex.species.get(species.baseSpecies).otherFormes || []).map(name => battle.dex.species.get(name))
		.filter(s => s.game === 'insurgence' && /^Delta(-(Spider|Ruin|Water|Fairy|Berry|Cake))?$/.test(s.forme));
	const megas = species.isMega ? deltas.map(s => battle.dex.species.get(`${s.name}-Mega`)).filter(s => s.exists) : [];
	return megas.length ? battle.sample(megas) : deltas.length ? battle.sample(deltas) : null;
}
/** The last four moves a Delta learns by level, which is what Morph gives (Pokéathlon's learnsets). */
let levelMoves = null;
const movesOf = species => (levelMoves ||= require('./partner-insurgence-morph.json'))[(species.battleOnly || species.name).toLowerCase().replace(/[^a-z0-9]/g, '')];

const MOVES = {
	achillesheel: {
		num: -1001, name: 'Achilles Heel', type: 'Normal', category: 'Physical', basePower: 45, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		desc: 'This move is always 2x super effective, except on a target immune to its type.',
		shortDesc: 'Always super effective unless the target is immune.',
		onEffectiveness(typeMod, target, type) { return target && type === target.getTypes()[0] ? 1 : 0; },
	},
	newmoon: {
		num: -1002, name: 'New Moon', type: 'Dark', category: 'Status', basePower: 0, accuracy: 100, pp: 5,
		flags: {}, weather: 'NewMoon', target: 'all', zMove: { boost: { spa: 1 } },
		desc: 'For 5 turns, the weather becomes New Moon. The damage of Dark- and Ghost-type attacks is multiplied by 1.35 and that of Fairy-type attacks by 0.75. Lunar Cannon, Phantom Force and Shadow Force need no charging turn. Lasts for 8 turns if the user is holding a Dark Rock. Fails if the current weather is New Moon.',
		shortDesc: 'For 5 turns, darkness powers Dark and Ghost moves.',
	},
	darkmatter: {
		num: -1003, name: 'Dark Matter', type: 'Dark', category: 'Special', basePower: 150, accuracy: 90, pp: 5,
		flags: { recharge: 1, protect: 1, mirror: 1 },
		self: { volatileStatus: 'mustrecharge' },
		desc: 'If this move is successful, the user must recharge on the following turn and cannot select a move.',
		shortDesc: 'User cannot move next turn.',
	},
	lunarcannon: {
		num: -1004, name: 'Lunar Cannon', type: 'Dark', category: 'Special', basePower: 105, accuracy: 100, pp: 10,
		flags: { charge: 1, protect: 1, mirror: 1, nosleeptalk: 1, failinstruct: 1 },
		desc: 'This attack charges on the first turn and executes on the second. If the user is holding a Power Herb or the weather is New Moon, the move completes in one turn.',
		shortDesc: 'Charges turn 1. Hits turn 2. No charge in New Moon.',
		onTryMove: charging(inTheDark),
	},
	dracojet: {
		num: -1005, name: 'Draco Jet', type: 'Dragon', category: 'Physical', basePower: 40, accuracy: 100, pp: 15, priority: 1,
		flags: { contact: 1, protect: 1 },
		desc: 'No additional effect.', shortDesc: 'Usually goes first.',
	},
	dragonify: {
		num: -1006, name: 'Dragonify', type: 'Dragon', category: 'Status', basePower: 0, accuracy: 100, pp: 20,
		flags: { protect: 1, reflectable: 1, mirror: 1, allyanim: 1 }, zMove: { boost: { spa: 1 } },
		desc: 'Causes the target to become a Dragon type. Fails if the target is an Arceus or a Silvally, or if the target is already purely Dragon type.',
		shortDesc: "Changes the target's type to Dragon.",
		onHit: turnsInto('Dragon'),
	},
	medusaray: {
		num: -1007, name: 'Medusa Ray', type: 'Rock', category: 'Status', basePower: 0, accuracy: 100, pp: 20,
		flags: { protect: 1, reflectable: 1, mirror: 1, allyanim: 1 }, zMove: { boost: { spa: 1 } },
		desc: 'Causes the target to become a Rock type. Fails if the target is an Arceus or a Silvally, or if the target is already purely Rock type.',
		shortDesc: "Changes the target's type to Rock.",
		onHit: turnsInto('Rock'),
	},
	jetstream: {
		num: -1008, name: 'Jet Stream', type: 'Dragon', category: 'Status', basePower: 0, accuracy: true, pp: 15,
		flags: { snatch: 1, wind: 1 }, target: 'allySide', sideCondition: 'jetstream', zMove: { effect: 'clearnegativeboost' },
		desc: "Until the end of the next turn, the moves of the user's side have their priority raised by 1. Fails if it is already in effect.",
		shortDesc: "Next turn, the user's side moves with +1 priority.",
		condition: {
			name: 'Jet Stream',
			duration: 2,
			onSideStart(side) { this.add('-sidestart', side, 'move: Jet Stream'); },
			onModifyPriority(priority) { return priority + 1; },
			onSideResidualOrder: 26,
			onSideResidualSubOrder: 5,
			onSideEnd(side) { this.add('-sideend', side, 'move: Jet Stream'); },
		},
	},
	drakonvoice: {
		num: -1009, name: 'Drakon Voice', type: 'Dragon', category: 'Special', basePower: 105, accuracy: 85, pp: 10,
		flags: { protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		desc: 'No additional effect.', shortDesc: 'No additional effect.',
	},
	ancientroar: {
		num: -1010, name: 'Ancient Roar', type: 'Rock', category: 'Special', basePower: 80, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		desc: 'No additional effect.', shortDesc: 'No additional effect.',
	},
	wildfire: {
		num: -1011, name: 'Wildfire', type: 'Fire', category: 'Status', basePower: 0, accuracy: 70, pp: 10,
		flags: { protect: 1, reflectable: 1 }, target: 'allAdjacentFoes', status: 'brn', zMove: { boost: { atk: 1 } },
		desc: 'Burns the target. If the target is a Grass type, every Pokemon in its party that is weak to Fire is burned as well.',
		shortDesc: "Burns the foe(s). Grass type: also all of its party that is weak to Fire.",
		onHit(target, source, move) {
			if (!target.hasType('Grass')) return;
			for (const other of target.side.pokemon) {
				if (other === target || !other.hp || other.status || other.runEffectiveness(move) <= 0) continue;
				if (other.setStatus('brn', source, move) && !other.isActive) this.add('-message', `${other.name} was burned by the wildfire!`);
			}
		},
	},
	corrode: {
		num: -1012, name: 'Corrode', type: 'Poison', category: 'Special', basePower: 70, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 }, ignoreImmunity: { Poison: true },
		desc: "This move's type effectiveness against Steel is changed to be super effective no matter what this move's type is.",
		shortDesc: 'Super effective on Steel.',
		onEffectiveness(typeMod, target, type) { if (type === 'Steel') return 1; },
	},
	permafrost: {
		num: -1013, name: 'Permafrost', type: 'Ice', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { reflectable: 1, nonsky: 1, metronome: 1, mustpressure: 1 }, target: 'foeSide', sideCondition: 'permafrost', zMove: { boost: { def: 1 } },
		condition: minefield('Permafrost', 'frz', ['Ice', 'Fire'], 1, HAIL),
		desc: 'Sets up a hazard on the opposing side of the field, which may freeze each opposing Pokemon that switches in, unless it is not grounded. The chance is 10% for each layer, up to five, and doubled in Hail or Snow. Removed by Rapid Spin, Mortal Spin, Tidy Up and Defog, and by a grounded Ice- or Fire-type Pokemon that switches in.',
		shortDesc: 'May freeze grounded foes on switch-in: 10% a layer. Max 5 layers.',
	},
	livewire: {
		num: -1014, name: 'Livewire', type: 'Electric', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { reflectable: 1, nonsky: 1, metronome: 1, mustpressure: 1 }, target: 'foeSide', sideCondition: 'livewire', zMove: { boost: { def: 1 } },
		condition: minefield('Livewire', 'par', ['Ground', 'Electric'], 2, RAIN),
		desc: 'Sets up a hazard on the opposing side of the field, which may paralyze each opposing Pokemon that switches in, unless it is not grounded. The chance is 20% for each layer, up to five, and doubled in Rain Dance. Removed by Rapid Spin, Mortal Spin, Tidy Up and Defog, and by a grounded Electric- or Ground-type Pokemon that switches in.',
		shortDesc: 'May paralyze grounded foes on switch-in: 20% a layer. Max 5 layers.',
	},
	crystalrush: {
		num: -1015, name: 'Crystal Rush', type: 'Crystal', category: 'Physical', basePower: 45, accuracy: 100, pp: 30, priority: 1,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		desc: 'No additional effect. The Crystal type is neutral against every type.', shortDesc: 'Usually goes first. Neutral against every type.',
	},
	wormhole: {
		num: -1016, name: 'Wormhole', type: 'Psychic', category: 'Special', basePower: 40, accuracy: 100, pp: 10, priority: 1,
		flags: { protect: 1, mirror: 1, metronome: 1 },
		desc: 'No additional effect.', shortDesc: 'Usually goes first.',
	},
	nanorepair: {
		num: -1017, name: 'Nanorepair', type: 'Steel', category: 'Status', basePower: 0, accuracy: true, pp: 5,
		flags: { snatch: 1, heal: 1, metronome: 1 }, target: 'self', heal: [1, 2], boosts: { def: 1 }, zMove: { effect: 'clearnegativeboost' },
		desc: "The user restores 1/2 of its maximum HP, rounded half up, and raises its Defense by 1 stage.",
		shortDesc: 'User heals 50% of its max HP and gets +1 Def.',
	},
	spiritaway: {
		num: -1018, name: 'Spirit Away', type: 'Fairy', category: 'Physical', basePower: 100, accuracy: 100, pp: 5,
		flags: { contact: 1, charge: 1, protect: 1, mirror: 1, distance: 1, nosleeptalk: 1, noassist: 1, failinstruct: 1 },
		desc: 'This attack takes the target away with the user on the first turn and executes on the second. In between neither can be hit and the target cannot act, though it can select a move. Fails on the first turn if the target is an ally, has a substitute or cannot be reached because of a move like Fly.',
		shortDesc: 'User and foe vanish turn 1. Damages on turn 2.',
		// Sky Drop's way, for any weight and any type.
		onModifyMove(move, source) {
			if (source.volatiles['spiritaway']) return;
			move.accuracy = true;
			delete move.flags['contact'];
		},
		onMoveFail(target, source) {
			const turn = source.volatiles['twoturnmove'];
			if (!turn || turn.duration !== 1) return;
			source.removeVolatile('spiritaway');
			source.removeVolatile('twoturnmove');
			if (target && target.hp) this.add('-end', target, 'Spirit Away', '[interrupt]');
		},
		onTry(source, target) { return !target.fainted; },
		onTryHit(target, source, move) {
			if (source.removeVolatile(move.id)) return target === source.volatiles['twoturnmove'].source ? undefined : false;
			if (target.volatiles['substitute'] || target.isAlly(source)) return false;
			this.add('-prepare', source, move.name, target);
			source.addVolatile('twoturnmove', target);
			return null;
		},
		onHit(target) { if (target.hp) this.add('-end', target, 'Spirit Away'); },
		condition: {
			duration: 2,
			onAnyDragOut(pokemon) {
				if (pokemon === this.effectState.target || pokemon === this.effectState.source) return false;
			},
			onFoeTrapPokemonPriority: -15,
			onFoeTrapPokemon(defender) { if (defender === this.effectState.source) defender.trapped = true; },
			onFoeBeforeMovePriority: 12,
			onFoeBeforeMove(attacker) {
				if (attacker !== this.effectState.source) return;
				attacker.activeMoveActions--;
				return null;
			},
			onRedirectTargetPriority: 99,
			onRedirectTarget(target, source) {
				if (source === this.effectState.target && !this.effectState.source.fainted) return this.effectState.source;
			},
			onAnyInvulnerability(target, source) {
				const { target: user, source: taken } = this.effectState;
				if ((target !== user && target !== taken) || (source === user && target === taken)) return;
				return false;
			},
			onFaint(target) {
				if (target.volatiles['twoturnmove'] && target.volatiles['twoturnmove'].source) this.add('-end', target.volatiles['twoturnmove'].source, 'Spirit Away', '[interrupt]');
			},
		},
	},
	morph: {
		num: -1019, name: 'Morph', type: 'Normal', category: 'Status', basePower: 0, accuracy: true, pp: 10,
		flags: { allyanim: 1, failencore: 1, noassist: 1, failcopycat: 1, failmimic: 1, failinstruct: 1 }, zMove: { effect: 'heal' },
		desc: "The user transforms into the target. If the target has a Delta form, the user takes that form instead, with one of its Abilities and the last four moves it learns by level, each at 5 PP; if it has several, one of them at random.",
		shortDesc: "Transforms into the target, or into its Delta form if it has one.",
		onHit(target, pokemon) {
			if (!pokemon.transformInto(target)) return false;
			const delta = deltaOf(this, target.species);
			if (!delta || !pokemon.formeChange(delta, this.effect)) return;
			pokemon.setAbility(this.sample(Object.values(delta.abilities)), pokemon, null, true);
			pokemon.moveSlots = (movesOf(delta) || '').split(' ').filter(Boolean).map(id => {
				const { name, target: aim, pp } = this.dex.moves.get(id);
				return { move: name, id, pp: Math.min(5, pp), maxpp: Math.min(5, pp), target: aim, disabled: false, used: false, virtual: true };
			});
		},
	},
	retrograde: {
		num: -1020, name: 'Retrograde', type: 'Normal', category: 'Status', basePower: 0, accuracy: 100, pp: 30,
		flags: {}, target: 'any', zMove: { boost: { def: 3, spd: 3 } },
		desc: 'A target that has Mega Evolved goes back to what it was before. Fails on any other.',
		shortDesc: 'Reverts a Mega Evolved target to its base form.',
		onHit(target) {
			if (!target.species.isMega || target.transformed) return false;
			const ability = target.set.ability;
			if (!target.formeChange(target.species.battleOnly || target.species.baseSpecies, this.effect, true)) return false;
			if (ability && target.ability !== this.toID(ability)) {
				target.setAbility(ability, null, null, true);
				target.baseAbility = this.toID(ability);
			}
		},
	},
};

/** Spikes and the like that stay until something takes them away. */
const HAZARDS = { permafrost: 'Permafrost', livewire: 'Livewire', stealthcoal: 'Stealth Coal' };

// What is not learned but happens (New Moon, Stealth Coal, the second half of Periodic Orbit).
const conditions = Conditions => ({
	newmoon: {
		name: 'NewMoon',
		effectType: 'Weather',
		duration: 5,
		durationCallback(source) { return source && source.hasItem('darkrock') ? 8 : 5; },
		onWeatherModifyDamage(damage, attacker, defender, move) {
			if (move.type === 'Dark' || move.type === 'Ghost') return this.chainModify(1.35);
			if (move.type === 'Fairy') return this.chainModify(0.75);
		},
		onFieldStart(field, source, effect) {
			if (effect && effect.effectType === 'Ability') this.add('-weather', 'NewMoon', `[from] ability: ${effect.name}`, `[of] ${source}`);
			else this.add('-weather', 'NewMoon');
		},
		onFieldResidualOrder: 1,
		onFieldResidual() {
			this.add('-weather', 'NewMoon', '[upkeep]');
			if (this.field.isWeather(NIGHT)) this.eachEvent('Weather');
		},
		onFieldEnd() { this.add('-weather', 'none'); },
	},
	stealthcoal: {
		name: 'Stealth Coal',
		onSideStart(side) { this.add('-sidestart', side, 'move: Stealth Coal'); },
		onSwitchIn(pokemon) {
			if (pokemon.hasItem('heavydutyboots')) return;
			const coal = this.dex.getActiveMove('stealthrock');
			coal.type = 'Fire';
			this.damage(pokemon.maxhp * 2 ** this.clampIntRange(pokemon.runEffectiveness(coal), -6, 6) / 8);
		},
	},
	orbitalwish: {
		name: 'Orbital Wish',
		onStart(pokemon, source) {
			this.effectState.hp = source.maxhp / 2;
			this.effectState.startingTurn = this.getOverflowedTurnCount();
		},
		onResidualOrder: 4,
		onResidual(target) {
			if (this.getOverflowedTurnCount() < this.effectState.startingTurn + 3) return;
			target.side.removeSlotCondition(this.getAtSlot(this.effectState.sourceSlot), 'orbitalwish');
		},
		onEnd: Conditions.wish.onEnd,
	},
	orbitalfuturemove: {
		name: 'Orbital Future Move',
		onStart(target) {
			this.effectState.targetSlot = target.getSlot();
			this.effectState.endingTurn = this.turn - 1 + 5;
		},
		onResidualOrder: 3,
		onResidual(target) {
			if (this.getOverflowedTurnCount() < this.effectState.endingTurn) return;
			target.side.removeSlotCondition(this.getAtSlot(this.effectState.targetSlot), 'orbitalfuturemove');
		},
		onEnd: Conditions.futuremove.onEnd,
	},
});

// ---- Items.

// The Mega Stones, with the picture of an official one.
const STONES = {
	eevite: { num: 4030, name: 'Eevite', of: 'Eevee-Insurgence', into: 'Eevee-Mega', icon: 'lopunnite' },
	deltavenusaurite: { num: 4031, name: 'Delta Venusaurite', of: 'Venusaur-Delta', icon: 'venusaurite' },
	deltacharizardite: { num: 4032, name: 'Delta Charizardite', of: 'Charizard-Delta', icon: 'charizarditex' },
	deltablastoisinite: { num: 4033, name: 'Delta Blastoisinite', of: 'Blastoise-Delta', icon: 'blastoisinite' },
	deltapidgeotite: { num: 4034, name: 'Delta Pidgeotite', of: 'Pidgeot-Delta', icon: 'pidgeotite' },
	poliwrathite: { num: 4035, name: 'Poliwrathite', of: 'Poliwrath', icon: 'swampertite' },
	marowite: { num: 4036, name: 'Marowite', of: 'Marowak', icon: 'cameruptite' },
	typhlosionite: { num: 4037, name: 'Typhlosionite', of: 'Typhlosion', icon: 'blazikenite' },
	deltatyphlosionite: { num: 4038, name: 'Delta Typhlosionite', of: 'Typhlosion-Delta', icon: 'manectite' },
	sudowoodite: { num: 4039, name: 'Sudowoodite', of: 'Sudowoodo', icon: 'aerodactylite' },
	politoedite: { num: 4040, name: 'Politoedite', of: 'Politoed', icon: 'swampertite' },
	sunfloritef: { num: 4041, name: 'Sunflorite F', of: 'Sunflora', into: 'Sunflora-Mega-F', icon: 'sceptilite' },
	sunfloritem: { num: 4042, name: 'Sunflorite M', of: 'Sunflora', into: 'Sunflora-Mega-M', icon: 'sceptilite' },
	deltasunflorite: { num: 4043, name: 'Delta Sunflorite', of: 'Sunflora-Delta', icon: 'blazikenite' },
	etigirafarigite: { num: 4044, name: 'Etigirafarigite', of: 'Girafarig', icon: 'lopunnite' },
	deltaetigirafarigite: { num: 4045, name: 'Delta Etigirafarigite', of: 'Girafarig-Delta', icon: 'aggronite' },
	deltascizorite: { num: 4046, name: 'Delta Scizorite', of: 'Scizor-Delta', icon: 'scizorite' },
	magcargonite: { num: 4047, name: 'Magcargonite', of: 'Magcargo', icon: 'blazikenite' },
	donphanite: { num: 4048, name: 'Donphanite', of: 'Donphan', icon: 'cameruptite' },
	miltankite: { num: 4049, name: 'Miltankite', of: 'Miltank', icon: 'lopunnite' },
	shiftrite: { num: 4050, name: 'Shiftrite', of: 'Shiftry', icon: 'sceptilite' },
	deltagardevoirite: { num: 4051, name: 'Delta Gardevoirite', of: 'Gardevoir-Delta', icon: 'gardevoirite' },
	deltasablenite: { num: 4052, name: 'Delta Sablenite', of: 'Sableye-Delta', icon: 'sablenite' },
	deltamawilite: { num: 4053, name: 'Delta Mawilite', of: 'Mawile-Delta', icon: 'mawilite' },
	deltamedichamite: { num: 4054, name: 'Delta Medichamite', of: 'Medicham-Delta', icon: 'medichamite' },
	deltacameruptite: { num: 4055, name: 'Delta Cameruptite', of: 'Camerupt-Delta', icon: 'cameruptite' },
	flygonite: { num: 4056, name: 'Flygonite', of: 'Flygon', icon: 'pinsirite' },
	cacturnite: { num: 4057, name: 'Cacturnite', of: 'Cacturne', icon: 'sceptilite' },
	crawdite: { num: 4058, name: 'Crawdite', of: 'Crawdaunt', icon: 'swampertite' },
	milotite: { num: 4059, name: 'Milotite', of: 'Milotic', icon: 'swampertite' },
	deltamilotite: { num: 4060, name: 'Delta Milotite', of: 'Milotic-Delta', icon: 'gengarite' },
	deltaglalitite: { num: 4061, name: 'Delta Glalitite', of: 'Glalie-Delta', icon: 'glalitite' },
	deltametagrossitespider: { num: 4062, name: 'Delta Metagrossite (Spider)', of: 'Metagross-Delta-Spider', icon: 'metagrossite' },
	deltametagrossiteruin: { num: 4063, name: 'Delta Metagrossite (Ruin)', of: 'Metagross-Delta-Ruin', icon: 'metagrossite' },
	jirachite: { num: 4064, name: 'Jirachite', of: 'Jirachi', icon: 'aggronite' },
	deltalopunnite: { num: 4065, name: 'Delta Lopunnite', of: 'Lopunny-Delta', icon: 'lopunnite' },
	chatotite: { num: 4066, name: 'Chatotite', of: 'Chatot', icon: 'lopunnite' },
	spiritombite: { num: 4067, name: 'Spiritombite', of: 'Spiritomb', icon: 'gengarite' },
	deltalucarionite: { num: 4068, name: 'Delta Lucarionite', of: 'Lucario-Delta', icon: 'lucarionite' },
	deltagalladite: { num: 4069, name: 'Delta Galladite', of: 'Gallade-Delta', icon: 'galladite' },
	deltafroslassite: { num: 4070, name: 'Delta Froslassite', of: 'Froslass-Delta', icon: 'glalitite' },
	zebstrikite: { num: 4071, name: 'Zebstrikite', of: 'Zebstrika', icon: 'manectite' },
	zoronite: { num: 4072, name: 'Zoronite', of: 'Zoroark', icon: 'houndoominite' },
	gothitite: { num: 4073, name: 'Gothitite', of: 'Gothitelle', icon: 'medichamite' },
	reuniclite: { num: 4074, name: 'Reuniclite', of: 'Reuniclus', icon: 'medichamite' },
	haxorite: { num: 4075, name: 'Haxorite', of: 'Haxorus', icon: 'salamencite' },
	cryogonalite: { num: 4076, name: 'Cryogonalite', of: 'Cryogonal', icon: 'glalitite' },
	stunfiskite: { num: 4077, name: 'Stunfiskite', of: 'Stunfisk', icon: 'cameruptite' },
	bisharpite: { num: 4078, name: 'Bisharpite', of: 'Bisharp', icon: 'houndoominite' },
	deltabisharpite: { num: 4079, name: 'Delta Bisharpite', of: 'Bisharp-Delta', icon: 'pidgeotite' },
	steelixitef: { num: 4080, name: 'Steelixite F', of: 'Steelix', into: 'Steelix-Mega-Fire', icon: 'steelixite' },
	hydreigonite: { num: 4081, name: 'Hydreigonite', of: 'Hydreigon', into: 'Hydreigon-Mega-Five', icon: 'houndoominite' },
	shadowmewtwonite: { num: 4082, name: 'Shadow Mewtwonite', of: 'Shadow-Mewtwo', icon: 'mewtwonitex' },
	crystalfragment: { num: 4083, name: 'Crystal Fragment', of: 'Metagross-Delta-Ruin', into: 'Metagross-Delta-Ruin-Mega-Crystal', icon: 'metagrossite' },
};
const ARMORS = { mewtwoarmor: ['Mewtwo', 'Mewtwo Armor'], tyranitararmor: ['Tyranitar', 'Tyranitar Armor'], flygonarmor: ['Flygon', 'Flygon Armor'],
	leavannyarmor: ['Leavanny', 'Leavanny Armor'], zekromarmor: ['Zekrom', 'Zekrom Armor'], deltavolcaronaarmor: ['Volcarona-Delta', 'Delta Volcarona Armor'] };
const PRIMALS = ['Regigigas', 'Giratina', 'Arceus'];

/** Those that are no Mega Stones: the armors, the Crystal Pieces and two rocks. */
const items = Items => {
	const row = (num, name, icon, rest) => ({ name, num, gen: 9, game: 'insurgence', spritenum: (Items[icon] || {}).spritenum, ...rest });
	const out = {
		darkrock: row(4090, 'Dark Rock', 'smoothrock', { fling: { basePower: 60 }, desc: "Holder's use of New Moon lasts 8 turns instead of 5, and so does its Noctem.", shortDesc: "Holder's New Moon lasts 8 turns instead of 5." }),
		trickrock: row(4091, 'Trick Rock', 'icyrock', { fling: { basePower: 60 }, desc: "Holder's use of Trick Room lasts 8 turns instead of 5, and so does its Speed Swap.", shortDesc: "Holder's Trick Room lasts 8 turns instead of 5." }),
	};
	Object.entries(ARMORS).forEach(([id, [of, name]], i) => {
		const desc = `If held by a ${of}, this item changes it to its Armored form.`;
		out[id] = row(4092 + i, name, 'assaultvest', {
			...(/-Delta$/.test(of) ? { ownForme: { of, into: `${of}-Armored` } } : { forcedForme: `${of}-Armored` }), itemUser: [of, `${of}-Armored`], desc, shortDesc: desc,
			onTakeItem(item, pokemon, source) {
				return ![pokemon, source].some(who => who && item.itemUser.includes(who.baseSpecies.name));
			},
		});
	});
	PRIMALS.forEach((of, i) => {
		const name = `Crystal Piece ${of}`;
		const desc = `If held by ${/^A/.test(of) ? 'an' : 'a'} ${of}, this item triggers its Primal Reversion in battle.`;
		out[`crystalpiece${of.toLowerCase()}`] = row(4098 + i, name, 'griseousorb', {
			isPrimalOrb: true, itemUser: [of], desc, shortDesc: desc,
			onSwitchInPriority: -1,
			onSwitchIn(pokemon) {
				if (pokemon.isActive && pokemon.baseSpecies.baseSpecies === of && !pokemon.baseSpecies.isPrimal && !pokemon.transformed) pokemon.formeChange(`${of}-Primal`, this.effect, true);
			},
			onTakeItem(item, source) { return source.baseSpecies.baseSpecies !== of; },
		});
	});
	return out;
};

/** What official moves, abilities, items and conditions have to know. */
function patch({ Moves, Abilities, Items, Conditions }, change) {
	const made = conditions({ ...Conditions, wish: Moves.wish.condition });
	for (const [id, row] of Object.entries(made)) {
		if (Conditions[id]) throw new Error(`partner: there is already the condition ${id}`);
		Conditions[id] = row;
	}
	/** The same for a condition that is part of a move. */
	const within = (id, key, wrap) => {
		const { condition } = Moves[id];
		Moves[id] = { ...Moves[id], condition: { ...condition, [key]: wrap(condition[key]) } };
	};
	const add = (table, id, key, fn) => { table[id] = { ...table[id], [key]: table[id][key] ? ((own) => function (...args) { fn.apply(this, args); return own.apply(this, args); })(table[id][key]) : fn }; };

	// ---- The hazards, and what sweeps them.
	const sweep = (battle, side, ...from) => Object.keys(HAZARDS).filter(id => side.removeSideCondition(id) && (battle.add('-sideend', side, HAZARDS[id], ...from), true)).length > 0;
	for (const id of ['rapidspin', 'mortalspin']) {
		const spin = pokemon => ['[from] move: ' + Moves[id].name, `[of] ${pokemon}`];
		change(Moves, id, 'onAfterHit', own => function (target, pokemon, move) {
			own.call(this, target, pokemon, move);
			if (!move.hasSheerForce) sweep(this, pokemon.side, ...spin(pokemon));
		});
		change(Moves, id, 'onAfterSubDamage', own => function (damage, target, pokemon, move) {
			own.call(this, damage, target, pokemon, move);
			if (!move.hasSheerForce && pokemon.hp) sweep(this, pokemon.side, ...spin(pokemon));
		});
	}
	change(Moves, 'defog', 'onHit', own => function (target, source, ...rest) {
		const swept = [target.side, source.side].map(side => sweep(this, side, '[from] move: Defog', `[of] ${source}`)).some(Boolean);
		return own.call(this, target, source, ...rest) || swept;
	});
	change(Moves, 'tidyup', 'onHit', own => function (pokemon, ...rest) {
		const swept = [pokemon.side, ...pokemon.side.foeSidesWithConditions()].map(side => sweep(this, side)).some(Boolean);
		return own.call(this, pokemon, ...rest) || swept;
	});
	change(Moves, 'courtchange', 'onHitField', own => function (target, source, ...rest) {
		const [mine, theirs] = [source.side, source.side.foe];
		let moved = false;
		for (const id of [...Object.keys(HAZARDS), 'jetstream']) {
			const [a, b] = [mine.sideConditions[id], theirs.sideConditions[id]];
			if (!a && !b) continue;
			moved = true;
			delete mine.sideConditions[id];
			delete theirs.sideConditions[id];
			if (a) { theirs.sideConditions[id] = a; a.target = theirs; }
			if (b) { mine.sideConditions[id] = b; b.target = mine; }
		}
		const done = own.call(this, target, source, ...rest);
		if (done !== false || !moved) return done;
		this.add('-swapsideconditions');
		this.add('-activate', source, 'move: Court Change');
	});

	// ---- Periodic Orbit: nothing more can be sent at a target one is still coming for.
	for (const id of ['futuresight', 'doomdesire']) {
		change(Moves, id, 'onTry', own => function (source, target, ...rest) {
			return target.side.slotConditions[target.position]['orbitalfuturemove'] ? false : own.call(this, source, target, ...rest);
		});
	}

	// ---- New Moon.
	for (const id of ['phantomforce', 'shadowforce']) {
		change(Moves, id, 'onTryMove', own => function (attacker, defender, move) {
			return (inTheDark(attacker) ? charging(inTheDark) : own).call(this, attacker, defender, move);
		});
	}
	change(Moves, 'weatherball', 'onModifyType', own => function (move, pokemon) {
		if (inTheDark(pokemon)) move.type = 'Dark';
		else own.call(this, move, pokemon);
	});
	change(Moves, 'weatherball', 'onModifyMove', own => function (move, pokemon) {
		if (inTheDark(pokemon)) move.basePower *= 2;
		else own.call(this, move, pokemon);
	});
	for (const [id, part] of [['synthesis', 1 / 3], ['morningsun', 1 / 3], ['moonlight', 2 / 3]]) {
		change(Moves, id, 'onHit', own => function (pokemon) {
			if (!inTheDark(pokemon)) return own.call(this, pokemon);
			if (this.heal(this.modify(pokemon.maxhp, part))) return true;
			this.add('-fail', pokemon, 'heal');
			return this.NOT_FAIL;
		});
	}
	change(Moves, 'solarbeam', 'onBasePower', own => function (basePower, pokemon, target) {
		return inTheDark(pokemon) ? this.chainModify(0.3) : own.call(this, basePower, pokemon, target);
	});
	add(Moves, 'surf', 'onBasePower', function (basePower, pokemon) { if (inTheDark(pokemon)) return this.chainModify(1.5); });
	for (const [id, boosts] of [['honeclaws', { atk: 2, accuracy: 2 }], ['geomancy', { spa: 1, spd: 1, spe: 1 }], ['flash', { accuracy: -2 }]]) {
		add(Moves, id, 'onModifyMove', function (move, pokemon) { if (inTheDark(pokemon)) move.boosts = { ...boosts }; });
	}
	within('nightmare', 'onResidual', own => function (pokemon) {
		if (inTheDark(pokemon)) this.damage(pokemon.baseMaxhp / 2);
		else own.call(this, pokemon);
	});
	// 0.4x instead of 0.5x, or 8/15 instead of 2/3 in doubles.
	for (const id of ['reflect', 'lightscreen']) {
		within(id, 'onAnyModifyDamage', own => function (...args) {
			const before = this.event.modifier;
			const out = own.apply(this, args);
			if (this.field.isWeather(NIGHT) && this.event.modifier !== before) return this.chainModify(0.8);
			return out;
		});
	}
	change(Abilities, 'baddreams', 'onResidual', own => function (pokemon) {
		if (!this.field.isWeather(NIGHT)) return own.call(this, pokemon);
		if (pokemon.hp) for (const target of pokemon.foes()) if (target.status === 'slp' || target.hasAbility('comatose')) this.damage(target.baseMaxhp / 4, target, pokemon);
	});
	change(Abilities, 'pressure', 'onDeductPP', own => function (target, source) {
		const pp = own.call(this, target, source);
		return pp && inTheDark(target) ? pp + 1 : pp;
	});
	// 1.25x evasion.
	Abilities.illuminate = { ...Abilities.illuminate, onModifyAccuracyPriority: -1, onModifyAccuracy(accuracy) {
		if (typeof accuracy === 'number' && this.field.isWeather(NIGHT)) return this.chainModify([3277, 4096]);
	} };
	for (const [id, type, aura] of [['fairyaura', 'Fairy', () => 1], ['darkaura', 'Dark', broken => (broken ? 3 / 5 : 5 / 3)]]) {
		change(Abilities, id, 'onAnyBasePower', own => function (basePower, source, target, move) {
			if (!inTheDark(source) || target === source || move.category === 'Status' || move.type !== type) return own.call(this, basePower, source, target, move);
			if (!move.auraBooster || !move.auraBooster.hasAbility(id)) move.auraBooster = this.effectState.target;
			if (move.auraBooster === this.effectState.target) return this.chainModify(aura(move.hasAuraBreak));
		});
	}
	const castform = { [NIGHT]: 'Castform-Cloudy', sandstorm: 'Castform-Sandy' };
	change(Abilities, 'forecast', 'onWeatherChange', own => function (pokemon, ...rest) {
		const form = castform[pokemon.effectiveWeather()];
		if (!form || pokemon.baseSpecies.baseSpecies !== 'Castform' || pokemon.transformed) return own.call(this, pokemon, ...rest);
		if (pokemon.isActive && pokemon.species.name !== form) pokemon.formeChange(form, this.effect, false, '0', '[msg]');
	});

	// ---- Sleet, and Trick Rock.
	change(Conditions, 'hail', 'onWeather', own => function (target, ...rest) {
		if (this.getAllActive().some(pokemon => pokemon.hasAbility('sleet'))) this.damage(target.baseMaxhp / 5);
		else own.call(this, target, ...rest);
	});
	within('trickroom', 'durationCallback', own => function (source, effect) {
		return own.call(this, source, effect) + (source && source.hasItem('trickrock') ? 3 : 0);
	});

	// ---- What is said of an official Pokemon by name and holds for its Delta too, or does not.
	for (const stat of ['onAllyModifyAtk', 'onAllyModifySpD']) {
		change(Abilities, 'flowergift', stat, own => function (value, pokemon) {
			if (this.effectState.target.species.id !== 'noiverndelta') return own.call(this, value, pokemon);
			if (SUN.includes(pokemon.effectiveWeather())) return this.chainModify(1.5);
		});
	}
	change(Moves, 'relicsong', 'onAfterMoveSecondarySelf', own => function (pokemon, ...rest) {
		if (!/^meloettadelta/.test(pokemon.species.id)) return own.call(this, pokemon, ...rest);
		if (!pokemon.transformed) pokemon.formeChange(pokemon.species.id === 'meloettadelta' ? 'Meloetta-Delta-Magician' : 'Meloetta-Delta', this.effect, false, '0', '[msg]');
	});
	const ditto = own => function (stat, pokemon) {
		return pokemon.species.id === 'dittodelta' && !pokemon.transformed ? this.chainModify(2) : own.call(this, stat, pokemon);
	};
	change(Items, 'metalpowder', 'onModifyDef', ditto);
	change(Items, 'quickpowder', 'onModifySpe', ditto);
	const clamperl = function (stat, pokemon) { if (pokemon.baseSpecies.id === 'clamperldelta') return this.chainModify(2); };
	Items.dragonfang = { ...Items.dragonfang, onModifyAtkPriority: 1, onModifyAtk: clamperl };
	Items.dragonscale = { ...Items.dragonscale, onModifyDefPriority: 2, onModifyDef: clamperl };
	// Whatever form Protean Maxima and Lernean give, the stone stays.
	for (const [id, name] of [['eevite', /^Eevee-(Insurgence|Mega)/], ['hydreigonite', /^Hydreigon(-Mega|$)/]]) {
		Items[id] = { ...Items[id], onTakeItem(item, source) { return !name.test(source.baseSpecies.name); } };
	}
}

/** The engine's own functions, each around what was there (`wrap` in partner.js). */
const wrap = {
	POKEMON: {
		/** Omnitype: every type, except to its own attacks. */
		getTypes: own => function (...args) {
			if (this.ability === 'omnitype' && !this.m.attacking && !this.terastallized && this.hasAbility('omnitype') && !this.battle.suppressingAbility(this)) return [...TYPES18];
			return own.apply(this, args);
		},
		/** Irrelephant and Ancient Presence: a type's immunity does not count, floating by other means does. */
		runImmunity: own => function (source, message) {
			if (!source || !source.unhindered || source.ignoreImmunity === true) return own.call(this, source, message);
			if (source.type !== 'Ground' || this.isGrounded(true)) return true;
			if (message) this.battle.add('-immune', this);
			return false;
		},
		/** Venomous: bad poison for poison. Toxic Spikes keep to their layers. */
		setStatus: own => function (status, source = null, effect = null, ...rest) {
			const { event } = this.battle;
			const from = source || (event && event.source);
			const cause = effect || this.battle.effect;
			if ((status === 'psn' || (status && status.id === 'psn')) && from && from !== this && from.hasAbility('venomous') && !(cause && cause.id === 'toxicspikes')) status = 'tox';
			return own.call(this, status, source, effect, ...rest);
		},
		/** Spirit Away is another Sky Drop. */
		isSkyDropped: own => function () {
			return own.call(this) || !!this.volatiles['spiritaway'] || this.side.foe.active.some(foe => foe && foe.volatiles['spiritaway'] && foe.volatiles['spiritaway'].source === this);
		},
	},
	ACTIONS: {
		modifyDamage: own => function (baseDamage, pokemon, ...rest) {
			if (pokemon.ability !== 'omnitype') return own.call(this, baseDamage, pokemon, ...rest);
			pokemon.m.attacking = true;
			try {
				return own.call(this, baseDamage, pokemon, ...rest);
			} finally {
				pokemon.m.attacking = false;
			}
		},
	},
};

module.exports = { ABILITIES, MOVES, STONES, items, patch, wrap };
