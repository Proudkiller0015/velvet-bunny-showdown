'use strict';
/**
 * The bot's damage with this server's own abilities, against the battle's own (the owner, 31 Dec 2026: "might wanna
 * fix the calc" - it clicked Energy Ball into Bedrock Core three turns running, reading 80% where 39% was).
 *
 *   node test/own-abilities.test.js      (after `npm run setup`)
 */
const assert = require('assert');
const { Battle, Dex, Teams } = require('pokemon-showdown');
const calc = require('@smogon/calc');
const { BattleAI } = require('../src/ai');
const { BattleState } = require('../src/battle');

const FORMAT = 'gen9rpag';
const dex = Dex.forFormat(FORMAT);
const EVS = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const mon = (species, ability) => ({ name: species, species, ability, item: '', nature: 'Serious', evs: EVS, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, level: 100, moves: ['splash'] });
/** What the battle makes of a hit, the highest roll. */
function inBattle(from, to, name) {
	const b = new Battle({ formatid: FORMAT, seed: [1, 2, 3, 4], p1: { name: 'A', team: Teams.pack([mon(...from)]) }, p2: { name: 'B', team: Teams.pack([mon(...to)]) } });
	b.makeChoices();
	b.field.clearWeather(); b.field.clearTerrain();
	const [a, d] = [b.p1.active[0], b.p2.active[0]];
	a.boosts = { ...a.boosts, atk: 0, spa: 0 }; d.boosts = { ...d.boosts, atk: 0, spa: 0 };
	a.setStatus(''); d.setStatus(''); a.clearStatus(); d.clearStatus();
	const move = b.dex.getActiveMove(name);
	b.setActiveMove(move, a, d);
	b.singleEvent('ModifyType', a.getAbility(), a.abilityState, a, d, move, move);
	if (from[1] === 'Desert Song') b.singleEvent('ModifyMove', a.getAbility(), a.abilityState, a, d, move, move); // its STAB for Ground moves
	move.willCrit = false;
	b.randomizer = n => n;
	return b.actions.getDamage(a, d, move) || 0;
}
const ai = new BattleAI();
ai.setFormat(FORMAT);
const gen = calc.Generations.get(9);
function byBot(from, to, name) {
	const make = ([species, ability]) => new calc.Pokemon(gen, species, { ability, nature: 'Serious', evs: EVS });
	return ai.damagePct(gen, make(from), make(to), name, new calc.Field());
}

const { OWN_HIT, OWN_TAKEN } = BattleAI;
const MOVES = ['Energy Ball', 'Leaf Blade', 'Surf', 'Flamethrower', 'Fire Punch', 'Close Combat', 'Aura Sphere', 'Stone Edge', 'Earthquake', 'Crunch', 'Psychic', 'Moonblast', 'Iron Head', 'Sludge Bomb', 'Dragon Claw', 'Ice Beam'];
let checked = 0;
const wrong = [];
for (const [table, hitting] of [[OWN_HIT, true], [OWN_TAKEN, false]]) {
	for (const ability of Object.keys(table)) {
		assert(dex.abilities.get(ability).exists, `${ability} exists`);
		// Mew and a slower one, a faster one, a Dragon: what the abilities look at.
		for (const other of ['Slowbro', 'Regirock', 'Garchomp', 'Jolteon']) {
			for (const move of MOVES) {
				const one = a => (hitting ? [['Mew', a], [other, 'Run Away']] : [[other, 'Run Away'], ['Tyranitar', a]]);
				const [real, plain] = [inBattle(...one(ability), move), inBattle(...one('Run Away'), move)];
				if (!plain) continue;
				const ratio = byBot(...one(ability), move) / byBot(...one('Run Away'), move);
				checked++;
				// (A small hit is off by its rounding: two HP either way.)
				if (Math.abs(ratio * plain - real) > Math.max(2, 0.04 * real)) wrong.push(`${ability} ${hitting ? 'hits' : 'hit by'} ${other} ${move}: bot x${ratio.toFixed(2)}, battle x${(real / plain).toFixed(2)}`);
			}
		}
	}
}
console.log(`${checked} hits held against the battle, ${wrong.length} wrong`);
if (wrong.length) console.log(wrong.slice(0, 40).join('\n'));
assert(!wrong.length);

// Snow Stalker: 1.3x on everything, in snow only.
for (const weather of ['Snow', undefined]) {
	const hit = ability => ai.damagePct(gen, ...[['Weavile', ability], ['Regirock', 'Run Away']].map(([s, a]) => new calc.Pokemon(gen, s, { ability: a, nature: 'Serious', evs: EVS })), 'Knock Off', new calc.Field({ weather }));
	const ratio = hit('Snow Stalker') / hit('Run Away');
	assert(Math.abs(ratio - (weather ? 1.3 : 1)) < 0.03, `Snow Stalker in ${weather || 'no weather'}: x${ratio.toFixed(2)}`);
}

