'use strict';
/**
 * Partner, MTDL Super Staff Bros: random teams of the staff of the MTDL server, each a Pokemon with its own
 * ability and moves, made as they asked for them.
 *
 * To change somebody, change their row in CAST: Pokemon, stats, ability, item, moves, spread and lines are all
 * there. Then `npm run setup && node scripts/build-partner.js`. What an ability or a move does is below it.
 *
 * It is a ruleset like those of the Fangames section (ruleset.js): a mod of its own over the ninth generation,
 * which nothing else plays on. The way it goes, the name as the nickname, a line on entry and one on fainting,
 * is that of Showdown's own Super Staff Bros (data/mods/gen9ssb, MIT); the code is ours.
 */
const fs = require('fs');
const path = require('path');
const { parts: queen } = require('./abilities.js');
const rp = { ...require('./moves.js').Moves, ...require('./abilities.js').Abilities, ...require('./items.js').Items, ...require('./pokedex.js').Pokedex };
const every = require('./every-ability.js');

const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const list = text => (text ? text.split(' / ') : []);

/**
 * species   whose stats, types and movepool it has. `as`: a Pokemon of its own by this name, made from that one.
 * stats     base stats (HP, Atk, Def, SpA, SpD, Spe), and `types`, where they aren't the official ones
 * item, tera, nature     one of these, "a / b"
 * sold      RP's forme that RP's item turns it into
 * mega      the Mega its stone (`item`) turns it into, or that it turns into without one (ACTIONS); `megaName` what it is called from then on, and `megaMove`
 *           [the one of its moves that becomes another, that one]. (The new name is what our client shows: in the battle's
 *           log it stays `name`, by which a client tells one Pokemon from another.)
 * evs       in the order of the stats
 * off       true: not in the draw for now
 * enter, faint   what it says; disguised as somebody else, it says theirs
 *
 * Needed are species, item, nature, evs, tera and moves, which are those of the Pokemon's real movepool, one from each of
 * `moves`. The rest is a person's own: `name` (the Pokemon's, if not given), `ability` (its own first one), `signature`, the moves
 * it always has, and the lines. A new row is a new one in the draw; a move or ability of its own goes into MOVES or ABILITIES.
 */
