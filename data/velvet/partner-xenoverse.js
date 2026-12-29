'use strict';
/**
 * Partner: what the Pokemon of Pokémon Xenoverse use that Showdown does not have (partner.js lays it into the
 * section's dex): 147 of them, ten Mega Stones, the two rings, the Astro forms and the weather Acid Rain. The Sound type
 * itself is in partner-types.js.
 *
 * Credit: Pokémon Xenoverse by Team WEEDle; data and sprites from what the Dawn / Chromatic server has
 * public, with its owner's OK, and the backs it lacks from the Pokémon Xenoverse Wiki. The code is ours,
 * written from the partner server's texts and, where they say nothing, from how the game does it.
 *
 * What the texts left open, and the reading used here (test/partner-xenoverse.test.js holds each):
 *   Astro forms    Shyleon, Trishout and Shulong with their hidden Ability take theirs as they come in, for
 *                  good, as a Primal Reversion: the game's own way.
 *   The rings      who holds one is in that form before the battle, with the form's Ability (`onChangeSet`
 *                  in partner.js), and it cannot be taken away. The same for Bidoof-Xenoversal's Plates.
 *   Raptor         +1 priority to moves aimed at one foe, not to those that hit all or the user.
 *   Water Stream   the damage by the share the attacker's Speed is of its own, never under 0.3x: the game's.
 *   Mystic Wind    "gains the Fairy-Type defensively": its weaknesses and the immunity to Dragon as well.
 *                  (The game: half damage from Dragon, Fighting, Dark and Bug, and nothing else.)
 *   Cream Shield   from 0.3x at full HP to 1x at none, by the HP before the hit.
 *   Holy Guard     as Download, by the foes' attacks; Defense if they are even.
 *   Solar Prominence   0.7x, before Mold Breaker.
 *   Scalate        no text there: the game's Normal-to-Dragon, with the 1.2x that Equalize has.
 *   Acid Rain      a weather of five turns that takes 1/10. (The game: for the whole battle.)
 *   Magic Wall, Sound Barrier, Dragon Endurance   for the whole side, and nothing takes them down.
 *   Velvet Scales, Scorched Ashes   the higher stat, a random one if they are even; not to a Pokemon with
 *                  Heavy-Duty Boots or Magic Guard. What clears Spikes clears them.
 *   Benevolence    all that moves restore, their later effects included; not items or Abilities.
 *   Star Burst     hits through protection, which it does by its flags there, and ignores Abilities.
 *   Sugar Rush     the 1/3 recoil of its text, which its row lacks. Its power is that row's 60. (The game: 120.)
 * Mewtwo-Xeno is Mewtwo-X there, which everywhere in Showdown is short for Mewtwo-Mega-X.
 * Babble, Cheering, Hot Chili Pepper, Paper Cut, Sting Freeze and X Transform are learned there but have no
 * entry: they are the game's. X Transform's pool are its X Pokemon that are here, without the ones it
 * leaves out itself, and with the last four moves each learns by level.
 */

/** The four that a ring gives another form. */
const RINGED = ['Shyleon', 'Trishout', 'Shulong', 'Sabolt'];
const BIDOOF = /^Bidoof-Xenoversal/;

/** What X Transform turns into, and the moves it gets with it. */
const X_POKEMON = {
	Electaburst: 'screech flamethrower fireblast explosion',
	'Spiritomb-X': 'magicalleaf ingrain worryseed leafstorm',
	'Sharpedo-X': 'liquidation takedown headsmash poltergeist',
	'Pyukumuku-X': 'drainpunch quickguard reversal dynamicpunch',
	'Pikachu-X': 'subwoofer hypervoicex reflect boomburstx',
	'Galvantula-X': 'freezedry screech bugbuzz blizzard',
	Chientilly: 'creamwhip present sugarrush flavortest',
	'Gengar-X': 'dragonpulse zenheadbutt scaryface outrage',
	'Cofagrigus-X': 'soak rockslide raindance waterspout',
	'Rapidash-X': 'takedown airslash hurricane wildcharge',
	'Cacturne-X': 'energyball grudge meanlook destinybond',
	'Slurpuff-X': 'sludgebomb venomdrench gunkshot belch',
	'Roserade-X': 'toxic perishsong synchronoise noiseburst',
	'Toxapex-X': 'fireblast venomdrench poisonjab toxic',
	'Greninja-X': 'haze fireblast nightslash firekunai',
	'Aegislash-X': 'gyroball irontail bodyslam gigaimpact',
	'Tapu Fini-X': 'futuresight mirrorcoat psychoshift punishment',
	'Tapu Lele-X': 'nightdaze blizzard skillswap punishment',
	'Tapu Koko-X': 'hurricane bravebird powerswap punishment',
	'Tapu Bulu-X': 'dragonrush megahorn outrage punishment',
	'Shyleon-X': 'moonblast worryseed futuresight leafstorm',
	'Trishout-X': 'swagger boomburstx inferno flareblitz',
	'Shulong-X': 'dragonpulse acidarmor raindance hydropump',
};

