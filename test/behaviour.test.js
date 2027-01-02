'use strict';
/**
 * Behaviour tests: the specific judgements the AI is supposed to make.
 * Win rate alone cannot tell us whether it set up for the right reason.
 */

const { BattleAI } = require('../src/ai');
const { BattleState } = require('../src/battle');

let pass = 0, fail = 0;
function check(name, got, want) {
	const ok = typeof want === 'function' ? want(got) : got === want;
	if (ok) { pass++; console.log(`  ok   ${name}`); }
	else { fail++; console.log(`  FAIL ${name} -> got ${JSON.stringify(got)}`); }
}

/** Build a request/state pair for a one-on-one situation. */
/*
 * The Pokemon's real numbers, not 100 HP behind 200 of everything.
 *
 * The flat stats made every hit read as lethal, which sends the AI down its
 * "this is the last turn" path and flattens every score to the same number - so
 * a test would fail while the rule under test was working perfectly. Level 100,
 * a neutral nature and the spread the AI itself assumes for an opponent.
 */
function realStats(species) {
	const { Dex } = require('pokemon-showdown');
	const sheet = Dex.species.get(species);
	const base = (sheet.exists && sheet.baseStats) || { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 };
	const stat = n => Math.floor(Math.floor((2 * n + 31 + 21) * 100 / 100 + 5));
	return {
		hp: Math.floor((2 * base.hp + 31 + 21) * 100 / 100 + 100 + 10),
		atk: stat(base.atk), def: stat(base.def), spa: stat(base.spa), spd: stat(base.spd), spe: stat(base.spe),
	};
}

function scenario({ me, myMoves, myItem, foe, foeMoves = [], foeHp = 100, trickRoom = false, bench = [], myHp = 100, myStatus = '' }) {
	const state = new BattleState('test');
	state.myPlayer = 'p2';
	state.gen = 9;
	const mine = realStats(me);
	const myMax = mine.hp;
	const myNow = Math.max(1, Math.round(myMax * myHp / 100));
	state.opponent.a = {
		species: foe, level: 100, hp: foeHp, maxhp: 100, status: '', fainted: false,
		boosts: {}, moves: new Set(foeMoves), item: null, ability: null, tera: null,
	};
	state.mine.a = { species: me, level: 100, hp: myNow, maxhp: myMax, status: myStatus, fainted: false, boosts: {}, moves: new Set(), tera: null };
	if (trickRoom) state.pseudo['Trick Room'] = true;

	const active = [{ moves: myMoves.map(m => ({ move: m, id: m.toLowerCase().replace(/\W/g, ''), pp: 16, maxpp: 16, target: 'normal', disabled: false })) }];
	const side = {
		name: 'Bot', id: 'p2',
		pokemon: [
			{
				ident: `p2a: ${me}`, details: `${me}, M`, condition: `${myNow}/${myMax}${myStatus ? ` ${myStatus}` : ''}`,
				active: true, moves: myMoves.map(m => m.toLowerCase().replace(/\W/g, '')),
				baseAbility: '', ability: '', item: myItem || '',
				stats: { atk: mine.atk, def: mine.def, spa: mine.spa, spd: mine.spd, spe: mine.spe },
			},
			...bench,
		],
	};
	return { request: { active, side, rqid: 1 }, state };
}

function benchMon(species, moves, opts = {}) {
	return {
		ident: `p2b: ${species}`, details: `${species}, M`,
		condition: opts.condition || '100/100',
		active: false, moves: moves.map(m => m.toLowerCase().replace(/\W/g, '')),
		baseAbility: '', ability: '', item: opts.item || '',
		stats: opts.stats || { atk: 200, def: 200, spa: 200, spd: 200, spe: 200 },
	};
}

console.log('\n--- locked into nothing (the Stockfish stall game, 24 Oct 2026) ---');
for (const difficulty of ['stockfish', 'champion', 'hard']) {
	// (Hard picks at random now and then, by its cfg.blunder: not here.)
	const ai = new BattleAI({ difficulty, cfg: { blunder: 0 } });
	const lockedInto = (name, opts = {}) => {
		const s = scenario({ me: 'Blissey', myMoves: ['Calm Mind', 'Soft-Boiled', 'Seismic Toss', 'Toxic'], myItem: 'choicescarf', foe: 'Gholdengo', foeMoves: ['Make It Rain', 'Focus Blast'], myHp: opts.hp || 100,
			bench: [benchMon('Clodsire', ['Earthquake', 'Recover', 'Spikes', 'Poison Jab'])] });
		for (const m of s.request.active[0].moves) m.disabled = m.move !== name;
		if (opts.struggle) s.request.active[0].moves = [{ move: 'Struggle', id: 'struggle', target: 'randomNormal', disabled: false }];
		return ai.decide(s.request, s.state);
	};
	check(`${difficulty}: Scarf-locked into Calm Mind, it switches`, lockedInto('Calm Mind'), c => /^switch/.test(c));
	check(`${difficulty}: Scarf-locked into Soft-Boiled at full HP, it switches`, lockedInto('Soft-Boiled'), c => /^switch/.test(c));
	check(`${difficulty}: out of PP (Struggle only), it switches`, lockedInto('Calm Mind', { struggle: true }), c => /^switch/.test(c));
	check(`${difficulty}: locked into Soft-Boiled at 40%, it heals`, lockedInto('Soft-Boiled', { hp: 40 }), c => /^move 2/.test(c));
}

console.log('\n--- held by Wrap (data/velvet/gen1-wrap.js) ---');
{
	const ai = new BattleAI({ difficulty: 'champion', cfg: { blunder: 0 } });
	const held = bench => {
		const s = scenario({ me: 'Snorlax', myMoves: ['Body Slam', 'Earthquake'], foe: 'Serperior', foeMoves: ['Wrap'], bench });
		s.state.turn = 5;
		s.state.line(['cant', 'p2a: Snorlax', 'partiallytrapped']);
		return ai.decide(s.request, s.state);
	};
	check('the Ghost comes in', held([benchMon('Clodsire', ['Earthquake']), benchMon('Gengar', ['Shadow Ball'])]), c => /^switch 3/.test(c));
}