const CAST = {
	samantha: {
		name: 'Samantha at Home', as: 'Samantha at Home', species: 'Grimmsnarl', stats: [95, 120, 65, 95, 75, 60],
		ability: 'Queen Wrath at Home', item: 'Leftovers', nature: 'Adamant', evs: [0, 252, 4, 0, 0, 252], tera: 'Dark / Fairy',
		signature: ['Weighted Swing', 'Queen Beam at Home', "Queen's Blitz at Home", "Queen's Heal at Home"], moves: [],
		enter: 'Mom, can we get Samantha? We have Samantha at home.', faint: 'You should have bought the real one.',
	},
	kora: {
		name: 'Kora', species: 'Kyogre',
		ability: 'High Tide', item: 'Leftovers', nature: 'Timid / Modest', evs: [0, 0, 4, 252, 0, 252], tera: 'Water / Electric / Steel',
		signature: ['Prog?'], moves: ['Thunder / Thunderbolt', 'Ice Beam / Calm Mind', 'Calm Mind / Origin Pulse / Water Spout'],
		enter: 'prog?', faint: 'no prog.',
	},
	justin: {
		// No Choice Scarf and no more Speed than this: Toast is to be faster.
		name: 'Justin', species: 'Zoroark-Hisui',
		ability: 'Larp Bond', item: 'Life Orb / Focus Sash', nature: 'Timid', evs: [0, 0, 4, 252, 0, 252], tera: 'Ghost / Normal / Fighting',
		signature: ['Larp Beam'], moves: ['Hyper Voice', 'Focus Blast / Flamethrower / Sludge Bomb', 'Nasty Plot / U-turn / Will-O-Wisp / Substitute'],
		enter: 'This is not a larp.', faint: 'Okay, it was a larp.',
	},
	toast: {
		// One point faster than Zoroark-Hisui (110), so that something is.
		name: 'Toast', species: 'Gholdengo', stats: [87, 60, 95, 133, 91, 111],
		ability: 'Golden Web', item: 'Leftovers / Air Balloon', nature: 'Timid', evs: [0, 0, 4, 252, 0, 252], tera: 'Steel / Ghost / Fighting',
		signature: ['Fox Monkey'], moves: ['Make It Rain', 'Shadow Ball', 'Nasty Plot / Recover / Thunder Wave / Focus Blast / Thunderbolt / Psyshock'],
		enter: 'Golden brown, both sides.', faint: 'Burnt.',
	},
	epic: {
		name: 'Epic', species: 'Infernape',
		ability: 'Iron Fist', item: 'Merchantite', nature: 'Jolly / Adamant', evs: [0, 252, 4, 0, 0, 252], tera: 'Fire',
		signature: ["Let's Merchant"], moves: ['Flare Blitz', 'Earthquake / Close Combat', 'Mach Punch / Stone Edge / Thunder Punch / Slack Off'],
		enter: 'ifgb', faint: 'Just this once, I said.',
	},
	cuane: {
		name: 'Cuane', species: 'Skuntank',
		ability: 'Something Stinks', item: 'Black Sludge / Rocky Helmet', nature: 'Adamant', evs: [252, 252, 0, 0, 4, 0], tera: 'Poison / Dark / Steel',
		signature: ['House Odds'], moves: ['Knock Off', 'Sucker Punch / Play Rough', 'Fire Blast / Toxic Spikes / Taunt / Haze'],
		enter: 'Place your bets.', faint: 'The house always wins. Eventually.',
	},
	cheese: {
		// It Mega Evolves without a stone (BIG_CHEESE).
		name: 'Cheese', species: 'Liepard', mega: 'Liepard-Mega',
		ability: 'Cheese Strat', item: 'Life Orb / Focus Sash / Black Glasses', nature: 'Jolly / Adamant', evs: [0, 252, 4, 0, 0, 252], tera: 'Dark / Fairy',
		signature: ['Extra Cheese', 'Cheese Rind'], moves: ['Play Rough', 'Knock Off / Throat Chop'],
		enter: 'It is not cheese, it is a strategy.', faint: 'Fine. It was cheese.',
	},
	v2: {
		// Eternal Flower Swadloon, to V2's own spec. The Power Herb is for Geomancy; Light of Ruin's recoil is damage Magic Guard stops.
		name: 'V2', as: 'Swadloon-Eternal', species: 'Swadloon', types: ['Bug', 'Fairy'], stats: [80, 50, 110, 130, 110, 80],
		ability: 'Eternal Aura', item: 'Power Herb', nature: 'Timid / Modest', evs: [4, 0, 0, 252, 0, 252], tera: 'Fairy / Fire / Ground',
		signature: ['Geomancy', 'Light of Ruin'], moves: ['Bug Buzz / Energy Ball / Giga Drain', 'Synthesis / Sticky Web / Giga Drain / Air Slash'],
		enter: 'An eternal flower needs its eternal nap.', faint: 'Not so eternal after all.',
	},
	richard: {
		name: 'Richard', species: 'Archaludon',
		ability: 'Shrug', item: 'Leftovers', nature: 'Modest', evs: [252, 0, 4, 252, 0, 0], tera: 'Water / Fairy / Flying',
		signature: ['Uhh Idk'], moves: ['Body Press', 'Flash Cannon / Dragon Pulse', 'Thunder Wave / Stealth Rock / Roar / Iron Defense'],
		enter: 'uhh, idk, archaludon?', faint: 'idk what happened there.',
	},
	spect: {
		name: 'Spect', species: 'Golbat', stats: [100, 90, 100, 65, 100, 90],
		ability: 'No Guard', item: 'Eviolite', nature: 'Jolly', evs: [252, 0, 4, 0, 0, 252], tera: 'Steel / Water / Fairy',
		signature: ['Head', 'Trip Hazard'], moves: ['Roost', 'Brave Bird / U-turn / Super Fang / Whirlwind'],
		enter: 'Heads up.', faint: 'Back to spectating.',
	},
	araquanid: {
		// Toast's second. The Focus Sash and the herb are there for Sticky Web.
		name: "Toast's Araquanid", species: 'Araquanid', stats: [88, 110, 102, 50, 142, 52],
		ability: 'Embody Aspect', item: 'Focus Sash', nature: 'Adamant', evs: [252, 252, 0, 0, 4, 0], tera: 'Water / Steel / Fairy',
		signature: ['Soggy Toast'], moves: ['Sticky Web', 'Liquidation', 'Leech Life / Lunge / Mirror Coat / Crunch'],
		enter: 'Sash on, herb packed.', faint: 'Mind the web.',
	},
	wseed: {
		// Justin's second. At level 100 the side that alone had it won 91% of the bot's games, at 40 63%; Wonder Guard made no difference. Since 31 Dec 2026 (the owner) level 1 with an Oran Berry, which fills it up and which Harvest always brings back (Mega Sol, below).
		name: 'W Seed', species: 'Ferroseed', level: 1,
		ability: 'Every Ability', item: 'Oran Berry', nature: 'Impish / Careful', evs: [252, 0, 128, 0, 128, 0], tera: 'Water / Fairy / Ghost',
		signature: ['Metronome'], moves: ['Leech Seed / Thunder Wave', 'Knock Off / Gyro Ball / Seed Bomb', 'Stealth Rock / Spikes / Protect'],
		enter: 'Just a seed. Do not read the ability.', faint: 'One ability short.',
	},
	misery: {
		// Exactly these four.
		name: 'Lord Misery', species: 'Baxcalibur', mega: 'Baxcalibur-Mega', megaName: 'Mega Baxshot', megaMove: ['Icicle Spear', 'Baxshot'],
		ability: 'Thermal Exchange', item: 'Baxcalibrite', nature: 'Adamant / Jolly', evs: [0, 252, 4, 0, 0, 252], tera: 'Dragon / Ice / Ground',
		signature: ['Glaive Rush', 'Dragon Dance', 'Icicle Spear', 'Earthquake'], moves: [],
		enter: 'It was always going to end like this.', faint: 'As foretold.',
	},
	frubah: {
		name: 'Fru Bah', species: 'Vaporeon',
		ability: 'Bubble Bath', item: 'Leftovers', nature: 'Calm / Bold', evs: [252, 0, 128, 0, 128, 0], tera: 'Water / Steel / Fairy',
		signature: ['Did You Know', 'Acid Armor'], moves: ['Ice Beam / Calm Mind / Wish / Scald', 'Ice Beam / Calm Mind / Wish / Scald'],
		enter: 'The water is just right.', faint: 'Who pulled the plug?',
	},
	merchant: {
		// Fru Bah's second: RP's Nuzleaf with its Broken Pact, by which it comes back as Nuzleaf-SOLD. HP is what Merchant's Call hits with.
		name: 'Merchant', species: 'Nuzleaf', sold: 'Nuzleaf-SOLD', stats: [90, 70, 40, 60, 40, 60], // 70 HP until 31 Dec 2026 (the owner)
		ability: 'Merchant Deal', item: 'Broken Pact', nature: 'Jolly', evs: [252, 4, 0, 0, 0, 252], tera: 'Steel / Fairy / Ghost',
		signature: ["Merchant's Call"], moves: [],
		enter: 'Psst. I have a deal for you.', faint: 'All sales are final.',
	},
};
/** What Epic turns into: Gouging Fire with 100 more. */
const MERCHANT = { name: 'Gouging Fire-Merchant', species: 'Gouging Fire', stats: [105, 145, 131, 75, 103, 131], ability: 'Merchantsynthesis' };

/** Cheese's Mega Liepard, to Cheese's own spec and drawing: 100 more, and `stoneless`. */
const BIG_CHEESE = { name: 'Liepard-Mega', species: 'Liepard', types: ['Dark', 'Fairy'], stats: [64, 160, 60, 91, 60, 111], ability: 'Adaptability' };
/** The engine's own, but for who needs no stone (as Rayquaza; whatever it holds or has lost), and a side may Mega Evolve everybody who can: the engine takes it from the others after the first. */
const ACTIONS = {
	canMegaEvo(pokemon) {
		if (pokemon.baseSpecies.name === BIG_CHEESE.species) return BIG_CHEESE.name;
		return Object.getPrototypeOf(this).canMegaEvo.call(this, pokemon);
	},
	runMegaEvo(pokemon) {
		const others = pokemon.side.pokemon.filter(ally => ally !== pokemon).map(ally => [ally, ally.canMegaEvo]);
		const done = Object.getPrototypeOf(this).runMegaEvo.call(this, pokemon);
		for (const [ally, can] of others) ally.canMegaEvo = can;
		return done;
	},
};

