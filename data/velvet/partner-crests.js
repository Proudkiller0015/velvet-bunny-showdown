'use strict';
/**
 * The Crests: 68 held items of Pokémon Rejuvenation (Jan and the Rejuvenation team), as the Dawn /
 * Chromatic server describes them. Each does something for one Pokemon and nothing for any other.
 *
 * Part of the Partner section only (partner.js lays them into its dex). Over there they were
 * descriptions, so the code is ours. Where the two texts there (the item's and the Crest manual's)
 * disagree or leave something open, their coder's change notes or a second manual do, and then the game
 * itself (rejuvenation.wiki.gg):
 *   Plusle, Minun  do not activate Plus and Minus (change notes, 8 Sep 2026).
 *   Dusknoir       has the Shell Bell effect (both manuals; the item's text leaves it out).
 *   Feraligatr     the 50% is for its biting moves; the priority (+2) for its first move on the field.
 *   Ledian         added effects on the first two punches of the four.
 *   Relicanth      Attack, Sp. Atk and Sp. Def, not Defense. The growth starts over when it leaves.
 *   Vespiquen      comes in on guard, and any attack it makes ends that.
 *   Cherrim        Flower Gift's own boosts (Attack, Sp. Def), always on, and 50% more Sp. Atk.
 *   Castform       the stats of its forms are the manual's, and in sand it turns Rock.
 *   Druddigon      takes no damage from the Fire move that heals it.
 *   Zoroark        the abilities it cannot take are the game's list.
 *
 * How it works: the item puts a volatile of the same name on its Pokemon as it comes in, and the volatile
 * is the Crest. So nothing that works on held items (Knock Off, Magic Room, Embargo) turns one off, and a
 * Ditto that copies the Pokemon copies it too, as the manual says. `stats` replaces the Pokemon's stats
 * the way Power Trick does: after nature, EVs and IVs, before boosts.
 */

const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** An ability it has beside its own. */
const alsoHas = (battle, pokemon, ability) => pokemon.addVolatile(`ability:${toID(ability)}`);
const loses = (pokemon, ability) => pokemon.removeVolatile(`ability:${toID(ability)}`);

/** Times `factor` on stats: { onModifyDef() { ... }, ... } */
function times(factors) {
	const out = {};
	for (const [stat, factor] of Object.entries(factors)) out[`onModify${stat}`] = function () { return this.chainModify(factor); };
	return out;
}
/** STAB and the resistances (and immunities) of a type it does not have, without its weaknesses. */
function as(type) {
	return {
		onModifySTAB(stab, source, target, move) {
			if (move.type === type && stab === 1) return 1.5;
		},
		onEffectiveness(typeMod, target, own, move) {
			if (!target || own !== target.getTypes()[0] || move.type === 'Stellar') return;
			if (this.dex.getEffectiveness(move.type, type) < 0) return typeMod - 1;
		},
		onTryHit(target, source, move) {
			if (target === source || move.category === 'Status' || this.dex.getImmunity(move.type, type)) return;
			this.add('-immune', target);
			return null;
		},
	};
}
/** Resists these, whatever its own type makes of them. */
function resists(...types) {
	return {
		onEffectiveness(typeMod, target, own, move) {
			if (target && types.includes(move.type)) return own === target.getTypes()[0] ? -1 : 0;
		},
	};
}
const KEEP_TYPE = ['judgment', 'multiattack', 'naturalgift', 'revelationdance', 'technoblast', 'terrainpulse', 'weatherball'];
/** Its Normal moves are of this type. `type` may be a function of the Pokemon. */
function normalTurns(type) {
	return {
		onModifyTypePriority: -1,
		onModifyType(move, pokemon) {
			if (move.type !== 'Normal' || KEEP_TYPE.includes(move.id) || (move.isZ && move.category !== 'Status') || (move.id === 'terablast' && pokemon.terastallized)) return;
			move.type = typeof type === 'function' ? type(pokemon) : type;
			move.crestTyped = true;
		},
	};
}
/** Takes no damage from a type and gains by it instead. Mold Breaker gets through, as it does in the game. */
function drinks(type, gain) {
	return {
		onTryHit(target, source, move) {
			if (target === source || move.type !== type || move.ignoreAbility || move.category === 'Status') return;
			if (!gain.call(this, target)) this.add('-immune', target);
			return null;
		},
	};
}
const attackUp = function (target) { return this.boost({ atk: 1 }, target, target); };
const leftovers = part => ({
	onResidualOrder: 5,
	onResidualSubOrder: 4,
	onResidual(pokemon) { this.heal(pokemon.baseMaxhp / part, pokemon); },
});
const shellBell = part => ({
	onAfterMoveSecondarySelf(source, target, move) {
		if (move.totalDamage && !source.forceSwitchFlag) this.heal(move.totalDamage / part, source);
	},
});
/** "moves before the target": as Bolt Beak reads it. */
const movesFirst = (battle, target) => target.newlySwitched || !!battle.queue.willMove(target);
/** A move that deals damage worked out from its power, in one hit. */
const oneHit = move => move.category !== 'Status' && !move.multihit && !move.ohko && !move.damage && !move.damageCallback && (move.basePower || move.basePowerCallback);
/** Added effects only on the first two hits. */
const twoEffects = {
	onSourceModifySecondaries(secondaries, target, source, move) {
		if (move.crestHits && move.hit > 2) return [];
	},
};
function turnsInto(battle, pokemon, type) {
	if (pokemon.getTypes(true).join() === type || !pokemon.setType(type)) return;
	battle.add('-start', pokemon, 'typechange', type, `[from] ${battle.effect.fullname}`);
	applyStats(pokemon);
}

const WEATHER_MOVES = ['sunnyday', 'raindance', 'sandstorm', 'hail', 'snowscape', 'snow'];
const CASTFORM = {
	sunnyday: { stats: { hp: 75, atk: 70, def: 70, spa: 90, spd: 80, spe: 105 }, ability: 'solarpower' },
	raindance: { stats: { hp: 105, atk: 70, def: 90, spa: 80, spd: 75, spe: 70 }, ability: 'hydration' },
	snowscape: { stats: { hp: 70, atk: 70, def: 80, spa: 105, spd: 75, spe: 90 }, ability: 'slushrush' },
	sandstorm: { stats: { hp: 80, atk: 70, def: 70, spa: 90, spd: 105, spe: 75 }, ability: 'sandrush' },
};
CASTFORM.desolateland = CASTFORM.sunnyday;
CASTFORM.primordialsea = CASTFORM.raindance;
CASTFORM.hail = CASTFORM.snowscape;