/** Jungle Spirit, Voice Tuning and Dragon Armor: Adaptability, and the Astro form. */
const astro = (num, name, of) => ({
	num,
	name,
	rating: 5,
	flags: {},
	desc: `If this Pokemon is a ${of}, it changes to its Astro Form on switch-in, for the rest of the battle. This Pokemon's moves that match one of its types have a same-type attack bonus (STAB) of 2 instead of 1.5.`,
	shortDesc: `${of}: Astro Form on switch-in. STAB is 2 instead of 1.5.`,
	onSwitchInPriority: -1,
	onStart(pokemon) {
		if (pokemon.baseSpecies.name !== of || pokemon.transformed) return;
		this.add('-activate', pokemon, `ability: ${name}`);
		pokemon.formeChange(`${of}-Astro`, this.effect, true, 'H');
	},
	onModifySTAB(stab, source, target, move) {
		if (move.forceSTAB || source.hasType(move.type)) return stab === 2 ? 2.25 : 2;
	},
});

/** Equalize and Scalate: Pixilate for another type. */
const ate = (num, name, type) => ({
	num,
	name,
	rating: 4,
	flags: {},
	desc: `This Pokemon's Normal-type moves become ${type}-type moves and have their power multiplied by 1.2. This effect comes after other effects that change a move's type, but before Ion Deluge and Electrify's effects.`,
	shortDesc: `This Pokemon's Normal-type moves become ${type} type and have 1.2x power.`,
	onModifyTypePriority: -1,
	onModifyType(move, pokemon) {
		const own = ['judgment', 'multiattack', 'naturalgift', 'revelationdance', 'starburst', 'technoblast', 'terrainpulse', 'weatherball'];
		if (move.type === 'Normal' && (!own.includes(move.id) || this.activeMove?.isMax) && !(move.isZ && move.category !== 'Status') &&
			!(move.name === 'Tera Blast' && pokemon.terastallized)) {
			move.type = type;
			move.typeChangerBoosted = this.effect;
		}
	},
	onBasePowerPriority: 23,
	onBasePower(basePower, pokemon, target, move) {
		if (move.typeChangerBoosted === this.effect) return this.chainModify([4915, 4096]);
	},
});

/** Cloud Burst and Dirty Pool: `species` is in `forme` while `when` holds. */
const formed = (species, forme, when) => function (pokemon) {
	if (pokemon.baseSpecies.name !== species || pokemon.transformed || !pokemon.hp) return;
	const to = when(pokemon) ? forme : species;
	if (pokemon.species.name !== to) pokemon.formeChange(to);
};
const FIXED = { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1 };
const pooled = formed('Chimaooze', 'Chimaooze-Pooled', pokemon => pokemon.hp > pokemon.maxhp / 4 && pokemon.level >= 20);