console.log('\n--- setup gating ---');
{
	const ai = new BattleAI({ difficulty: 'champion' });
	// The rule the setup logic exists to encode: a foe that is about to run away
	// makes the boost turn free, so pressure must raise the value of setting up.
	// (Asserted on the score rather than the final click: against a specific foe
	// the boost and the attack can legitimately land within a point of each other,
	// and which one wins there is not the behaviour under test.)
	const gen = ai.gen(9);
	const field = new (require('@smogon/calc').Field)({});
	const a = scenario({ me: 'Gyarados', myMoves: ['Dragon Dance', 'Waterfall', 'Ice Fang'], foe: 'Heatran', foeMoves: ['Magma Storm'] });
	const meMon = ai.myPokemon(gen, a.request.side.pokemon[0], a.state);
	ai.myMoveNames = ['Dragon Dance', 'Waterfall', 'Ice Fang'];

	const scaredFoe = [{ species: 'Heatran', level: 100, hp: 25, maxhp: 100, status: '', boosts: {}, moves: new Set(['Magma Storm']) }];
	const happyFoe = [{ species: 'Raging Bolt', level: 100, hp: 100, maxhp: 100, status: '', boosts: {}, moves: new Set(['Thunderclap', 'Draco Meteor']) }];
	const ctxFor = foes => ({ foes, field, entry: a.request.side.pokemon[0] });

	check('pressure makes setting up more attractive',
		ai.switchPressure(gen, meMon, scaredFoe, field) > ai.switchPressure(gen, meMon, happyFoe, field), true);
	const scoreScared = ai.statusScore(gen, 'Dragon Dance', meMon, ai.foePokemon(gen, scaredFoe[0]), a.state, 15, ctxFor(scaredFoe));
	const scoreHappy = ai.statusScore(gen, 'Dragon Dance', meMon, ai.foePokemon(gen, happyFoe[0]), a.state, 95, ctxFor(happyFoe));
	check('setup scores higher vs a foe that must leave', scoreScared > scoreHappy, true);
	check('setup is rejected outright in front of a lethal, comfortable foe', scoreHappy < 0, true);

	// ...but a kill on the board beats any amount of setup.
	const k = scenario({ me: 'Gyarados', myMoves: ['Dragon Dance', 'Waterfall', 'Earthquake'], foe: 'Charizard', foeMoves: ['Flamethrower'] });
	check('takes the KO instead of setting up', ai.decide(k.request, k.state), c => /move 2\b/.test(c));

	// In front of something that threatens to OHKO and is happy to stay.
	const b = scenario({ me: 'Gyarados', myMoves: ['Dragon Dance', 'Waterfall', 'Earthquake'], foe: 'Raging Bolt', foeMoves: ['Thunderclap', 'Draco Meteor'], myHp: 35 });
	check('does not set up into a lethal attacker', ai.decide(b.request, b.state), c => !/move 1\b/.test(c));
}

console.log('\n--- tempo / win-condition value ---');
{
	const ai = new BattleAI({ difficulty: 'champion' });
	const gen = ai.gen(9);
	const s = scenario({ me: 'Blissey', myMoves: ['Seismic Toss'], foe: 'Great Tusk' });

	const scarfCleaner = benchMon('Dragapult', ['Dragon Darts', 'U-turn'], { item: 'choicescarf', condition: '1/100', stats: { atk: 220, def: 100, spa: 220, spd: 100, spe: 350 } });
	const spentWall = benchMon('Torkoal', ['Lava Plume'], { condition: '100/100', stats: { atk: 90, def: 200, spa: 90, spd: 90, spe: 20 } });
	s.request.side.pokemon.push(scarfCleaner, spentWall);

	const cleanerValue = ai.monValue(gen, scarfCleaner, s.state, s.request);
	const wallValue = ai.monValue(gen, spentWall, s.state, s.request);
	check('a 1 HP Choice Scarf cleaner outvalues a healthy slow wall', cleanerValue > wallValue, true);

	const dead = benchMon('Dragapult', ['Dragon Darts'], { item: 'choicescarf', condition: '0 fnt' });
	check('a fainted Pokemon is worth nothing', ai.monValue(gen, dead, s.state, s.request), 0);

	const paralysed = benchMon('Dragapult', ['Dragon Darts'], { item: 'choicescarf', condition: '100/100 par', stats: { atk: 220, def: 100, spa: 220, spd: 100, spe: 350 } });
	const healthy = benchMon('Dragapult', ['Dragon Darts'], { item: 'choicescarf', condition: '100/100', stats: { atk: 220, def: 100, spa: 220, spd: 100, spe: 350 } });
	check('paralysis cuts a cleaner down', ai.monValue(gen, paralysed, s.state, s.request) < ai.monValue(gen, healthy, s.state, s.request), true);
}

console.log('\n--- trick room ---');
{
	const ai = new BattleAI({ difficulty: 'champion' });
	const gen = ai.gen(9);
	const slow = benchMon('Torkoal', ['Lava Plume', 'Body Press'], { stats: { atk: 90, def: 200, spa: 130, spd: 90, spe: 20 } });

	const plain = scenario({ me: 'Blissey', myMoves: ['Seismic Toss'], foe: 'Great Tusk' });
	plain.request.side.pokemon.push(slow);
	const plainValue = ai.monValue(gen, slow, plain.state, plain.request);

	const tr = scenario({ me: 'Blissey', myMoves: ['Seismic Toss'], foe: 'Great Tusk', trickRoom: true });
	tr.request.side.pokemon.push(slow);
	const trValue = ai.monValue(gen, slow, tr.state, tr.request);
	check('Trick Room makes a slow Pokemon more valuable', trValue > plainValue, true);

	// Trick Room merely available on the team should soften the speed penalty.
	const avail = scenario({ me: 'Hatterene', myMoves: ['Trick Room', 'Psychic'], foe: 'Great Tusk' });
	avail.request.side.pokemon.push(slow);
	const availValue = ai.monValue(gen, slow, avail.state, avail.request);
	check('Trick Room on the team softens the slowness penalty', availValue > plainValue, true);
}

console.log('\n--- difficulty ladder ---');
{
	const easy = new BattleAI({ difficulty: 'easy' });
	const champ = new BattleAI({ difficulty: 'champion' });
	check('easy does not voluntarily switch', easy.cfg.switching, false);
	check('champion predicts', champ.cfg.predict, true);
	check('unknown difficulty falls back to the default', new BattleAI({ difficulty: 'banana' }).difficultyName, 'hard');
	check('difficulty list is exposed for the UI', BattleAI.difficulties().length >= 4, true);

	// Easy is meant to play like an in-game trainer: it uses its gimmick, but it
	// never switches and never plans past the turn.
	check('easy still uses its Tera, like an NPC would', easy.cfg.tera, true);
	check('easy never switches out', easy.cfg.switching, false);
	check('easy does not weigh tempo', easy.cfg.tempo, false);
	check('easy blunders occasionally but is not random', easy.cfg.blunder > 0 && easy.cfg.blunder < 0.25, true);
}


console.log('\n--- transform / Imposter ---');
{
	const ai = new BattleAI({ difficulty: 'champion' });
	const gen = ai.gen(9);

	// A Ditto that has copied Hydreigon must be judged as Hydreigon, not as Ditto.
	const s = scenario({ me: 'Ditto', myMoves: ['Dark Pulse'], foe: 'Dachsbun' });
	const entry = s.request.side.pokemon[0];
	delete entry.stats;                       // transformed stats are not reported
	const plain = ai.myPokemon(gen, entry, s.state);
	s.state.mine.a.transformed = 'Hydreigon';
	const copied = ai.myPokemon(gen, entry, s.state);
	check('a transformed Ditto is modelled as what it copied',
		copied.species.name === 'Hydreigon' && plain.species.name === 'Ditto', true);

	// A benched Imposter Ditto mirrors whatever is in front of it.
	const s2 = scenario({ me: 'Blissey', myMoves: ['Seismic Toss'], foe: 'Iron Boulder' });
	const ditto = benchMon('Ditto', ['Transform'], { item: 'choicescarf' });
	ditto.ability = 'imposter'; ditto.baseAbility = 'imposter';
	delete ditto.stats;
	const asSwitchIn = ai.switchInAs(gen, ditto, s2.state, s2.state.foes());
	check('a benched Imposter is judged as a mirror of the foe',
		asSwitchIn.species.name === 'Iron Boulder', true);

	// ...and so it should be preferred over something that is 4x weak to it.
	const articuno = benchMon('Articuno', ['Ice Beam', 'Hurricane'], {});
	s2.request.side.pokemon.push(ditto, articuno);
	const field = new (require('@smogon/calc').Field)({});
	s2.state.opponent.a.moves = new Set(['Mighty Cleave', 'Close Combat']);
	const dScore = ai.benchScore(gen, ditto, s2.state, field, s2.request);
	const aScore = ai.benchScore(gen, articuno, s2.state, field, s2.request);
	check('Imposter beats a Pokemon that is 4x weak to what is out', dScore > aScore, true);

	// Patch 1.2b: a boosted sweeper is the time to bring the Ditto in, and it is
	// judged with the foe's attacks, not its own Transform.
	const s3 = scenario({ me: 'Blissey', myMoves: ['Seismic Toss'], foe: 'Dragonite', foeMoves: ['Dragon Dance', 'Extreme Speed', 'Earthquake'] });
	const ditto3 = benchMon('Ditto', ['Transform'], { item: 'choicescarf' });
	ditto3.ability = 'imposter'; ditto3.baseAbility = 'imposter';
	delete ditto3.stats;
	const calm = ai.benchScore(gen, ditto3, s3.state, field, s3.request);
	s3.state.opponent.a.boosts = { atk: 2, spe: 2 };
	const boosted = ai.benchScore(gen, ditto3, s3.state, field, s3.request);
	check('a boosted foe makes the Imposter switch-in worth much more', boosted > calm + 30, true);
	check('the Imposter is scored with the foe\'s own attacks', calm > -50, true);
}