/** What somebody says, in the chat. */
const say = (battle, name, line) => battle.add('c', `•${name}`, line);
const personOf = pokemon => Object.values(CAST).find(({ name }) => name && name === pokemon.name);
/** What somebody is called by now. */
const nameOf = pokemon => {
	const { mega, megaName } = personOf(pokemon) || {};
	return megaName && pokemon.species.name === mega ? megaName : pokemon.name;
};
/** One of its moves becomes another for good: in what it knows, what it was about to use, and what holds it to that move. */
function becomes(battle, pokemon, [from, to]) {
	const [was, now] = [from, to].map(name => battle.dex.moves.get(name));
	for (const slot of new Set([...pokemon.moveSlots, ...pokemon.baseMoveSlots])) {
		if (slot.id !== was.id) continue;
		slot.id = now.id;
		slot.move = now.name;
		slot.pp = slot.maxpp = now.noPPBoosts ? now.pp : now.pp * 8 / 5;
	}
	for (const held of Object.values(pokemon.volatiles)) if (held.move === was.id) held.move = now.id;
	if (pokemon.lastMove && pokemon.lastMove.id === was.id) pokemon.lastMove = battle.dex.getActiveMove(now.id);
	const queued = battle.queue.willMove(pokemon);
	if (queued && queued.move && queued.move.id === was.id) {
		queued.move = battle.dex.getActiveMove(now.id);
		queued.moveid = now.id;
	}
}
/** What everybody says when they come in and when they faint. A disguise says the line of whom it looks like. */
const FORMAT = {
	onSwitchInPriority: 100,
	onSwitchIn(pokemon) {
		const seen = pokemon.illusion || pokemon;
		const person = personOf(seen);
		if (person) say(this, nameOf(seen), person.enter);
	},
	onFaint(pokemon) {
		const person = personOf(pokemon);
		if (person) say(this, nameOf(pokemon), person.faint);
	},
	onAfterMega(pokemon) {
		const { name, megaName, megaMove } = personOf(pokemon) || {};
		if (!megaMove) return;
		becomes(this, pokemon, megaMove);
		this.add('-message', `${name} is now ${megaName}, and its ${megaMove[0]} is now ${megaMove[1]}!`);
	},
};

/** Whether this attack is one Larp Bond punishes: it has no effect on whom it is used on, by type. */
const fellFor = (target, move) => move.category !== 'Status' && !target.runImmunity(move);
/** What Larp Bond does to who used it. */
function larp(battle, target, source, effect) {
	battle.add('-immune', target);
	if (target.illusion) battle.singleEvent('End', battle.dex.abilities.get('illusion'), target.abilityState, target, source);
	battle.add('-ability', target, 'Larp Bond');
	battle.add('-message', `${nameOf(source)} fell for the larp!`);
	source.faint(target, effect);
	if (!target.m.larped) {
		target.m.larped = true;
		battle.boost({ atk: 1, spa: 1, spe: 1 }, target, target, effect);
	}
	return null;
}