const ABILITIES = {
	cloudburst: {
		num: -1200,
		name: 'Cloud Burst',
		rating: 0,
		flags: FIXED,
		desc: 'If this Pokemon is a Rapidash-X, it changes to its Storm Form if it has 1/2 or less of its maximum HP at the end of a turn, and back if it has more.',
		shortDesc: 'If Rapidash-X, at end of turn changes to Storm Form if at 1/2 max HP or less, else back.',
		onResidualOrder: 29,
		onResidual: formed('Rapidash-X', 'Rapidash-X-Storm', pokemon => pokemon.hp <= pokemon.maxhp / 2),
	},
	creamshield: {
		num: -1201,
		name: 'Cream Shield',
		rating: 3,
		flags: { breakable: 1 },
		desc: 'This Pokemon takes less damage from attacks the more HP it has: 70% less at full HP, 35% less at half.',
		shortDesc: 'Takes less damage the higher its HP is: up to 70% less at full HP.',
		onSourceModifyDamage(damage, source, target) {
			return this.chainModify(1 - 0.7 * target.hp / target.maxhp);
		},
	},
	dirtypool: {
		num: -1202,
		name: 'Dirty Pool',
		rating: 3,
		flags: FIXED,
		desc: 'On switch-in, if this Pokemon is a Chimaooze that is level 20 or above and has more than 1/4 of its maximum HP left, it changes to its Pooled Form. If it is in its Pooled Form and its HP drops to 1/4 of its maximum HP or less, it changes to its Solo Form at the end of the turn. If it is in its Solo Form and its HP is greater than 1/4 its maximum HP at the end of the turn, it changes to its Pooled Form.',
		shortDesc: 'If user is Chimaooze, changes to Pooled Form if it has > 1/4 max HP, else Solo Form.',
		onSwitchInPriority: -1,
		onStart: pooled,
		onResidualOrder: 29,
		onResidual: pooled,
	},
	dragonarmor: astro(-1203, 'Dragon Armor', 'Shulong'),
	dreadspace: {
		num: -1204,
		name: 'Dread Space',
		rating: 3.5,
		flags: {},
		desc: "If this Pokemon is the target of an opposing Pokemon's move, that move loses three additional PP.",
		shortDesc: "If this Pokemon is the target of a foe's move, that move loses 3 additional PP.",
		onStart(pokemon) {
			this.add('-ability', pokemon, 'Dread Space');
		},
		onDeductPP(target, source) {
			if (!target.isAlly(source)) return 3;
		},
	},
	equalize: ate(-1205, 'Equalize', 'Sound'),
	holyguard: {
		num: -1206,
		name: 'Holy Guard',
		rating: 4,
		flags: {},
		desc: "On switch-in, this Pokemon's Defense or Special Defense is raised by 1 stage based on the higher combined attacking stat of all opposing Pokemon. Special Defense is raised if their Special Attack is higher, and Defense is raised if their Attack is the same or higher.",
		shortDesc: "On switch-in, Defense or Sp. Def is raised 1 stage based on the foes' higher attack.",
		onStart(pokemon) {
			let atk = 0;
			let spa = 0;
			for (const foe of pokemon.foes()) {
				atk += foe.getStat('atk', false, true);
				spa += foe.getStat('spa', false, true);
			}
			if (atk && atk >= spa) this.boost({ def: 1 });
			else if (spa) this.boost({ spd: 1 });
		},
	},
	junglespirit: astro(-1207, 'Jungle Spirit', 'Shyleon'),
	majesticaura: {
		num: -1208,
		name: 'Majestic Aura',
		rating: 2.5,
		flags: { breakable: 1 },
		desc: 'Priority moves used by opposing Pokemon targeting this Pokemon or its allies are prevented from having an effect.',
		shortDesc: 'This Pokemon and its allies are protected from opposing priority moves.',
		// Queenly Majesty's.
		onFoeTryMove(target, source, move) {
			if (move.target === 'foeSide' || (move.target === 'all' && !['perishsong', 'flowershield', 'rototiller'].includes(move.id))) return;
			const holder = this.effectState.target;
			if ((source.isAlly(holder) || move.target === 'all') && move.priority > 0.1) {
				this.attrLastMove('[still]');
				this.add('cant', holder, 'ability: Majestic Aura', move, `[of] ${target}`);
				return false;
			}
		},
	},
	mysticwind: {
		num: -1209,
		name: 'Mystic Wind',
		rating: 3.5,
		flags: FIXED,
		desc: "When hit, this Pokemon is also a Fairy type: it is immune to Dragon-type attacks, and Fairy's resistances and weaknesses count on top of its own.",
		shortDesc: 'This Pokemon is also a Fairy type defensively.',
		onTryHitPriority: 1,
		onTryHit(target, source, move) {
			if (target === source || move.category === 'Status' || target.hasType('Fairy') || move.ignoreImmunity === true || move.ignoreImmunity?.[move.type]) return;
			if (this.dex.getImmunity(move.type, 'Fairy')) return;
			this.add('-immune', target, '[from] ability: Mystic Wind');
			return null;
		},
		// Asked once for each of its types: Fairy comes with the first.
		onEffectiveness(typeMod, target, type, move) {
			if (!target || target.hasType('Fairy') || type !== target.getTypes()[0]) return;
			return typeMod + this.dex.getEffectiveness(move, 'Fairy');
		},
	},
	piggybank: {
		num: -1210,
		name: 'Piggy Bank',
		rating: 0,
		flags: {},
		desc: 'No competitive use.',
		shortDesc: 'No competitive use.',
	},
	raptor: {
		num: -1211,
		name: 'Raptor',
		rating: 2.5,
		flags: {},
		desc: "This Pokemon's moves that target a single opposing Pokemon have their priority raised by 1 if that Pokemon has 1/4 or less of its maximum HP left.",
		shortDesc: "This Pokemon's moves have +1 priority against a foe at 1/4 max HP or less.",
		onModifyPriority(priority, pokemon, target, move) {
			if (!target || target.isAlly(pokemon) || !['normal', 'any', 'adjacentFoe', 'randomNormal'].includes(move?.target)) return;
			if (target.hp && target.hp <= target.maxhp / 4) return priority + 1;
		},
	},
	scalate: ate(-1212, 'Scalate', 'Dragon'),
	synthesizer: {
		num: -1213,
		name: 'Synthesizer',
		rating: 3.5,
		flags: { breakable: 1 },
		desc: 'This Pokemon is immune to Sound-type moves and restores 1/4 of its maximum HP, rounded down, when hit by a Sound-type move.',
		shortDesc: 'This Pokemon heals 1/4 of its max HP when hit by Sound moves; Sound immunity.',
		onTryHit(target, source, move) {
			if (target === source || move.type !== 'Sound') return;
			if (!this.heal(target.baseMaxhp / 4)) this.add('-immune', target, '[from] ability: Synthesizer');
			return null;
		},
	},
	voicetuning: astro(-1214, 'Voice Tuning', 'Trishout'),
	solarprominence: {
		num: -1800,
		name: 'Solar Prominence',
		rating: 4,
		flags: { breakable: 1 },
		desc: 'This Pokemon takes 30% less damage from attacks.',
		shortDesc: 'This Pokemon takes 30% less damage from attacks.',
		onSourceModifyDamage() {
			return this.chainModify(0.7);
		},
	},
	waterstream: {
		num: -1801,
		name: 'Water Stream',
		rating: 3,
		flags: { breakable: 1 },
		desc: "If this Pokemon is faster than its attacker, it takes less damage from the attack: the attacker's Speed divided by its own, and no less than 30% of it.",
		shortDesc: 'Takes less damage the faster it is than its attacker: down to 30%.',
		onSourceModifyDamage(damage, source, target) {
			const share = Math.floor(source.getStat('spe') * 100 / target.getStat('spe'));
			if (share < 100) return this.chainModify(Math.max(share, 30) / 100);
		},
	},
};

/** Dragon Endurance, Magic Wall and Sound Barrier: half the damage of `types` to a side. */
const shield = (name, types) => ({
	name,
	duration: 5,
	onAnyModifyDamage(damage, source, target, move) {
		if (target !== source && this.effectState.target.hasAlly(target) && types.includes(move.type)) return this.chainModify(0.5);
	},
	onSideStart(side) {
		this.add('-sidestart', side, `move: ${name}`);
	},
	onSideResidualOrder: 26,
	onSideResidualSubOrder: 1,
	onSideEnd(side) {
		this.add('-sideend', side, `move: ${name}`);
	},
});