console.log('\n--- self-dropping moves (Patch 1.2b) ---');
{
	for (const difficulty of ['normal', 'hard', 'champion']) {
		const ai = new BattleAI({ difficulty, cfg: { blunder: 0, noise: 0 } });
		const gen = ai.gen(9);
		// A Latios at -4 Sp. Atk from two Draco Meteors, with Psyshock and Flamethrower too.
		const s = scenario({ me: 'Latios', myMoves: ['Draco Meteor', 'Psyshock', 'Flamethrower'], foe: 'Heatran', foeMoves: ['Magma Storm'] });
		s.state.mine.a.boosts = { spa: -4 };
		const choice = ai.turnChoice(s.request, s.state);
		check(`${difficulty}: stops firing Draco Meteor from -4`, choice !== 'move 1', true);
	}
	// Easy is the in-game trainer that doesn't notice.
	const easy = new BattleAI({ difficulty: 'easy', cfg: { blunder: 0, noise: 0 } });
	const s = scenario({ me: 'Latios', myMoves: ['Draco Meteor', 'Tackle'], foe: 'Snorlax', foeMoves: [] });
	s.state.mine.a.boosts = { spa: -4 };
	check('easy: still reaches for the biggest number', easy.turnChoice(s.request, s.state), 'move 1');
}

console.log('\n--- terastallizing ---');
{
	const ai = new BattleAI({ difficulty: 'champion' });
	const gen = ai.gen(9);
	const field = new (require('@smogon/calc').Field)({});

	// The exact situation that lost a Gallade: Play Rough is ~96% into it, and
	// Tera Steel resists Fairy. Spending Tera here is correct; it survives.
	const s = scenario({ me: 'Gallade', myMoves: ['Close Combat'], foe: 'Dachsbun', foeMoves: ['Play Rough'] });
	s.request.active[0].canTerastallize = 'Steel';
	const entry = s.request.side.pokemon[0];
	delete entry.stats;
	const best = { name: 'Close Combat', score: 50, n: 1 };
	check('teras defensively to survive a hit that would knock it out',
		ai.teraWorthIt(gen, s.request.active[0], entry, s.state, s.state.foes(), field, best, 96), true);

	// A Tera that neither adds damage nor removes the threat is hoarded.
	const s2 = scenario({ me: 'Gallade', myMoves: ['Close Combat'], foe: 'Dachsbun', foeMoves: ['Play Rough'] });
	// Dragon is still weak to Fairy, so Play Rough knocks it out all the same, and
	// Close Combat loses its STAB on top. There is nothing here to buy.
	s2.request.active[0].canTerastallize = 'Dragon';
	const entry2 = s2.request.side.pokemon[0];
	delete entry2.stats;
	check('does not tera into a type that leaves it just as dead',
		ai.teraWorthIt(gen, s2.request.active[0], entry2, s2.state, s2.state.foes(), field, best, 96), false);
}

console.log('\n--- dynamax ---');
{
	const ai = new BattleAI({ difficulty: 'champion' });
	check('dynamaxes to survive a hit that doubling HP would live through', ai.dynamaxWorthIt(40, 60, { score: 10 }), true);
	check('does not dynamax when it dies either way', ai.dynamaxWorthIt(20, 90, { score: 80 }), false);
	check('dynamaxes on a strong attacking turn while healthy', ai.dynamaxWorthIt(100, 20, { score: 70 }), true);
}


console.log('\n--- learning abilities during the battle ---');
{
	const ai = new BattleAI({ difficulty: 'champion' });
	const gen = ai.gen(9);
	const calcLib = require('@smogon/calc');
	const field = new calcLib.Field({});
	const atk = new calcLib.Pokemon(gen, 'Walking Wake', { level: 100, evs: { spa: 252 } });

	const gastro = () => ({
		species: 'Gastrodon', level: 100, hp: 100, maxhp: 100, status: '', fainted: false,
		boosts: {}, moves: new Set(), item: null, ability: null, tera: null, transformed: null,
		immuneTo: new Set(), notImmuneTo: new Set(), keptItem: false,
	});

	// Nothing known: the possible Water immunity has to drag the estimate down.
	const blind = ai.damageToFoe(gen, atk, gastro(), 'Surf', field);
	check('an unknown Gastrodon discounts Surf for possible Storm Drain', blind < 40, true);

	// It switched in on Surf and took nothing: that is Storm Drain, for good.
	const absorbed = gastro();
	absorbed.immuneTo.add('Surf');
	check('Surf that did nothing is remembered as an immunity',
		ai.damageToFoe(gen, atk, absorbed, 'Surf', field), 0);

	// It took the Surf: it cannot be Storm Drain, so stop discounting.
	const landed = gastro();
	landed.notImmuneTo.add('Surf');
	check('Surf that landed rules the immunity out for the rest of the battle',
		ai.damageToFoe(gen, atk, landed, 'Surf', field) > blind, true);

	// Knock Off failed to take the item: Sticky Hold, so not Storm Drain either.
	const sticky = gastro();
	sticky.keptItem = true;
	check('an item that would not come off points at Sticky Hold',
		ai.damageToFoe(gen, atk, sticky, 'Surf', field) > blind, true);

	// The protocol itself must feed those flags in.
	const st = new BattleState('t');
	st.myPlayer = 'p2';
	st.line(['switch', 'p1a: Gastrodon', 'Gastrodon, M', '100/100']);
	st.line(['move', 'p2a: Walking Wake', 'Surf', 'p1a: Gastrodon']);
	st.line(['-immune', 'p1a: Gastrodon']);
	check('the tracker records an immunity from the log', st.opponent.a.immuneTo.has('Surf'), true);

	const st2 = new BattleState('t');
	st2.myPlayer = 'p2';
	st2.line(['switch', 'p1a: Gastrodon', 'Gastrodon, M', '100/100']);
	st2.line(['move', 'p2a: Walking Wake', 'Surf', 'p1a: Gastrodon']);
	st2.line(['-damage', 'p1a: Gastrodon', '60/100']);
	check('the tracker records a move that landed', st2.opponent.a.notImmuneTo.has('Surf'), true);
}