const ABILITIES = {
	// Queen Wrath (abilities.js) without the doubled attacks and the second hit.
	queenwrathathome: {
		name: 'Queen Wrath at Home',
		onStart(pokemon) {
			this.add('-ability', pokemon, 'Queen Wrath at Home');
		},
		onModifyMove(move) {
			move.ignoreAbility = true;
			if (move.flags.contact) delete move.flags.protect;
		},
		onSourceModifyDamage: queen.shadowShield('Queen Wrath at Home'),
		onDamage: queen.guardAndEndure('Queen Wrath at Home'),
		onFoeTryMove(target, source, move) {
			if (move.target === 'foeSide' || (move.target === 'all' && !['perishsong', 'flowershield', 'rototiller'].includes(move.id))) return;
			const holder = this.effectState.target;
			if ((source.isAlly(holder) || move.target === 'all') && move.priority > 0.1) {
				this.attrLastMove('[still]');
				this.add('cant', holder, 'ability: Queen Wrath at Home', move, `[of] ${target}`);
				return false;
			}
		},
		onTryBoost: queen.clearBody('Queen Wrath at Home'),
		onTryHit: queen.chainTryHit(queen.goodAsGold('Queen Wrath at Home'), queen.ignoreOhko('Queen Wrath at Home')),
		...queen.untrappable,
		flags: { cantsuppress: 1, failskillswap: 1, failroleplay: 1, noentrain: 1, noreceiver: 1, notrace: 1 },
		rating: 5,
		shortDesc: 'Halves damage at full HP. Only attacks hurt it. No status moves, stat drops or priority against it.',
		desc: "Samantha's Queen Wrath without the doubled attacks, the second hit and the first move of every turn. At full HP it takes half damage and survives any one hit, one-hit KO moves included. Only attacks damage it. Other Pokemon's status moves and priority moves do nothing to it, its stats can't be lowered and it can't be trapped. Its moves ignore abilities, and its contact moves go through Protect.",
	},
	hightide: {
		name: 'High Tide',
		onStart() {
			this.field.setWeather('raindance');
		},
		onWeather(target, source, effect) {
			if (target.effectiveWeather() === effect.id && ['raindance', 'primordialsea'].includes(effect.id)) this.heal(target.baseMaxhp / 16);
		},
		flags: {},
		rating: 4.5,
		shortDesc: 'Starts rain on entry. Heals 1/16 of its max HP each turn in rain.',
		desc: 'When this Pokemon comes in, it starts to rain for 5 turns. In rain it restores 1/16 of its maximum HP at the end of each turn.',
	},
	// (The disguise is Illusion's own: `patch`.)
	larpbond: {
		name: 'Larp Bond',
		onTryHit(target, source, move) {
			if (target !== source && fellFor(target, move)) return larp(this, target, source, this.effect);
		},
		rating: 5,
		shortDesc: 'Illusion. A foe whose attack has no effect on it faints; the first time, +1 Atk, Sp. Atk and Speed.',
		desc: 'This Pokemon looks like the last healthy Pokemon of its team until an attack hits it. If a foe uses an attack that has no effect on it because of its type (Normal, Fighting or Ghost), that foe faints, whether this Pokemon is disguised or not. The first time that happens in a battle, its Attack, Special Attack and Speed rise by 1 stage.',
	},
	// (Protosynthesis's own effect, always on: `patch`. And a Mold Breaker, the owner, 30 Dec 2026.)
	merchantsynthesis: {
		name: 'Merchantsynthesis',
		onStart(pokemon) {
			pokemon.addVolatile('merchantsynthesis');
		},
		onEnd(pokemon) {
			pokemon.removeVolatile('merchantsynthesis');
		},
		onModifyMove(move) {
			move.ignoreAbility = true;
		},
		gasproof: true, // (as Merchant Deal: it wouldn't get through W Seed otherwise)
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, notransform: 1 },
		rating: 4,
		shortDesc: 'Always-on Protosynthesis (highest stat 1.3x, Speed 1.5x) and Mold Breaker.',
		desc: "This Pokemon's highest stat, stat changes included, is 1.3 times as high, or 1.5 times if it is Speed. It needs neither sun nor Booster Energy. Its moves and their effects ignore the abilities of other Pokemon that would hinder them, as with Mold Breaker. Neutralizing Gas does not stop it.",
	},
	// (Water Bubble's own handlers: `patch`. None of Ogerpon's four, which are "Embody Aspect (Teal)" and so on.)
	embodyaspect: {
		name: 'Embody Aspect',
		rating: 5,
		shortDesc: 'Water Bubble, and a built-in Mental Herb that works once per battle.',
		desc: "Water Bubble: this Pokemon's Water moves have double power, Fire moves do half damage to it and it can't be burned. The first time in a battle that it is under Attract, Disable, Encore, Heal Block, Taunt or Torment, it is cured of all of them at once.",
	},
	// (Fairy Aura's and Magic Guard's own handlers: `patch`.)
	eternalaura: {
		name: 'Eternal Aura',
		onStart(pokemon) {
			if (this.suppressingAbility(pokemon)) return;
			this.add('-ability', pokemon, 'Eternal Aura');
		},
		rating: 5,
		shortDesc: 'Fairy Aura and Magic Guard: Fairy moves have 1.33x power, and only attacks damage it.',
		desc: "Fairy Aura and Magic Guard in one. While this Pokemon is active, every Pokemon's Fairy moves have 1.33 times their power (once, however many auras there are). It is only damaged by attacks: no recoil, poison, burn, hazards or weather.",
	},
	bubblebath: {
		name: 'Bubble Bath',
		onTryHit(target, source, move) {
			if (target === source || move.type !== 'Water') return;
			if (!this.heal(target.baseMaxhp / 4)) this.add('-immune', target, '[from] ability: Bubble Bath');
			return null;
		},
		// (When Hydration does it: before a burn or poison hurts.)
		onResidualOrder: 5,
		onResidualSubOrder: 3,
		onResidual(pokemon) {
			if (pokemon.status) {
				this.add('-activate', pokemon, 'ability: Bubble Bath');
				pokemon.cureStatus();
			}
			this.heal(pokemon.baseMaxhp / 16);
		},
		flags: { breakable: 1 },
		rating: 5,
		shortDesc: 'Water moves heal it by 1/4. Each turn: heals 1/16 and cures its status.',
		desc: "Water moves don't hurt this Pokemon and restore 1/4 of its maximum HP instead. At the end of each turn its burn, poison, paralysis, sleep or freeze is cured, whatever the weather, and it restores 1/16 of its maximum HP.",
	},
	goldenweb: {
		name: 'Golden Web',
		onStart(pokemon) {
			const sides = pokemon.side.foeSidesWithConditions().filter(side => !side.sideConditions.stickyweb);
			if (!sides.length) return;
			this.add('-ability', pokemon, 'Golden Web');
			for (const side of sides) side.addSideCondition('stickyweb', pokemon);
		},
		onTryHit(target, source, move) {
			if (move.category !== 'Status' || target === source) return;
			this.add('-immune', target, '[from] ability: Golden Web');
			return null;
		},
		flags: { breakable: 1 },
		rating: 5,
		shortDesc: "Good as Gold, and sets Sticky Web on the foe's side on entry.",
		desc: "This Pokemon is immune to other Pokemon's Status moves (Good as Gold). When it comes in, it sets Sticky Web on the foe's side, unless it is there already.",
	},
	// (Mold Breaker's own handlers: `patch`.)
	merchantdeal: {
		name: 'Merchant Deal',
		onStart(pokemon) {
			this.add('-ability', pokemon, 'Merchant Deal');
		},
		gasproof: true, // (every-ability.js: or W Seed's Neutralizing Gas would take it away, and its Wonder Guard would stand)
		rating: 3,
		shortDesc: "Mold Breaker: its moves ignore the target's ability.",
		desc: "This Pokemon's moves and their effects ignore the abilities of other Pokemon that would hinder them, as with Mold Breaker. Neutralizing Gas does not stop it.",
	},
	norefunds: rp.norefunds,
	everyability: every.ABILITY,
	somethingstinks: {
		name: 'Something Stinks',
		onDamagingHit(damage, target, source, move) {
			if (this.checkMoveMakesContact(move, source, target)) source.trySetStatus('tox', target);
		},
		flags: {},
		rating: 3,
		shortDesc: 'Whoever makes contact with this Pokemon is badly poisoned.',
		desc: 'A Pokemon that hits this one with a contact move is badly poisoned. Poison and Steel types are not.',
	},
	cheesestrat: {
		name: 'Cheese Strat',
		// Prankster marks the move, and the mark is what Dark types are immune to. No mark here.
		onModifyPriority(priority, pokemon, target, move) {
			if (move && move.category === 'Status') return priority + 1;
		},
		flags: {},
		rating: 4.5,
		shortDesc: 'Its status moves have +1 priority, and work on Dark types.',
		desc: "This Pokemon's status moves have 1 more priority, as with Prankster. Dark types are not immune to them.",
	},
	shrug: {
		name: 'Shrug',
		onCriticalHit: false,
		onDamagingHit() {
			this.boost({ def: 1 });
		},
		flags: { breakable: 1 },
		rating: 4,
		shortDesc: "Its Defense rises by 1 when an attack hits it. It can't be hit critically.",
		desc: "This Pokemon's Defense rises by 1 stage whenever an attack hits it, and no hit on it is a critical hit.",
	},
};

