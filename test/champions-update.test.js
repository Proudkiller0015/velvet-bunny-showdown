'use strict';
/**
 * Pokemon Champions' first balance update in RP, its buffs only (data/velvet/champions-update.js).
 *
 *   node test/champions-update.test.js
 */

const { Battle, Dex: Vanilla, TeamValidator } = require('pokemon-showdown');
const Dex = require('../src/rp-dex')();
const Update = require('../data/velvet/champions-update.js');

let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };

function battle(p1, p2, seed = [1, 2, 3, 4]) {
	const b = new Battle({ formatid: 'gen9rpcustomgame', seed });
	b.setPlayer('p1', { team: p1.map(s => ({ level: 100, evs: { hp: 252, atk: 252, spa: 252, spe: 252 }, ivs: {}, nature: 'Hardy', item: '', ...s })) });
	b.setPlayer('p2', { team: p2.map(s => ({ level: 100, evs: { hp: 252, def: 252, spd: 4 }, ivs: {}, nature: 'Hardy', item: '', ...s })) });
	if (b.requestState === 'teampreview') b.makeChoices('team 1', 'team 1');
	return b;
}

// Moves: the accuracy buffs, and Rock Slide's flinch left alone.
for (const [id, accuracy] of Object.entries({ screech: 100, steelwing: 100, metalsound: 100, frostbreath: 100, rockslide: 95 })) {
	check(Dex.moves.get(id).accuracy === accuracy, `${Dex.moves.get(id).name}: ${accuracy}% in RP (${Dex.moves.get(id).accuracy})`);
}
check(Dex.moves.get('rockslide').secondary?.chance === 30, 'Rock Slide still flinches 30% in RP (Champions cut it to 20%)');
check(Vanilla.forGen(9).moves.get('rockslide').accuracy === 90, 'official Gen 9 Rock Slide is untouched (90%)');

// Learners: every one legal in RP, as listed.
{
	const tv = TeamValidator.get('gen9rpubers');
	for (const [move, ids] of Object.entries(Update.LEARNS)) {
		const cannot = ids.filter(id => tv.checkCanLearn(Dex.moves.get(move), Dex.species.get(id)));
		check(!cannot.length, `${Dex.moves.get(move).name}: all ${ids.length} learn it in RP${cannot.length ? ' (not: ' + cannot.join(', ') + ')' : ''}`);
	}
}

// Flash Fire: the boost survives Mega Evolution.
{
	const b = battle(
		[{ species: 'Houndoom', ability: 'Flash Fire', item: 'Houndoominite', moves: ['flamethrower', 'protect'] }],
		[{ species: 'Charizard', ability: 'Blaze', moves: ['flamethrower'] }],
	);
	// Charizard's Flamethrower lands on Houndoom (turn 2 at the latest: the first may meet Protect).
	b.makeChoices('move protect', 'move flamethrower');
	b.makeChoices('move flamethrower', 'move flamethrower');
	const before = b.p1.active[0];
	const boosted = !!before.volatiles['flashfire'];
	check(boosted, 'Houndoom got the Flash Fire boost');
	b.makeChoices('move flamethrower mega', 'move flamethrower');
	const mega = b.p1.active[0];
	check(mega.species.isMega, `Houndoom Mega Evolved (${mega.species.name}, ${mega.ability})`);
	check(!!mega.volatiles['flashfire'], 'the Flash Fire boost is still there after Mega Evolution');
	b.randomizer = d => d;
	const move = b.dex.getActiveMove('flamethrower');
	const target = b.p2.active[0];
	const withBoost = b.actions.getDamage(mega, target, move, true);
	delete mega.volatiles['flashfire'];
	const without = b.actions.getDamage(mega, target, b.dex.getActiveMove('flamethrower'), true);
	check(Math.abs(withBoost / without - 1.5) < 0.05, `and it still boosts Fire moves (${without} -> ${withBoost})`);
}

// Flash Fire without Mega Evolution still ends as before (switching out).
{
	const b = battle(
		[{ species: 'Heatran', ability: 'Flash Fire', moves: ['flamethrower', 'protect'] }, { species: 'Snorlax', ability: 'Thick Fat', moves: ['splash'] }],
		[{ species: 'Charizard', ability: 'Blaze', moves: ['flamethrower'] }],
	);
	b.makeChoices('move flamethrower', 'move flamethrower');
	check(!!b.p1.active[0].volatiles['flashfire'], 'Heatran got the Flash Fire boost');
	b.makeChoices('switch 2', 'move flamethrower');
	check(!b.p1.pokemon.find(p => p.species.name === 'Heatran').volatiles['flashfire'], 'switching out still ends it');
}