console.log('\n--- an attacking stat dropped by someone else ---');
{
	// Garchomp at -4 Attack (Intimidate, Charm, Parting Shot...) against a Skarmory
	// its bench resists: it used to go on clicking Earthquake, because only drops
	// from its own moves were counted. Realistic HP, so nothing looks like a one-shot.
	const drop = (atk, moves, difficulty) => {
		const { request, state } = scenario({
			me: 'Garchomp', myMoves: moves, foe: 'Skarmory', foeMoves: ['Brave Bird', 'Roost', 'Spikes'],
			bench: [benchMon('Heatran', ['Magma Storm', 'Earth Power'], { condition: '341/341' }), benchMon('Kingambit', ['Kowtow Cleave', 'Sucker Punch'], { condition: '341/341' })],
		});
		request.side.pokemon[0].condition = '357/357';
		state.mine.a.hp = 357; state.mine.a.maxhp = 357;
		state.mine.a.boosts = { atk };
		const ai = new BattleAI({ difficulty });
		ai.setFormat('gen9ou');
		const choice = ai.decide(request, state);
		const n = /^move (\d)/.exec(choice);
		return n ? moves[+n[1] - 1] : choice;
	};
	const physical = ['Earthquake', 'Dragon Claw', 'Stone Edge', 'Swords Dance'];
	const mixed = ['Earthquake', 'Dragon Claw', 'Fire Blast', 'Swords Dance'];
	for (const difficulty of ['champion', 'stockfish']) {
		check(`${difficulty}: at 0 Attack it stays in`, drop(0, physical, difficulty), c => !/^switch/.test(c));
		check(`${difficulty}: at -4 Attack with only physical moves it switches out`, drop(-4, physical, difficulty), c => /^switch/.test(c));
		check(`${difficulty}: at -4 Attack with a special move it uses that`, drop(-4, mixed, difficulty), 'Fire Blast');
	}
}

console.log('\n--- hazard removal only when there are hazards ---');
{
	const defog = (hazards, difficulty) => {
		const moves = ['Defog', 'Body Press', 'Roost', 'Iron Defense'];
		const { request, state } = scenario({ me: 'Corviknight', myMoves: moves, foe: 'Toxapex', foeMoves: ['Toxic', 'Recover', 'Haze'] });
		request.side.pokemon[0].condition = '399/399';
		state.mine.a.hp = 399; state.mine.a.maxhp = 399;
		state.hazards[state.myPlayer] = hazards;
		const ai = new BattleAI({ difficulty });
		ai.setFormat('gen9ou');
		const n = /^move (\d)/.exec(ai.decide(request, state));
		return n ? moves[+n[1] - 1] : 'switch';
	};
	for (const difficulty of ['champion', 'stockfish']) {
		check(`${difficulty}: no Defog with no hazards up`, defog({}, difficulty), c => c !== 'Defog');
		check(`${difficulty}: no Defog when only Tailwind is up`, defog({ Tailwind: 1 }, difficulty), c => c !== 'Defog');
		check(`${difficulty}: Defog with Stealth Rock and two Spikes on its side`, defog({ 'Stealth Rock': 1, Spikes: 2 }, difficulty), 'Defog');
	}
}

console.log('\n--- the AI knows our moves ---');
{
	// Its damage calculator runs on a separate copy of the game data; without
	// src/velvet-pkmn.js every custom attack estimated 0 damage.
	const ai = new BattleAI({ difficulty: 'stockfish' });
	ai.setFormat('gen9ou');
	const gen = ai.gen(9);
	const mon = (species, ability) => {
		const { state } = scenario({ me: species, myMoves: ['Tackle'], foe: 'Clefable' });
		return ai.myPokemon(gen, { ident: `p2a: ${species}`, details: `${species}, M`, condition: '300/300', active: true, moves: [], baseAbility: ability || '', ability: ability || '', item: '', stats: { atk: 300, def: 200, spa: 300, spd: 200, spe: 200 } }, state);
	};
	const foe = species => ai.foePokemon(gen, { species, level: 100, hp: 100, maxhp: 100, status: '', boosts: {}, moves: new Set() });
	const zero = [['Infernape', 'Pyre Strike'], ['Infernape', 'Great Sage Strike'], ['Spiritomb', 'Soul Toll'], ['Roserade', 'Thorned Bouquet'], ['Simisear', 'Cinder Rush'], ['Empoleon', 'Imperial Torrent']]
		.filter(([species, move]) => !(ai.damagePct(gen, mon(species), foe('Clefable'), move) > 5)).map(([, move]) => move);
	check('every custom attack has a real damage estimate', zero.join(', ') || 'none', 'none');
	const onSteel = ai.damagePct(gen, mon('Glimmora'), foe('Metagross'), 'Oxidize');
	const onGholdengo = ai.damagePct(gen, mon('Glimmora'), foe('Gholdengo'), 'Oxidize');
	check('Oxidize is super effective on Steel (Metagross)', onSteel > 40, true);
	check('and neutral on Steel/Ghost Gholdengo', onGholdengo > 10 && onGholdengo < onSteel, true);
	check('a lake trio ability lets Psychic hit Dark', ai.damagePct(gen, mon('Azelf', 'Unbending Will'), foe('Umbreon'), 'Psychic') > 5, true);
	// Pixilate Hyper Voice is a 117 power Fairy move here (90 x 1.3), Moonblast a 95 one: 1.23 apart, 1.14 at 1.2x.
	const ate = ai.damagePct(gen, mon('Sylveon', 'Pixilate'), foe('Snorlax'), 'Hyper Voice') / ai.damagePct(gen, mon('Sylveon', 'Pixilate'), foe('Snorlax'), 'Moonblast');
	check('it counts Pixilate at 1.3x, not the calculator 1.2x', ate > 1.2, true);
	const pd = require('@pkmn/dex').Dex.forGen(9);
	check('its move data knows Royal Decree goes last', pd.moves.get('royaldecree').priority, -6);
}