// A move this server gave another power is read at that power, and at its own in the official formats.
for (const move of ['Dragon Pulse', 'Dragon Rush', 'First Impression', 'Beak Blast', 'Gear Grind']) {
	const from = ['Mew', 'Run Away'], to = ['Regirock', 'Run Away'];
	const real = inBattle(from, to, move), bot = byBot(from, to, move) * new calc.Pokemon(gen, 'Regirock', { evs: EVS }).maxHP() / 100;
	assert(Math.abs(bot / (move === 'Gear Grind' ? 2 : 1) - real * 0.925) <= Math.max(3, real * 0.04), `${move}: bot ${bot.toFixed(0)}, battle ${real}`);
}
// Every hit of a move that has more than one counts.
for (const [move, hits] of [['Dragon Darts', 2], ['Surging Strikes', 3], ['Triple Axel', 3], ['Bullet Seed', 3]]) {
	const [a, d] = ['Mew', 'Regirock'].map(s => new calc.Pokemon(gen, s, { ability: 'Run Away', nature: 'Serious', evs: EVS }));
	const result = calc.calculate(gen, a, d, new calc.Move(gen, move));
	assert.strictEqual(result.damage.length, hits, `${move} is ${hits} lists`);
	const mid = result.range().reduce((x, y) => x + y) / 2, bot = ai.damagePct(gen, a, d, move, new calc.Field()) * d.maxHP() / 100;
	assert(Math.abs(bot - mid) <= 3, `${move}: bot ${bot.toFixed(0)}, really ${mid}`);
}
ai.setFormat('gen9ou');
const official = byBot(['Mew', 'Run Away'], ['Regirock', 'Run Away'], 'Dragon Pulse');
ai.setFormat(FORMAT);
assert(Math.abs(byBot(['Mew', 'Run Away'], ['Regirock', 'Run Away'], 'Dragon Pulse') / official - 100 / 85) < 0.03, 'official formats keep the official power');

// Mega Flygon Y's Desert Song: Normal moves are Ground at 1.1x, Ground gets STAB, what is resisted counts double.
for (const other of ['Slowbro', 'Regirock', 'Breloom', 'Gengar', 'Skarmory', 'Flygon']) {
	for (const move of ['Boomburst', 'Earth Power', 'Hyper Voice', 'Bug Buzz', 'Fire Blast', 'Dragon Pulse', 'Giga Drain']) {
		const real = inBattle(['Flygon-Mega-Y', 'Desert Song'], [other, 'Run Away'], move);
		const mega = dex.species.get('Flygon-Mega-Y');
		const from = new calc.Pokemon(gen, 'Flygon', { ability: 'Desert Song', nature: 'Serious', evs: EVS, overrides: { types: mega.types, baseStats: mega.baseStats } });
		const to = new calc.Pokemon(gen, other, { ability: 'Run Away', nature: 'Serious', evs: EVS });
		const bot = ai.damagePct(gen, from, to, move, new calc.Field()) * to.maxHP() / 100;
		// The battle gives its highest roll, the bot the average of them (0.925 of it).
		assert(Math.abs(bot - real * 0.925) <= Math.max(3, real * 0.04), `Desert Song ${move} into ${other}: bot ${bot.toFixed(0)}, battle ${real}`);
	}
}

// Dragonize: into a Steel type and a Dragon, where the type decides.
for (const other of ['Regirock', 'Registeel', 'Garchomp', 'Gengar']) {
	const real = inBattle(['Mew', 'Dragonize'], [other, 'Run Away'], 'Hyper Voice'), bot = byBot(['Mew', 'Dragonize'], [other, 'Run Away'], 'Hyper Voice') * new calc.Pokemon(gen, other, { evs: EVS }).maxHP() / 100;
	assert(Math.abs(bot - real * 0.925) <= Math.max(3, real * 0.04), `Dragonize Hyper Voice into ${other}: bot ${bot.toFixed(0)}, battle ${real}`);
}

// Mold Breaker goes past them, Regigigas's own kind too.
for (const breaker of ['Mold Breaker', 'Colossus Unbound']) {
	const past = byBot(['Mew', breaker], ['Regirock', 'Bedrock Core'], 'Energy Ball') / byBot(['Mew', breaker], ['Regirock', 'Run Away'], 'Energy Ball');
	assert(Math.abs(past - 1) < 0.01, `${breaker} ignores Bedrock Core`);
}

// Our own Trace says what the foe has; before that, an RP Regirock is taken to have what this server gave it.
const state = new BattleState('test');
state.myPlayer = 'p1'; state.gen = 9;
for (const line of ['|player|p1|Bot|1|', '|player|p2|Them|1|', '|switch|p1a: Alakazam|Alakazam-Mega, L100|251/251', '|switch|p2a: Regirock|Regirock, L100|100/100']) state.line(line.slice(1).split('|'));
const foe = () => Object.values(state.opponent).find(Boolean);
const mega = new calc.Pokemon(gen, 'Alakazam-Mega', { ability: 'Trace', nature: 'Timid', evs: { spa: 252 } });
const guessed = ai.damageToFoe(gen, mega, foe(), 'Energy Ball', new calc.Field());
assert(guessed < 65, `an unknown Regirock: ${guessed.toFixed(0)}%`);
state.line('-ability|p1a: Alakazam|Bedrock Core|Trace|[from] ability: Trace|[of] p2a: Regirock'.split('|'));
assert.strictEqual(foe().ability, 'Bedrock Core', 'Trace tells');
const best = ['Energy Ball', 'Psychic', 'Focus Blast', 'Shadow Ball'].map(m => [m, Math.round(ai.damageToFoe(gen, mega, foe(), m, new calc.Field()))]);
console.log('Mega Alakazam into Regirock:', best.map(x => x.join(' ')).join(', '), `(before Trace: Energy Ball ${Math.round(guessed)})`);
assert(best[0][1] < best[1][1], 'Psychic is better than Energy Ball');
console.log('own abilities: all checks passed');