/** What Uhh Idk may turn out to be, and how much stronger. */
const IDK = { moves: ['Draco Meteor', 'Flash Cannon', 'Thunder', 'Stone Edge'], power: 1.5 };
/**
 * Did You Know: what is said, from did-you-know.txt, which the owner writes: a message per line; empty lines and those that
 * begin with # are none. Whatever is in it, a battle's log can take it.
 */
const FACTS = {
	file: path.join(__dirname, 'did-you-know.txt'),
	otherwise: 'Hey guys, did you know that in terms of- (The microphone has been taken away.)',
	most: 300, // characters in one line of the chat
	/** A text as lines of the chat, split at spaces. "|" is what a log is taken apart by; one that begins like a command is none after a space. */
	split(text) {
		const lines = [];
		let rest = text.replace(/\|/g, '¦').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();
		while (rest) {
			let end = rest.length;
			if (end > FACTS.most) end = rest.lastIndexOf(' ', FACTS.most);
			if (end <= 0) end = FACTS.most - (/[\ud800-\udbff]/.test(rest[FACTS.most - 1]) ? 1 : 0);
			lines.push(rest.slice(0, end).trim().replace(/^(?=[/!])/, ' '));
			rest = rest.slice(end).trim();
		}
		return lines;
	},
	/** The messages in such a text, each in lines of the chat. */
	read(text) {
		const rows = text.replace(/^\ufeff/, '').split(/\r\n|\r|\n/).map(row => row.trim()).filter(row => row && !row.startsWith('#'));
		const messages = rows.map(FACTS.split).filter(lines => lines.length);
		return messages.length ? messages : [FACTS.split(FACTS.otherwise)];
	},
	/** (Read once: a server is started anew with every deploy.) */
	load(file = FACTS.file) {
		let text = '';
		try {
			text = fs.readFileSync(file, 'utf8');
		} catch (e) { /* no file: the one line there always is */ }
		return FACTS.read(text);
	},
	get all() {
		const all = FACTS.load();
		Object.defineProperty(FACTS, 'all', { value: all, configurable: true });
		return all;
	},
};
/** Whether somebody is Epic, before or after the Mega Evolution. */
const isEpic = species => [CAST.epic.species, MERCHANT.name].includes(species.name);
/**
 * Make It Rain's joke: an "address" that can't be one, as a real one's four numbers end at 255. It is made of
 * the battle's random numbers and knows nothing of anybody.
 */
const address = battle => Array.from({ length: 4 }, () => battle.random(256, 1000)).join('.');