/** Velvet Scales and Scorched Ashes: Sticky Web for the higher of two stats. */
const hazard = (name, one, other) => ({
	name,
	onSideStart(side) {
		this.add('-sidestart', side, `move: ${name}`);
	},
	onSwitchIn(pokemon) {
		if (!pokemon.isGrounded() || pokemon.hasItem('heavydutyboots') || pokemon.hasAbility('magicguard')) return;
		const by = pokemon.getStat(one, true, true) - pokemon.getStat(other, true, true);
		this.add('-activate', pokemon, `move: ${name}`);
		this.boost({ [by > 0 ? one : by < 0 ? other : this.sample([one, other])]: -1 }, pokemon, pokemon.side.foe.active[0], this.dex.getActiveMove(name));
	},
});

const ACID_RAIN = {
	name: 'AcidRain',
	effectType: 'Weather',
	duration: 5,
	onFieldStart(field, source, effect) {
		if (effect && effect.effectType === 'Ability') this.add('-weather', 'AcidRain', `[from] ability: ${effect.name}`, `[of] ${source}`);
		else this.add('-weather', 'AcidRain');
	},
	onFieldResidualOrder: 1,
	onFieldResidual() {
		this.add('-weather', 'AcidRain', '[upkeep]');
		if (this.field.isWeather('acidrain')) this.eachEvent('Weather');
	},
	onWeather(target) {
		this.damage(target.baseMaxhp / 10);
	},
	onFieldEnd() {
		this.add('-weather', 'none');
	},
};