console.log('\n--- the Stockfish reviews: moves that fail, setup into its answers, Scarf ---');
{
	const pickWith = (opts, difficulty, tweak) => {
		const { request, state } = scenario(opts);
		if (tweak) tweak(request, state);
		const ai = new BattleAI({ difficulty });
		ai.setFormat('gen9ou');
		const n = /^move (\d)/.exec(ai.decide(request, state));
		return n ? opts.myMoves[+n[1] - 1] : 'switch';
	};
	for (const difficulty of ['champion', 'stockfish']) {
		check(`${difficulty}: no Reflect while Reflect is up`, pickWith({ me: 'Grimmsnarl', myMoves: ['Reflect', 'Spirit Break', 'Thunder Wave', 'Light Screen'], foe: 'Great Tusk', foeMoves: ['Headlong Rush'] },
			difficulty, (r, s) => { s.hazards.p2 = { Reflect: 1 }; }), c => c !== 'Reflect');
		const luxray = { me: 'Luxray', foe: 'Ferrothorn', foeMoves: ['Spikes'] };
		const slowOnes = [1, 2].map(i => benchMon(i === 1 ? 'Ursaluna' : 'Iron Hands', ['Earthquake'], { stats: { atk: 400, def: 250, spa: 100, spd: 200, spe: 120 } }));
		check(`${difficulty}: a screens set puts one up`, pickWith({ ...luxray, myMoves: ['Reflect', 'Light Screen', 'Voltaic Lance', 'Parting Shot'] }, difficulty), 'Reflect');
		check(`${difficulty}: Twilight Exit for the slow attackers`, pickWith({ ...luxray, myMoves: ['Twilight Exit', 'Voltaic Lance', 'Taunt'], bench: slowOnes }, difficulty), 'Twilight Exit');
		check(`${difficulty}: and not to end it again`, pickWith({ ...luxray, myMoves: ['Twilight Exit', 'Voltaic Lance', 'Taunt'], bench: slowOnes, trickRoom: true }, difficulty), c => c !== 'Twilight Exit');
		check(`${difficulty}: no Twilight Exit for a fast team`, pickWith({ ...luxray, myMoves: ['Twilight Exit', 'Voltaic Lance', 'Taunt'], bench: [benchMon('Dragapult', ['Shadow Ball'], { stats: { atk: 300, def: 200, spa: 300, spd: 200, spe: 420 } })] }, difficulty), c => c !== 'Twilight Exit');
		check(`${difficulty}: no Thunder Wave into a Ground type`, pickWith({ me: 'Clefable', myMoves: ['Thunder Wave', 'Calm Mind', 'Moonlight'], foe: 'Garchomp', foeMoves: ['Stealth Rock'] },
			difficulty), c => c !== 'Thunder Wave');
		check(`${difficulty}: no second Protect in a row`, pickWith({ me: 'Toxapex', myMoves: ['Protect', 'Scald', 'Recover'], foe: 'Great Tusk', foeMoves: ['Rapid Spin'] },
			difficulty, (r, s) => { s.turn = 5; s.mine.a.lastMove = 'Protect'; s.mine.a.lastMoveTurn = 4; }), c => c !== 'Protect');
		check(`${difficulty}: no Swords Dance while burned`, pickWith({ me: 'Kingambit', myMoves: ['Swords Dance', 'Kowtow Cleave', 'Iron Head', 'Sucker Punch'], foe: 'Toxapex', foeMoves: ['Toxic'], myStatus: 'brn' },
			difficulty), c => c !== 'Swords Dance');
		check(`${difficulty}: no Swords Dance into a shown Roar`, pickWith({ me: 'Kingambit', myMoves: ['Swords Dance', 'Kowtow Cleave', 'Iron Head'], foe: 'Skarmory', foeMoves: ['Roar'] },
			difficulty), c => c !== 'Swords Dance');
		check(`${difficulty}: no second Future Sight while one is pending`, pickWith({ me: 'Slowking', myMoves: ['Future Sight', 'Psyshock', 'Slack Off'], foe: 'Toxapex', foeMoves: ['Toxic'] },
			difficulty, (r, s) => { s.turn = 6; s.futureSight = { p1: -9, p2: 5 }; }), c => c !== 'Future Sight');
	}
	for (const difficulty of ['champion', 'stockfish']) {
		// The replay gen9rpou-1-tlhpoc: Tera Normal Dragonite used Extreme Speed into Spiritomb.
		check(`${difficulty}: no Normal attack into a Ghost when something else hits`, pickWith({ me: 'Dragonite', myMoves: ['Extreme Speed', 'Outrage', 'Earthquake', 'Fire Punch'], foe: 'Spiritomb' },
			difficulty, (r, s) => { s.mine.a.tera = 'Normal'; }), c => c !== 'Extreme Speed');
		check(`${difficulty}: no Seismic Toss into a Ghost, even with nothing better`, pickWith({ me: 'Blissey', myMoves: ['Seismic Toss', 'Soft-Boiled', 'Stealth Rock', 'Heal Bell'], foe: 'Gengar' },
			difficulty, (r, s) => { s.hazards.p1 = { 'Stealth Rock': 1 }; }), c => c !== 'Seismic Toss');
	}
	{
		const ai = new BattleAI({ difficulty: 'stockfish' });
		ai.setFormat('gen9ou');
		const gen = ai.gen(9);
		const { request, state } = scenario({ me: 'Blissey', myMoves: ['Seismic Toss'], foe: 'Toxapex' });
		const blissey = ai.myPokemon(gen, request.side.pokemon[0], state);
		const foe = n => ai.foePokemon(gen, { species: n, level: 100, hp: 100, maxhp: 100, status: '', boosts: {}, moves: new Set() });
		check('Seismic Toss is worth its level in damage, not 0', Math.round(ai.damagePct(gen, blissey, foe('Toxapex'), 'Seismic Toss')) > 30, true);
		check('and nothing into a Ghost', ai.damagePct(gen, blissey, foe('Gengar'), 'Seismic Toss'), 0);
		check('Ruination takes half', Math.round(ai.damagePct(gen, blissey, foe('Garchomp'), 'Ruination')), 50);
	}
	{
		// The protocol feeds these; a broken parser once left all of them empty.
		const st = new BattleState('t');
		st.myPlayer = 'p1';
		const feed = line => st.line(line.slice(1).split('|'));
		feed('|poke|p2|Garchomp, L84, F|');
		feed('|switch|p1a: Moltres|Moltres|100/100');
		feed('|turn|2');
		feed('|-start|p1a: Moltres|Dynamax|');
		feed('|move|p1a: Moltres|Max Guard|p1a: Moltres');
		feed('|move|p1a: Moltres|Sucker Punch||[still]');
		feed('|-fail|p1a: Moltres');
		check('the state records our last move from the log', st.mine.a.lastMove, 'Sucker Punch');
		check('and that it failed', st.mine.a.lastFailed, 'Sucker Punch');
		check('and that we are Dynamaxed', st.mine.a.dynamaxed, true);
		check('and the order moves came in this turn', st.turnMoves.length, 2);
		check('team preview reads levels', st.preview.p2[0].level, 84);
	}
	{
		// Dynamaxed, a status move is Max Guard: never twice in a row.
		const { request, state } = scenario({ me: 'Moltres', myMoves: ['Roost', 'Will-O-Wisp', 'Flamethrower', 'Hurricane'], foe: 'Garchomp', foeMoves: ['Stealth Rock'] });
		state.turn = 3; state.mine.a.dynamaxed = true; state.mine.a.lastMove = 'Max Guard'; state.mine.a.lastMoveTurn = 2;
		const ai = new BattleAI({ difficulty: 'champion' });
		ai.setFormat('gen8ou');
		const n = /^move (\d)/.exec(ai.decide(request, state));
		check('Dynamaxed, no second Max Guard (status move) in a row', n && ['Flamethrower', 'Hurricane'].includes(['Roost', 'Will-O-Wisp', 'Flamethrower', 'Hurricane'][+n[1] - 1]), true);
	}
	for (const difficulty of ['champion', 'stockfish']) {
		// Replay gen9rpou-7: finishing a Keystone Legion Spiritomb with one hit only curses the attacker.
		const weavile = { me: 'Weavile', myMoves: ['Knock Off', 'Triple Axel', 'Ice Shard'], foe: 'Spiritomb', foeHp: 5 };
		check(`${difficulty}: a multi-hit move gets through Keystone Legion`, pickWith(weavile, difficulty, (r, s) => { s.opponent.a.ability = 'Keystone Legion'; }), 'Triple Axel');
		check(`${difficulty}: once the keystone is spent, any hit will do`, pickWith(weavile, difficulty, (r, s) => {
			s.opponent.a.ability = 'Keystone Legion';
			s.legionCracked = { p1: true, 'p1|Spiritomb': true };
		}), c => c !== 'switch');
	}
	{
		const ai = new BattleAI({ difficulty: 'champion' });
		const gen = ai.gen(9);
		const { request, state } = scenario({ me: 'Raging Bolt', myMoves: ['Thunderbolt'], foe: 'Garchomp' });
		const bolt = ai.myPokemon(gen, request.side.pokemon[0], state);
		state.hazards.p2 = { 'Stealth Rock': 1, Spikes: 2 };
		check('entry hazards are counted for a switch-in (Rock neutral + two Spikes)', Math.round(ai.entryHazards(gen, bolt, request.side.pokemon[0], state)), 29);
		check('and nothing with Heavy-Duty Boots', ai.entryHazards(gen, bolt, { ...request.side.pokemon[0], item: 'heavydutyboots' }, state), 0);
	}
	{
		// Replay gen9rpou-1-tlirc4.
		const ai = new BattleAI({ difficulty: 'champion' });
		ai.setFormat('gen9rpou');
		const gen = ai.gen(9);
		const foe = (species, moves = []) => ({ species, level: 100, hp: 100, maxhp: 100, status: '', boosts: {}, moves: new Set(moves), immuneTo: new Set(), notImmuneTo: new Set() });
		check('a past-generation species we changed has our stats in the calc (Roserade 101 Speed)', ai.foePokemon(gen, foe('Roserade')).species.baseStats.spe, 101);
		// Its shared custom attacks: Oxidize, or since the Touhou machines (21 Oct 2026) the
		// Nerve Poison that now outranks it in Roserade's two shared slots.
		check('an unrevealed custom attack counts (Roserade may have Oxidize or Nerve Poison)', ai.hiddenAttacks(gen, foe('Roserade', ['Thorned Bouquet'])).some(m => ['Oxidize', 'Nerve Poison'].includes(m)), true);
		check('in a built format a foe is assumed to have full Speed investment', ai.foeSpeed(gen, foe('Roserade'), '') >= 331, true);
		// Choice-locked into a resisted move, with a switch available: leave.
		const { request, state } = scenario({ me: 'Enamorus', myMoves: ['Mystical Fire', 'Moonblast', 'Earth Power', 'Superpower'], myItem: 'Choice Scarf', foe: 'Garchomp', foeMoves: ['Stealth Rock'],
			bench: [benchMon('Cresselia', ['Moonblast', 'Ice Beam', 'Moonlight', 'Calm Mind'])] });
		request.active[0].moves.forEach((m, i) => { if (i > 0) m.disabled = true; });
		state.turn = 9; state.mineCameIn = 6;
		const choice = new BattleAI({ difficulty: 'champion' });
		choice.setFormat('gen9rpou');
		check('Choice-locked into a resisted move, it switches', /^switch/.test(choice.decide(request, state)), true);
	}
	{
		// What the log says about the other side, from the 21 games of 2026-09-17.
		const st = new BattleState('t');
		st.myPlayer = 'p1';
		const feed = line => st.line(line.slice(1).split('|'));
		feed('|switch|p2a: Glaceon|Glaceon, L100, F|100/100');
		feed('|-weather|Snowscape|[from] ability: Diamond Dust|[of] p2a: Glaceon');
		check('an ability that announces itself in a weather line is learned', st.opponent.a.ability, 'Diamond Dust');
		feed('|switch|p2a: Lucario|Lucario, L100, M|100/100');
		feed('|detailschange|p2a: Lucario|Lucario-Mega-Z');
		check('and a Mega Evolution changes what we are calculating against', st.opponent.a.species, 'Lucario-Mega-Z');
		const ai = new BattleAI({ difficulty: 'champion' });
		ai.setFormat('gen9rpou');
		const gen = ai.gen(9);
		const mega = ai.foePokemon(gen, { ...st.opponent.a, slot: 'a' });
		check('the Mega hits with the Mega\'s Special Attack', mega.stats.spa > 350, true);
		st.opponent.a = { species: 'Glaceon', ability: 'Diamond Dust', level: 100, hp: 100, maxhp: 100, status: '', boosts: {}, moves: new Set(), item: null, tera: null, immuneTo: new Set(), notImmuneTo: new Set() };
		const plain = ai.foeSpeed(gen, st.opponent.a, '');
		check('Diamond Dust doubles its Speed in snow (and hail), like Slush Rush', ai.foeSpeed(gen, st.opponent.a, 'Snowscape'), plain * 2);
		check('and in hail too', ai.foeSpeed(gen, st.opponent.a, 'Hail'), plain * 2);
		// Dynamaxed, a Max Move hits harder than the move it came from.
		check('a Max Move is scored as the Max Move', ai.maxRatio(gen, 'Iron Head', true) > 1.5, true);
	}
	for (const difficulty of ['champion', 'stockfish']) {
		// Replay gen9rpou-5-tlix9t: forty turns of Calm Mind into a Parting Shot that took it straight back.
		check(`${difficulty}: no boosting into a move that has been lowering that stat`, pickWith({
			me: 'Blissey', myMoves: ['Calm Mind', 'Flamethrower', 'Soft-Boiled', 'Seismic Toss'],
			foe: 'Spiritomb', foeMoves: ['Parting Shot', 'Will-O-Wisp'], foeHp: 95, myHp: 60,
		}, difficulty, (r, s) => { s.mine.a.boosts = { spa: 1, spd: 1 }; s.turn = 30; s.mineCameIn = 20; }), c => c !== 'Calm Mind');
	}
	{
		// Replay gen9rpou-4-tliyi7: Tera spent on turn one for a typing it did not need yet.
		const ai = new BattleAI({ difficulty: 'champion' });
		ai.setFormat('gen9rpou');
		const gen = ai.gen(9);
		const { request, state } = scenario({ me: 'Landorus-Therian', myMoves: ['Earthquake', 'U-turn', 'Stealth Rock', 'Stone Edge'], foe: 'Simisear' });
		request.active[0].canTerastallize = 'Water';
		request.side.pokemon[0].teraType = 'Water';
		// Its real numbers: the default scenario gives 100 HP behind wall defences, and then
		// every hit reads as lethal.
		request.side.pokemon[0].condition = '319/319';
		request.side.pokemon[0].stats = { atk: 328, def: 256, spa: 200, spd: 196, spe: 278 };
		state.mine.a.hp = 319;
		state.mine.a.maxhp = 319;
		const field = new (require('@smogon/calc').Field)({});
		const entry = request.side.pokemon[0];
		const best = { name: 'Earthquake', score: 40 };
		check('no Tera at full health against a hit worth a third of it',
			ai.teraWorthIt(gen, request.active[0], entry, state, state.foes(), field, best, 35), false);
		// Hurt, with a hit it has seen that kills it as it stands and does not once it is Water.
		request.side.pokemon[0].condition = '200/319';
		state.mine.a.hp = 200;
		state.mine.a.maxhp = 319;
		state.opponent.a.moves = new Set(['Cinder Rush']);
		check('but Tera when the hit coming would knock it out and Tera survives it',
			ai.teraWorthIt(gen, request.active[0], entry, state, state.foes(), field, best, 60), true);
	}
	{
		// Replay gen9rpou-5-tliyi7: a Dynamax spent on turn one, and Amnesia against Earthquake.
		const ai = new BattleAI({ difficulty: 'champion' });
		ai.setFormat('gen9rpou');
		const best = { name: 'Surging Strikes', score: 60 };
		check('no Dynamax on turn one unless it kills now', ai.dynamaxWorthIt(100, 20, best, { attacks: 3, damage: 60, turn: 1 }), false);
		check('but yes when it does kill now', ai.dynamaxWorthIt(100, 20, best, { attacks: 3, damage: 120, turn: 1 }), true);
		check('and later, when it is what breaks something', ai.dynamaxWorthIt(100, 20, best, { attacks: 3, damage: 60, turn: 8 }), true);
		for (const difficulty of ['champion', 'stockfish']) {
			check(`${difficulty}: no Special Defence boost against a physical attacker`, pickWith({
				me: 'Clodsire', myMoves: ['Amnesia', 'Earthquake', 'Recover', 'Toxic'],
				foe: 'Landorus-Therian', foeMoves: ['Earthquake', 'U-turn'],
			}, difficulty, (r, s) => {
				// Its real bulk: with the scenario's 100 HP every hit reads as lethal and the
				// dying branch flattens every status move to the same score.
				r.side.pokemon[0].condition = '441/441';
				s.mine.a.hp = 441;
				s.mine.a.maxhp = 441;
			}), c => c !== 'Amnesia');
		}
	}
	// Scarf: a base 85 Speed foe moved before our 300 Speed Pokemon with no priority.
	const { request, state } = scenario({ me: 'Garchomp', myMoves: ['Earthquake'], foe: 'Heracross', foeMoves: ['Close Combat'] });
	request.side.pokemon[0].stats.spe = 300;
	state.turn = 3;
	state.lastTurnMoves = [{ side: 'p1', slot: 'a', name: 'Close Combat', species: 'Heracross' }, { side: 'p2', slot: 'a', name: 'Earthquake', species: 'Garchomp' }];
	state.lastTurnStart = { p1a: { species: 'Heracross', spe: 0, status: '' }, p2a: { species: 'Garchomp', spe: 0, status: '' } };
	const ai = new BattleAI({ difficulty: 'champion' });
	ai.setFormat('gen9ou');
	ai.inferScarf(ai.gen(9), state, request);
	check('a foe that outran what it could reach is taken to hold a Choice Scarf', state.opponent.a.item, 'Choice Scarf');
	state.opponent.a.item = null;
	request.side.pokemon[0].stats.spe = 200;
	ai.inferScarf(ai.gen(9), state, request);
	check('and one that could simply be faster is not', state.opponent.a.item, null);
}