// Stalwart: hits through Substitute.
{
	const b = battle(
		[{ species: 'Duraludon', ability: 'Stalwart', moves: ['flashcannon'] }],
		[{ species: 'Snorlax', ability: 'Thick Fat', moves: ['substitute'] }],
	);
	// Snorlax is slower: let it set up the Substitute on the first turn, then compare HP on the second.
	b.makeChoices('move flashcannon', 'move substitute');
	const snorlax = b.p2.active[0];
	const hadSub = !!snorlax.volatiles['substitute'];
	const hpBefore = snorlax.hp;
	b.makeChoices('move flashcannon', 'move substitute');
	check(hadSub || snorlax.hp < snorlax.maxhp, 'Snorlax set up a Substitute');
	check(snorlax.hp < hpBefore, `Duraludon's Flash Cannon hit Snorlax through it (${hpBefore} -> ${snorlax.hp})`);
}

// The control: the same attack without Stalwart is stopped by the Substitute.
{
	const b = battle(
		[{ species: 'Duraludon', ability: 'Light Metal', moves: ['flashcannon'] }],
		[{ species: 'Snorlax', ability: 'Thick Fat', moves: ['substitute'] }],
	);
	b.makeChoices('move flashcannon', 'move substitute');
	const snorlax = b.p2.active[0];
	const hpBefore = snorlax.hp;
	b.makeChoices('move flashcannon', 'move substitute');
	check(snorlax.hp === hpBefore, `without Stalwart the Substitute takes it (${hpBefore} -> ${snorlax.hp})`);
}

// Regulation M-D: Toxic Boost is 2x in RP, 1.5x in official Gen 9.
{
	const power = (formatid) => {
		const b = new Battle({ formatid, seed: [1, 2, 3, 4] });
		const mon = { level: 100, evs: {}, ivs: {}, nature: 'Hardy', item: '' };
		b.setPlayer('p1', { team: [{ ...mon, species: 'Zangoose', ability: 'Toxic Boost', moves: ['facade', 'crushclaw'] }] });
		b.setPlayer('p2', { team: [{ ...mon, species: 'Snorlax', ability: 'Thick Fat', moves: ['splash'] }] });
		if (b.requestState === 'teampreview') b.makeChoices('team 1', 'team 1');
		const z = b.p1.active[0];
		z.setStatus('psn');
		const move = b.dex.getActiveMove('crushclaw');
		return b.runEvent('BasePower', z, b.p2.active[0], move, move.basePower, true);
	};
	const rp = power('gen9rpcustomgame');
	const official = power('gen9customgame');
	check(rp === 150, `Toxic Boost: poisoned Crush Claw is 150 power in RP (${rp})`);
	check(official === 112, `official Gen 9 Toxic Boost is untouched (${official})`);
}

// Toxic Boost: bad poison stays at 1/16 a turn in RP; it still grows in official Gen 9.
{
	const lost = (formatid) => {
		const b = new Battle({ formatid, seed: [1, 2, 3, 4] });
		const mon = { level: 100, evs: {}, ivs: {}, nature: 'Hardy', item: '' };
		b.setPlayer('p1', { team: [{ ...mon, species: 'Zangoose', ability: 'Toxic Boost', moves: ['splash'] }] });
		b.setPlayer('p2', { team: [{ ...mon, species: 'Snorlax', ability: 'Thick Fat', moves: ['splash'] }] });
		if (b.requestState === 'teampreview') b.makeChoices('team 1', 'team 1');
		const z = b.p1.active[0];
		z.setStatus('tox');
		const hits = [];
		for (let n = 0; n < 4; n++) { const hp = z.hp; b.makeChoices('move splash', 'move splash'); hits.push(hp - z.hp); }
		return hits;
	};
	const rp = lost('gen9rpcustomgame');
	const official = lost('gen9customgame');
	check(rp.every(h => h === rp[0]) && rp[0] > 0, `Toxic Boost: bad poison stays the same each turn in RP (${rp.join(', ')})`);
	check(official[3] === 4 * official[0], `official Gen 9 bad poison still grows (${official.join(', ')})`);
}