const MOVES = {
	acidrain: {
		num: -1200, name: 'Acid Rain', type: 'Poison', category: 'Status', basePower: 0, accuracy: true, pp: 5,
		flags: {},
		target: 'all',
		weather: 'acidrain',
		zMove: { boost: { spe: 1 } },
		desc: 'For 5 turns, the weather becomes Acid Rain. At the end of each turn except the last, all active Pokemon lose 1/10 of their maximum HP, rounded down, unless they are a Water or Poison type.',
		shortDesc: 'For 5 turns, acid rain hurts all but Water and Poison types.',
	},
	astrallance: {
		num: -1201, name: 'Astral Lance', type: 'Steel', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		willCrit: true,
		desc: 'Will always result in a critical hit.',
		shortDesc: 'Always results in a critical hit.',
	},
	babble: {
		num: -1202, name: 'Babble', type: 'Sound', category: 'Special', basePower: 45, accuracy: 100, pp: 25,
		flags: { protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		desc: 'No additional effect.',
		shortDesc: 'No additional effect.',
	},
	benevolence: {
		num: -1203, name: 'Benevolence', type: 'Fairy', category: 'Status', basePower: 0, accuracy: true, pp: 15,
		flags: { bypasssub: 1, noassist: 1, failcopycat: 1 },
		target: 'adjacentAlly',
		volatileStatus: 'benevolence',
		zMove: { effect: 'clearnegativeboost' },
		desc: 'For 6 turns, this one included, HP the target restores through moves is multiplied by 1.5. Fails if there is no ally adjacent to the user.',
		shortDesc: "For 6 turns, an ally's healing moves restore 1.5x HP.",
		condition: {
			name: 'Benevolence',
			duration: 6,
			onStart(target, source) {
				this.add('-start', target, 'move: Benevolence', `[of] ${source}`);
			},
			// What a move does later on goes by the move's name too (Wish, Leech Seed, Hawthorns).
			onTryHeal(damage, target, source, effect) {
				if (effect && (effect.id === 'drain' || this.dex.moves.get(effect.id).exists)) return this.chainModify(1.5);
			},
			onResidualOrder: 21,
			onEnd(target) {
				this.add('-end', target, 'move: Benevolence');
			},
		},
	},
	bluenote: {
		num: -1204, name: 'Blue Note', type: 'Sound', category: 'Status', basePower: 0, accuracy: 100, pp: 10,
		flags: { sound: 1, protect: 1, reflectable: 1, mirror: 1 },
		status: 'slp',
		zMove: { effect: 'clearnegativeboost' },
		desc: 'Causes the target to fall asleep.',
		shortDesc: 'Causes the target to fall asleep.',
	},
	boomburstx: {
		num: -1205, name: 'Boomburst-X', type: 'Sound', category: 'Special', basePower: 100, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		target: 'allAdjacent',
		desc: 'No additional effect.',
		shortDesc: 'No additional effect. Hits adjacent Pokemon.',
	},
	cheering: {
		num: -1206, name: 'Cheering', type: 'Sound', category: 'Status', basePower: 0, accuracy: true, pp: 10, priority: 4,
		flags: { bypasssub: 1, noassist: 1, failcopycat: 1 },
		target: 'adjacentAlly',
		volatileStatus: 'cheering',
		zMove: { effect: 'clearnegativeboost' },
		desc: "The target's move this turn has its priority raised by 2. Fails if there is no ally adjacent to the user, if the ally has already moved this turn or if it is already cheered on.",
		shortDesc: "An adjacent ally's move this turn gets +2 priority.",
		onTryHit(target) {
			if (!target.newlySwitched && !this.queue.willMove(target)) return false;
		},
		condition: {
			name: 'Cheering',
			duration: 1,
			onStart(target, source) {
				this.add('-singleturn', target, 'move: Cheering', `[of] ${source}`);
			},
			onModifyPriority(priority) {
				return priority + 2;
			},
		},
	},
	creamwhip: {
		num: -1207, name: 'Cream Whip', type: 'Ice', category: 'Physical', basePower: 80, accuracy: 100, pp: 20,
		flags: { protect: 1, mirror: 1, contact: 1 },
		target: 'allAdjacent',
		secondary: { chance: 100, boosts: { spe: -1 } },
		desc: "Has a 100% chance to lower the target's Speed by 1 stage.",
		shortDesc: "100% chance to lower the target's Speed by 1. Hits adjacent Pokemon.",
	},
	darkeningbolt: {
		num: -1208, name: 'Darkening Bolt', type: 'Dark', category: 'Special', basePower: 90, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, boosts: { def: -1 } },
		desc: "Has a 30% chance to lower the target's Defense by 1 stage.",
		shortDesc: "30% chance to lower the target's Defense by 1.",
	},
	discofever: {
		num: -1209, name: 'Disco Fever', type: 'Sound', category: 'Status', basePower: 0, accuracy: 100, pp: 10,
		flags: { protect: 1, reflectable: 1, mirror: 1, sound: 1 },
		volatileStatus: 'confusion',
		zMove: { boost: { spa: 1 } },
		desc: 'Causes the target to become confused.',
		shortDesc: 'Confuses the target.',
	},
	dragonendurance: {
		num: -1210, name: 'Dragon Endurance', type: 'Dragon', category: 'Status', basePower: 0, accuracy: true, pp: 15,
		flags: { snatch: 1, metronome: 1 },
		target: 'allySide',
		sideCondition: 'dragonendurance',
		zMove: { boost: { def: 1 } },
		desc: 'For 5 turns, the user and its party members take 0.5x damage from Electric, Fire, Grass and Water-type attacks, critical hits and Infiltrator included.',
		shortDesc: 'For 5 turns, Electric, Fire, Grass, Water damage to allies is halved.',
		condition: shield('Dragon Endurance', ['Electric', 'Fire', 'Grass', 'Water']),
	},
	dragonpledge: {
		num: -1211, name: 'Dragon Pledge', type: 'Dragon', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		desc: 'No additional effect.',
		shortDesc: 'No additional effect. Hits adjacent foes.',
	},
	electroswing: {
		num: -1212, name: 'Electro Swing', type: 'Sound', category: 'Status', basePower: 0, accuracy: 100, pp: 20,
		flags: { protect: 1, reflectable: 1, mirror: 1, sound: 1 },
		status: 'par',
		ignoreImmunity: false,
		zMove: { boost: { spd: 1 } },
		desc: 'Paralyzes the target.',
		shortDesc: 'Paralyzes the target.',
	},
	fairypledge: {
		num: -1213, name: 'Fairy Pledge', type: 'Fairy', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		target: 'allAdjacentFoes',
		desc: 'No additional effect.',
		shortDesc: 'No additional effect. Hits adjacent foes.',
	},
	feralclutch: {
		num: -1214, name: 'Feral Clutch', type: 'Fairy', category: 'Physical', basePower: 70, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		volatileStatus: 'partiallytrapped',
		desc: 'Prevents the target from switching for four or five turns (seven turns if the user is holding Grip Claw). Causes damage to the target equal to 1/8 of its maximum HP (1/6 if the user is holding Binding Band), rounded down, at the end of each turn during effect.',
		shortDesc: 'Traps and damages the target for 4-5 turns.',
	},
	firekunai: {
		num: -1215, name: 'Fire Kunai', type: 'Fire', category: 'Physical', basePower: 40, accuracy: 95, pp: 10, priority: 1,
		flags: { contact: 1, protect: 1, mirror: 1 },
		willCrit: true,
		desc: 'Will always result in a critical hit. Usually goes first.',
		shortDesc: 'Usually goes first. Always results in a critical hit.',
	},
	flavortest: {
		num: -1216, name: 'Flavor Test', type: 'Fairy', category: 'Physical', basePower: 100, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		drain: [1, 2],
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up. This move combines the Ice type in its type effectiveness against the target.',
		shortDesc: 'Combines Ice in its type effectiveness. Drains 50%.',
		onEffectiveness(typeMod, target, type) {
			return typeMod + this.dex.getEffectiveness('Ice', type);
		},
	},
	hawthorns: {
		num: -1217, name: 'Hawthorns', type: 'Grass', category: 'Status', basePower: 0, accuracy: true, pp: 15,
		flags: { metronome: 1, mustpressure: 1 },
		target: 'allySide',
		sideCondition: 'hawthorns',
		zMove: { boost: { def: 1 } },
		desc: "For as long as the battle lasts, Pokemon on the user's side that are on the ground restore 1/16 of their maximum HP, rounded down, at the end of each turn. Fails if the effect is already active on the user's side.",
		shortDesc: 'Grounded allies restore 1/16 max HP each turn.',
		condition: {
			name: 'Hawthorns',
			onSideStart(side) {
				this.add('-sidestart', side, 'move: Hawthorns');
			},
			onResidualOrder: 5,
			onResidualSubOrder: 2,
			onResidual(pokemon) {
				if (pokemon.isGrounded() && !pokemon.isSemiInvulnerable()) this.heal(pokemon.baseMaxhp / 16, pokemon, pokemon);
			},
		},
	},
	hiss: {
		num: -1218, name: 'Hiss', type: 'Sound', category: 'Status', basePower: 0, accuracy: 100, pp: 30,
		flags: { protect: 1, reflectable: 1, mirror: 1, sound: 1, bypasssub: 1, neutral: 1 },
		boosts: { spd: -2 },
		zMove: { boost: { spa: 1 } },
		desc: "Lowers the target's Special Defense by 2 stages.",
		shortDesc: "Lowers the target's Sp. Def by 2.",
	},
	hotchilipepper: {
		num: -1219, name: 'Hot Chili Pepper', type: 'Grass', category: 'Physical', basePower: 80, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'brn' },
		desc: 'Has a 30% chance to burn the target.',
		shortDesc: '30% chance to burn the target.',
	},
	hypervoicex: {
		num: -1220, name: 'Hyper Voice-X', type: 'Sound', category: 'Special', basePower: 90, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		target: 'allAdjacentFoes',
		desc: 'No additional effect.',
		shortDesc: 'No additional effect. Hits adjacent foes.',
	},
	jetstrike: {
		num: -1221, name: 'Jetstrike', type: 'Sound', category: 'Physical', basePower: 60, accuracy: 100, pp: 20, priority: 3,
		flags: { contact: 1, protect: 1, mirror: 1, sound: 1 },
		desc: 'No additional effect.',
		shortDesc: 'Usually goes first.',
	},
	magicwall: {
		num: -1222, name: 'Magic Wall', type: 'Fairy', category: 'Status', basePower: 0, accuracy: true, pp: 15,
		flags: { snatch: 1, metronome: 1 },
		target: 'allySide',
		sideCondition: 'magicwall',
		zMove: { boost: { def: 1 } },
		desc: 'For 5 turns, the user and its party members take 0.5x damage from Dragon, Fighting, Dark and Bug-type attacks, critical hits and Infiltrator included.',
		shortDesc: 'For 5 turns, Dragon, Fighting, Dark, Bug damage to allies is halved.',
		condition: shield('Magic Wall', ['Dragon', 'Fighting', 'Dark', 'Bug']),
	},
	noiseburst: {
		num: -1223, name: 'Noise Burst', type: 'Sound', category: 'Special', basePower: 150, accuracy: 90, pp: 5,
		flags: { recharge: 1, protect: 1, mirror: 1, sound: 1 },
		self: { volatileStatus: 'mustrecharge' },
		desc: 'If this move is successful, the user must recharge on the following turn and cannot select a move.',
		shortDesc: 'User cannot move next turn.',
	},
	papercut: {
		num: -1224, name: 'Paper Cut', type: 'Steel', category: 'Physical', basePower: 30, accuracy: 90, pp: 20,
		flags: { contact: 1, protect: 1, mirror: 1, slicing: 1 },
		desc: 'Power doubles with each consecutive successful use, up to a maximum of 120 on the third. It resets to 30 if the move misses, fails or is not used in a turn.',
		shortDesc: 'Power doubles with each hit in a row, up to 120.',
		basePowerCallback(pokemon, target, move) {
			if (!pokemon.volatiles['papercut'] || move.hit === 1) pokemon.addVolatile('papercut');
			return this.clampIntRange(move.basePower * pokemon.volatiles['papercut'].multiplier, 1, 120);
		},
		condition: {
			duration: 2,
			onStart() {
				this.effectState.multiplier = 1;
			},
			onRestart() {
				if (this.effectState.multiplier < 4) this.effectState.multiplier *= 2;
				this.effectState.duration = 2;
			},
		},
	},
	perfectglare: {
		num: -1225, name: 'Perfect Glare', type: 'Normal', category: 'Status', basePower: 0, accuracy: 90, pp: 20, priority: 1,
		flags: { protect: 1, reflectable: 1, mirror: 1 },
		status: 'par',
		zMove: { boost: { spd: 1 } },
		desc: 'Paralyzes the target.',
		shortDesc: 'Usually goes first. Paralyzes the target.',
	},
	primalscream: {
		num: -1226, name: 'Primal Scream', type: 'Sound', category: 'Special', basePower: 80, accuracy: 100, pp: 15,
		flags: { sound: 1, protect: 1, mirror: 1 },
		secondary: { chance: 100, boosts: { atk: -1 } },
		desc: "Has a 100% chance to lower the target's Attack by 1 stage.",
		shortDesc: "100% chance to lower the target's Attack by 1.",
	},
	revup: {
		num: -1227, name: 'Rev Up', type: 'Sound', category: 'Physical', basePower: 60, accuracy: 100, pp: 20,
		flags: { sound: 1, protect: 1, mirror: 1 },
		secondary: { chance: 100, self: { boosts: { spe: 1 } } },
		desc: "Has a 100% chance to raise the user's Speed by 1 stage.",
		shortDesc: "100% chance to raise the user's Speed by 1.",
	},
	scorchedashes: {
		num: -1228, name: 'Scorched Ashes', type: 'Fire', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { reflectable: 1 },
		target: 'foeSide',
		sideCondition: 'scorchedashes',
		zMove: { boost: { atk: 1 } },
		desc: 'Sets up a hazard on the opposing side of the field, lowering the higher of Attack and Special Attack by 1 stage of each opposing Pokemon that switches in, unless it is a Flying-type Pokemon, has the Levitate or Magic Guard Ability or holds Heavy-Duty Boots. Fails if the effect is already active on the opposing side. Can be removed from the opposing side if any opposing Pokemon uses Mortal Spin, Rapid Spin, or Defog successfully, or is hit by Defog.',
		shortDesc: "Lowers grounded foes' higher attack by 1 on switch-in.",
		condition: hazard('Scorched Ashes', 'atk', 'spa'),
	},
	soundbarrier: {
		num: -1229, name: 'Sound Barrier', type: 'Sound', category: 'Status', basePower: 0, accuracy: true, pp: 15,
		flags: { snatch: 1, metronome: 1 },
		target: 'allySide',
		sideCondition: 'soundbarrier',
		zMove: { boost: { spd: 1 } },
		desc: 'For 5 turns, the user and its party members take 0.5x damage from Flying, Water and Fairy-type attacks, critical hits and Infiltrator included.',
		shortDesc: 'For 5 turns, Flying, Water, Fairy damage to allies is halved.',
		condition: shield('Sound Barrier', ['Flying', 'Water', 'Fairy']),
	},
	soundpledge: {
		num: -1230, name: 'Sound Pledge', type: 'Sound', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		target: 'allAdjacentFoes',
		desc: 'No additional effect.',
		shortDesc: 'No additional effect. Hits adjacent foes.',
	},
	starburst: {
		num: -1231, name: 'Star Burst', type: 'Normal', category: 'Special', basePower: 130, accuracy: 90, pp: 5,
		flags: { mirror: 1 },
		ignoreAbility: true,
		desc: "This move's type is the user's secondary type, or its only one. It becomes a physical attack if the user's Attack is greater than its Special Attack, including stat stage changes. It hits through protection, and ignores Abilities.",
		shortDesc: "Type is user's second one. Physical if Atk > SpA.",
		onModifyType(move, pokemon) {
			const types = pokemon.getTypes();
			move.type = types[1] || types[0];
		},
		onModifyMove(move, pokemon) {
			if (pokemon.getStat('atk', false, true) > pokemon.getStat('spa', false, true)) move.category = 'Physical';
		},
	},
	stingfreeze: {
		num: -1232, name: 'Sting Freeze', type: 'Ice', category: 'Physical', basePower: 60, accuracy: 100, pp: 15,
		flags: { contact: 1, protect: 1, mirror: 1 },
		secondary: { chance: 30, status: 'par' },
		desc: 'Has a 30% chance to paralyze the target.',
		shortDesc: '30% chance to paralyze the target.',
	},
	subwoofer: {
		num: -1233, name: 'Subwoofer', type: 'Sound', category: 'Physical', basePower: 70, accuracy: 100, pp: 20,
		flags: { protect: 1, mirror: 1, sound: 1 },
		target: 'any',
		secondary: { chance: 30, volatileStatus: 'flinch' },
		desc: 'Has a 30% chance to make the target flinch.',
		shortDesc: '30% chance to make the target flinch.',
	},
	sugarrush: {
		num: -1234, name: 'Sugar Rush', type: 'Fairy', category: 'Physical', basePower: 60, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1 },
		recoil: [33, 100],
		desc: 'If the target lost HP, the user takes recoil damage equal to 33% the HP lost by the target, rounded half up, but not less than 1 HP.',
		shortDesc: 'Has 33% recoil.',
	},
	thunderstruck: {
		num: -1235, name: 'Thunderstruck', type: 'Electric', category: 'Physical', basePower: 150, accuracy: 90, pp: 5,
		flags: { contact: 1, recharge: 1, protect: 1, mirror: 1 },
		self: { volatileStatus: 'mustrecharge' },
		desc: 'If this move is successful, the user must recharge on the following turn and cannot select a move.',
		shortDesc: 'User cannot move next turn.',
	},
	tidaldragoon: {
		num: -1236, name: 'Tidal Dragoon', type: 'Dragon', category: 'Special', basePower: 25, accuracy: 100, pp: 30,
		flags: { protect: 1, mirror: 1 },
		multihit: [2, 5],
		zMove: { basePower: 140 },
		maxMove: { basePower: 130 },
		desc: 'Hits two to five times. Has a 35% chance to hit two or three times and a 15% chance to hit four or five times.',
		shortDesc: 'Hits 2-5 times in one turn.',
	},
	velvetscales: {
		num: -1237, name: 'Velvet Scales', type: 'Dragon', category: 'Status', basePower: 0, accuracy: true, pp: 20,
		flags: { reflectable: 1 },
		target: 'foeSide',
		sideCondition: 'velvetscales',
		zMove: { boost: { def: 1 } },
		desc: 'Sets up a hazard on the opposing side of the field, lowering the higher of Defense and Special Defense by 1 stage of each opposing Pokemon that switches in, unless it is a Flying-type Pokemon, has the Levitate or Magic Guard Ability or holds Heavy-Duty Boots. Fails if the effect is already active on the opposing side. Can be removed from the opposing side if any opposing Pokemon uses Mortal Spin, Rapid Spin, or Defog successfully, or is hit by Defog.',
		shortDesc: "Lowers grounded foes' higher defense by 1 on switch-in.",
		condition: hazard('Velvet Scales', 'def', 'spd'),
	},
	voidstar: {
		num: -1238, name: 'Void Star', type: 'Ice', category: 'Special', basePower: 80, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, heal: 1 },
		drain: [1, 2],
		desc: 'The user recovers 1/2 the HP lost by the target, rounded half up.',
		shortDesc: 'User recovers 50% of the damage dealt.',
	},
	wilddance: {
		num: -1239, name: 'Wild Dance', type: 'Sound', category: 'Physical', basePower: 120, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, sound: 1 },
		target: 'randomNormal',
		self: { volatileStatus: 'lockedmove' },
		desc: 'The user spends two or three turns locked into this move and becomes confused immediately after its move on the last turn of the effect if it is not already. This move targets an opposing Pokemon at random on each turn.',
		shortDesc: 'Lasts 2-3 turns. Confuses the user afterwards.',
	},
	xtransform: {
		num: -1240, name: 'X Transform', type: 'Normal', category: 'Status', basePower: 0, accuracy: true, pp: 10,
		flags: { failencore: 1, noassist: 1, failcopycat: 1, failmimic: 1, failinstruct: 1 },
		target: 'self',
		zMove: { effect: 'heal' },
		desc: 'The user transforms into a random X Pokemon: its species, types, stats other than HP and moves, each with 5 PP. The user keeps its Ability and stat stages. Fails if the user has already transformed.',
		shortDesc: 'Transforms into a random X Pokemon. Moves have 5 PP.',
		onHit(pokemon, source, move) {
			if (pokemon.transformed) return false;
			const name = this.sample(Object.keys(X_POKEMON));
			if (!pokemon.formeChange(name, move)) return false;
			pokemon.transformed = true;
			pokemon.moveSlots = X_POKEMON[name].split(' ').map(id => {
				const learned = this.dex.moves.get(id);
				const pp = Math.min(5, learned.pp);
				return { move: learned.name, id: learned.id, pp, maxpp: pp, target: learned.target, disabled: false, used: false, virtual: true };
			});
		},
	},
};