const SEASONS = { '': 'Water', Summer: 'Fire', Autumn: 'Ground', Winter: 'Ice' };
const seasonOf = pokemon => SEASONS[pokemon.species.forme] || 'Water';
const SILVALLY = {
	Normal: 'scrappy', Grass: 'seedsower', Fire: 'turboblaze', Water: 'waterabsorb', Fighting: 'defiant', Flying: 'galewings',
	Poison: 'regenerator', Electric: 'download', Bug: 'tintedlens', Ground: 'sheerforce', Rock: 'purifyingsalt', Steel: 'heatproof',
	Ice: 'gorillatactics', Psychic: 'magicbounce', Dark: 'protean', Ghost: 'mummy', Fairy: 'dazzling', Dragon: 'multiscale', '???': 'beastboost',
};
const STABBING = ['hornattack', 'furyattack', 'poisonsting', 'twineedle', 'pinmissile', 'peck', 'drillpeck', 'megahorn', 'poisonjab', 'needlearm',
	'pluck', 'drillrun', 'hornleech', 'fellstinger', 'smartstrike', 'branchpoke', 'falsesurrender', 'glaciallance'];
const BEAMS = ['chargebeam', 'hyperbeam', 'icebeam', 'psybeam', 'signalbeam', 'solarbeam'];
const NOT_COPIED = ['multitype', 'comatose', 'disguise', 'schooling', 'resuscitation', 'rkssystem', 'imposter', 'shieldsdown', 'powerofalchemy', 'receiver',
	'forecast', 'flowergift', 'illusion', 'wonderguard', 'zenmode', 'powerconstruct', 'iceface', 'neutralizinggas', 'hadronengine', 'orichalcumpulse'];
/** Of the Pokemon it was disguised as when it came in: the ability, and STAB. It keeps both when the disguise goes. */
const ZOROARK = {
	quiet: true,
	onStart(pokemon) {
		const copied = pokemon.illusion;
		if (!copied) return;
		this.effectState.types = copied.getTypes(false, true);
		if (!NOT_COPIED.includes(copied.ability)) alsoHas(this, pokemon, copied.ability);
	},
	onModifySTAB(stab, source, target, move) {
		if (stab === 1 && (this.effectState.types || []).includes(move.type)) return 1.5;
	},
};
const simi = type => ({ ...as(type), ...normalTurns(type), ...times({ Atk: 1.3, SpA: 1.3 }) });

