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
const { parts: queen } = require('./abilities.js');
const rp = require('./moves.js').Moves;
const every = require('./every-ability.js');

const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const list = text => (text ? text.split(' / ') : []);

/**
 * species   whose stats, types and movepool it has. `as`: a Pokemon of its own by this name, made from that one.
 * stats     base stats (HP, Atk, Def, SpA, SpD, Spe), where they aren't the official ones
 * item, tera, nature     one of these, "a / b"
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
		name: 'Samantha at Home', as: 'Samantha at Home', species: 'Grimmsnarl', stats: [120, 120, 120, 120, 120, 120],
		ability: 'Queen Wrath at Home', item: 'Leftovers', nature: 'Adamant', evs: [0, 252, 4, 0, 0, 252], tera: 'Dark / Fairy',
		signature: ['Weighted Swing', 'Queen Beam', "Queen's Blitz", "Queen's Heal"], moves: [],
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
		ability: 'Good as Gold', item: 'Leftovers / Air Balloon', nature: 'Timid', evs: [0, 0, 4, 252, 0, 252], tera: 'Steel / Ghost / Fighting',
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
		name: 'Cheese', species: 'Liepard',
		ability: 'Cheese Strat', item: 'Leftovers', nature: 'Jolly', evs: [252, 0, 4, 0, 0, 252], tera: 'Steel / Poison / Ghost',
		signature: ['Extra Cheese'], moves: ['Knock Off / Foul Play', 'Substitute / Thunder Wave', 'Encore / U-turn / Play Rough'],
		enter: 'It is not cheese, it is a strategy.', faint: 'Fine. It was cheese.',
	},
	v2: {
		name: 'V2', as: 'Swadloon-Partner', species: 'Swadloon', stats: [75, 83, 110, 70, 100, 52],
		ability: 'Version 2.0', item: 'Eviolite', nature: 'Modest / Bold', evs: [252, 0, 4, 252, 0, 0], tera: 'Psychic / Steel / Water',
		signature: ['Patch Notes'], moves: ['Bug Buzz / Energy Ball', 'Calm Mind', 'Giga Drain / Synthesis / Sticky Web'],
		enter: 'Version 1.0, stable release.', faint: 'End of support.',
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
		name: "Toast's Araquanid", species: 'Araquanid',
		ability: 'Embody Aspect', item: 'Focus Sash', nature: 'Adamant', evs: [252, 252, 0, 0, 4, 0], tera: 'Water / Steel / Fairy',
		moves: ['Sticky Web', 'Liquidation', 'Leech Life / Lunge', 'Mirror Coat / Crunch / Poison Jab / Toxic'],
		enter: 'Sash on, herb packed.', faint: 'Mind the web.',
	},
	wseed: {
		// Justin's second.
		name: 'W Seed', species: 'Ferroseed',
		ability: 'Every Ability', item: 'Eviolite', nature: 'Impish / Careful', evs: [252, 0, 128, 0, 128, 0], tera: 'Water / Fairy / Ghost',
		signature: ['Metronome'], moves: ['Leech Seed / Thunder Wave', 'Knock Off / Gyro Ball / Seed Bomb', 'Stealth Rock / Spikes / Protect'],
		enter: 'Just a seed. Do not read the ability.', faint: 'One ability short.',
	},
};
/** What Epic turns into: Gouging Fire with 100 more. */
const MERCHANT = { name: 'Gouging Fire-Merchant', species: 'Gouging Fire', stats: [105, 145, 131, 75, 103, 131], ability: 'Merchantsynthesis' };
/** What V2 turns into. */
const SECOND = 'Reuniclus';

/** What somebody says, in the chat. */
const say = (battle, name, line) => battle.add('c', `•${name}`, line);
const personOf = pokemon => Object.values(CAST).find(({ name }) => name && name === pokemon.name);
/** What everybody says when they come in and when they faint. A disguise says the line of whom it looks like. */
const FORMAT = {
	onSwitchInPriority: 100,
	onSwitchIn(pokemon) {
		const person = personOf(pokemon.illusion || pokemon);
		if (person) say(this, person.name, person.enter);
	},
	onFaint(pokemon) {
		const person = personOf(pokemon);
		if (person) say(this, person.name, person.faint);
	},
};