/** What is not as Dawn's data has it: these keys of a move, or all of it where there is no entry. */
const DIFFERS = { babble: true, cheering: true, hotchilipepper: true, papercut: true, stingfreeze: true, xtransform: true };

/** Its own Mega Stones. */
const STONES = {
	arcaninite: { num: 4830, name: 'Arcaninite', of: 'Arcanine', icon: 'houndoominite' },
	bellossomite: { num: 4831, name: 'Bellossomite', of: 'Bellossom', icon: 'sceptilite' },
	raikite: { num: 4832, name: 'Raikite', of: 'Raikou', icon: 'manectite' },
	entite: { num: 4833, name: 'Entite', of: 'Entei', icon: 'blazikenite' },
	suicunite: { num: 4834, name: 'Suicunite', of: 'Suicune', icon: 'swampertite' },
	shiftritex: { num: 4835, name: 'Shiftrite-X', of: 'Shiftry', into: 'Shiftry-Mega-X', icon: 'pidgeotite' },
	luxrite: { num: 4836, name: 'Luxrite', of: 'Luxray', icon: 'manectite' },
	rampardosite: { num: 4837, name: 'Rampardosite', of: 'Rampardos', icon: 'aerodactylite' },
	weavite: { num: 4838, name: 'Weavite', of: 'Weavile', icon: 'glalitite' },
	mienshite: { num: 4839, name: 'Mienshite', of: 'Mienshao', icon: 'medichamite' },
};