/** of: whose it is; what it does; and the text for the builder. */
const CRESTS = {
	aevianampharos: {
		of: ['Ampharos-Aevian'], name: 'Aevian Ampharos Crest',
		text: 'Its first move slot has 1.5x power, or 1.2x if the move is Electric or Ice. Takes 0.7x damage from super effective hits.',
		onBasePower(power, source, target, move) {
			if (!source.moveSlots[0] || source.moveSlots[0].id !== move.id) return;
			return this.chainModify(['Electric', 'Ice'].includes(move.type) ? 1.2 : 1.5);
		},
		onSourceModifyDamage(damage, source, target, move) {
			if (target.getMoveHitData(move).typeMod > 0) return this.chainModify(0.7);
		},
	},
	ariados: {
		of: ['Ariados'],
		text: 'Speed is doubled and its stages cannot be lowered. Always lands critical hits on targets that have a status condition or lowered Speed.',
		...times({ Spe: 2 }),
		onTryBoost(boost, target) {
			if (!(boost.spe < 0)) return;
			delete boost.spe;
			this.add('-fail', target, 'unboost', 'Speed', '[from] item: Ariados Crest', `[of] ${target}`);
		},
		onModifyCritRatio(ratio, source, target) {
			if (target && (target.status || target.boosts.spe < 0)) return 5;
		},
	},
	bastiodon: {
		of: ['Bastiodon'],
		text: 'Whoever hits it takes half of the damage dealt, and it heals by as much.',
		onDamagingHitOrder: 1,
		onDamagingHit(damage, target, source) {
			if (source === target) return;
			const dealt = this.damage(damage / 2, source, target);
			if (dealt && target.hp) this.heal(dealt, target);
		},
	},
	beheeyem: {
		of: ['Beheeyem'],
		text: 'Takes 0.67x damage from Pokemon that move before it. A move that hits it is disabled, unless its user has one disabled already.',
		onSourceModifyDamage(damage, source, target) {
			if (this.queue.willMove(target)) return this.chainModify(0.67);
		},
		onDamagingHit(damage, target, source, move) {
			if (source.volatiles['disable'] || move.isMax || move.flags['futuremove'] || move.id === 'struggle') return;
			source.addVolatile('disable', target);
		},
	},
	boltund: {
		of: ['Boltund'],
		text: 'Also has Libero. Its biting moves have 1.3x power if it moves before the target.',
		has: 'libero',
		onBasePower(power, source, target, move) {
			if (move.flags['bite'] && movesFirst(this, target)) return this.chainModify(1.3);
		},
	},
	castform: {
		of: ['Castform'],
		text: 'Uses its first weather move as it comes in. Its forms have better stats and also Solar Power (sun), Hydration (rain), Slush Rush (snow) or Sand Rush (sandstorm, where it turns Rock).',
		onStart(pokemon) {
			const slot = pokemon.baseMoveSlots.find(move => WEATHER_MOVES.includes(move.id));
			if (slot) this.actions.useMove(slot.id, pokemon);
			this.effect.onWeatherChange.call(this, pokemon);
		},
		// After Forecast, which changes the form.
		onWeatherChangePriority: -3,
		onWeatherChange(pokemon) {
			if (!pokemon.hp || pokemon.species.baseSpecies !== 'Castform') return;
			const weather = pokemon.effectiveWeather();
			if (this.effectState.weather === weather) return;
			const form = CASTFORM[weather];
			if (this.effectState.ability) loses(pokemon, this.effectState.ability);
			this.effectState.weather = weather;
			this.effectState.ability = form && form.ability;
			const types = pokemon.getTypes(true).join();
			pokemon.setSpecies(this.dex.species.get(pokemon.species.id));
			if (weather === 'sandstorm') pokemon.setType('Rock');
			if (pokemon.getTypes(true).join() !== types) this.add('-start', pokemon, 'typechange', pokemon.getTypes(true).join('/'), '[from] item: Castform Crest');
			pokemon.m.crestHP = true;
			pokemon.updateMaxHp();
			if (form) alsoHas(this, pokemon, form.ability);
		},
	},
	celebi: {
		of: ['Celebi'],
		text: 'While it is out, all that happens at the end of a turn happens twice, and all that is counted in turns runs out twice as fast.',
		// The second time is fieldEvent's, below.
	},
	cherrim: {
		of: ['Cherrim'],
		text: 'Always in Sunshine Form, with Flower Gift working in any weather. Sp. Atk is 1.5x. Also has Triage.',
		has: 'triage',
		onStart(pokemon) {
			if (pokemon.baseSpecies.baseSpecies === 'Cherrim' && pokemon.species.id !== 'cherrimsunshine') pokemon.formeChange('Cherrim-Sunshine', this.effect, false, '0', '[msg]');
		},
		...times({ SpA: 1.5 }),
	},
	cinccino: {
		of: ['Cinccino'],
		text: 'Every attack that hits once hits 2-5 times instead, with 0.4x power. Added effects can only come from the first two hits.',
		// Before Skill Link, which makes it five.
		onModifyMovePriority: 5,
		onModifyMove(move) {
			if (!oneHit(move) || move.selfdestruct || move.isZ || move.isMax || move.flags['charge'] || move.flags['futuremove']) return;
			move.multihit = [2, 5];
			move.crestHits = true;
			const callback = move.basePowerCallback;
			if (callback) {
				move.basePowerCallback = function (...args) { return Math.floor(callback.apply(this, args) * 0.4); };
			} else {
				move.basePower = Math.floor(move.basePower * 0.4);
			}
		},
		onSourceModifySecondaries(secondaries, target, source, move) {
			if (!move.crestHits) return;
			if (move.hit >= 2) delete move.drain;
			if (move.hit > 2) return [];
		},
	},
	claydol: {
		of: ['Claydol'],
		text: 'Its Sp. Atk is its Defense. Beam moves have 1.5x power; Solar Beam needs no charge and Hyper Beam no recharge.',
		stats: s => ({ ...s, spa: s.def }),
		onBasePower(power, source, target, move) {
			if (BEAMS.includes(move.id)) return this.chainModify(1.5);
		},
		onChargeMove(pokemon, target, move) {
			if (move.id === 'solarbeam') return false;
		},
		onModifyMove(move) {
			if (move.id === 'hyperbeam') delete move.self;
		},
	},
	cofagrigus: {
		of: ['Cofagrigus'],
		text: 'Defense is 1.4x, Sp. Atk and Sp. Def are 1.2x. If it faints, every foe on the field that has Mummy is cursed.',
		...times({ Def: 1.4, SpA: 1.2, SpD: 1.2 }),
		onFaint(pokemon) {
			for (const foe of pokemon.foes()) if (foe.hasAbility('mummy')) foe.addVolatile('curse', pokemon);
		},
	},
	crabominable: {
		of: ['Crabominable'],
		text: 'Defense and Sp. Def are 1.3x. Its moves have 1.5x power if it was hurt earlier in the turn.',
		...times({ Def: 1.3, SpD: 1.3 }),
		onBasePower(power, source) {
			if (source.hurtThisTurn !== null) return this.chainModify(1.5);
		},
	},
	cryogonal: {
		of: ['Cryogonal'],
		text: 'Sp. Def is 1.2x, and a tenth of that is added to its other stats.',
		stats(s) {
			const spd = Math.floor(s.spd * 1.2);
			const more = Math.floor(spd / 10);
			return { atk: s.atk + more, def: s.def + more, spa: s.spa + more, spd, spe: s.spe + more };
		},
	},
	darmanitan: {
		of: ['Darmanitan'],
		text: 'Always in Zen Mode, whatever its ability. As it comes in, every Pokemon on the field is under Miracle Eye.',
		onStart(pokemon) {
			if (pokemon.species.id === 'darmanitan') pokemon.formeChange('Darmanitan-Zen', this.effect, false, '0', '[msg]');
			for (const other of this.getAllActive()) if (!other.volatiles['miracleeye']) other.addVolatile('miracleeye', pokemon);
		},
	},
	dedenne: {
		of: ['Dedenne'],
		text: 'Its Attack and Sp. Atk are its Speed.',
		stats: s => ({ ...s, atk: s.spe, spa: s.spe }),
	},
	delcatty: {
		of: ['Delcatty'],
		text: 'As it comes in, each of its stats except HP grows by a tenth of that stat of every teammate that has not fainted.',
		quiet: true,
		onStart(pokemon) {
			const friends = pokemon.side.pokemon.filter(ally => ally !== pokemon && !ally.fainted);
			this.effectState.more = Object.fromEntries(['atk', 'def', 'spa', 'spd', 'spe'].map(stat => [stat, friends.reduce((sum, ally) => sum + Math.floor(ally.baseStoredStats[stat] / 10), 0)]));
			applyStats(pokemon);
			this.add('-message', `${pokemon.name} draws strength from its friends!`);
		},
		stats(s, pokemon) {
			const { more } = pokemon.volatiles['delcattycrest'];
			return more ? Object.fromEntries(Object.entries(s).map(([stat, value]) => [stat, value + (more[stat] || 0)])) : s;
		},
	},
	druddigon: {
		of: ['Druddigon'],
		text: 'Also has Protosynthesis. Its Dragon and Fire moves have 1.3x power. Fire moves heal it by 1/4 instead of hurting it, and sun by 1/8 each turn.',
		has: 'protosynthesis',
		onBasePower(power, source, target, move) {
			if (['Dragon', 'Fire'].includes(move.type)) return this.chainModify(1.3);
		},
		...drinks('Fire', function (target) { return this.heal(target.baseMaxhp / 4, target); }),
		onResidualOrder: 5,
		onResidual(pokemon) {
			if (['sunnyday', 'desolateland'].includes(pokemon.effectiveWeather())) this.heal(pokemon.baseMaxhp / 8, pokemon);
		},
	},
	dusknoir: {
		of: ['Dusknoir'],
		text: 'Attack is 1.5x. Also has Technician. Heals by 1/8 of the damage it deals.',
		has: 'technician',
		...times({ Atk: 1.5 }),
		...shellBell(8),
	},
	electrode: {
		of: ['Electrode'],
		text: 'A tenth of its Speed is added to its Attack, Defense, Sp. Atk and Sp. Def. The target\'s Defense counts half. Explosion and Self-Destruct leave it at 1 HP, but use up all their PP.',
		stats(s) {
			const more = Math.floor(s.spe / 10);
			return { atk: s.atk + more, def: s.def + more, spa: s.spa + more, spd: s.spd + more, spe: s.spe };
		},
		onSourceModifyDef() { return this.chainModify(0.5); },
		onModifyMove(move) {
			if (!['explosion', 'selfdestruct'].includes(move.id)) return;
			delete move.selfdestruct;
			move.crestBlast = true;
		},
		onAfterMove(source, target, move) {
			if (!move.crestBlast || !source.hp) return;
			source.sethp(1);
			this.add('-sethp', source, source.getHealth, '[from] item: Electrode Crest');
			const slot = source.getMoveData(move.id);
			if (slot) slot.pp = 0;
		},
	},
	empoleon: {
		of: ['Empoleon'],
		text: 'Has STAB on Ice moves and also Slush Rush. Snow raises its Defense as if it were an Ice type. Protect becomes King\'s Shield.',
		has: 'slushrush',
		onModifySTAB(stab, source, target, move) {
			if (move.type === 'Ice' && stab === 1) return 1.5;
		},
		onModifyDef(def, pokemon) {
			if (this.field.isWeather('snowscape') && !pokemon.hasType('Ice')) return this.chainModify(1.5);
		},
		uses: { protect: 'kingsshield' },
	},
	entei: {
		of: ['Entei'],
		text: 'Its attacks have 1.3x power, up to 1.5x the more HP it has. Its Fire moves hit all adjacent foes, each at full power.',
		onModifyMove(move) {
			if (move.type === 'Fire' && move.category !== 'Status' && ['normal', 'any', 'adjacentFoe'].includes(move.target)) {
				move.target = 'allAdjacentFoes';
				move.crestSpread = true;
			}
		},
		onBasePower(power, source) { return this.chainModify(1.3 + 0.2 * source.hp / source.maxhp); },
		onModifyDamage(damage, source, target, move) {
			if (move.crestSpread && move.spreadHit) return this.chainModify(this.gameType === 'freeforall' ? 2 : [5461, 4096]);
		},
	},
	fearow: {
		of: ['Fearow'],
		text: 'Its critical hit ratio is raised by 2 stages. Stabbing moves (Drill Peck, Drill Run, Pluck...) have 1.5x power, and Fury Attack always hits 5 times.',
		onModifyCritRatio(ratio) { return ratio + 2; },
		onBasePower(power, source, target, move) {
			if (STABBING.includes(move.id)) return this.chainModify(1.5);
		},
		onModifyMove(move) {
			if (move.id === 'furyattack') move.multihit = 5;
		},
	},
	feraligatr: {
		of: ['Feraligatr'],
		text: 'The first move it uses after coming in has its priority raised by 2 if it is an attack. Its biting moves have 1.5x power.',
		onModifyPriority(priority, pokemon, target, move) {
			if (move.category !== 'Status' && !pokemon.activeMoveActions) return priority + 2;
		},
		onBasePower(power, source, target, move) {
			if (move.flags['bite']) return this.chainModify(1.5);
		},
	},
	flygon: {
		of: ['Flygon'],
		text: 'Sound moves of its side have 1.5x power, and its side is unharmed by its own. Its own sound moves use its Attack.',
		onAllyBasePower(power, source, target, move) {
			if (move.flags['sound']) return this.chainModify(1.5);
		},
		onAllyTryHit(target, source, move) {
			if (target === source || !target.isAlly(source) || !move.flags['sound'] || move.category === 'Status') return;
			this.add('-immune', target);
			return null;
		},
		onModifyMove(move) {
			if (move.flags['sound'] && move.category === 'Special') move.overrideOffensiveStat = 'atk';
		},
	},
	furret: {
		of: ['Furret'],
		text: 'As it comes in, it gives up 1/4 of its HP for a Substitute. Mimic becomes Shed Tail.',
		onStart(pokemon) {
			if (pokemon.volatiles['substitute'] || pokemon.hp <= pokemon.maxhp / 4 || pokemon.maxhp === 1) return;
			this.directDamage(pokemon.maxhp / 4, pokemon);
			pokemon.addVolatile('substitute', pokemon);
		},
		uses: { mimic: 'shedtail' },
	},
	glaceon: {
		of: ['Glaceon'],
		text: 'Resists Fighting and Rock. An attack that hits it brings snow. Ice Body and Snow Cloak work in any weather.',
		...resists('Fighting', 'Rock'),
		onDamagingHit(damage, target) { this.field.setWeather('snowscape', target); },
		onResidualOrder: 5,
		onResidual(pokemon) {
			if (pokemon.hasAbility('icebody') && !this.field.isWeather(['hail', 'snowscape'])) this.heal(pokemon.baseMaxhp / 16, pokemon);
		},
		onModifyAccuracyPriority: -1,
		onModifyAccuracy(accuracy, target) {
			if (typeof accuracy === 'number' && target.hasAbility('snowcloak') && !this.field.isWeather(['hail', 'snowscape'])) return this.chainModify([3277, 4096]);
		},
	},
	gothitelle: {
		of: ['Gothitelle'],
		text: 'Sp. Atk is 1.25x. It is pure Psychic, and turns Dark at the start of a turn in which it uses a Dark move, and back for a Psychic one (its first move says which it is as it comes in). Psychic: heals 1/16 each turn. Dark: heals by 1/4 of the damage it deals.',
		...times({ SpA: 1.25 }),
		onStart(pokemon) { turnsInto(this, pokemon, this.dex.moves.get(pokemon.moves[0]).type === 'Dark' ? 'Dark' : 'Psychic'); },
		onBeforeTurn(pokemon) {
			const action = this.queue.willMove(pokemon);
			if (action && ['Dark', 'Psychic'].includes(action.move.type)) turnsInto(this, pokemon, action.move.type);
		},
		onResidualOrder: 5,
		onResidual(pokemon) {
			if (pokemon.hasType('Psychic')) this.heal(pokemon.baseMaxhp / 16, pokemon);
		},
		onAfterMoveSecondarySelf(source, target, move) {
			if (source.hasType('Dark') && move.totalDamage) this.heal(move.totalDamage / 4, source);
		},
	},
	hypno: {
		of: ['Hypno'],
		text: 'Sp. Atk and the accuracy of its moves are 1.5x.',
		...times({ SpA: 1.5 }),
		onSourceModifyAccuracyPriority: -1,
		onSourceModifyAccuracy(accuracy) {
			if (typeof accuracy === 'number') return this.chainModify(1.5);
		},
	},
	infernape: {
		of: ['Infernape'],
		text: 'Its Defense is its Attack, and its Sp. Def is its Sp. Atk.',
		stats: s => ({ ...s, def: s.atk, spd: s.spa }),
	},
	leafeon: {
		of: ['Leafeon'],
		text: 'Resists Fire and Flying. An attack that hits it brings sun. Leaf Guard and Chlorophyll work in any weather.',
		...resists('Fire', 'Flying'),
		onDamagingHit(damage, target) { this.field.setWeather('sunnyday', target); },
		onModifySpe(spe, pokemon) {
			if (pokemon.hasAbility('chlorophyll') && !['sunnyday', 'desolateland'].includes(pokemon.effectiveWeather())) return this.chainModify(2);
		},
		onSetStatus(status, target, source, effect) {
			if (!target.hasAbility('leafguard')) return;
			if (effect && effect.status) this.add('-immune', target, '[from] ability: Leaf Guard');
			return false;
		},
		onTryAddVolatile(status, target) {
			if (status.id !== 'yawn' || !target.hasAbility('leafguard')) return;
			this.add('-immune', target, '[from] ability: Leaf Guard');
			return null;
		},
	},
	ledian: {
		of: ['Ledian'],
		text: 'Its punching moves hit 4 times. Added effects can only come from the first two hits.',
		onModifyMove(move) {
			if (!move.flags['punch'] || !oneHit(move) || move.isZ || move.isMax || move.flags['charge']) return;
			move.multihit = 4;
			move.crestHits = true;
		},
		...twoEffects,
	},
	luvdisc: {
		of: ['Luvdisc'],
		text: 'All its attacks that hit once have its happiness as their power, up to 250.',
		onModifyMove(move, pokemon) {
			if (!oneHit(move) || move.isZ || move.isMax) return;
			delete move.basePowerCallback;
			move.basePower = Math.max(1, Math.min(250, pokemon.happiness));
		},
	},
	luxray: {
		of: ['Luxray'],
		text: 'Has STAB on Dark moves, and a Dark type\'s resistances and immunity. Also has Galvanize and Tough Claws.',
		has: ['galvanize', 'toughclaws'],
		...as('Dark'),
	},
	magcargo: {
		of: ['Magcargo'],
		text: 'Its Defense and Speed are swapped, and its Sp. Atk is 1.3x.',
		stats: s => ({ ...s, def: s.spe, spe: s.def }),
		...times({ SpA: 1.3 }),
	},
	meganium: {
		of: ['Meganium'],
		text: 'It and its partner take 0.8x damage from attacks and heal 1/16 of their HP each turn.',
		onAnyModifyDamage(damage, source, target) {
			if (target.isAlly(this.effectState.target)) return this.chainModify(0.8);
		},
		onResidualOrder: 5,
		onResidual(pokemon) { for (const ally of pokemon.alliesAndSelf()) this.heal(ally.baseMaxhp / 16, ally, pokemon); },
	},
	minun: {
		of: ['Minun'],
		text: 'It and its partner take 0.67x damage from physical moves.',
		onAnyModifyDamage(damage, source, target, move) {
			if (move.category === 'Physical' && target.isAlly(this.effectState.target)) return this.chainModify(0.67);
		},
	},
	noctowl: {
		of: ['Noctowl'],
		text: 'Has STAB on Psychic moves and a Psychic type\'s resistances. Defense is 1.2x, and Sp. Def rises by 1 stage whenever an attack hits it.',
		...as('Psychic'),
		...times({ Def: 1.2 }),
		onDamagingHit(damage, target) { this.boost({ spd: 1 }, target, target); },
	},
	oricorio: {
		of: ['Oricorio', 'Oricorio-Pom-Pom', 'Oricorio-Pa\'u', 'Oricorio-Sensu'],
		text: 'Sp. Atk and Speed are 1.25x.',
		...times({ SpA: 1.25, Spe: 1.25 }),
	},
	pangoro: {
		of: ['Pangoro'],
		text: 'Defense and Sp. Def are 1.3x. Also has Dark Aura.',
		has: 'darkaura',
		...times({ Def: 1.3, SpD: 1.3 }),
	},
	phione: {
		of: ['Phione'],
		text: 'Defense and Sp. Def are 1.5x. Comes in with Aqua Ring.',
		...times({ Def: 1.5, SpD: 1.5 }),
		onStart(pokemon) { pokemon.addVolatile('aquaring', pokemon); },
	},
	plusle: {
		of: ['Plusle'],
		text: 'Physical moves of it and its partner have 1.33x power.',
		onAllyBasePower(power, source, target, move) {
			if (move.category === 'Physical') return this.chainModify(1.33);
		},
	},
	probopass: {
		of: ['Probopass'],
		text: 'Also has Levitate, and STAB on Electric moves. After it damages a target, its Mini-Noses strike too: a Steel, a Rock and an Electric hit of 20 power, all special.',
		has: 'levitate',
		onModifySTAB(stab, source, target, move) {
			if (move.type === 'Electric' && stab === 1) return 1.5;
		},
		onAfterMoveSecondarySelf(source, target, move) {
			if (!target || target === source || target.isAlly(source) || !move.totalDamage) return;
			this.add('-message', `${source.name}'s Mini-Noses attacked too!`);
			for (const type of ['Steel', 'Rock', 'Electric']) {
				if (!target.hp || this.ended) return;
				const nose = this.dex.getActiveMove('swift');
				Object.assign(nose, { name: 'Mini-Nose', type, basePower: 20, flags: { protect: 1 }, hit: 1 });
				if (!this.dex.getImmunity(type, target)) continue;
				const damage = this.actions.getDamage(source, target, nose, true);
				if (damage) this.damage(damage, target, source);
			}
		},
	},
	raikou: {
		of: ['Raikou'],
		text: 'For it and its partner, moves and abilities work as if it were raining on Electric Terrain. Neither can fall asleep while on the ground.',
		weather: 'raindance',
		onAllyWeatherModifyDamagePriority: 1,
		onAllyWeatherModifyDamage(damage, attacker, defender, move) {
			this.dex.conditions.getByID('raindance').onWeatherModifyDamage.call(this, damage, attacker, defender, move);
			return damage;
		},
		onAllyModifyType(move, pokemon) {
			if (move.id === 'terrainpulse' && pokemon.isGrounded() && !this.field.terrain) move.type = 'Electric';
		},
		onAllyBasePower(power, source, target, move) {
			if (this.field.isTerrain('electricterrain')) return;
			if (move.id === 'risingvoltage' && target.isGrounded()) this.chainModify(2);
			if (move.id === 'terrainpulse' && source.isGrounded() && !this.field.terrain) this.chainModify(2);
			if (move.id === 'psyblade') this.chainModify(1.5);
			if (move.type === 'Electric' && source.isGrounded()) return this.chainModify([5325, 4096]);
		},
		onAllyModifySpe(spe, pokemon) {
			if (pokemon.hasAbility('surgesurfer') && !this.field.isTerrain('electricterrain')) return this.chainModify(2);
		},
		onAllySetStatus(status, target, source, effect) {
			if (status.id !== 'slp' || !target.isGrounded()) return;
			if (effect && effect.effectType === 'Move' && !effect.secondaries) this.add('-activate', target, 'move: Electric Terrain');
			return false;
		},
		onAllyTryAddVolatile(status, target) {
			if (status.id !== 'yawn' || !target.isGrounded()) return;
			this.add('-activate', target, 'move: Electric Terrain');
			return null;
		},
	},
	rampardos: {
		of: ['Rampardos'],
		text: 'Also has Rock Head. Once a battle, an attack that would knock it out leaves it at 1 HP, however much it had.',
		has: 'rockhead',
		onDamagePriority: -40,
		onDamage(damage, target, source, effect) {
			if (target.m.crestSpared || damage < target.hp || !effect || effect.effectType !== 'Move') return;
			target.m.crestSpared = true;
			this.add('-message', `${target.name} hung on with its thick skull!`);
			return target.hp - 1;
		},
	},
	relicanth: {
		of: ['Relicanth'],
		text: 'Attack, Sp. Atk and Sp. Def are 1.25x, and 0.1x more at the end of each turn it stays in, up to 2.25x.',
		...Object.fromEntries(['Atk', 'SpA', 'SpD'].map(stat => [`onModify${stat}`, function () { return this.chainModify(1.25 + 0.1 * (this.effectState.turns || 0)); }])),
		onResidual() { this.effectState.turns = Math.min(10, (this.effectState.turns || 0) + 1); },
	},
	reuniclus: {
		of: ['Reuniclus'],
		text: 'Sp. Atk is 1.25x. It is Fighting in a turn it uses a physical move, with Attack and Sp. Atk swapped, and Psychic when it uses a special one (its first move says which it is as it comes in).',
		stats(s, pokemon) {
			const spa = Math.floor(s.spa * 1.25);
			return pokemon.hasType('Fighting') ? { ...s, atk: spa, spa: s.atk } : { ...s, spa };
		},
		onStart(pokemon) { turnsInto(this, pokemon, this.dex.moves.get(pokemon.moves[0]).category === 'Physical' ? 'Fighting' : 'Psychic'); },
		onBeforeTurn(pokemon) {
			const action = this.queue.willMove(pokemon);
			if (action && action.move.category !== 'Status') turnsInto(this, pokemon, action.move.category === 'Physical' ? 'Fighting' : 'Psychic');
		},
	},
	samurott: {
		of: ['Samurott'],
		text: 'Has STAB on Fighting moves and a Fighting type\'s resistances. Slicing moves always land a critical hit. Sacred Sword sets Spikes.',
		...as('Fighting'),
		onModifyMove(move) {
			if (move.flags['slicing']) move.willCrit = true;
		},
		onAfterMoveSecondarySelf(source, target, move) {
			if (move.id === 'sacredsword' && move.totalDamage && target && !target.isAlly(source)) target.side.addSideCondition('spikes', source);
		},
	},
	sawsbuck: {
		of: ['Sawsbuck', 'Sawsbuck-Summer', 'Sawsbuck-Autumn', 'Sawsbuck-Winter'],
		text: 'Its Normal type is its season\'s instead (spring Water, summer Fire, autumn Ground, winter Ice). So are its Normal moves, with 1.25x power.',
		onStart(pokemon) {
			if (!pokemon.setType([seasonOf(pokemon), 'Grass'])) return;
			this.add('-start', pokemon, 'typechange', pokemon.getTypes(true).join('/'), '[from] item: Sawsbuck Crest');
		},
		...normalTurns(seasonOf),
		onBasePower(power, source, target, move) {
			if (move.crestTyped) return this.chainModify(1.25);
		},
	},
	seviper: {
		of: ['Seviper'],
		text: 'Speed is 1.5x. Deals up to 1.5x damage, the more HP the target has left.',
		...times({ Spe: 1.5 }),
		onModifyDamage(damage, source, target) { return this.chainModify(1 + 0.5 * target.hp / target.maxhp); },
	},
	shiinotic: {
		of: ['Shiinotic'],
		text: 'Has STAB on Poison moves and a Poison type\'s resistances. Sp. Def is 1.3x. Drains 1/16 of the HP of every foe with a status condition each turn. Heals 1.5x from draining.',
		...as('Poison'),
		...times({ SpD: 1.3 }),
		onTryHeal(heal, target, source, effect) {
			if (effect && ['drain', 'leechseed', 'strengthsap'].includes(effect.id)) return this.chainModify(1.5);
		},
		onResidualOrder: 8,
		onResidual(pokemon) {
			for (const foe of pokemon.foes()) {
				if (!foe.status || !foe.hp) continue;
				const drained = this.damage(foe.baseMaxhp / 16, foe, pokemon);
				if (drained) this.heal(drained * 1.5, pokemon);
			}
		},
	},
	silvally: {
		of: ['Silvally', ...Object.keys(SILVALLY).filter(type => type !== 'Normal').map(type => `Silvally-${type === '???' ? 'Null' : type}`)],
		text: 'Held in place of a Memory: Silvally keeps its type and also has an ability for it (Water: Water Absorb, Dragon: Multiscale, Null: Beast Boost...). Multi-Attack is of its type, with a 30% chance of Secret Power\'s effect.',
		onStart(pokemon) { alsoHas(this, pokemon, SILVALLY[pokemon.species.types[0]]); },
		onMemory(type, pokemon) { return pokemon.species.types[0]; },
		onModifyMove(move) {
			if (move.id !== 'multiattack') return;
			const effect = { grassyterrain: { status: 'slp' }, mistyterrain: { boosts: { spa: -1 } }, psychicterrain: { boosts: { spe: -1 } } }[this.field.terrain] || { status: 'par' };
			(move.secondaries ||= []).push({ chance: 30, ...effect });
		},
	},
	simisage: {
		of: ['Simisage'],
		text: 'Has STAB on Fire moves and a Fire type\'s resistances. Its Normal moves are Fire. Attack and Sp. Atk are 1.3x.',
		...simi('Fire'),
	},
	simisear: {
		of: ['Simisear'],
		text: 'Has STAB on Water moves and a Water type\'s resistances. Its Normal moves are Water. Attack and Sp. Atk are 1.3x.',
		...simi('Water'),
	},
	simipour: {
		of: ['Simipour'],
		text: 'Has STAB on Grass moves and a Grass type\'s resistances. Its Normal moves are Grass. Attack and Sp. Atk are 1.3x.',
		...simi('Grass'),
	},
	skuntank: {
		of: ['Skuntank'],
		text: 'Attack and Sp. Atk are 1.2x. Ground moves raise its Attack by 1 stage instead of hurting it.',
		...times({ Atk: 1.2, SpA: 1.2 }),
		...drinks('Ground', attackUp),
	},
	spiritomb: {
		of: ['Spiritomb'],
		text: 'Its attacks have 0.2x more power for every fainted foe. Heals 1/32 of its HP each turn for every fainted teammate.',
		onBasePower(power, source) { return this.chainModify(1 + 0.2 * source.side.foeSidesWithConditions().flatMap(side => side.pokemon).filter(p => p.fainted).length); },
		onResidualOrder: 5,
		onResidual(pokemon) {
			const fallen = pokemon.side.pokemon.filter(p => p.fainted).length;
			if (fallen) this.heal(pokemon.baseMaxhp * fallen / 32, pokemon);
		},
	},
	stantler: {
		of: ['Stantler', 'Wyrdeer'],
		text: 'Attack and the accuracy of its moves are 1.5x.',
		...times({ Atk: 1.5 }),
		onSourceModifyAccuracyPriority: -1,
		onSourceModifyAccuracy(accuracy) {
			if (typeof accuracy === 'number') return this.chainModify(1.5);
		},
	},
	suicune: {
		of: ['Suicune'],
		text: 'Status conditions do nothing to it. Heals 1/16 of its HP each turn. As it comes in, its side has Tailwind for that turn.',
		// The conditions themselves leave it alone (patch, below); burn's halving is made good here.
		onModifyDamage(damage, source, target, move) {
			if (source.status === 'brn' && move.category === 'Physical' && move.id !== 'facade' && !source.hasAbility('guts')) return this.chainModify(2);
		},
		onStart(pokemon) {
			if (pokemon.side.sideConditions['tailwind']) return;
			pokemon.side.addSideCondition('tailwind', pokemon);
			if (pokemon.side.sideConditions['tailwind']) pokemon.side.sideConditions['tailwind'].duration = 1;
		},
		...leftovers(16),
	},
	sunflora: {
		of: ['Sunflora'],
		text: 'Its moves and abilities work as if the sun were out. Heals 1/10 of its HP each turn.',
		weather: 'sunnyday',
		onWeatherModifyDamagePriority: 1,
		onWeatherModifyDamage(damage, attacker, defender, move) {
			this.dex.conditions.getByID('sunnyday').onWeatherModifyDamage.call(this, damage, attacker, defender, move);
			return damage;
		},
		...leftovers(10),
	},
	swalot: {
		of: ['Swalot'],
		text: 'Every attack it makes adds a Stockpile. It can always use Belch, which is followed by Spit Up.',
		onStart(pokemon) { pokemon.ateBerry = true; },
		onAfterMove(source, target, move) {
			if (move.category === 'Status' || move.id === 'spitup' || !source.hp) return;
			const pile = source.volatiles['stockpile'];
			if (!pile || pile.layers < 3) source.addVolatile('stockpile', source);
			if (move.id !== 'belch' || !target || !target.hp || !source.moveThisTurnResult) return;
			// Called by another move, Spit Up does not use the Stockpile up itself.
			this.actions.useMove('spitup', source, { target });
			source.removeVolatile('stockpile');
		},
	},
	thievul: {
		of: ['Thievul'],
		text: 'As it comes in, it lowers the Sp. Atk of adjacent foes by 1 stage and raises its own by 1.',
		onStart(pokemon) {
			for (const foe of pokemon.adjacentFoes()) this.boost({ spa: -1 }, foe, pokemon);
			this.boost({ spa: 1 }, pokemon, pokemon);
		},
	},
	torterra: {
		of: ['Torterra'],
		text: 'What it is weak to it resists, and what it resists it is weak to (it is still immune to Electric). Heals by 1/8 of the damage it deals.',
		onEffectivenessPriority: -10,
		onEffectiveness(typeMod) { return -typeMod; },
		...shellBell(8),
	},
	typhlosion: {
		of: ['Typhlosion'],
		text: 'Its physical moves use its Sp. Atk. Contact moves hit a second time for 0.3x damage. Also has Turboblaze.',
		has: 'turboblaze',
		onModifyMove(move) {
			if (move.category === 'Physical') move.overrideOffensiveStat = 'spa';
			if (!oneHit(move) || !move.flags['contact'] || move.flags['noparentalbond'] || move.flags['charge'] || move.flags['futuremove'] || move.isZ || move.isMax) return;
			move.multihit = 2;
			move.crestSecond = true;
		},
		onModifyDamage(damage, source, target, move) {
			if (move.crestSecond && move.hit > 1) return this.chainModify(0.3);
		},
	},
	vespiquen: {
		of: ['Vespiquen'],
		text: 'Comes in on guard: 1.5x Defense and Sp. Def, and it heals 1/16 each turn. Any attack it uses ends that, and gives it 1.5x Attack and Sp. Atk instead, until Defend Order or Heal Order puts it on guard again. Attack Order also traps like Infestation.',
		onStart() { this.effectState.guard = true; },
		onModifyMove(move) {
			const guard = ['defendorder', 'healorder'].includes(move.id) ? true : move.category === 'Status' ? !!this.effectState.guard : false;
			if (guard === !!this.effectState.guard) return;
			this.effectState.guard = guard;
			this.add('-message', `${this.effectState.target.name} ${guard ? 'went on guard' : 'got ready to attack'}!`);
		},
		...Object.fromEntries([['Atk', false], ['SpA', false], ['Def', true], ['SpD', true]].map(([stat, guard]) => [`onModify${stat}`, function () { if (!!this.effectState.guard === guard) return this.chainModify(1.5); }])),
		onAfterMoveSecondarySelf(source, target, move) {
			if (move.id === 'attackorder' && target && target.hp && move.totalDamage) target.addVolatile('partiallytrapped', source, this.dex.moves.get('infestation'));
		},
		onResidualOrder: 5,
		onResidual(pokemon) { if (this.effectState.guard) this.heal(pokemon.baseMaxhp / 16, pokemon); },
	},
	whiscash: {
		of: ['Whiscash'],
		text: 'Defense and Sp. Def are 1.2x. Grass moves raise its Attack by 1 stage instead of hurting it.',
		...times({ Def: 1.2, SpD: 1.2 }),
		...drinks('Grass', attackUp),
	},
	zangoose: {
		of: ['Zangoose'],
		text: 'Badly poisoned as it comes in. Also has Poison Heal.',
		has: 'poisonheal',
		onStart(pokemon) { pokemon.trySetStatus('tox', pokemon); },
	},
	zoroark: {
		of: ['Zoroark', 'Zoroark-Hisui'],
		text: 'Also has the ability of the Pokemon it is disguised as, and STAB on that Pokemon\'s types, even after the disguise is gone.',
		...ZOROARK,
	},
	zorua: {
		of: ['Zorua', 'Zorua-Hisui'],
		text: 'Has Zoroark\'s stats, the ability of the Pokemon it is disguised as, and STAB on that Pokemon\'s types, even after the disguise is gone.',
		...ZOROARK,
		stats: (s, pokemon) => grownUp(pokemon),
		onStart(pokemon) {
			// HP too, once.
			if (!pokemon.m.crestGrown) {
				pokemon.m.crestGrown = true;
				const { hp } = grownUp(pokemon);
				pokemon.hp += hp - pokemon.maxhp;
				pokemon.baseMaxhp = pokemon.maxhp = hp;
				this.add('-heal', pokemon, pokemon.getHealth, '[silent]');
			}
			ZOROARK.onStart.call(this, pokemon);
		},
	},
};
function grownUp(pokemon) {
	const zoroark = pokemon.battle.dex.species.get(pokemon.species.id.endsWith('hisui') ? 'zoroarkhisui' : 'zoroark');
	return pokemon.battle.spreadModify(zoroark.baseStats, pokemon.set);
}

