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