/** The two rings. */
const items = () => {
	const ring = (num, name, spritenum, forme) => ({
		num,
		name,
		spritenum,
		gen: 9,
		game: 'xenoverse',
		itemUser: RINGED.flatMap(of => [`${of}-${forme}`, of]),
		onTakeItem(item, pokemon, source) {
			return !RINGED.includes(pokemon.baseSpecies.baseSpecies) && !(source && RINGED.includes(source.baseSpecies.baseSpecies));
		},
		desc: `If held by a Shyleon, Trishout, Shulong or Sabolt, it is in its ${forme} Form.`,
		shortDesc: `Shyleon, Trishout, Shulong, Sabolt: in ${forme} Form.`,
	});
	return {
		terrestrialring: ring(4230, 'Terrestrial Ring', 357, 'Terrestrial'),
		xenoversering: ring(4231, 'Xenoverse Ring', 354, 'Xenoversal'),
	};
};

/** Acid Rain and who it spares, and the Plates, which Bidoof-Xenoversal keeps as Arceus does. */
function patch({ Conditions, TypeChart, Items }, change) {
	Conditions.acidrain = ACID_RAIN;
	for (const type of ['water', 'poison']) TypeChart[type] = { ...TypeChart[type], damageTaken: { ...TypeChart[type].damageTaken, acidrain: 3 } };
	for (const [id, item] of Object.entries(Items)) {
		if (!item.onPlate || typeof item.onTakeItem !== 'function') continue;
		change(Items, id, 'onTakeItem', own => function (plate, pokemon, source, ...rest) {
			if (BIDOOF.test(pokemon.baseSpecies.name) || (source && BIDOOF.test(source.baseSpecies.name))) return false;
			return own.call(this, plate, pokemon, source, ...rest);
		});
	}
}

module.exports = { ABILITIES, MOVES, DIFFERS, STONES, items, patch };