/** The Crest whose power is on this Pokemon, if one is: its own, or one a Ditto copied. */
function crestOf(pokemon) {
	for (const id in pokemon.volatiles || {}) if (id.endsWith('crest') && CRESTS[id.slice(0, -5)]) return CRESTS[id.slice(0, -5)];
	return null;
}
/** Its stats as the Crest has them, worked out from the unchanged ones. A Ditto's are copied already. */
function applyStats(pokemon) {
	const crest = crestOf(pokemon);
	if (!crest || !crest.stats || pokemon.transformed) return;
	const changed = crest.stats({ ...pokemon.baseStoredStats }, pokemon);
	for (const stat in pokemon.storedStats) pokemon.storedStats[stat] = changed[stat];
	pokemon.speed = pokemon.storedStats.spe;
}

const NAME = id => CRESTS[id].name || `${CRESTS[id].of[0]} Crest`;
const OWN = ['of', 'name', 'text', 'has', 'stats', 'uses', 'weather', 'quiet', 'onStart'];

/** The items, for the dex. `spritenum` is the picture (an Up-Grade's, which the Crests are there). */
function items(game, spritenum) {
	const out = {};
	Object.entries(CRESTS).forEach(([key, crest], i) => {
		const id = `${key}crest`;
		const name = NAME(key);
		const handlers = Object.fromEntries(Object.entries(crest).filter(([k]) => !OWN.includes(k)));
		const wears = pokemon => crest.of.includes(pokemon.baseSpecies.name);
		out[id] = {
			name, num: 3911 + i, gen: 9, game, spritenum,
			itemUser: crest.of,
			desc: `${crest.of.length > 4 || crest.of[0].startsWith('Sawsbuck') || crest.of[0].startsWith('Oricorio') ? crest.of[0] : crest.of.join(' or ')} only. ${crest.text} Cannot be taken from it.`,
			shortDesc: crest.text,
			onSwitchInPriority: 98,
			onSwitchIn(pokemon) { if (wears(pokemon)) pokemon.addVolatile(id, pokemon); },
			onTakeItem(item, pokemon, source) { return !wears(pokemon) && !(source && wears(source)); },
			condition: {
				name, fullname: `item: ${name}`, noCopy: true,
				...handlers,
				onStart(pokemon, ...rest) {
					// Said once a battle, and never of a Pokemon in disguise.
					if (!crest.quiet && !pokemon.m.crestShown && !pokemon.illusion) this.add('-activate', pokemon, `item: ${name}`);
					pokemon.m.crestShown = true;
					applyStats(pokemon);
					for (const ability of [crest.has || []].flat()) alsoHas(this, pokemon, ability);
					if (crest.onStart) crest.onStart.call(this, pokemon, ...rest);
				},
			},
		};
	});
	return out;
}