console.log('\n--- moves that only work on the way in ---');
{
	/*
	 * A Lokix clicked First Impression on seven turns in a row and failed every
	 * one while the Kingambit opposite set up twice (replay gen9rpou-5-tlj24k).
	 */
	const ai = new BattleAI({ difficulty: 'champion' });
	const fresh = scenario({ me: 'Lokix', myMoves: ['First Impression', 'U-turn'], foe: 'Kingambit', foeMoves: ['Swords Dance'] });
	fresh.state.turn = 4;
	fresh.state.mineCameIn = 4;
	check('First Impression on the turn it comes in', ai.decide(fresh.request, fresh.state), c => /move 1\b/.test(c));

	const stale = scenario({ me: 'Lokix', myMoves: ['First Impression', 'U-turn'], foe: 'Kingambit', foeMoves: ['Swords Dance'] });
	stale.state.turn = 7;
	stale.state.mineCameIn = 4;
	check('and never again while it stands there', ai.decide(stale.request, stale.state), c => !/move 1\b/.test(c));
}

console.log('\n--- Scarf Gholdengo: Trick for the wall, attack the rest ---');
{
	// The owner, 31 Dec 2026: "lure blissey or clodsire into tanking a scarf", and "run it as a scarf attacker into fast offense".
	const ai = new BattleAI({ difficulty: 'champion' });
	const kit = ['Nasty Plot', 'Make It Rain', 'Shadow Ball', 'Trick'];
	const into = (foe, foeMoves, item = 'choicescarf') => {
		const s = scenario({ me: 'Gholdengo', myMoves: kit, foe, foeMoves });
		s.request.side.pokemon[0].item = item;
		return ai.decide(s.request, s.state);
	};
	check('Blissey gets the Scarf', into('Blissey', ['Soft-Boiled', 'Seismic Toss']), c => /move 4\b/.test(c));
	check('so does Clodsire', into('Clodsire', ['Recover', 'Toxic']), c => /move 4\b/.test(c));
	check('Weavile gets hit', into('Weavile', ['Ice Spinner']), c => /move [23]\b/.test(c) || /switch/.test(c));
	check('Dragapult gets hit', into('Dragapult', ['Draco Meteor']), c => /move [23]\b/.test(c) || /switch/.test(c));
	check('no Nasty Plot while the Scarf locks it in', into('Blissey', ['Soft-Boiled']), c => !/move 1\b/.test(c));
}