const MOVES = {
	weightedswing: {
		name: 'Weighted Swing', type: 'Fighting', category: 'Physical', basePower: 90, accuracy: 100, pp: 10, priority: 1,
		flags: { contact: 1, protect: 1, mirror: 1 },
		onBasePower() {
			if (this.field.getPseudoWeather('gravity')) return this.chainModify(1.5);
		},
		shortDesc: 'Usually goes first. 1.5x power under Gravity.',
		desc: 'This move has +1 priority. Under Gravity its power is multiplied by 1.5.',
	},
	prog: {
		name: 'Prog?', type: 'Water', category: 'Special', basePower: 95, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		basePowerCallback(pokemon, target, move) {
			pokemon.addVolatile('prog');
			return Math.min(240, move.basePower + 40 * (pokemon.volatiles['prog'].uses - 1));
		},
		condition: {
			noCopy: true,
			onStart() {
				this.effectState.uses = 1;
			},
			onRestart() {
				this.effectState.uses++;
			},
		},
		shortDesc: 'Power 95, and 40 more each time it hits, up to 240, until the user leaves.',
		desc: 'This move has 95 power, and 40 more for each time the user has hit with it since it came in, up to 240. Other moves in between change nothing; leaving the field does.',
	},
	larpbeam: {
		name: 'Larp Beam', type: 'Ghost', category: 'Special', basePower: 120, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, bypasssub: 1 },
		stealsBoosts: true,
		shortDesc: "Steals the target's stat boosts, then hits.",
		desc: "The user takes the target's raised stats for itself before the hit. Goes through a substitute.",
	},
	foxmonkey: {
		name: 'Fox Monkey', type: 'Steel', category: 'Special', basePower: 90, accuracy: 100, pp: 1, noPPBoosts: true,
		flags: { protect: 1, mirror: 1 },
		onModifyMove(move, source, target) {
			if (!target || !isEpic(target.species)) return;
			move.accuracy = true;
			move.damageCallback = (pokemon, epic) => epic.maxhp;
		},
		self: { boosts: { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 } },
		shortDesc: 'Once per battle. +1 to all stats but accuracy and evasion. Always knocks out Epic.',
		desc: "Can be used once per battle. If it hits, the user's Attack, Defense, Special Attack, Special Defense and Speed rise by 1 stage. An Infernape or Gouging Fire-Merchant always faints.",
	},
	soggytoast: {
		name: 'Soggy Toast', type: 'Water', category: 'Physical', basePower: 70, accuracy: 100, pp: 10, priority: 1,
		flags: { contact: 1, protect: 1, mirror: 1 },
		shortDesc: 'Usually goes first.',
		desc: 'This move has +1 priority.',
	},
	letsmerchant: {
		name: "Let's Merchant", type: 'Dragon', category: 'Status', basePower: 0, accuracy: true, pp: 10,
		flags: { snatch: 1, dance: 1 },
		boosts: { atk: 2, spe: 2 },
		onTryHit(target, source) {
			say(this, source.name, "let's merchant, just this once");
		},
		target: 'self',
		shortDesc: "Raises the user's Attack and Speed by 2.",
		desc: "Raises the user's Attack and Speed by 2 stages each.",
	},
	houseodds: {
		// (125 on average, for whoever asks without rolling.)
		name: 'House Odds', type: 'Poison', category: 'Physical', basePower: 125, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1 },
		basePowerCallback(pokemon) {
			const won = this.randomChance(1, 2);
			this.add('-message', won ? `${pokemon.name} hits the jackpot!` : 'The house wins this one.');
			return won ? 200 : 50;
		},
		shortDesc: 'Half the time 200 power, half the time 50.',
		desc: 'This move has 200 power half the time and 50 power the other half.',
	},
	// (Icicle Spear, once Lord Misery has Mega Evolved: `megaMove`.)
	baxshot: {
		name: 'Baxshot', type: 'Ice', category: 'Physical', basePower: 150, accuracy: 100, pp: 5,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 10, status: 'frz' },
		shortDesc: '10% chance to freeze the target.',
		desc: "Has a 10% chance to freeze the target. Lord Misery's Icicle Spear becomes this move when it Mega Evolves.",
	},
	extracheese: {
		name: 'Extra Cheese', type: 'Grass', category: 'Status', basePower: 0, accuracy: 100, pp: 15,
		flags: { protect: 1, reflectable: 1, mirror: 1 },
		// Both are used, one after the other, so that each says for itself what came of it. (It has hit by now: neither can miss.)
		onHit(target, source, move) {
			for (const id of ['taunt', 'leechseed']) {
				if (!target.hp || !source.hp) return;
				const one = this.dex.getActiveMove(id);
				one.accuracy = true;
				this.actions.useMove(one, source, { target, sourceEffect: move });
			}
		},
		shortDesc: 'Uses Taunt, then Leech Seed.',
		desc: "The user uses Taunt and then Leech Seed, neither of which can miss. The target can't use status moves for 3 turns, and loses 1/8 of its maximum HP to the user each turn until it leaves, on a turn the user has fainted as well. Grass types can't be seeded.",
	},
	cheeserind: {
		name: 'Cheese Rind', type: 'Normal', category: 'Status', basePower: 0, accuracy: true, pp: 10, priority: 4,
		flags: { noassist: 1, failcopycat: 1 },
		stallingMove: true,
		volatileStatus: 'protect',
		onPrepareHit(pokemon) {
			return !!this.queue.willAct() && this.runEvent('StallMove', pokemon);
		},
		// (What Substitute asks for: more than the 1/4 it costs, and none there yet. If not, it is a Protect.)
		onHit(pokemon) {
			pokemon.addVolatile('stall');
			if (pokemon.volatiles['substitute'] || pokemon.hp <= pokemon.maxhp / 4 || pokemon.maxhp === 1) return;
			if (pokemon.addVolatile('substitute')) this.directDamage(pokemon.maxhp / 4);
		},
		target: 'self',
		shortDesc: 'Protect and Substitute in one.',
		desc: 'The user is protected from most moves this turn, and puts up a substitute for 1/4 of its maximum HP. With a substitute already up, or without the HP for one, it only protects. As with Protect, it is less likely to work when used in a row.',
	},
	didyouknow: {
		name: 'Did You Know', type: 'Water', category: 'Special', basePower: 200, accuracy: 100, pp: 8, noPPBoosts: true,
		flags: { protect: 1, mirror: 1 },
		onTryMove(source) {
			for (const line of this.sample(FACTS.all)) say(this, source.name, line);
		},
		shortDesc: 'No additional effect. The user has something to tell you.',
		desc: 'The user has something to tell you, whether you want to know or not. The attack has no additional effect.',
	},
	uhhidk: {
		name: 'Uhh Idk', type: 'Dragon', category: 'Special', basePower: 157, accuracy: true, pp: 10, // (157: the four's average)
		flags: { failencore: 1, nosleeptalk: 1, noassist: 1, failcopycat: 1, failmimic: 1, failinstruct: 1 },
		callsMove: true,
		onTry(source, target) {
			this.attrLastMove('[still]');
			const move = this.dex.getActiveMove(this.sample(IDK.moves));
			move.basePower = Math.floor(move.basePower * IDK.power);
			this.actions.useMove(move, source, { target });
			return null;
		},
		shortDesc: `Uses ${IDK.moves.slice(0, -1).join(', ')} or ${IDK.moves[IDK.moves.length - 1]} at ${IDK.power}x power.`,
		desc: `The user uses one of these at random, with ${IDK.power} times its power: ${IDK.moves.join(', ')}. That move's own type, accuracy and effects count.`,
	},
	head: {
		name: 'Head', type: 'Flying', category: 'Physical', basePower: 0, accuracy: 30, pp: 5, noPPBoosts: true,
		flags: { contact: 1, protect: 1, mirror: 1 },
		ohko: true,
		shortDesc: 'One-hit KO. With No Guard it never misses.',
		desc: "The target faints if this hits, unless its level is higher or it can't be knocked out in one hit. With No Guard it always hits.",
	},
	triphazard: {
		name: 'Trip Hazard', type: 'Rock', category: 'Status', basePower: 0, accuracy: true, pp: 10,
		flags: { reflectable: 1, mustpressure: 1 },
		onHitSide(side, source, move) {
			let set = false;
			for (const hazard of ['stealthrock', 'stickyweb', 'toxicspikes', 'spikes']) {
				if (!side.sideConditions[hazard] && side.addSideCondition(hazard, source, move)) set = true;
			}
			return set;
		},
		target: 'foeSide',
		shortDesc: 'Sets Stealth Rock, Sticky Web, Toxic Spikes and Spikes, one layer each.',
		desc: "Sets Stealth Rock, Sticky Web, one layer of Toxic Spikes and one layer of Spikes on the foe's side. What is there already stays as it is. Fails if all of them are.",
	},
};

/** The Merchant's, as it is in RP. */
MOVES.merchantscall = rp.merchantscall;
/**
 * Samantha's own, the cheap version. In games of the bot in which one side alone has Samantha at Home, that side won 92% with
 * the real ones (250 and 200 power, all of the HP back), whatever the stats were, and about half with these.
 */