const SUN = ['sunnyday', 'desolateland'];
/** What official abilities and conditions have to know. `change(table, id, key, own => wrapper)` replaces one handler. */
function patch({ Abilities, Conditions, Pokedex }, change) {
	// Flower Gift under a Cherrim Crest: the form and the boosts stay in any weather.
	change(Abilities, 'flowergift', 'onWeatherChange', own => function (pokemon) {
		if (!pokemon.volatiles['cherrimcrest']) return own.call(this, pokemon);
	});
	for (const stat of ['onAllyModifyAtk', 'onAllyModifySpD']) {
		change(Abilities, 'flowergift', stat, own => function (value, pokemon) {
			if (this.effectState.target.volatiles['cherrimcrest'] && !SUN.includes(pokemon.effectiveWeather())) return this.chainModify(1.5);
			return own.call(this, value, pokemon);
		});
	}
	// Zen Mode under a Darmanitan Crest does not end.
	change(Abilities, 'zenmode', 'onResidual', own => function (pokemon) {
		if (!pokemon.volatiles['darmanitancrest']) return own.call(this, pokemon);
	});
	// A Suicune Crest: status conditions do nothing.
	for (const [id, keys] of Object.entries({ brn: ['onResidual'], psn: ['onResidual'], tox: ['onResidual'], par: ['onModifySpe', 'onBeforeMove'], slp: ['onBeforeMove'], frz: ['onBeforeMove'] })) {
		for (const key of keys) {
			change(Conditions, id, key, own => function (first, ...rest) {
				const pokemon = key === 'onModifySpe' ? rest[0] : first;
				if (!pokemon.volatiles['suicunecrest']) return own.call(this, first, ...rest);
			});
		}
	}
	// A Silvally of a type may hold its Crest in place of the Memory, and keeps the type.
	change(Conditions, 'silvally', 'onType', own => function (types, pokemon) {
		return pokemon.volatiles['silvallycrest'] && !pokemon.transformed ? pokemon.species.types : own.call(this, types, pokemon);
	});
	for (const type of Object.keys(SILVALLY)) {
		if (type === '???') continue; // Silvally-Null says so itself
		const id = `silvally${type.toLowerCase()}`;
		if (Pokedex[id]) {
			const { requiredItem, requiredItems, ...rest } = Pokedex[id];
			Pokedex[id] = { ...rest, requiredItem, requiredItems: [...(requiredItems || [requiredItem]), 'Silvally Crest'] };
		}
	}
}