// Regulation M-D: Mega Tatsugiri has Special Order, +1 Sp. Atk when it Mega Evolves.
{
	const b = battle(
		[{ species: 'Tatsugiri', ability: 'Commander', item: 'Tatsugirinite', moves: ['dracometeor'] }],
		[{ species: 'Snorlax', ability: 'Thick Fat', moves: ['splash'] }],
	);
	b.makeChoices('move dracometeor mega', 'move splash');
	const t = b.p1.active[0];
	check(t.species.isMega && t.ability === 'specialorder', `Tatsugiri Mega Evolved with Special Order (${t.species.name}, ${t.ability})`);
	check(t.boosts.spa === -1, `it got +1 Sp. Atk before Draco Meteor's -2 (${t.boosts.spa})`);
	check(Vanilla.forGen(9).species.get('tatsugiricurlymega').abilities[0] === 'Commander', 'official Gen 9 Mega Tatsugiri is untouched (Commander)');
}

// The rest of the Champions era (6 Dec 2026): power, flags, Toxic Thread, Run Away, Flash Fire, unbans, learners.
{
	for (const [id, bp] of Object.entries({ psyshieldbash: 90, tropkick: 85, meteorassault: 170, hyperdrill: 120, slash: 80, bonerush: 30, geargrind: 60 })) {
		check(Dex.moves.get(id).basePower === bp, `${Dex.moves.get(id).name}: ${bp} power in RP (${Dex.moves.get(id).basePower})`);
	}
	check(Dex.moves.get('crabhammer').accuracy === 95 && Dex.moves.get('geargrind').accuracy === 90, 'Crabhammer 95%, Gear Grind 90%');
	check(Dex.moves.get('astralbarrage').basePower === 120 && Dex.moves.get('moonblast').secondary?.chance === 30, 'the nerfs stay out (Astral Barrage 120, Moonblast 30%)');
	check(!!Dex.moves.get('dragonclaw').flags.slicing && !!Dex.moves.get('doubleshock').flags.punch, 'Dragon Claw slices, Double Shock punches');
	check(Dex.moves.get('toxicthread').boosts?.spe === -2, 'Toxic Thread: -2 Speed');
	check(Vanilla.forGen(9).moves.get('psyshieldbash').basePower === 70, 'official Gen 9 Psyshield Bash is untouched (70)');
	const tv = TeamValidator.get('gen9rpubers');
	const legal = set => !tv.validateTeam([{ level: 100, evs: { hp: 4 }, ivs: {}, nature: 'Hardy', item: '', ...set }]);
	check(legal({ species: 'Porygon-Z', ability: 'Adaptability', moves: ['voltswitch', 'selfdestruct', 'metalsound', 'confuseray'] }), 'Porygon-Z: Volt Switch, Self-Destruct, Metal Sound, Confuse Ray');
	check(legal({ species: 'Terrakion', ability: 'Justified', moves: ['headsmash'] }), 'Terrakion: Head Smash');
	check(legal({ species: 'Ceruledge', ability: 'Flash Fire', moves: ['burnup'] }), 'Burn Up is legal again (Ceruledge)');
	check(legal({ species: 'Pinsir', ability: 'Moxie', moves: ['hardpress'] }), 'Pinsir keeps Hard Press (Champions gave it, not Anvil Drop only)');
	check(legal({ species: 'Nidoking', ability: 'Sheer Force', moves: ['rockclimb'] }), 'Nidoking: Rock Climb, past the Gen 4 HM rule');
	// Run Away: Shadow Tag can't hold it.
	const b = battle([{ species: 'Rattata', ability: 'Run Away', moves: ['tackle'] }, { species: 'Snorlax', ability: 'Thick Fat', moves: ['splash'] }],
		[{ species: 'Gothitelle', ability: 'Shadow Tag', moves: ['splash'] }]);
	b.makeChoices('switch 2', 'move splash');
	check(b.p1.active[0].species.name === 'Snorlax', `Run Away switches out of Shadow Tag (${b.p1.active[0].species.name})`);
	// Flash Fire: the boost outlasts the ability (Skill Swap takes it away).
	const f = battle([{ species: 'Heatran', ability: 'Flash Fire', moves: ['flamethrower', 'splash'] }],
		[{ species: 'Ninetales', ability: 'Drought', moves: ['ember', 'skillswap'] }]);
	f.makeChoices('move splash', 'move ember');
	f.makeChoices('move splash', 'move skillswap');
	check(!!f.p1.active[0].volatiles['flashfire'] && f.p1.active[0].ability !== 'flashfire', `Flash Fire's boost stays after Skill Swap (${f.p1.active[0].ability})`);
}

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