MOVES.queenbeamathome = {
	...rp.queenbeam, name: 'Queen Beam at Home', basePower: 125, pp: 10,
	shortDesc: rp.queenbeam.shortDesc, desc: rp.queenbeam.desc,
};
MOVES.queensblitzathome = {
	...rp.queensblitz, name: "Queen's Blitz at Home", basePower: 60,
	// (RP's looks for its own name.)
	beforeTurnCallback(pokemon) {
		for (const action of this.queue.list) {
			if (action.choice === 'move' && action.pokemon === pokemon && action.move && action.move.id === 'queensblitzathome') action.order = 102;
		}
		this.queue.sort();
	},
	desc: rp.queensblitz.desc,
};
MOVES.queenshealathome = {
	name: "Queen's Heal at Home", type: rp.queensheal.type, category: 'Status', basePower: 0, accuracy: true, pp: 10, priority: 0,
	flags: { snatch: 1, heal: 1, metronome: 1 },
	onHit(target) {
		const healed = this.heal(Math.ceil(target.maxhp / 2), target, target);
		return target.cureStatus() || healed || null;
	},
	target: 'self',
	shortDesc: 'Heals the user by 1/2 of its max HP and cures its status.',
	desc: "The user restores 1/2 of its maximum HP and is cured of its status condition. The real Queen's Heal restores everything.",
};
const FROM_RP = ['merchantscall', 'norefunds', 'brokenpact'];

const ITEMS = Items => ({
	brokenpact: rp.brokenpact,
	merchantite: {
		name: 'Merchantite', spritenum: Items.charizarditex.spritenum,
		megaStone: { Infernape: MERCHANT.name }, itemUser: ['Infernape'],
		onTakeItem(item, source) {
			return ![CAST.epic.species, MERCHANT.name].includes(source.baseSpecies.name);
		},
		shortDesc: `If held by an Infernape, it Mega Evolves into ${MERCHANT.name}.`,
		desc: `If held by an Infernape, this item allows it to Mega Evolve in battle, into ${MERCHANT.name}.`,
	},
});

const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const spread = numbers => Object.fromEntries(STATS.map((stat, i) => [stat, numbers[i]]));
/**
 * In the shape of a ruleset's json. `own`: its own Pokemon, each made from an official one; `species`: what is
 * different in the official ones; `learnsets`: the signature moves.
 */
function data() {
	const own = {}, species = {}, learnsets = {};
	for (const { as, species: from, types, stats, ability, signature = [] } of [...Object.values(CAST), ...[MERCHANT, BIG_CHEESE].map(mega => ({ ...mega, as: mega.name }))]) {
		const row = { ...(types ? { types } : {}), ...(stats ? { baseStats: spread(stats) } : {}), ...(ability ? { abilities: { 0: ability } } : {}) };
		learnsets[toID(as || from)] = [signature.map(toID).join(' ')];
		if (!as) { species[toID(from)] = row; continue; }
		const forme = as.startsWith(`${from}-`) ? as.slice(from.length + 1) : '';
		own[toID(as)] = [toID(from), { name: as, baseSpecies: forme ? from : as, forme, ...row, ...(as === MERCHANT.name ? { requiredItem: 'Merchantite', battleOnly: CAST.epic.species } : {}) }];
	}
	for (const { species: from, sold } of Object.values(CAST)) {
		if (!sold) continue;
		const { isNonstandard, tier, ...forme } = rp[toID(sold)];
		own[toID(sold)] = [toID(from), { ...forme, evos: undefined }];
		learnsets[toID(sold)] = learnsets[toID(from)];
	}
	const megas = Object.values(CAST).flatMap(one => (one.mega ? [toID(one.mega)] : []));
	return { tiers: { MTDL: [...new Set([...Object.keys(own), ...Object.keys(species), ...megas])].join(' ') }, own, species, learnsets, moves: {} };
}

/** Laid over the mod's tables once the rest is in them. */
function patch({ Abilities, Moves, Pokedex, FormatsData }) {
	// Eviolite asks whether there is somebody to evolve into: Crobat, Leavanny and Ferrothorn are there, if only for that.
	for (const { species } of Object.values(CAST)) {
		for (const evo of (Pokedex[toID(species)].evos || []).map(toID)) FormatsData[evo] = { tier: 'Illegal', doublesTier: 'Illegal', natDexTier: 'Illegal' };
	}
	const { onBeforeSwitchIn, onDamagingHit, onEnd, onFaint, flags } = Abilities.illusion;
	Abilities.larpbond = { ...Abilities.larpbond, onBeforeSwitchIn, onDamagingHit, onEnd, onFaint, flags };
	Abilities.wanderingspirit = { ...Abilities.wanderingspirit, onDamagingHit: every.wanderingSpirit(Abilities.wanderingspirit.onDamagingHit) };
	Abilities.merchantdeal = { ...Abilities.moldbreaker, ...Abilities.merchantdeal };
	// Mega Sol is sun enough for Harvest, whatever W Seed's own Cloud Nine makes of the weather (the owner, 31 Dec 2026).
	const { onResidual: harvest } = Abilities.harvest;
	Abilities.harvest = {
		...Abilities.harvest,
		onResidual(pokemon) {
			if (!pokemon.hasAbility('megasol')) return harvest.call(this, pokemon);
			if (!pokemon.hp || pokemon.item || !this.dex.items.get(pokemon.lastItem).isBerry) return;
			pokemon.setItem(pokemon.lastItem);
			pokemon.lastItem = '';
			this.add('-item', pokemon, pokemon.getItem(), '[from] ability: Harvest');
		},
	};
	// One aura at a time, of whichever ability: each asks whether another one is at work already.
	const aura = {
		onAnyBasePowerPriority: Abilities.fairyaura.onAnyBasePowerPriority,
		onAnyBasePower(basePower, source, target, move) {
			if (target === source || move.category === 'Status' || move.type !== 'Fairy') return;
			const holder = this.effectState.target;
			if (!move.auraBooster || !move.auraBooster.hasAbility(['fairyaura', 'eternalaura'])) move.auraBooster = holder;
			if (move.auraBooster === holder) return this.chainModify([move.hasAuraBreak ? 3072 : 5448, 4096]);
		},
	};
	Abilities.fairyaura = { ...Abilities.fairyaura, ...aura };
	Abilities.eternalaura = { ...Abilities.eternalaura, ...aura, onDamage: Abilities.magicguard.onDamage, flags: {} };
	const { rating, num, name, desc, shortDesc, ...bubble } = Abilities.waterbubble;
	Abilities.embodyaspect = { ...bubble, ...Abilities.embodyaspect, onUpdate(pokemon) {
		bubble.onUpdate.call(this, pokemon);
		const caught = ['attract', 'taunt', 'encore', 'torment', 'disable', 'healblock'].filter(what => pokemon.volatiles[what]);
		if (!caught.length || pokemon.m.herbUsed) return;
		pokemon.m.herbUsed = true;
		this.add('-activate', pokemon, 'ability: Embody Aspect');
		for (const what of caught) pokemon.removeVolatile(what);
	} };
	Abilities.merchantsynthesis = { ...Abilities.merchantsynthesis, condition: {
		...Abilities.protosynthesis.condition,
		onStart(pokemon) {
			this.effectState.bestStat = pokemon.getBestStat(false, true);
			this.add('-ability', pokemon, 'Merchantsynthesis');
			this.add('-start', pokemon, `protosynthesis${this.effectState.bestStat}`);
		},
		onEnd(pokemon) {
			this.add('-end', pokemon, 'Protosynthesis', '[silent]');
		},
	} };
	// Whoever is seeded pays even if there is nobody left to get it, as when Cheese fell that turn.
	const seed = Moves.leechseed.condition;
	Moves.leechseed = { ...Moves.leechseed, condition: { ...seed, onResidual(pokemon) {
		const eater = this.getAtSlot(pokemon.volatiles['leechseed'].sourceSlot);
		if (eater && !eater.fainted && eater.hp > 0) return seed.onResidual.call(this, pokemon);
		this.damage(pokemon.baseMaxhp / 8, pokemon, this.effectState.source);
	} } };
	Moves.makeitrain = { ...Moves.makeitrain, onTryMove(source) {
		if (personOf(source) === CAST.toast) say(this, source.name, `${address(this)}, is that you?`);
	} };
}