console.log('\n--- phazing a sweeper ---');
{
	/*
	 * A Magearna at +2 Speed and +3 Special Attack swept four Pokemon one at a
	 * time while the bot held a Whirlwind (replay gen9rpou-3-tlj07m). Blowing a
	 * sweeper out costs it every boost and every turn it spent getting them, so
	 * it has to beat the filler score phazing used to share.
	 */
	const ai = new BattleAI({ difficulty: 'champion' });
	const gen = ai.gen(9);
	const field = new (require('@smogon/calc').Field)({});
	const s = scenario({ me: 'Skarmory', myMoves: ['Whirlwind', 'Body Press'], foe: 'Magearna', foeMoves: ['Stored Power'] });
	const me = ai.myPokemon(gen, s.request.side.pokemon[0], s.state);
	ai.myMoveNames = ['Whirlwind', 'Body Press'];

	const calm = [{ species: 'Magearna', level: 100, hp: 100, maxhp: 100, status: '', boosts: {}, moves: new Set(['Stored Power']) }];
	const boosted = [{ species: 'Magearna', level: 100, hp: 100, maxhp: 100, status: '', boosts: { spa: 3, spe: 2 }, moves: new Set(['Stored Power']) }];
	const ctxFor = foes => ({ foes, field, entry: s.request.side.pokemon[0] });
	const score = foes => ai.statusScore(gen, 'Whirlwind', me, ai.foePokemon(gen, foes[0]), s.state, 60, ctxFor(foes));

	check('phazing a five-boost sweeper scores like a real move', score(boosted) > 60, true);
	check('and phazing something that has not set up does not', score(calm) < 0, true);
	check('a boosted foe is worth phazing more than an unboosted one', score(boosted) > score(calm), true);

	// Suction Cups and Guard Dog do not move, so the turn would be thrown away.
	const rooted = [{ species: 'Cradily', level: 100, hp: 100, maxhp: 100, status: '', boosts: { spa: 3 }, ability: 'Suction Cups', moves: new Set() }];
	check('nothing is gained by phazing what cannot be phazed', score(rooted) < 0, true);
}