/** For the mod's `pokemon`. `base(this)` is the engine's own class. */
const base = pokemon => Object.getPrototypeOf(pokemon);
const POKEMON = {
	hasAbility(ability) {
		if (base(this).hasAbility.call(this, ability)) return true;
		if (this.ignoringAbility()) return false;
		return [ability].flat().some(a => !!this.volatiles[`ability:${toID(a)}`]);
	},
	setSpecies(rawSpecies, source, isTransform = false) {
		const here = this.volatiles && this.volatiles['castformcrest'] && !isTransform;
		if (here && rawSpecies.baseSpecies === 'Castform') {
			const form = CASTFORM[this.effectiveWeather()];
			if (form) rawSpecies = Object.assign(Object.create(Object.getPrototypeOf(rawSpecies)), rawSpecies, { baseStats: form.stats });
		}
		const species = base(this).setSpecies.call(this, rawSpecies, source, isTransform);
		if (species && !isTransform && this.volatiles) applyStats(this);
		return species;
	},
	clearVolatile(includeSwitchFlags) {
		base(this).clearVolatile.call(this, includeSwitchFlags);
		if (!this.m || !this.m.crestHP) return;
		// A Castform out of the weather: its own HP again, short by as much.
		this.m.crestHP = false;
		const { hp } = this.battle.spreadModify(this.species.baseStats, this.set);
		if (this.hp) this.hp = Math.max(1, hp - (this.maxhp - this.hp));
		this.baseMaxhp = this.maxhp = hp;
	},
	copyVolatileFrom(pokemon, switchCause) {
		// Baton Pass does not hand on what the Crest gave.
		for (const id in pokemon.volatiles) if (id.startsWith('ability:')) delete pokemon.volatiles[id];
		return base(this).copyVolatileFrom.call(this, pokemon, switchCause);
	},
	transformInto(pokemon, effect) {
		if (!base(this).transformInto.call(this, pokemon, effect)) return false;
		for (const id in pokemon.volatiles) if (id.endsWith('crest') && CRESTS[id.slice(0, -5)] && !this.volatiles[id]) this.addVolatile(id, this);
		return true;
	},
	/**
	 * The weather as a Sunflora or Raikou Crest makes it: for the Pokemon's own abilities, and for whatever
	 * one of its moves asks about, the target included (Thunder's accuracy), as with Mega Sol.
	 */
	effectiveWeather(sourceEffect, message) {
		const battle = this.battle;
		const seen = pokemon => {
			if (!pokemon || !pokemon.isActive) return '';
			if (pokemon.volatiles['sunfloracrest']) return 'sunnyday';
			return pokemon.alliesAndSelf().some(ally => ally.volatiles['raikoucrest']) ? 'raindance' : '';
		};
		const effect = sourceEffect || battle.effect;
		const ofMove = effect && (['Move', 'Weather'].includes(effect.effectType) || ['sunfloracrest', 'raikoucrest'].includes(effect.id));
		return (ofMove && seen(battle.activePokemon)) || seen(this) || base(this).effectiveWeather.call(this, sourceEffect, message);
	},
};

const ACTIONS = {
	/** Protect as King's Shield (Empoleon), Mimic as Shed Tail (Furret). The PP is the move's own. */
	useMove(move, pokemon, options) {
		const { uses } = crestOf(pokemon) || {};
		const other = uses && uses[toID(typeof move === 'string' ? move : move.id)];
		return Object.getPrototypeOf(this).useMove.call(this, other || move, pokemon, options);
	},
};

const BATTLE = {
	/** With a Celebi Crest on the field, the end of a turn comes twice. */
	fieldEvent(eventid, targets) {
		const own = Object.getPrototypeOf(this).fieldEvent;
		own.call(this, eventid, targets);
		if (eventid !== 'Residual' || this.ended) return;
		const celebi = this.getAllActive().find(pokemon => pokemon.volatiles['celebicrest']);
		if (!celebi) return;
		this.add('-message', `Time flies around ${celebi.name}!`);
		own.call(this, eventid, targets);
	},
};

module.exports = { CRESTS, items, patch, POKEMON, ACTIONS, BATTLE };