/** The random teams: six of the cast, one of each. Found by the mod's name (scripts/setup-config.js). */
class Teams {
	constructor(format, seed) {
		this.setSeed(seed);
	}
	setSeed(seed) {
		this.prng = require('../../sim/prng').PRNG.get(seed);
	}
	/** One person's set. Of each choice of moves, one it hasn't got. */
	set(id) {
		const { as, species, name = as || species, item, nature, evs, tera, signature = [], moves, level = 100 } = CAST[id];
		const { ability = require('../../sim/dex').Dex.species.get(species).abilities[0] } = CAST[id];
		const pick = text => this.prng.sample(list(text));
		const known = [...signature];
		for (const slot of moves) known.push(this.prng.sample(list(slot).filter(move => !known.includes(move))));
		return {
			name, species: as || species, gender: '', ability, item: pick(item), moves: known, nature: pick(nature), evs: spread(evs),
			ivs: spread([31, 31, 31, 31, 31, 31]), level, happiness: 255, shiny: false, teraType: pick(tera),
		};
	}
	getTeam() {
		const cast = Object.keys(CAST).filter(id => !CAST[id].off);
		this.prng.shuffle(cast);
		return cast.slice(0, 6).map(id => this.set(id));
	}
}

/**
 * Whose cry its own Pokemon have, and whose picture as long as they have none. To give one its own, put three files
 * into client/sprites/partner/ and run scripts/build-partner.js: <id>.png, <id>-back.png and <id>-icon.png (40x30).
 * SIZES: how wide the first two are drawn in a battle, in pixels, if not at 96 (Showdown's own small ones are about 60).
 */
const LOOKS = { samanthaathome: 'Grimmsnarl', gougingfiremerchant: 'Gouging Fire', swadlooneternal: 'Swadloon', liepardmega: 'Liepard' };
const SIZES = { swadlooneternal: 64, liepardmega: 110 };
/**
 * Official Pokemon that look otherwise in this format only, in a battle: [file, width, height, how much lower it is drawn, for the feet to be where the animated one's are].
 * The files are <file>.png and <file>-back.png, in client/sprites/partner/. Justin's Zoroark has a balloon.
 */
const SKINS = { zoroarkhisui: ['mtdl-justin', 128, 108, 20] };
/** Official moves whose animations they have. */
const LIKE = {
	weightedswing: 'hammerarm', prog: 'originpulse', larpbeam: 'moongeistbeam', foxmonkey: 'flashcannon', letsmerchant: 'dragondance', soggytoast: 'aquajet', houseodds: 'gunkshot',
	queenbeamathome: 'moonblast', queensblitzathome: 'suckerpunch', queenshealathome: 'moonlight',
	extracheese: 'leechseed', cheeserind: 'protect', didyouknow: 'hydrocannon', baxshot: 'icebeam', uhhidk: 'metronome', head: 'headsmash', triphazard: 'stealthrock',
};
/** Those whose animation is so many times as big. */
const BIGGER = { baxshot: 2 };
/** Whom the client calls something else than the log does: a forme's id and its name. */
const NAMES = Object.fromEntries(Object.values(CAST).filter(one => one.megaName).map(one => [toID(one.mega), one.megaName]));
/** What Mega Evolution is called here: on the button, and in the battle's log. */
const MEGA = ['Rank Up', 'ranked up'];
/** A sound a move is heard with: somebody's cry, or a file of ours ('audio/larpbeam.mp3', under client/). */
const SOUNDS = { larpbeam: { cry: 'Zoroark-Hisui' } };
/** What the battle says of them (the client's text files' keys). */
const TEXT = {
	eternalaura: { start: '  {POKEMON} is radiating an eternal aura!' },
	merchantdeal: { start: '  {POKEMON} breaks the mold!' },
	bubblebath: { activate: '  {POKEMON} washed it all off!' },
	embodyaspect: { activate: '  {POKEMON} ate its herb and shook it all off!' },
};

module.exports = { CAST, FROM_RP, MERCHANT, BIG_CHEESE, ACTIONS, ABILITIES, MOVES, ITEMS, IDK, FACTS, FORMAT, LOOKS, SIZES, SKINS, LIKE, BIGGER, NAMES, MEGA, SOUNDS, TEXT, Teams, data, patch, address, isEpic, POKEMON: every.POKEMON, FIELD: every.FIELD, BATTLE: every.BATTLE };
