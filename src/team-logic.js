'use strict';
/**
 * What a team has and what it is missing, the way experienced players judge one.
 *
 * The rules come from Smogon's teambuilding guides (docs/teambuilding-checklist.md)
 * and are tier-agnostic: shared weaknesses, resistances to the common attacking
 * types, one Stealth Rock, hazard control, priority and speed, pivots, recovery,
 * a status absorber, answers to setup, a stallbreaker, and a physical/special mix.
 *
 * Every function takes the dex to read from, so it counts whatever that dex
 * holds - on this server that includes our own moves and abilities: Tectonic
 * Shell sets Stealth Rock and heals, Royal Decree phazes and lays Spikes,
 * Masquerade taunts on switch-in, Keystone Legion is a wall's ability.
 *
 * Used by the RP bot's `!preset` (a team from a character's box) and by the RP
 * trainer encounters (src/encounters.js), each at its own strictness.
 */

const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** The attacking types a team should have an answer to (Smogon's list). */
const KEY_TYPES = ['Ground', 'Fighting', 'Dragon', 'Fairy', 'Water', 'Fire', 'Ice', 'Electric', 'Dark', 'Ghost', 'Steel'];

const ABILITY_IMMUNE = {
	levitate: 'Ground', eartheater: 'Ground', flashfire: 'Fire', wellbakedbody: 'Fire',
	waterabsorb: 'Water', stormdrain: 'Water', dryskin: 'Water', voltabsorb: 'Electric',
	lightningrod: 'Electric', motordrive: 'Electric', sapsipper: 'Grass', purifyingsalt: 'Ghost',
	liquidbody: 'Water', staticneedles: 'Electric',
};
const ABILITY_RESIST = { thickfat: ['Fire', 'Ice'], heatproof: ['Fire'], waterbubble: ['Fire'] };

const MOVES = {
	stealthRock: ['stealthrock', 'tectonicshell'],
	spikes: ['spikes', 'toxicspikes', 'stickyweb', 'royaldecree', 'ceaselessedge', 'stoneaxe', 'silkslice'],
	removal: ['rapidspin', 'defog', 'mortalspin', 'tidyup', 'courtchange'],
	pivot: ['uturn', 'voltswitch', 'flipturn', 'teleport', 'partingshot', 'chillyreception', 'shedtail'],
	recovery: ['recover', 'roost', 'softboiled', 'slackoff', 'synthesis', 'moonlight', 'morningsun', 'strengthsap',
		'shoreup', 'milkdrink', 'rest', 'wish', 'healorder', 'junglehealing', 'lunarblessing', 'tectonicshell', 'chrysalisveil'],
	phaze: ['roar', 'whirlwind', 'dragontail', 'circlethrow', 'royaldecree'],
	haze: ['haze', 'clearsmog', 'encore', 'destinybond', 'perishsong'],
	status: ['willowisp', 'thunderwave', 'toxic', 'spore', 'sleeppowder', 'glare', 'nuzzle', 'yawn', 'gleamstalk'],
	stallbreak: ['taunt', 'knockoff', 'trick', 'switcheroo', 'encore'],
	setup: ['swordsdance', 'dragondance', 'nastyplot', 'calmmind', 'quiverdance', 'shellsmash', 'bulkup', 'coil',
		'irondefense', 'curse', 'agility', 'tailglow', 'victorydance', 'filletaway', 'hustleup', 'tidyup', 'geomancy'],
};
const ABILITIES = {
	removal: ['magicbounce', 'prescience'],
	recovery: ['regenerator', 'poisonheal', 'prescience'],
	setupAnswer: ['unaware', 'masquerade', 'keystonelegion'],
	stallbreak: ['masquerade', 'moldbreaker', 'colossusunbound', 'reinvigoratedfleece'],
	statusAbsorb: ['guts', 'poisonheal', 'magicguard', 'naturalcure', 'purifyingsalt', 'goodasgold', 'comatose',
		'kindledfury', 'moonlitvenom', 'prescience', 'toxicboost', 'flareboost'],
};
const STATUS_ABSORB_TYPES = ['Poison', 'Steel', 'Fire', 'Electric'];

/*
 * Immediate power (24 Sep 2026). "The team needs something that hits hard on
 * the turn it comes in, without setting up first" (Pinkacross, 18 Things Every
 * Team Needs; B2 in docs/research-pinkacross.md). A Choice Band/Specs or Life
 * Orb attacker is the usual one; an ability that multiplies every hit (Huge
 * Power, Sheer Force, Adaptability...) makes a raw breaker of a set with any
 * item. A setup sweeper never counts: it needs a free turn to threaten, and a
 * balance team rarely hands it one.
 */
const BREAKER_ITEMS = ['choiceband', 'choicespecs', 'lifeorb'];
const BREAKER_ABILITIES = ['hugepower', 'purepower', 'sheerforce', 'adaptability', 'toughclaws', 'gorillatactics',
	'sharpness', 'strongjaw', 'ironfist', 'punkrock', 'waterbubble', 'transistor', 'dragonsmaw', 'rockypayload', 'supremeoverlord'];

/*
 * The rest of his "18 things every team needs" (24 Sep 2026; B4, B6 in the
 * research). Toxic Spikes poison whatever touches the ground and is not
 * Poison or Steel; a grounded Poison type absorbs the layers on entry, and
 * Heavy-Duty Boots stop both the poison and the absorbing.
 */
const POISON_PROOF = ['immunity', 'pastelveil', 'purifyingsalt', 'comatose', 'magicguard', 'poisonheal', 'toxicboost', 'naturalcure', 'levitate'];
/* Something that hurts whatever makes contact with it: Rocky Helmet, Rough Skin, Flame Body Moltres, Static Zapdos. */
const CONTACT_PUNISH = ['roughskin', 'ironbarbs', 'flamebody', 'static', 'poisonpoint', 'effectspore', 'gooey', 'tanglinghair', 'cursedbody'];
const GROUND_IMMUNE_ABILITIES = ['levitate', 'eartheater'];
const ELECTRIC_IMMUNE_ABILITIES = ['voltabsorb', 'lightningrod', 'motordrive'];
/*
 * A Knock Off absorber is "a member that doesn't mind losing its item": no
 * item to lose, one that has already done its job, or an ability that keeps it
 * or gains from losing it. Checked only when items are known - a set with no
 * item (the RP bot before the first badge) has nothing Knock Off can take.
 */
const KNOCK_PROOF_ABILITIES = ['stickyhold', 'unburden', 'klutz', 'magician', 'pickpocket'];

/*
 * Pacing (24 Sep 2026): how long a set needs to do its job. "Focus Sash leads,
 * Booster Energy sweepers and Weakness Policy all win or fail fast"
 * (Pinkacross, The #1 Team Building Mistake). One-use items and moves that
 * spend the user belong on hyper offense, where the game is short; on a
 * balance team, which plays a long game, they leave it "playing with five".
 */
const ONE_USE_ITEMS = ['focussash', 'boosterenergy', 'weaknesspolicy', 'whiteherb', 'airballoon', 'sitrusberry', 'lumberry',
	'oranberry', 'mentalherb', 'powerherb', 'throatspray', 'redcard', 'ejectbutton', 'ejectpack', 'blunderpolicy', 'roomservice',
	'electricseed', 'grassyseed', 'mistyseed', 'psychicseed', 'adrenalineorb', 'custapberry', 'salacberry', 'petayaberry', 'liechiberry', 'ganlonberry'];
const ONE_SHOT_MOVES = ['explosion', 'selfdestruct', 'memento', 'healingwish', 'lunardance', 'finalgambit', 'mistyexplosion'];

/*
 * Weather cores. An abuser without its setter is a Pokemon playing at half
 * strength - a Swift Swim Barraskewda on a team with no rain, next to a snow
 * setter, is what a usage-based draft produced - and two setters of different
 * weathers undo each other.
 */
const WEATHER = {
	rain: { setters: ['drizzle', 'primordialsea', 'tidalsurge'], setMoves: ['raindance'], abusers: ['swiftswim', 'raindish', 'hydration'] },
	sun: { setters: ['drought', 'desolateland', 'orichalcumpulse', 'solarsurge', 'solstice'], setMoves: ['sunnyday'], abusers: ['chlorophyll', 'solarpower', 'flowergift', 'harvest'] },
	sand: { setters: ['sandstream'], setMoves: ['sandstorm'], abusers: ['sandrush', 'sandforce'] },
	snow: { setters: ['snowwarning', 'diamonddust', 'polarmantle'], setMoves: ['snowscape', 'chillyreception'], abusers: ['slushrush', 'icebody'] },
};
/** Moves that only work in a weather (Aurora Veil in snow, Solar Beam in sun without the charge). */
const WEATHER_MOVES = { snow: ['auroraveil'], sun: ['solarbeam', 'solarblade'] };

/** How hard a type hits a set: 0 immune, 0.25, 0.5, 1, 2, 4. */
function effectiveness(dex, attackType, set) {
	const species = dex.species.get(set.species);
	const types = species.types;
	const ability = toID(set.ability);
	if (ABILITY_IMMUNE[ability] === attackType) return 0;
	if (toID(set.item) === 'airballoon' && attackType === 'Ground') return 0;
	if (!dex.getImmunity(attackType, types)) return 0;
	let mult = Math.pow(2, dex.getEffectiveness(attackType, types));
	if ((ABILITY_RESIST[ability] || []).includes(attackType)) mult *= 0.5;
	return mult;
}

/** Which side a set attacks from: the category most of its attacks use, or its higher stat. */
function attackSide(dex, set) {
	const species = dex.species.get(set.species);
	let physical = 0, special = 0;
	for (const name of set.moves || []) {
		const move = dex.moves.get(name);
		if (!move.exists || move.category === 'Status') continue;
		if (move.id === 'bodypress' || move.category === 'Physical') physical++;
		else special++;
	}
	if (!physical && !special) return null;
	if (physical === special) return species.baseStats.atk >= species.baseStats.spa ? 'physical' : 'special';
	return physical > special ? 'physical' : 'special';
}

const has = (set, list) => (set.moves || []).some(m => list.includes(toID(m)));
const attackCount = (dex, set) => (set.moves || []).filter(m => { const mv = dex.moves.get(m); return mv.exists && mv.category !== 'Status'; }).length;

/**
 * Whether a set is a wall: recovery (or a healing ability) and at most two
 * attacks, or big bulk and at most two attacks. The same test the checklist
 * classifies a team's style by.
 */
function isDefensive(dex, set) {
	const b = dex.species.get(set.species).baseStats;
	const attacks = attackCount(dex, set);
	return (has(set, MOVES.recovery) || ABILITIES.recovery.includes(toID(set.ability))) && attacks <= 2 ||
		(b.hp + b.def + b.spd >= 300 && attacks <= 2);
}

/**
 * Immediate power (see BREAKER_ITEMS): no setup move, real attacks, and either
 * a breaking item or ability, or - when the set has no item yet (the
 * assembler searches before items; the RP bot builds without them before the
 * first badge) - an all-out attacking set on a strong attacking stat, which is
 * what itemFor() turns into a Band/Specs or Life Orb set.
 */
function isBreaker(dex, set) {
	if (has(set, MOVES.setup)) return false;
	const attacks = attackCount(dex, set);
	if (attacks < 2) return false;
	const item = toID(set.item);
	if (BREAKER_ITEMS.includes(item)) return true;
	if (attacks >= 3 && BREAKER_ABILITIES.includes(toID(set.ability))) return true;
	if (item) return false;
	if (set.role === 'Wallbreaker') return true;
	const b = dex.species.get(set.species).baseStats;
	return attacks >= 3 && Math.max(b.atk, b.spa) >= 100 && !isDefensive(dex, set);
}

/*
 * Passivity (24 Sep 2026): "how many threatening Pokemon can switch into it
 * freely" (Pinkacross, The #1 Team Building Mistake). Rest/Sleep Talk Dondozo
 * and Blissey are his passive examples; Specs Kyurem and Salt Cure Garganacl
 * are not. A set is passive when it cannot pivot out, does not set up, and
 * either sleeps to heal (Rest) or has no attack that threatens anything - a
 * STAB-adjusted 90 base power from a real attacking stat (Seismic Toss and
 * Night Shade are read as 75).
 */
function isPassive(dex, set) {
	if (has(set, MOVES.pivot) || has(set, MOVES.setup)) return false;
	const species = dex.species.get(set.species);
	if (has(set, ['rest'])) return true;
	let best = 0;
	for (const name of set.moves || []) {
		const mv = dex.moves.get(name);
		if (!mv.exists || mv.category === 'Status') continue;
		if (['seismictoss', 'nightshade', 'saltcure'].includes(mv.id)) { best = Math.max(best, mv.id === 'saltcure' ? 120 : 75); continue; }
		const stat = mv.id === 'bodypress' ? species.baseStats.def : mv.category === 'Physical' ? species.baseStats.atk : species.baseStats.spa;
		best = Math.max(best, (mv.basePower || 0) * (species.types.includes(mv.type) ? 1.5 : 1) * Math.min(1.3, stat / 100));
	}
	return best < 90;
}

/**
 * Pacing, per set: 'fast' (a one-use item or a move that spends the user -
 * win or fail fast), 'slow' (it heals and comes back many times: recovery,
 * Regenerator, Leftovers or Black Sludge on a wall), or 'mid'.
 */
function paceOf(dex, set) {
	const item = toID(set.item);
	if (ONE_USE_ITEMS.includes(item) || has(set, ONE_SHOT_MOVES)) return 'fast';
	if (has(set, MOVES.recovery) || ABILITIES.recovery.includes(toID(set.ability)) ||
		(['leftovers', 'blacksludge'].includes(item) && isDefensive(dex, set))) return 'slow';
	return 'mid';
}

/*
 * A set's Speed as the game computes it (31 IVs), from its EVs, nature and
 * level. A set that does not say (a bare { species, moves } handed in by a
 * test or the RP bot's !preset before items) is taken at its best - 252 EVs and
 * a boosting nature - since that is what a fast Pokemon's set would run.
 */
const SPEED_UP = ['Timid', 'Jolly', 'Hasty', 'Naive'];
const SPEED_DOWN = ['Brave', 'Quiet', 'Relaxed', 'Sassy'];
function speedStat(dex, set) {
	const base = dex.species.get(set.species).baseStats.spe;
	const level = set.level || 100;
	const ev = set.evs ? (set.evs.spe || 0) : 252;
	const nature = !set.evs && !set.nature ? 1.1 : SPEED_UP.includes(set.nature) ? 1.1 : SPEED_DOWN.includes(set.nature) ? 0.9 : 1;
	return Math.floor((Math.floor((2 * base + 31 + Math.floor(ev / 4)) * level / 100) + 5) * nature);
}
/** Not touched by Ground moves or Toxic Spikes: a Flying type, Levitate, an Air Balloon. */
function grounded(dex, set) {
	return !dex.species.get(set.species).types.includes('Flying') && toID(set.ability) !== 'levitate' && toID(set.item) !== 'airballoon';
}
/** Final Speed that counts as fast on its own (checklist rule 7): 336 at level 100, in proportion below. */
const FAST = 336;

/*
 * The distinct ways a team stops a setup sweeper (rule 11), and which of them
 * still work against a special one: a burn halves Attack and does nothing to a
 * Calm Mind or Nasty Plot user, so two burners are one mechanism, and not one
 * that answers Iron Valiant.
 */
const SETUP_ANSWERS = {
	unaware: s => ABILITIES.setupAnswer.includes(toID(s.ability)),
	phazing: s => has(s, MOVES.phaze) || toID(s.item) === 'redcard',
	haze: s => has(s, ['haze', 'clearsmog', 'perishsong']),
	encore: s => has(s, ['encore']),
	destinybond: s => has(s, ['destinybond']),
	burn: s => has(s, ['willowisp']),
	paralysis: s => has(s, ['thunderwave', 'glare', 'nuzzle', 'stunspore']),
	priority: null, // filled in analyze: a strong enough priority attack
	scarf: null,    // and a faster Choice Scarf user
};
const PHYSICAL_ONLY_ANSWERS = ['burn'];

/** How hard an attack hits a threat: a type pair and, if known, its ability. Freeze-Dry hits Water. */
function hitThreat(dex, move, threat) {
	if (ABILITY_IMMUNE[toID(threat.ability)] === move.type) return 0;
	if (!dex.getImmunity(move.type, threat.types)) return 0;
	let mult = Math.pow(2, dex.getEffectiveness(move.type, threat.types));
	if (move.id === 'freezedry' && threat.types.includes('Water')) mult *= 4;
	return mult;
}

/** The types a team should hit super effectively (rule 5's soft part): the ones that wall the most. */
const SE_WANTED = ['Steel', 'Fairy', 'Water', 'Dragon', 'Ground'];

/**
 * Everything the checklist looks at, for up to six sets:
 * { species, ability, item, moves: [names], evs?, nature?, level? }.
 * `options.threats`: the format's top threats ([{ name or types, ability? }]),
 * for rule 5 (every one hit at least neutrally by two members).
 */
function analyze(dex, sets, options = {}) {
	const types = dex.types.names ? dex.types.names() : KEY_TYPES;
	const weak = {}, resist = {};
	for (const type of types) {
		weak[type] = sets.filter(s => effectiveness(dex, type, s) >= 2).map(s => s.species);
		resist[type] = sets.filter(s => effectiveness(dex, type, s) <= 0.5).map(s => s.species);
	}
	const who = test => sets.filter(test).map(s => s.species);
	const ability = s => toID(s.ability);
	const item = s => toID(s.item);
	const priority = s => (s.moves || []).some(m => { const mv = dex.moves.get(m); return mv.exists && mv.category !== 'Status' && mv.priority > 0; });
	const defensive = s => isDefensive(dex, s);
	const sides = sets.map(s => attackSide(dex, s));
	// Fast enough on its own (rule 7), at the set's level.
	const fast = s => speedStat(dex, s) >= Math.floor(FAST * (s.level || 100) / 100);
	// A priority attack that stops a boosted sweeper: STAB 40 (Bullet Punch, Aqua Jet on a Water type) and up.
	const strongPriority = s => (s.moves || []).some(m => {
		const mv = dex.moves.get(m);
		if (!mv.exists || mv.category === 'Status' || !(mv.priority > 0) || ['fakeout', 'firstimpression', 'upperhand', 'feint'].includes(mv.id)) return false;
		return (mv.basePower || 0) * (dex.species.get(s.species).types.includes(mv.type) ? 1.5 : 1) >= 60;
	});
	const answers = { ...SETUP_ANSWERS, priority: strongPriority, scarf: s => item(s) === 'choicescarf' };
	const mechanisms = Object.keys(answers).filter(k => sets.some(answers[k]));
	/*
	 * Rule 5: which of the format's threats fewer than two members can hit at
	 * least neutrally, with the attacks they actually carry. A team whose
	 * every attack Corviknight resists has no answer to Corviknight however
	 * well it takes Corviknight's hits.
	 */
	const hitters = threat => sets.filter(s => (s.moves || []).some(m => {
		const mv = dex.moves.get(m);
		return mv.exists && mv.category !== 'Status' && (mv.basePower > 0 || ['seismictoss', 'nightshade'].includes(mv.id)) &&
			hitThreat(dex, mv, threat) >= 1;
	})).length;
	const threats = (options.threats || []).map(t => {
		const sp = dex.species.get(t.name || t.species || '');
		return {
			name: t.name || sp.name || (t.types || []).join('/'), types: t.types || (sp.exists ? sp.types : []), ability: t.ability || '',
			// Its top Speed (252 EVs, a boosting nature) at the team's level, when the species is known.
			speed: sp.exists ? speedStat(dex, { species: sp.name, level: (sets[0] && sets[0].level) || 100 }) : 0,
		};
	}).filter(t => t.types.length);
	const hitsSE = type => sets.some(s => (s.moves || []).some(m => {
		const mv = dex.moves.get(m);
		return mv.exists && mv.category !== 'Status' && mv.basePower > 0 && hitThreat(dex, mv, { types: [type] }) >= 2;
	}));
	const report = {
		size: sets.length,
		weak, resist,
		stealthRock: who(s => has(s, MOVES.stealthRock)),
		otherHazards: who(s => has(s, MOVES.spikes)),
		removal: who(s => has(s, MOVES.removal) || ABILITIES.removal.includes(ability(s))),
		boots: who(s => item(s) === 'heavydutyboots'),
		rockWeak: who(s => effectiveness(dex, 'Rock', s) >= 2 && item(s) !== 'heavydutyboots'),
		priority: who(priority),
		// Rule 7's points: priority, a Scarf, Thunder Wave and the like, or 336 Speed of its own.
		speedControl: who(s => priority(s) || item(s) === 'choicescarf' || has(s, ['thunderwave', 'tailwind', 'trickroom', 'icywind', 'electroweb', 'gleamstalk']) || fast(s)),
		pivots: who(s => has(s, MOVES.pivot)),
		recovery: who(s => has(s, MOVES.recovery) || ABILITIES.recovery.includes(ability(s))),
		statusAbsorb: who(s => ABILITIES.statusAbsorb.includes(ability(s)) || dex.species.get(s.species).types.some(t => STATUS_ABSORB_TYPES.includes(t)) || item(s) === 'lumberry'),
		setupAnswers: who(s => has(s, MOVES.phaze) || has(s, MOVES.haze) || has(s, ['willowisp', 'thunderwave', 'glare', 'nuzzle']) || ABILITIES.setupAnswer.includes(ability(s)) || priority(s)),
		// Rule 11 by mechanism, not by member: see SETUP_ANSWERS.
		setupMechanisms: mechanisms,
		specialSetupAnswer: mechanisms.some(k => !PHYSICAL_ONLY_ANSWERS.includes(k)),
		// Rule 5: threats fewer than two members hit neutrally, and the walling types nothing hits super effectively.
		threatsUnhit: threats.filter(t => hitters(t) < 2).map(t => t.name),
		threatsChecked: threats.length,
		superEffectiveMissing: SE_WANTED.filter(t => !hitsSE(t)),
		stallbreak: who(s => has(s, MOVES.stallbreak) || ABILITIES.stallbreak.includes(ability(s)) || ['choiceband', 'choicespecs'].includes(item(s))),
		setup: who(s => has(s, MOVES.setup)),
		// Stall's damage (research-stall B1): Toxic, burns, Toxic Spikes.
		statusSpread: who(s => has(s, ['toxic', 'willowisp', 'toxicspikes'])),
		// Something that actually wins a game: a sweeper that boosts, or a breaker holding
		// a Choice item or a Life Orb with real attacks. A team of six walls has none.
		winCondition: who(s => {
			const attacks = (s.moves || []).filter(m => dex.moves.get(m).category !== 'Status').length;
			return (has(s, MOVES.setup) && attacks >= 2) || (['choiceband', 'choicespecs', 'choicescarf', 'lifeorb'].includes(item(s)) && attacks >= 2);
		}),
		physical: sets.filter((s, i) => sides[i] === 'physical').map(s => s.species),
		special: sets.filter((s, i) => sides[i] === 'special').map(s => s.species),
		defensive: who(defensive),
		// Immediate power (see BREAKER_ITEMS): hits hard on entry without setting up.
		breakers: who(s => isBreaker(dex, s)),
		/*
		 * The rest of Pinkacross's 18 things (24 Sep 2026). Toxic Spikes: who a
		 * layer would poison, and who absorbs it (a grounded Poison type without
		 * Boots). Knock Off users, and members that do not mind losing their item.
		 */
		toxicSpikesVictims: who(s => grounded(dex, s) && item(s) !== 'heavydutyboots' && !POISON_PROOF.includes(ability(s)) &&
			!dex.species.get(s.species).types.some(t => t === 'Poison' || t === 'Steel')),
		toxicSpikesAbsorbers: who(s => grounded(dex, s) && item(s) !== 'heavydutyboots' && dex.species.get(s.species).types.includes('Poison')),
		steel: who(s => dex.species.get(s.species).types.includes('Steel')),
		knockOff: who(s => has(s, ['knockoff'])),
		knockOffAbsorbers: who(s => !item(s) || ONE_USE_ITEMS.includes(item(s)) || KNOCK_PROOF_ABILITIES.includes(ability(s))),
		itemsKnown: sets.some(s => item(s)),
		contactPunishers: who(s => item(s) === 'rockyhelmet' || CONTACT_PUNISH.includes(ability(s))),
		// Ground and Electric immunities, counted apart from resists (Air Balloon counted separately: HO only).
		groundImmune: who(s => dex.species.get(s.species).types.includes('Flying') || GROUND_IMMUNE_ABILITIES.includes(ability(s))),
		balloon: who(s => item(s) === 'airballoon'),
		electricImmune: who(s => dex.species.get(s.species).types.includes('Ground') || ELECTRIC_IMMUNE_ABILITIES.includes(ability(s))),
		// Passivity and pacing per set (see isPassive, paceOf).
		passive: who(s => isPassive(dex, s)),
		fastPace: who(s => paceOf(dex, s) === 'fast'),
		slowPace: who(s => paceOf(dex, s) === 'slow'),
	};
	/*
	 * "A fast Pokemon: faster than the fastest threat the team otherwise has no
	 * answer to; a Scarf counts" (Pinkacross, 18 Things). A threat is answered
	 * when a member resists one of its types and is weak to none of them (the
	 * draft test in TeamBuilder.threatCover()); for the rest, something has to
	 * outrun them. Only with a threat list whose species (so Speed) are known.
	 */
	const answered = t => sets.some(s => {
		const mine = dex.species.get(s.species).types;
		const mult = type => (!dex.getImmunity(type, mine) ? 0 : Math.pow(2, dex.getEffectiveness(type, mine)));
		return t.types.some(type => mult(type) <= 0.5) && !t.types.some(type => mult(type) >= 2);
	});
	const loose = threats.filter(t => t.speed && !answered(t)).sort((a, b) => b.speed - a.speed);
	const topSpeed = Math.max(0, ...sets.map(s => speedStat(dex, s) * (item(s) === 'choicescarf' ? 1.5 : 1)));
	report.outsped = loose.length && topSpeed <= loose[0].speed ? loose[0].name : null;
	report.weather = {};
	for (const [name, w] of Object.entries(WEATHER)) {
		const setters = who(s => w.setters.includes(ability(s)) || has(s, w.setMoves));
		const abusers = who(s => w.abusers.includes(ability(s)) || has(s, WEATHER_MOVES[name] || []));
		if (setters.length || abusers.length) report.weather[name] = { setters, abusers };
	}
	const walls = report.defensive.length;
	report.style = walls >= 4 ? 'stall' : walls >= 2 ? 'balance' : walls === 1 || report.setup.length < 2 ? 'bulky offense' : 'hyper offense';
	/*
	 * A team built as stall is judged as stall (24 Sep 2026; src/stall-builder.js)
	 * once three of it are walls: a Calm Mind Blissey or an Iron Defense Body
	 * Press Corviknight has three non-attacking moves and still reads as a wall,
	 * but a Poison Heal Gliscor with Earthquake and Knock Off does not, and the
	 * team was then judged as balance - "no immediate power", "too passive".
	 */
	if (options.archetype === 'stall' && walls >= 3) report.style = 'stall';
	moreFacts(dex, sets, report, threats);
	return report;
}

/*
 * The facts behind the rules added 24 Sep 2026 (checklist rules 3 and 14,
 * and docs/research-teambuilding.md A1, A2, H1, T2, T4). All read off types,
 * abilities, base stats, moves and items, never a species list, so they hold
 * for this server's own Pokemon and its balance patch.
 */
function moreFacts(dex, sets, report, threats) {
	const ability = s => toID(s.ability);
	const item = s => toID(s.item);
	const who = test => sets.filter(test).map(s => s.species);
	const types = s => dex.species.get(s.species).types;
	/*
	 * Rule 3, spinblocking: a Ghost type blocks Rapid Spin and Mortal Spin, Good
	 * as Gold and Magic Bounce make Defog fail against them, and a Defiant or
	 * Competitive member punishes Defog's drop (research-teambuilding A8, from
	 * Smogon's hazard stacking guide). Only worth a slot when hazards stack.
	 */
	/*
	 * B3: "three of a type is fine; four is usually a problem; five or six
	 * almost always is" (Pinkacross, Top 5 Team Building Mistakes) - the type
	 * most members share, when four or more do.
	 */
	const typeCount = {};
	for (const set of sets) for (const t of types(set)) typeCount[t] = (typeCount[t] || 0) + 1;
	const top = Object.entries(typeCount).sort((a, b) => b[1] - a[1])[0];
	report.typeStack = top && top[1] >= 4 ? { type: top[0], count: top[1] } : null;
	/*
	 * Niche duplicates (Fildrong, T8 in docs/research-fildrong.md): two members
	 * in the same kind of slot - both walls, both breakers or both setup
	 * sweepers - sharing a type, where neither sets hazards, removes them or
	 * pivots. One of them is a slot the team could use for something else.
	 * Offensive stacking on purpose is different (Pinkacross B3 likes it), so
	 * attackers only count when they share every type.
	 */
	const kind = s => (report.defensive.includes(s.species) ? 'wall' : has(s, MOVES.setup) ? 'setup' : 'attack');
	const distinct = s => has(s, MOVES.stealthRock) || has(s, MOVES.spikes) || has(s, MOVES.removal) || has(s, MOVES.pivot);
	report.nicheDuplicates = [];
	for (let i = 0; i < sets.length; i++) {
		for (let j = i + 1; j < sets.length; j++) {
			const a = sets[i], b = sets[j];
			if (kind(a) !== kind(b) || distinct(a) || distinct(b)) continue;
			const ta = types(a), tb = types(b);
			const same = kind(a) === 'wall' ? ta.some(t => tb.includes(t)) : ta.length === tb.length && ta.every(t => tb.includes(t));
			if (same) report.nicheDuplicates.push(`${a.species}/${b.species}`);
		}
	}
	report.spinblockers = who(s => types(s).includes('Ghost') || ['goodasgold', 'defiant', 'competitive', 'magicbounce'].includes(ability(s)));
	const layers = ['spikes', 'toxicspikes', 'royaldecree', 'ceaselessedge'];
	report.stacksHazards = report.stealthRock.length > 0 && sets.some(s => has(s, layers));
	// H1: Defog clears our own hazards and screens too; spin-type removal does not.
	report.defogOwnWork = sets.some(s => has(s, ['defog'])) &&
		(sets.some(s => has(s, layers)) || sets.some(s => has(s, ['reflect', 'lightscreen', 'auroraveil'])));
	// A2: a cleric for stall (Heal Bell, Aromatherapy, or Wish support).
	// Caretaker (the Blissey line) cures the whole party on every switch-out: a cleric without the move.
	report.clerics = who(s => has(s, ['healbell', 'aromatherapy', 'wish', 'junglehealing', 'lunarblessing']) || toID(s.ability || '') === 'caretaker');
	/*
	 * A1: a cleaner for hyper offense - something that picks off what the
	 * breakers leave without setting up first: a Scarf, a naturally fast
	 * attacker (base 100 and up), or a strong priority STAB.
	 */
	report.cleaners = who(s => !has(s, MOVES.setup) && attackCount(dex, s) >= 2 && (item(s) === 'choicescarf' ||
		dex.species.get(s.species).baseStats.spe >= 100 || (s.moves || []).some(m => {
			const mv = dex.moves.get(m);
			return mv.exists && mv.category !== 'Status' && mv.priority > 0 && !['fakeout', 'firstimpression'].includes(mv.id) &&
				(mv.basePower || 0) * (types(s).includes(mv.type) ? 1.5 : 1) >= 60;
		})));
	/*
	 * T4: "no common wall may wall most of the team" (Smogon's teambuilding
	 * heuristics). A wall is a threat whose bulk outweighs its offence, by its
	 * base stats; a member is walled by it when none of its attacks hits it
	 * super effectively. At four walled, the team needs one member that does,
	 * or Knock Off, Taunt or Toxic to wear it down.
	 */
	report.freeWalls = [];
	for (const t of threats) {
		const sp = dex.species.get(t.name || '');
		if (!sp.exists) continue;
		const b = sp.baseStats;
		if (b.hp + b.def + b.spd < 280 || b.hp + b.def + b.spd < 1.4 * Math.max(b.atk, b.spa) + b.spe) continue;
		const hitsHard = s => (s.moves || []).some(m => {
			const mv = dex.moves.get(m);
			return mv.exists && mv.category !== 'Status' && (mv.basePower || 0) >= 50 && hitThreat(dex, mv, t) >= 2;
		});
		const walled = sets.filter(s => !hitsHard(s)).length;
		const answer = sets.some(s => hitsHard(s) || has(s, ['knockoff', 'taunt', 'toxic']));
		if (walled >= 4 && !answer) report.freeWalls.push(t.name);
	}
	/*
	 * Rule 14, every slot has a purpose: a member that is not one of at most two
	 * doing anything - hazards, removal, pivoting, speed control, a setup
	 * answer, stallbreaking, breaking or winning, status absorbing, an immunity,
	 * the team's only resist to a key type, one of three walls or fewer - is a
	 * slot another Pokemon could use better.
	 */
	const few = list => list.length > 0 && list.length <= 2;
	const jobs = [report.stealthRock, report.otherHazards, report.removal, report.pivots, report.speedControl, report.stallbreak,
		report.breakers, report.winCondition, report.statusAbsorb, report.knockOff, report.groundImmune, report.electricImmune, report.steel,
		report.contactPunishers, report.spinblockers, report.clerics];
	report.purposeless = sets.filter(s => {
		if (jobs.some(list => few(list) && list.includes(s.species))) return false;
		if (report.defensive.includes(s.species) && report.defensive.length <= 3) return false;
		for (const [k, test] of Object.entries(SETUP_ANSWERS)) {
			if (test && test(s) && sets.filter(test).length <= 2) return false;
		}
		if (KEY_TYPES.some(t => (report.resist[t] || []).includes(s.species) && (report.resist[t] || []).length <= 1)) return false;
		return true;
	}).map(s => s.species);
}

/**
 * Strictness by RP badges (the owner's choice): 0-2 sensible movesets only,
 * 3-5 the team basics, 6+ the full checklist. `themed` relaxes shared
 * weaknesses for a type-specialist trainer.
 */
function stageFor(badges) {
	return badges >= 6 ? 'full' : badges >= 3 ? 'basics' : 'movesets';
}

/** What is wrong with a team, most important first: [{ severity: 'hard'|'soft', text }]. */
function issues(report, { stage = 'full', themed = false } = {}) {
	const out = [];
	/*
	 * `weight` (optional) is what a soft issue costs in score() when it is not
	 * the usual 3: the lesser of Pinkacross's 18 things ("the least crucial
	 * item" is his phrase for the contact punisher) cost less, so six of them
	 * cannot outvote a hard rule in the search.
	 */
	const add = (severity, text, weight) => out.push(weight === undefined ? { severity, text } : { severity, text, weight });
	if (stage === 'movesets' || report.size < 3) return out;

	const worst = Object.entries(report.weak).sort((a, b) => b[1].length - a[1].length)[0];
	if (!themed && worst && worst[1].length >= 4) add('hard', `${worst[1].length} of the team are weak to ${worst[0]} (${worst[1].join(', ')})`);
	else if (!themed && worst && worst[1].length === 3) add('soft', `3 are weak to ${worst[0]} (${worst[1].join(', ')})`);
	/*
	 * Rule 4: something that takes each of the common attacking types. A hard rule
	 * for every team but hyper offense, which trades defensive synergy for speed
	 * (the guides disagree here; see the checklist) and only fails with three
	 * missing. The four types that hit hardest across tiers want two answers.
	 */
	if (!themed) {
		const offense = report.style === 'hyper offense';
		const noAnswer = KEY_TYPES.filter(t => report.resist[t] && !report.resist[t].length);
		if (noAnswer.length) add(noAnswer.length >= 3 || !offense ? 'hard' : 'soft', `nothing resists ${noAnswer.join(', ')}`);
		const thin = ['Water', 'Ground', 'Fighting', 'Dragon'].filter(t => report.resist[t] && report.resist[t].length === 1);
		if (thin.length && !offense && stage === 'full') add('soft', `only one answer to ${thin.join(', ')}`);
	}
	const stall = report.style === 'stall';
	// Rule 6: two attackers on each side, and not five of one (a stall team attacks little and is exempt).
	if (report.size >= 4 && (report.physical.length < 1 || report.special.length < 1)) {
		// Soft on stall: its damage is Toxic, burns and hazards, which no wall of either side stops.
		add(stall ? 'soft' : 'hard', `every attacker is ${report.physical.length ? 'physical' : 'special'}: one wall for that side stops the whole team`);
	} else if (report.size >= 5 && report.style !== 'stall' && (report.physical.length < 2 || report.special.length < 2)) {
		add('hard', `only ${Math.min(report.physical.length, report.special.length)} ${report.physical.length < 2 ? 'physical' : 'special'} attacker`);
	} else if (Math.max(report.physical.length, report.special.length) > 4) {
		add('soft', `${Math.max(report.physical.length, report.special.length)} ${report.physical.length > 4 ? 'physical' : 'special'} attackers`);
	}
	const weathers = Object.entries(report.weather || {});
	for (const [name, w] of weathers) {
		if (!w.setters.length && w.abusers.length) add(stage === 'full' ? 'hard' : 'soft', `${w.abusers.join(', ')} ${w.abusers.length === 1 ? 'needs' : 'need'} ${name} and nothing sets it`);
	}
	for (const [name, w] of weathers) {
		if (w.setters.length && !w.abusers.length && stage === 'full') add('soft', `${w.setters.join(', ')} sets ${name} and nothing on the team uses it`);
	}
	const setterWeathers = weathers.filter(([, w]) => w.setters.length).map(([name]) => name);
	if (setterWeathers.length > 1) add('soft', `the team sets ${setterWeathers.join(' and ')}, which undo each other`);
	if (stage === 'basics') return out;

	/*
	 * Stall's win condition can be residual (research-stall I1, I3): Toxic with
	 * hazards up wins the long game without a sweeper, so a stall team with both
	 * has one.
	 */
	const residual = stall && report.statusSpread && report.statusSpread.length && (report.stealthRock.length || report.otherHazards.length);
	if (!report.winCondition.length && !residual) add(stall ? 'soft' : 'hard', 'nothing that wins a game on its own (a setup sweeper, or a breaker with a Choice item or Life Orb)');
	/*
	 * Immediate power (24 Sep 2026; B2): a balance or bulky offense team needs a
	 * breaker that hits hard on the turn it comes in, not only setup sweepers -
	 * "setup sweepers do not count" (Pinkacross, 18 Things Every Team Needs).
	 * Hard there, as the research frames it; soft on hyper offense, which has
	 * other ways through bulk (a sweeper per check); stall is exempt.
	 */
	if (report.breakers && !report.breakers.length && report.style !== 'stall') {
		add(['balance', 'bulky offense'].includes(report.style) ? 'hard' : 'soft', 'no immediate power (a breaker with a Choice Band/Specs or Life Orb that needs no setup)');
	}
	if (!report.stealthRock.length) add('hard', 'no Stealth Rock');
	if (report.stealthRock.length > 1) add('soft', `${report.stealthRock.length} Stealth Rock setters (${report.stealthRock.join(', ')}); one is enough`);
	// Rule 2: hazard control. Heavy rock damage needs a remover; a balance or stall team wants one anyway,
	// and a second is a wasted slot everywhere but stall (rule 13).
	/*
	 * Stall's hazard control (24 Sep 2026): removal, or a Ghost that keeps the
	 * foe's spinner from clearing ours - "deny removal" and "protect our side"
	 * are both stall's job (research-stall C2, C3). Hard: every member of a stall
	 * team switches in again and again, so hazards left up decide the game.
	 */
	if (stall && !report.removal.length && !report.spinblockers.length) add('hard', 'a stall team with no hazard control (removal, Magic Bounce or a Ghost spinblocker)');
	else if (report.rockWeak.length >= 2 && !report.removal.length) add(report.style === 'hyper offense' ? 'soft' : 'hard', `no hazard removal, and ${report.rockWeak.join(', ')} take big Stealth Rock damage`);
	else if (!report.removal.length && ['balance', 'stall'].includes(report.style)) add('soft', `a ${report.style} team with no hazard removal`);
	if (report.removal.length > 1 && report.style !== 'stall') add('soft', `${report.removal.length} hazard removers (${report.removal.join(', ')}); one is enough`);
	/*
	 * Rule 7: speed control, counted. Each member with priority, a Scarf, Thunder
	 * Wave (or Icy Wind, Tailwind...) or 336 Speed of its own is a point; hyper
	 * offense needs three, bulky offense two, balance one. Stall plays slowly on
	 * purpose and only needs not to have nothing at all.
	 */
	const needSpeed = { 'hyper offense': 3, 'bulky offense': 2, balance: 1 }[report.style] || 0;
	// Soft on stall (24 Sep 2026): none of the three Smogon NatDex stall teams (data/teams/natdex) has a fast member or priority.
	if (!report.speedControl.length) add(stall ? 'soft' : 'hard', 'nothing fast and no priority');
	else if (report.speedControl.length < needSpeed) add('hard', `only ${report.speedControl.length} of the ${needSpeed} speed control a ${report.style} team needs (${report.speedControl.join(', ')})`);
	/*
	 * "Priority matters more than speed control": boosts and type changes let a
	 * sweeper outrun anything fast, and priority covers what the builder did
	 * not foresee (Pinkacross, 10 Things / Beat HO; R-T11). He would make it
	 * hard off stall; kept soft, but at 5 rather than 3 (24 Sep 2026).
	 */
	else if (!report.priority.length && report.style !== 'stall') add('soft', 'no priority move', 5);
	// Rule 8: "pivots: at least 2 users, except stall and HO" (Pinkacross, 18 Things). Soft, as he frames it.
	if (!report.pivots.length && ['balance', 'bulky offense'].includes(report.style)) add('soft', 'no pivot (U-turn, Volt Switch, Flip Turn, Teleport, Parting Shot)');
	else if (report.pivots.length === 1 && ['balance', 'bulky offense'].includes(report.style)) add('soft', `a ${report.style} team with one pivot`);
	// "Prediction is hard and U-turn is easy": balance wants three (Pinkacross, Mistakes II; R-T15). Light.
	else if (report.pivots.length === 2 && report.style === 'balance') add('soft', 'a balance team with two pivots; three is easier to play', 1);
	/*
	 * Rule 11, by mechanism: two Will-O-Wisp users are one answer, and not one to
	 * Calm Mind. Two distinct ones, at least one that works on a special sweeper.
	 */
	const mechanisms = report.setupMechanisms || [];
	if (mechanisms.length < 2) add('hard', `fewer than two ways to stop a setup sweeper (${mechanisms.join(', ') || 'none'}; phazing, Haze, Encore, paralysis, burn, Unaware, priority, a Scarf)`);
	else if (report.specialSetupAnswer === false) add('hard', 'nothing that stops a special setup sweeper (burn only halves Attack)');
	/*
	 * Stall cannot out-damage a sweeper that has boosted, so it needs one that
	 * undoes the boosts: Unaware, a phazer or Haze (research-stall D1, D2).
	 * Paralysis, a burn or priority slow a sweeper down; they do not stop one
	 * that already has +2 against a team that barely attacks.
	 */
	if (stall && !mechanisms.some(k => ['unaware', 'phazing', 'haze'].includes(k))) add('hard', 'a stall team with nothing that undoes boosts (Unaware, a phazer, Haze)');
	/*
	 * Rule 5: the format's threats, when the caller knows them (src/teambuilder.js
	 * does). Each should be hit at least neutrally by two members; and something
	 * should hit each of the walling types super effectively.
	 */
	// Soft on stall: one attack per wall is its design, and Toxic hits what its attacks do not.
	if (report.threatsUnhit && report.threatsUnhit.length) add(stall ? 'soft' : 'hard', `fewer than two members hit ${report.threatsUnhit.join(', ')} for neutral damage`);
	if (report.superEffectiveMissing && report.superEffectiveMissing.length >= 2) add('soft', `nothing hits ${report.superEffectiveMissing.join(', ')} super effectively`);
	// Rule 12: offense has to get past walls; stall is the wall.
	if (!report.stallbreak.length && report.style !== 'stall') add(['hyper offense', 'bulky offense'].includes(report.style) ? 'hard' : 'soft', 'no way to break a wall (Taunt, Knock Off, Trick, a Choice Band/Specs attacker)');
	if (!report.statusAbsorb.length) add('soft', 'nothing to absorb status (a Poison/Steel/Fire/Electric type, Natural Cure, Magic Guard...)');
	// Rule 9: a wall without recovery is worn down; on stall, every one of them needs it.
	const unhealed = report.defensive.filter(n => !report.recovery.includes(n));
	if (report.style === 'stall' && unhealed.length) add('hard', `a stall team's ${unhealed.join(', ')} ${unhealed.length === 1 ? 'has' : 'have'} no recovery`);
	else if (report.defensive.length && !report.recovery.length) add('soft', 'the defensive Pokémon have no recovery');
	// And most of a stall team heals at will, not only its walls (24 Sep 2026): the Smogon samples heal on five or six of six.
	if (stall && report.recovery.length < Math.ceil(report.size * 2 / 3)) add('hard', `a stall team with only ${report.recovery.length} of ${report.size} able to heal`);
	if (report.breakers) eighteenThings(report, { themed, add });
	return out;
}

/*
 * The rest of Pinkacross's "18 things every team needs" and his #1 mistake,
 * mixing archetypes (24 Sep 2026; B4, B6, B7, B8 in docs/research-pinkacross.md).
 * All soft, as he frames them - "strongly advised", "the least crucial item" -
 * and because every new hard rule costs the search raw strength. Each keeps
 * the exemptions he gives.
 */
function eighteenThings(report, { themed, add }) {
	const style = report.style;
	const offense = style === 'hyper offense';
	// Toxic Spikes absorber: needed once a layer would poison three or more.
	if (report.toxicSpikesVictims.length >= 3 && !report.toxicSpikesAbsorbers.length) {
		add('soft', `no Toxic Spikes absorber (a grounded Poison type), and a layer poisons ${report.toxicSpikesVictims.length}`, 2);
	}
	// A Steel type: "strongly advised" (a type specialist is exempt from typing advice).
	if (!themed && !report.steel.length) add('soft', 'no Steel type', 2);
	// Knock Off: 1-2 users (hyper offense exempt), diminishing returns at 3; and a member that does not mind losing its item.
	if (!report.knockOff.length && !offense && style !== 'stall') add('soft', 'no Knock Off');
	else if (report.knockOff.length >= 3) add('soft', `${report.knockOff.length} Knock Off users; two is plenty`, 1.5);
	if (report.itemsKnown && !report.knockOffAbsorbers.length && !offense) add('soft', 'nothing that minds losing its item less than the rest (a Knock Off absorber)', 1.5);
	// A contact punisher: the least crucial of the 18, and not for hyper offense or stall.
	if (!report.contactPunishers.length && !offense && style !== 'stall') add('soft', 'no contact punisher (Rocky Helmet, Rough Skin, Flame Body, Static...)', 1);
	/*
	 * Ground and Electric immunities, apart from resists: Electric "because Volt
	 * Switch is otherwise the best move in the game against you". Air Balloon
	 * counts only on hyper offense, which may also skip the Electric one.
	 */
	if (!themed) {
		if (!report.groundImmune.length && !(offense && report.balloon.length)) add('soft', 'no Ground immunity (a Flying type, Levitate)', 2);
		if (!report.electricImmune.length && !offense) add('soft', 'no Electric immunity (a Ground type, Volt Absorb, Lightning Rod)', 2);
	}
	// A fast member for the fastest threat nothing on the team walls.
	if (report.outsped) add('soft', `nothing outspeeds ${report.outsped}, and nothing walls it`);
	/*
	 * Mixing archetypes, "the #1 mistake" (Pinkacross): a passive set on hyper
	 * offense; a passive wall with no other wall behind it on bulky offense
	 * ("passive Pokemon need other walls behind them"); more than two passive
	 * members anywhere but stall (rule 13); and one-use, win-or-fail-fast sets
	 * on balance or stall, which play the long game ("playing with five").
	 */
	const passive = report.passive;
	if (offense && passive.length) add('soft', `${passive.join(', ')} ${passive.length === 1 ? 'is' : 'are'} too passive for hyper offense`);
	else if (style === 'bulky offense' && passive.length && report.defensive.length <= 1) add('soft', `${passive.join(', ')} ${passive.length === 1 ? 'is' : 'are'} passive with no other wall behind`);
	if (passive.length > 2 && style !== 'stall') add('soft', `${passive.length} passive members (${passive.join(', ')}) on a ${style} team`);
	if (['balance', 'stall'].includes(style) && report.fastPace.length) add('soft', `one-use sets on a ${style} team (${report.fastPace.join(', ')}): it plays a long game`);
	if (report.purposeless) moreRules(report, { add, themed });
}

/*
 * Rules added 24 Sep 2026, all soft and lightly weighted: each is a
 * refinement a strong player makes after the basics, and none may outvote a
 * hard rule. Sources: checklist rules 3 and 14 (Smogon's guides), and
 * docs/research-teambuilding.md A1, A2, H1, T2, T4 (Smogon articles; where
 * they touch Pinkacross's rules they agree with him).
 */
function moreRules(report, { add, themed = false }) {
	const style = report.style;
	// B3: four or more of one type (a type specialist is exempt: that is its theme).
	if (!themed && report.typeStack) add('soft', `${report.typeStack.count} ${report.typeStack.type} types`, 1.5);
	// T8 (Fildrong): two members doing the same job with the same typing.
	if (!themed && report.nicheDuplicates.length) add('soft', `${report.nicheDuplicates.join(', ')} fill the same niche`, 1);
	// Rule 3: stacked hazards want a spinblocker (or a Defog punisher).
	if (report.stacksHazards && !report.spinblockers.length) add('soft', 'hazards stacked with nothing to keep them up (a Ghost spinblocker, Good as Gold, Defiant)', 1);
	// H1: Defog undoes the team's own hazards and screens.
	if (report.defogOwnWork) add('soft', `Defog would clear the team's own hazards or screens (Rapid Spin does not)`, 1);
	// Rule 14: every slot has a purpose.
	if (report.purposeless.length) add('soft', `${report.purposeless.join(', ')} ${report.purposeless.length === 1 ? 'has' : 'have'} no job no one else does`, 1.5);
	// T2: a backup win condition, so one counter at team preview does not end the game (stall exempt).
	if (style !== 'stall' && report.winCondition.length === 1) add('soft', `one win condition (${report.winCondition[0]}); a second with different checks`, 1);
	// A1: hyper offense runs two breakers and a cleaner.
	if (style === 'hyper offense') {
		if (report.breakers.length < 2) add('soft', 'hyper offense with fewer than two wallbreakers', 1);
		if (!report.cleaners.length) add('soft', 'hyper offense with no cleaner (a Scarf, a fast attacker, strong priority)', 1);
	}
	// A2: stall needs a cleric, or status wears it down.
	if (style === 'stall' && !report.clerics.length) add('soft', 'a stall team with no cleric (Heal Bell, Aromatherapy, Wish)', 1);
	// T4: one common wall that walls most of the team, and nothing to break it.
	if (report.freeWalls.length) add('soft', `${report.freeWalls.join(', ')} ${report.freeWalls.length === 1 ? 'walls' : 'wall'} four or more members, and nothing breaks ${report.freeWalls.length === 1 ? 'it' : 'them'}`, 2);
}

/** A single number to compare teams by: higher is better. Hard issues cost far more than soft ones. */
function score(dex, sets, options = {}) {
	const report = analyze(dex, sets, options);
	const found = issues(report, options);
	return { report, issues: found, score: -found.reduce((n, i) => n + (i.weight !== undefined ? i.weight : i.severity === 'hard' ? 10 : 3), 0) };
}

module.exports = {
	analyze, issues, score, stageFor, effectiveness, attackSide, speedStat, isBreaker, isDefensive, isPassive, paceOf,
	KEY_TYPES, MOVES, ABILITIES, ONE_USE_ITEMS,
};