/** Whether this attack is one Larp Bond punishes: it has no effect on whom it is used on, by type. */
const fellFor = (target, move) => move.category !== 'Status' && !target.runImmunity(move);
/** What Larp Bond does to who used it. */
function larp(battle, target, source, effect) {
	battle.add('-immune', target);
	if (target.illusion) battle.singleEvent('End', battle.dex.abilities.get('illusion'), target.abilityState, target, source);
	battle.add('-ability', target, 'Larp Bond');
	battle.add('-message', `${source.name} fell for the larp!`);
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
		...queen.firstAlways,
		onTryHit: queen.chainTryHit(queen.goodAsGold('Queen Wrath at Home'), queen.ignoreOhko('Queen Wrath at Home')),
		...queen.untrappable,
		flags: { cantsuppress: 1, failskillswap: 1, failroleplay: 1, noentrain: 1, noreceiver: 1, notrace: 1 },
		rating: 5,
		shortDesc: 'Halves damage at full HP. Only attacks hurt it. No status moves, stat drops or priority against it.',
		desc: "Samantha's Queen Wrath without the doubled attacks and the second hit. At full HP it takes half damage and survives any one hit, one-hit KO moves included. Only attacks damage it. Other Pokemon's status moves and priority moves do nothing to it, its stats can't be lowered and it can't be trapped. It moves first within its priority bracket. Its moves ignore abilities, and its contact moves go through Protect.",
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
	// (Protosynthesis's own effect, always on: `patch`.)
	merchantsynthesis: {
		name: 'Merchantsynthesis',
		onStart(pokemon) {
			pokemon.addVolatile('merchantsynthesis');
		},
		onEnd(pokemon) {
			pokemon.removeVolatile('merchantsynthesis');
		},
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, notransform: 1 },
		rating: 4,
		shortDesc: 'Protosynthesis that is always on: its highest stat is 1.3x, or 1.5x if it is Speed.',
		desc: "This Pokemon's highest stat, stat changes included, is 1.3 times as high, or 1.5 times if it is Speed. It needs neither sun nor Booster Energy.",
	},
	// (Water Bubble's own handlers: `patch`. None of Ogerpon's four, which are "Embody Aspect (Teal)" and so on.)
	embodyaspect: {
		name: 'Embody Aspect',
		rating: 5,
		shortDesc: 'Water Bubble, and a built-in Mental Herb that works once per battle.',
		desc: "Water Bubble: this Pokemon's Water moves have double power, Fire moves do half damage to it and it can't be burned. The first time in a battle that it is under Attract, Disable, Encore, Heal Block, Taunt or Torment, it is cured of all of them at once.",
	},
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
	version20: {
		name: 'Version 2.0',
		onDamagePriority: -40, // after everything that lowers the damage
		onDamage(damage, target) {
			const { updating } = this.effectState;
			if (damage < target.hp || target.transformed || (target.m.version2 && !updating)) return;
			if (!updating) this.add('-activate', target, 'ability: Version 2.0');
			this.effectState.updating = target.m.version2 = true;
			return target.hp - 1;
		},
		onUpdate(pokemon) {
			if (!this.effectState.updating || !pokemon.hp) return;
			this.effectState.updating = false;
			say(this, pokemon.name, 'Version 2.0 is out now.');
			pokemon.formeChange(SECOND, this.effect, true, '1');
			pokemon.hp = Math.max(1, Math.floor(pokemon.maxhp / 2));
			this.add('-heal', pokemon, pokemon.getHealth, '[silent]');
			this.add('-ability', pokemon, pokemon.getAbility().name);
		},
		flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1, notransform: 1 },
		rating: 5,
		shortDesc: `When damage would make it faint, it becomes ${SECOND} at half its HP instead. Once per battle.`,
		desc: `Once per battle, when damage would make this Pokemon faint, it turns into a ${SECOND} with Magic Guard and half its HP instead, and stays one. What makes it faint without damage, such as Perish Song, is not stopped.`,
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
		name: 'Prog?', type: 'Water', category: 'Special', basePower: 40, accuracy: 100, pp: 15,
		flags: { protect: 1, mirror: 1 },
		basePowerCallback(pokemon, target, move) {
			pokemon.addVolatile('prog');
			return Math.min(200, move.basePower * pokemon.volatiles['prog'].uses);
		},
		condition: {
			duration: 2,
			onStart() {
				this.effectState.uses = 1;
			},
			onRestart() {
				this.effectState.uses++;
				this.effectState.duration = 2;
			},
		},
		shortDesc: 'Power 40, then 80, 120, 160 and 200 when used several turns in a row.',
		desc: 'This move has 40 power, and 40 more for each turn in a row in which the user has hit with it, up to 200.',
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
	extracheese: {
		name: 'Extra Cheese', type: 'Grass', category: 'Status', basePower: 0, accuracy: 100, pp: 15,
		flags: { protect: 1, reflectable: 1, mirror: 1 },
		onHit(target, source, move) {
			const taunted = target.addVolatile('taunt', source, move);
			const seeded = !target.hasType('Grass') && target.addVolatile('leechseed', source, move);
			return taunted || seeded ? undefined : false;
		},
		shortDesc: 'Taunt and Leech Seed in one.',
		desc: "The target can't use status moves for 3 turns, and loses 1/8 of its maximum HP to the user each turn until it leaves. Grass types can't be seeded.",
	},
	patchnotes: {
		name: 'Patch Notes', type: 'Psychic', category: 'Special', basePower: 90, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		self: {
			onHit(pokemon) {
				pokemon.cureStatus();
				const fixed = {};
				for (const stat in pokemon.boosts) if (pokemon.boosts[stat] < 0) fixed[stat] = 0;
				if (!Object.keys(fixed).length) return;
				pokemon.setBoost(fixed);
				this.add('-clearnegativeboost', pokemon);
			},
		},
		shortDesc: "Cures the user's status and undoes its lowered stats.",
		desc: "After the hit, the user's burn, poison, paralysis, sleep or freeze is cured, and its lowered stats are back to normal.",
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

/** Samantha's own, as they are in RP. */
const FROM_RP = ['queenbeam', 'queensblitz', 'queensheal'];
for (const id of FROM_RP) MOVES[id] = rp[id];

const ITEMS = Items => ({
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
	for (const { as, species: from, stats, ability, signature = [] } of [...Object.values(CAST), { ...MERCHANT, as: MERCHANT.name }]) {
		const row = { ...(stats ? { baseStats: spread(stats) } : {}), ...(ability ? { abilities: { 0: ability } } : {}) };
		learnsets[toID(as || from)] = [signature.map(toID).join(' ')];
		if (!as) { species[toID(from)] = row; continue; }
		const forme = as.startsWith(`${from}-`) ? as.slice(from.length + 1) : '';
		own[toID(as)] = [toID(from), { name: as, baseSpecies: forme ? from : as, forme, ...row, ...(as === MERCHANT.name ? { requiredItem: 'Merchantite', battleOnly: CAST.epic.species } : {}) }];
	}
	return { tiers: { MTDL: [...Object.keys(own), ...Object.keys(species), toID(SECOND)].join(' ') }, own, species, learnsets, moves: {} };
}

/** Laid over the mod's tables once the rest is in them. */
function patch({ Abilities, Moves, Pokedex, FormatsData }) {
	// Eviolite asks whether there is somebody to evolve into: Crobat and Leavanny are there, if only for that.
	for (const { species } of Object.values(CAST)) {
		for (const evo of (Pokedex[toID(species)].evos || []).map(toID)) FormatsData[evo] = { tier: 'Illegal', doublesTier: 'Illegal', natDexTier: 'Illegal' };
	}
	const { onBeforeSwitchIn, onDamagingHit, onEnd, onFaint, flags } = Abilities.illusion;
	Abilities.larpbond = { ...Abilities.larpbond, onBeforeSwitchIn, onDamagingHit, onEnd, onFaint, flags };
	Abilities.wanderingspirit = { ...Abilities.wanderingspirit, onDamagingHit: every.wanderingSpirit(Abilities.wanderingspirit.onDamagingHit) };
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
		const { as, species, name = as || species, item, nature, evs, tera, signature = [], moves } = CAST[id];
		const { ability = require('../../sim/dex').Dex.species.get(species).abilities[0] } = CAST[id];
		const pick = text => this.prng.sample(list(text));
		const known = [...signature];
		for (const slot of moves) known.push(this.prng.sample(list(slot).filter(move => !known.includes(move))));
		return {
			name, species: as || species, gender: '', ability, item: pick(item), moves: known, nature: pick(nature), evs: spread(evs),
			ivs: spread([31, 31, 31, 31, 31, 31]), level: 100, happiness: 255, shiny: false, teraType: pick(tera),
		};
	}
	getTeam() {
		const cast = Object.keys(CAST).filter(id => !CAST[id].off);
		this.prng.shuffle(cast);
		return cast.slice(0, 6).map(id => this.set(id));
	}
}

/** Whose picture its own Pokemon have, until they have one (client/sprites/partner/<id>.png, <id>-back.png and <id>-icon.png). */
const LOOKS = { samanthaathome: 'Grimmsnarl', gougingfiremerchant: 'Gouging Fire', swadloonpartner: 'Swadloon' };
/** Official moves whose animations they have. */
const LIKE = {
	weightedswing: 'hammerarm', prog: 'originpulse', larpbeam: 'moongeistbeam', foxmonkey: 'flashcannon', letsmerchant: 'dragondance', houseodds: 'gunkshot',
	queenbeam: 'moonblast', queensblitz: 'suckerpunch', queensheal: 'moonlight',
	extracheese: 'leechseed', patchnotes: 'psychic', uhhidk: 'metronome', head: 'headsmash', triphazard: 'stealthrock',
};
/** A sound a move is heard with: somebody's cry, or a file of ours ('audio/larpbeam.mp3', under client/). */
const SOUNDS = { larpbeam: { cry: 'Zoroark-Hisui' } };
/** What the battle says of them (the client's text files' keys). */
const TEXT = {
	version20: { activate: '  [POKEMON] is being updated!' },
	embodyaspect: { activate: '  [POKEMON] ate its herb and shook it all off!' },
};

module.exports = { CAST, FROM_RP, MERCHANT, ABILITIES, MOVES, ITEMS, IDK, FORMAT, LOOKS, LIKE, SOUNDS, TEXT, Teams, data, patch, address, isEpic, POKEMON: every.POKEMON, FIELD: every.FIELD, BATTLE: every.BATTLE };