console.log('\n--- a move that ignores an immunity ---');
{
	/*
	 * Witch's Snatch (the Halloween Mega Banette) is a Ghost move that lands on
	 * Normal types. The battle reads that off `ignoreImmunity`; @smogon/calc does
	 * not, and answered zero - so the bot held the move written to kill a Snorlax
	 * and clicked something else forever. Both halves are checked: that the AI's
	 * own dex has the form at all, and that the estimate is a real hit.
	 */
	const ai = new BattleAI({ difficulty: 'champion' });
	const gen = ai.gen(9);
	const field = new (require('@smogon/calc').Field)({});
	const s = scenario({
		me: 'Banette-Mega-Halloween', myItem: 'banettitehalloween',
		myMoves: ["Witch's Snatch", 'Shadow Sneak'], foe: 'Snorlax', foeMoves: ['Body Slam'],
	});
	const me = ai.myPokemon(gen, s.request.side.pokemon[0], s.state);
	const lax = ai.foePokemon(gen, s.state.opponent.a);
	ai.myMoveNames = ["Witch's Snatch", 'Shadow Sneak'];

	check('the AI knows this RP\'s own forms exist', me && me.species && me.species.baseStats.atk, 165);
	const snatch = ai.damagePct(gen, me, lax, "Witch's Snatch", field);
	const sneak = ai.damagePct(gen, me, lax, 'Shadow Sneak', field);
	check('a Ghost move that hits Normal types is not read as zero', snatch > 0, true);
	check('and it is the better of the two against a Normal type', snatch > sneak, true);

	// Nothing else changes: an ordinary Ghost move still bounces off a Normal type.
	const plain = scenario({ me: 'Gengar', myMoves: ['Shadow Ball'], foe: 'Snorlax' });
	const gengar = ai.myPokemon(gen, plain.request.side.pokemon[0], plain.state);
	check('an ordinary Ghost move still does nothing to one',
		ai.damagePct(gen, gengar, ai.foePokemon(gen, plain.state.opponent.a), 'Shadow Ball', field), 0);
}

console.log('\n--- Witch\'s Snatch at its real power (replay gen9rpou-10-tlvuiv, turn 1) ---');
{
	/*
	 * Mega Banette-Halloween's Witch's Snatch knocked out the Boots Clodsire the bot
	 * led with, from full, and left a 252 Def Rocky Helmet Corviknight at 1%. The
	 * calculator knew its type and 110 power, not the 150 into a held item nor
	 * Witching Hour's 1.5x Ghost moves, and read it as 89% into Clodsire.
	 */
	const ai = new BattleAI({ difficulty: 'stockfish' });
	ai.setFormat('gen9rpou');
	const gen = ai.gen(9);
	const st = new BattleState('test');
	st.myPlayer = 'p1';
	for (const l of ['|player|p1|Bot|1|', '|player|p2|Them|1|', '|switch|p1a: Clodsire|Clodsire, L100|404/404', '|switch|p2a: Banette|Banette, F|100/100',
		'|detailschange|p2a: Banette|Banette-Mega-Halloween, F', '|-mega|p2a: Banette|Banette|Banettite-Halloween', '|-ability|p2a: Banette|Witching Hour']) st.line(l.slice(1).split('|'));
	const banette = st.opponent.a;
	check('the Mega\'s stone is read as its item', banette.item, 'Banettite-Halloween');
	const them = ai.foePokemon(gen, banette);
	const mine = (species, item, stats, hp) => ai.myPokemon(gen, { details: `${species}, L100`, condition: `${hp}/${hp}`, ability: '', baseAbility: '', item, moves: [], stats }, null);
	const clod = mine('Clodsire', 'heavydutyboots', { atk: 186, def: 219, spa: 124, spd: 297, spe: 76 }, 404);
	check(`into the Boots Clodsire it is a knockout (${ai.damagePct(gen, them, clod, "Witch's Snatch").toFixed(0)}%)`, ai.damagePct(gen, them, clod, "Witch's Snatch") >= 100, true);
	const bare = mine('Clodsire', '', { atk: 186, def: 219, spa: 124, spd: 297, spe: 76 }, 404);
	check('and a third less into one with nothing to take', ai.damagePct(gen, them, bare, "Witch's Snatch") < ai.damagePct(gen, them, clod, "Witch's Snatch") * 0.8, true);
}

console.log('\n--- absorbing abilities, ours included, and what a heal reply teaches ---');
{
	/*
	 * Replay gen9rpou-10-tlvuiv turn 7: Dynamax Dondozo's Max Geyser into Magearna
	 * looked like it healed it. It did not - the hit took 23% and Leftovers gave 6%
	 * back; Magearna is Soul-Heart here too - but the check found the gaps it
	 * pointed at: this server's absorbers were missing from the immunity table,
	 * an unrevealed Vaporeon was never thought to be Liquid Body, and a heal in
	 * reply to our move taught the bot nothing unless the ability was one it knew.
	 */
	const ai = new BattleAI({ difficulty: 'stockfish' });
	ai.setFormat('gen9rpou');
	const gen = ai.gen(9);
	const s = scenario({ me: 'Dondozo', myMoves: ['Liquidation', 'Crunch'], foe: 'Vaporeon' });
	const me = ai.myPokemon(gen, s.request.side.pokemon[0], s.state);
	const foe = s.state.opponent.a;
	foe.immuneTo = new Set(); foe.notImmuneTo = new Set();
	const plain = ai.damageToFoe(gen, me, { ...foe, ability: 'Hydration' }, 'Liquidation');
	const unknown = ai.damageToFoe(gen, me, foe, 'Liquidation');
	check(`an unrevealed Vaporeon may be Water Absorb or Liquid Body: Liquidation weighed down (${unknown.toFixed(0)} of ${plain.toFixed(0)})`, unknown < plain * 0.5, true);
	check('a revealed Liquid Body takes nothing', ai.damageToFoe(gen, me, { ...foe, ability: 'Liquid Body' }, 'Liquidation'), 0);

	// The battle's own reply: our move, then a heal from an ability the tables have never heard of.
	const feed = (st, line) => st.line(line.slice(1).split('|'));
	const live = () => {
		const st = new BattleState('test');
		st.myPlayer = 'p1';
		for (const l of ['|player|p1|Bot|1|', '|player|p2|Them|1|', '|turn|7', '|switch|p1a: Dondozo|Dondozo, L100|300/300', '|switch|p2a: Magearna|Magearna, L100|80/100']) feed(st, l);
		return st;
	};
	let st = live();
	feed(st, '|move|p1a: Dondozo|Max Geyser|p2a: Magearna');
	feed(st, '|-heal|p2a: Magearna|100/100|[from] ability: Tidal Soul|[of] p1a: Dondozo');
	const mag = st.opponent.a;
	check('a heal straight after our Max Geyser is learnt as an immunity', mag.immuneTo.has('Max Geyser'), true);
	const dozo = ai.myPokemon(gen, s.request.side.pokemon[0], s.state);
	check('so the plain Water move reads as nothing next turn', ai.damageToFoe(gen, dozo, mag, 'Liquidation'), 0);
	check('while a Dark move still lands', ai.damageToFoe(gen, dozo, mag, 'Crunch') > 0, true);
	// Leftovers is not an ability, and Dry Skin's rain heal comes at the end of the turn, not after the move.
	st = live();
	feed(st, '|move|p1a: Dondozo|Max Geyser|p2a: Magearna');
	feed(st, '|-damage|p2a: Magearna|57/100');
	feed(st, '|-heal|p2a: Magearna|63/100|[from] item: Leftovers');
	check('the replay\'s Leftovers heal after a hit teaches nothing', st.opponent.a.immuneTo.size, 0);
	st = live();
	feed(st, '|move|p1a: Dondozo|Earthquake|p2a: Magearna');
	feed(st, '|-damage|p2a: Magearna|60/100');
	feed(st, '|-weather|RainDance|[upkeep]');
	feed(st, '|-heal|p2a: Magearna|72/100|[from] ability: Dry Skin');
	check('nor does an end-of-turn ability heal', st.opponent.a.immuneTo.size, 0);
}

console.log(`\n=== ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
