'use strict';
/**
 * Pokémon Uranium's own abilities, moves, Mega Stones, weathers and terrain (data/velvet/partner-uranium.js),
 * each doing in a battle what its text says.
 *
 *   node test/partner-uranium.test.js
 */

const kit = require('./partner-kit');
const { TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use } = kit;
const GAME = 'gen9partneruranium';
const { STONES, ABILITIES, MOVES } = require('pokemon-showdown/dist/data/velvet/partner-uranium.js');

/** One with this ability, whatever it is. */
const has = (ability, moves = ['splash'], extra = {}) => mon('Snorlax', '', moves, { ability, ...extra });
const without = moves => has('No Ability', moves);
/** One of these Pokemon with no ability in the way. */
const plain = (species, moves = ['splash'], extra = {}) => mon(species, '', moves, { ...PLAIN, ...extra });
const lost = pokemon => pokemon.maxhp - pokemon.hp;
const part = (pokemon, of) => Math.floor(pokemon.baseMaxhp / of);

// ---- The stones.
kit.now = 'the stones';
is(Object.keys(STONES).length, 13, '13 of them');
for (const id of Object.keys(STONES)) {
	const { of, name } = STONES[id];
	const mega = dex.species.get(`${of}-Mega`);
	ok(mega.exists && mega.isMega && mega.battleOnly === of && mega.requiredItem === name, `${of} has a Mega`);
	const b = battle(mon(of, name), wall());
	const log = turn(b, 'move 1 mega');
	ok(b.me.species.name === mega.name && b.me.ability === dex.toID(mega.abilities[0]) && log.includes('|-mega|p1a: '), `${name}: ${b.me.species.name}`);
	is(b.me.getTypes(), mega.types, `${mega.name}: its types`);
	is(b.me.baseStoredStats.spd, 2 * mega.baseStats.spd + 31 + 5, `${mega.name}: its stats`);
	const kept = battle(mon(of, name), wall(['knockoff']));
	turn(kept);
	ok(kept.me.item === id || kept.me.fainted, `${name} cannot be knocked off`);
	const legal = (species, item, format) => TeamValidator.get(format).validateTeam([{ ...mon(species, item, ['protect']), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }]);
	for (const format of [GAME, kit.FORMAT]) {
		is(legal(of, name, format), null, `${of} with ${name} in ${format}`);
		is(legal(mega.name, name, format), null, `or named ${mega.name}`);
	}
	ok(legal(mega.name, '', kit.FORMAT), `${mega.name} without it is nothing`);
	ok(legal(of, name, 'gen9nationaldex'), 'and nowhere else');
	if (!dex.species.get(of).game) ok(legal(of, '', GAME), `${of} without it is no Pokemon of Uranium's`);
}
is(battle(mon('Baariette-Nuclear', 'Baariettite'), wall()).me.canMegaEvo, null, "Baariette's stone is not Baariette-Nuclear's");
console.log(`  ${Object.keys(STONES).length} stones: each Mega Evolves its Pokemon`);

// ---- The abilities.
const ABILITY_TESTS = {
	acceleration() {
		const quick = use(has('Acceleration'), 'extremespeed').damage;
		near(quick / use(without(), 'extremespeed').damage, 1.5, 'a priority move');
		near(use(has('Acceleration'), 'bodyslam').damage, use(without(), 'bodyslam').damage, 'no other', 0.001);
	},
	atomizate() {
		const { hits: [hit] } = use(has('Atomizate'), 'swift', plain('Snorlax'));
		ok(hit.type === 'Nuclear' && hit.mod === 1, 'Normal to Nuclear, super effective on Normal');
		is(use(has('Atomizate'), 'surf').hits[0].type, 'Water', 'nothing else');
		// 1.2x of its power, 2x for the type, no STAB (a Snorlax).
		near(hit.damage / use(without(), 'swift', plain('Snorlax')).damage, 1.2 * 2 / 1.5, 'and 1.2x');
	},
	bloodlust() {
		const drain = move => {
			let before;
			const { b, hits } = use(has('Blood Lust'), move, wall(), { before(b) { b.me.sethp(100); before = b.me.hp; } });
			return [b.me.hp - before, hits.map(hit => Math.floor(hit.damage / 6)).reduce((a, n) => a + n, 0)];
		};
		const [healed, sixth] = drain('bodyslam');
		ok(sixth > 5 && healed === sixth, `a sixth: ${healed} of ${sixth}`);
		const [twice, both] = drain('doublehit');
		ok(both > 5 && twice === both, 'at every hit');
		is(drain('earthquake')[0], 0, 'not without contact');
		const ooze = use(has('Blood Lust'), 'bodyslam', wall(['splash'], { ability: 'Liquid Ooze' }), { before(b) { b.me.sethp(100); } });
		ok(ooze.b.me.hp > 100, 'Liquid Ooze does not mind it');
	},
	deepfreeze() {
		const frozen = move => use(without(), move, has('Deep Freeze'), { lucky: true }).b.me.status;
		is([frozen('tackle'), frozen('earthquake')], ['frz', ''], 'a contact move');
		is(use(without(), 'tackle', has('Deep Freeze')).b.me.status, '', 'not always');
	},
	disenchant() {
		const hit = move => use(without(), move, has('Disenchant'));
		ok(hit('moonblast').damage === 0 && hit('moonblast').log.includes('[from] ability: Disenchant'), 'immune to Fairy attacks');
		is(hit('charm').b.foe.boosts.atk, -2, 'not to Charm');
		ok(hit('icebeam').damage > 0, 'nor to other types');
		ok(use(has('Mold Breaker'), 'moonblast', has('Disenchant')).damage > 0, 'nor to a Mold Breaker');
	},
	elementalist() {
		for (const move of ['flamethrower', 'surf', 'thunderbolt', 'icebeam']) {
			near(use(has('Elementalist'), move).damage / use(without(), move).damage, move === 'icebeam' ? 1 : 1.5, move);
		}
		const pair = ability => {
			const b = battle([without(['flamethrower']), has(ability)], [wall(), wall()], { doubles: true });
			turn(b, 'move 1 1, move 1', 'move 1, move 1');
			return b.dealt[0].damage;
		};
		near(pair('Elementalist') / pair('No Ability'), 1.5, "an ally's too");
	},
	energizate() {
		const { hits: [hit] } = use(has('Energizate'), 'swift', plain('Gyarados'));
		ok(hit.type === 'Electric' && hit.mod === 2, 'Normal to Electric');
		near(hit.damage / use(without(), 'swift', plain('Gyarados')).damage, 1.2 * 4 / 1.5, 'and 1.2x');
	},
	geigersense() {
		const boosts = foe => { const b = battle(has('Geiger Sense'), foe); return [b.me.boosts.atk, b.me.boosts.spa]; };
		is(boosts(plain('Hazma')), [1, 1], 'a Nuclear foe');
		is(boosts(wall()), [0, 0], 'no Nuclear type');
		is(boosts([wall(), plain('Hazma')]), [0, 0], 'nor one on the bench');
		is(battle(mon('Urayne'), wall()).me.boosts.atk, 0, 'nor itself');
		const b = battle([has('Geiger Sense'), plain('Hazma')], [wall(), wall()], { doubles: true });
		is(b.me.boosts.atk, 1, 'an ally counts');
	},
	infuriate() {
		const after = move => use(without(), move, has('Infuriate')).b.foe.boosts.atk;
		is([after('tackle'), after('swift'), after('doublehit')], [1, 0, 2], 'at each physical hit');
		const b = battle([has('Infuriate'), without(['earthquake'])], [wall(), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		ok(lost(b.me) > 0 && b.me.boosts.atk === 0, "an ally's does not count");
	},
	lazy() {
		const b = battle([has('Lazy', ['tackle']), without()], wall());
		is(b.me.status, 'slp', 'asleep on switching in');
		ok(b.log.some(line => line.startsWith('|-status|p1a: Snorlax|slp|[from] ability: Lazy')), 'and it says why');
		const slept = [1, 2, 3].map(() => /\|cant\|p1a: Snorlax\|slp/.test(turn(b)));
		is(slept, [true, true, false], 'for two turns');
		turn(b, 'switch 2');
		turn(b, 'switch 2');
		is(b.me.status, 'slp', 'and again the next time');
		const hurt = battle([without(), has('Lazy')], wall(['splash', 'toxic']));
		turn(hurt, 'switch 2', 'move 1');
		is(hurt.p1.active[0].status, 'slp', 'from the bench too');
		const copy = battle(has('Lazy', ['splash']), without(['skillswap']));
		turn(copy);
		is(copy.foe.ability, 'lazy', 'swapped');
		is(copy.foe.status, '', 'one that gets it on the field stays awake');
		const awake = battle([without(), has('Lazy')], wall());
		awake.p1.pokemon[1].setStatus('brn');
		turn(awake, 'switch 2');
		is(awake.p1.active[0].status, 'brn', 'nor with another status');
	},
	leadskin() {
		const hit = (move, by = without()) => use(by, move, has('Lead Skin'));
		ok(hit('gammaray').damage === 0 && hit('gammaray').log.includes('[from] ability: Lead Skin'), 'immune to Nuclear attacks');
		is(hit('nuclearwaste').b.foe.status, 'tox', 'but not to Nuclear Waste');
		ok(hit('icebeam').damage > 0, 'nor to other types');
		const b = battle(has('Lead Skin'), without(), { weather: 'fallout' });
		turn(b);
		ok(lost(b.me) === 0 && lost(b.foe) > 0, 'nor hurt by Fallout');
	},
	petrify() {
		const b = battle([has('Petrify'), without()], [wall(), wall()], { doubles: true });
		is(b.p2.active.map(p => p.boosts.spe), [-1, -1], 'both foes');
		is(b.p1.active[1].boosts.spe, 0, 'not the ally');
		const sub = battle([without(), has('Petrify')], wall(['substitute']));
		turn(sub);
		turn(sub, 'switch 2');
		is(sub.foe.boosts.spe, 0, 'nor one behind a substitute');
		is(battle(has('Petrify'), wall(['splash'], { ability: 'Clear Body' })).foe.boosts.spe, 0, 'nor a Clear Body');
	},
	quickcharge() {
		const b = battle([has('Quick Charge', ['tackle']), without()], mon('Steelix', '', ['extremespeed'], PLAIN));
		const first = log => /\|move\|(p\d)a/.exec(log)[1];
		is([first(turn(b)), first(turn(b))], ['p1', 'p2'], 'before Extreme Speed on its first turn alone');
		turn(b, 'switch 2');
		turn(b, 'switch 2');
		is(first(turn(b)), 'p1', 'and again when it comes back');
	},
	rebuild() {
		const healed = (foe, setup = b => b.me.sethp(100)) => {
			const b = battle(has('Rebuild'), foe);
			setup(b);
			const log = turn(b);
			return [log.includes('|-heal|p1a: Snorlax'), b.me.hp - 100, part(b.me, 8)];
		};
		const [heals, by, eighth] = healed(wall());
		ok(heals && by === eighth, `an eighth: ${by} of ${eighth}`);
		is(healed(wall(['tackle']), b => b.me.sethp(300))[0], false, 'not when hit');
		ok(healed(wall(['willowisp']))[0], 'a status move is no hit');
		const b = battle(has('Rebuild'), wall(['tackle', 'splash']));
		turn(b);
		b.me.sethp(100);
		turn(b, 'move 1', 'move 2');
		is(b.me.hp, 100 + part(b.me, 8), 'and heals the turn after');
	},
	sharpcoral() {
		for (const [move, what] of [['tackle', 'Attack'], ['swift', 'Special Attack']]) {
			near(use(has('Sharp Coral'), move).damage / use(without(), move).damage, 2, `${what} doubled`, 0.05);
			near(use(without(), move, has('Sharp Coral')).damage / use(without(), move, without()).damage, 2, `the defense against it halved`, 0.05);
		}
	},
	soundboost() {
		near(use(has('Sound Boost'), 'hypervoice').damage / use(without(), 'hypervoice').damage, 1.3, 'a sound move');
		near(use(has('Sound Boost'), 'swift').damage, use(without(), 'swift').damage, 'no other', 0.001);
	},
	stormbringer() {
		const b = battle(has('Stormbringer'), wall());
		ok(b.field.isWeather('thunderstorm') && b.field.weatherState.duration === 5, 'a Thunderstorm, for five turns');
		ok(b.log.some(line => line.startsWith('|-weather|Thunderstorm|[from] ability: Stormbringer|[of] p1a')), 'and it says whose');
	},
};
kit.run(ABILITY_TESTS, Object.keys(ABILITIES), 'the abilities');

// ---- The moves.
/** One that only does damage: its type, and roughly the power of an official one like it. */
const strength = (move, like, scale, mine = without(), foe = wall()) => {
	const { damage, hits, b, log } = use(mine, move, foe);
	is(hits[0].type, dex.moves.get(move).type, 'its type');
	near(damage / use(mine, like, foe).damage, scale, `as strong as it should be, beside ${like}`, 0.05);
	return { b, log, hits };
};
const LUCKY = { lucky: true };
/** The accuracy a move is used with in this weather (true: it cannot miss). */
const accuracy = (move, weather) => {
	const b = battle(without([move]), wall(), { weather });
	let seen;
	const run = b.runEvent.bind(b);
	b.runEvent = (name, target, source, effect, relay, ...rest) => { if (name === 'Accuracy' && effect.id === move) seen = relay; return run(name, target, source, effect, relay, ...rest); };
	turn(b);
	return seen;
};
/** Nuclear against a Hazma, which resists it. */
const hazma = () => plain('Hazma', ['splash'], { evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } });
const MOVE_TESTS = {
	atomicpunch() {
		const { hits: [hit], b } = use(without(), 'atomicpunch', plain('Snorlax'), LUCKY);
		ok(hit.mod === 1 && b.foe.status === 'par', 'super effective, paralyzes');
		is(use(without(), 'atomicpunch', hazma()).hits[0].mod, -1, 'resisted by Nuclear');
		is(use(without(), 'atomicpunch', plain('Registeel')).hits[0].mod, -1, 'and by Steel');
		near(use(has('Iron Fist'), 'atomicpunch').damage / use(without(), 'atomicpunch').damage, 1.2, 'a punch');
	},
	expunge() {
		is(use(without(), 'expunge', hazma()).hits[0].mod, 1, 'super effective on Nuclear');
		is(use(without(), 'expunge', plain('Registeel')).hits[0].mod, -1, 'not on Steel');
		is([accuracy('expunge', ''), accuracy('expunge', 'fallout')], [70, 100], 'and does not miss in Fallout');
	},
	fallout() {
		const b = battle([plain('Snorlax', ['fallout', 'splash']), wall()], plain('Kinetmunk-Nuclear'));
		const log = turn(b);
		ok(log.includes('|-weather|Fallout') && b.field.isWeather('fallout'), 'the weather');
		ok(lost(b.me) === part(b.me, 4) && log.includes('[from] Fallout'), 'a quarter for one weakness');
		is(lost(b.foe), 0, 'nothing for a Nuclear type');
		const turns = [2, 3, 4, 5].map(() => { const before = b.me.hp; turn(b, 'move 2'); return before - b.me.hp; });
		is(turns, [0, part(b.me, 4), 0, 0], 'again on the third turn alone');
		is(b.field.weather, '', 'and it is over after five');
		const hurt = foe => { const b = battle(wall(['splash'], { ability: 'Magic Guard' }), foe, { weather: 'fallout' }); turn(b); is(lost(b.me), 0, 'nothing with Magic Guard'); return b.foe; };
		const gyarados = hurt(plain('Gyarados'));
		is(lost(gyarados), part(gyarados, 2), 'half for two');
		is(lost(hurt(plain('Metagross'))), 0, 'nothing for a Steel type');
		const again = battle(without(['fallout']), wall(), { weather: 'fallout' });
		ok(turn(again).includes('|-fail|p1a'), 'fails in Fallout');
		// Three quarters of a super effective hit on a Nuclear type.
		const hit = (weather, foe, move = 'flamethrower') => use(without(), move, foe, { weather }).damage;
		near(hit('fallout', hazma()) / hit('', hazma()), 0.75, 'Nuclear types take less from super effective hits');
		near(hit('fallout', hazma(), 'gammaray') / hit('', hazma(), 'gammaray'), 1, 'not from the others', 0.001);
		near(hit('fallout', plain('Ferrothorn')) / hit('', plain('Ferrothorn')), 1, 'nor do other types', 0.001);
	},
	fissionburst() {
		const b = battle([without(['fissionburst']), wall()], [wall(), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		ok(b.p1.pokemon[0].fainted && lost(b.p1.active[1]) > 0 && b.p2.active.every(p => lost(p) > 0), 'everybody around, and the user faints');
		const damp = use(without(), 'fissionburst', wall(['splash'], { ability: 'Damp' }));
		ok(!damp.b.me.fainted && damp.damage === 0 && damp.log.includes('|cant|p2a: Blissey|ability: Damp|Fission Burst|'), 'not beside Damp');
	},
	gammaray() {
		strength('gammaray', 'swift', 40 / 60 * 2 / 1.5);
	},
	halflife() {
		const { b } = use(without(), 'halflife', wall(), { before(b) { b.foe.sethp(301); } });
		is(b.foe.hp, 151, 'half of what is left');
		const last = use(without(), 'halflife', wall(), { before(b) { b.foe.sethp(1); } });
		ok(last.b.foe.fainted, 'and the last HP');
	},
	nuclearslash() {
		const { b } = strength('nuclearslash', 'bodyslam', 55 / 85 * 2 / 1.5);
		is(b.dex.moves.get('nuclearslash').critRatio, 2, 'critical hits more often');
		near(use(has('Sharpness'), 'nuclearslash').damage / use(without(), 'nuclearslash').damage, 1.5, 'a slicing move');
	},
	nuclearwaste() {
		is(use(without(), 'nuclearwaste').b.foe.status, 'tox', 'badly poisons');
		is(use(without(), 'nuclearwaste', plain('Registeel')).b.foe.status, '', 'not a Steel type');
		is(use(without(), 'nuclearwaste', wall(['splash'], { ability: 'Magic Bounce' })).b.me.status, 'tox', 'and bounces');
	},
	nuclearwind() {
		strength('nuclearwind', 'swift', 65 / 60 * 2 / 1.5);
		ok(!use(without(), 'nuclearwind').b.field.isWeather('fallout'), 'seldom');
		ok(use(without(), 'nuclearwind', wall(), LUCKY).log.includes('|-weather|Fallout'), 'brings Fallout');
		is(use(without(), 'nuclearwind', wall(['splash'], { ability: 'Wind Rider' })).damage, 0, 'a wind move');
	},
	protonbeam() {
		is(strength('protonbeam', 'swift', 100 / 60 * 2 / 1.5).b.me.boosts.spa, -2, 'and lowers the Special Attack');
	},
	quantumleap() {
		const b = battle(plain('Jolteon', ['quantumleap']), wall(['protect', 'swift']));
		const log = turn(b, 'move 1', 'move 2');
		ok(log.includes('|-prepare|p1a: Jolteon|Quantum Leap') && lost(b.me) === 0 && lost(b.foe) === 0, 'away for a turn');
		turn(b, 'move 1', 'move 1');
		ok(lost(b.foe) > 0, 'then through Protect');
		const herb = battle(mon('Snorlax', 'Power Herb', ['quantumleap'], PLAIN), wall());
		turn(herb);
		ok(lost(herb.foe) > 0, 'at once with a Power Herb');
	},
	radioacid() {
		is(strength('radioacid', 'swift', 2 / 1.5).b.foe.status, '', 'not always');
		is(use(without(), 'radioacid', wall(), LUCKY).b.foe.status, 'brn', 'burns');
	},
	causticbreath() {
		const b = battle([without(['causticbreath']), wall()], [wall(), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(b.p2.active.map(p => [p.boosts.def, p.boosts.spd]), [[-1, -1], [-1, -1]], 'both foes');
		is(lost(b.p1.active[1]), 0, 'not the ally');
		strength('causticbreath', 'swift', 1 / 1.5);
	},
	coralbreak() {
		const hit = evs => use(without(), 'coralbreak', wall(['splash'], { evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...evs } })).damage;
		ok(hit({ def: 252 }) < hit({}) && hit({ spd: 252 }) === hit({}), 'against the Defense');
		near(use(without(), 'coralbreak').damage / use(without(), 'psyshock').damage, 1, 'as strong as Psyshock');
	},
	drainlife() {
		const { b, hits: [hit] } = use(without(), 'drainlife', wall(), { before(b) { b.me.sethp(100); } });
		ok(Math.abs(b.me.hp - 100 - hit.damage / 2) <= 1, 'half of the damage');
	},
	flameimpact() {
		const b = battle(without(['flameimpact']), mon('Jolteon', '', ['quickattack'], PLAIN));
		b.me.setStatus('frz');
		const log = turn(b);
		ok(/\|move\|p1a[^]*\|move\|p2a/.test(log), 'before Quick Attack');
		is(b.me.status, '', 'and thaws the user');
		strength('flameimpact', 'bodyslam', 65 / 85 / 1.5);
	},
	gemstoneglimmer() {
		is(strength('gemstoneglimmer', 'powergem', 75 / 80).b.foe.boosts.accuracy, 0, 'not always');
		is(use(without(), 'gemstoneglimmer', wall(), LUCKY).b.foe.boosts.accuracy, -1, 'lowers accuracy');
	},
	getlucky() {
		const { b } = strength('getlucky', 'psychic', 70 / 90);
		ok(b.me.volatiles['focusenergy'], 'focused');
		let ratio;
		const run = b.runEvent.bind(b);
		b.runEvent = (name, ...rest) => { const out = run(name, ...rest); if (name === 'ModifyCritRatio') ratio = out; return out; };
		turn(b);
		is(ratio, 3, 'two stages, and no more');
	},
	goldenfist() {
		strength('goldenfist', 'closecombat', 70 / 120);
	},
	infernalblade() {
		const mod = foe => use(without(), 'infernalblade', plain(foe)).hits[0].mod;
		is([mod('Clefable'), mod('Azumarill'), mod('Snorlax'), mod('Gyarados'), mod('Ferrothorn')], [1, 1, 0, -1, 2], 'super effective on every Fairy type');
		is(use(without(), 'infernalblade', wall(), LUCKY).b.foe.status, 'brn', 'burns');
	},
	instantcrush() {
		strength('instantcrush', 'psychic', 60 / 90);
		const log = turn(battle(without(['instantcrush']), mon('Jolteon', '', ['swift'], PLAIN)));
		ok(/\|move\|p1a[^]*\|move\|p2a/.test(log), 'goes first');
	},
	laserpulse() {
		const seen = {};
		for (let i = 0; i < 30; i++) {
			const [hit] = use(without(), 'laserpulse', wall(), { seed: [i, 2, 3, 4] }).hits;
			seen[hit.type] = 1;
		}
		is(Object.keys(seen).sort(), ['Electric', 'Fire', 'Ice'], 'one of three types');
		ok(['Electric', 'Fire', 'Ice'].includes(use(has('Pixilate'), 'laserpulse').hits[0].type), 'whatever the ability');
		near(use(has('Mega Launcher'), 'laserpulse').damage / use(without(), 'laserpulse').damage, 1.5, 'a pulse');
	},
	metalcruncher() {
		is(strength('metalcruncher', 'bodyslam', 120 / 85 / 1.5).b.foe.boosts.def, 0, 'not always');
		is(use(without(), 'metalcruncher', wall(), LUCKY).b.foe.boosts.def, -1, 'lowers the Defense');
		near(use(has('Strong Jaw'), 'metalcruncher').damage / use(without(), 'metalcruncher').damage, 1.5, 'a bite');
	},
	metalwhip() {
		const { b, hits } = strength('metalwhip', 'bodyslam', 50 / 85 / 1.5);
		is(lost(b.foe), hits[0].damage + part(b.foe, 8), 'and an eighth at the end of the turn');
		ok(b.foe.trapped || b.foe.volatiles['partiallytrapped'], 'trapped');
	},
	skyfall() {
		is(strength('skyfall', 'swift', 85 / 60 / 1.5).b.foe.status, '', 'not always');
		is(use(without(), 'skyfall', wall(), LUCKY).b.foe.status, 'par', 'paralyzes');
	},
	stickyterrain() {
		const b = battle([without(['stickyterrain', 'quickattack', 'tackle']), without()], [wall(['quickattack', 'splash']), plain('Gyarados')]);
		const log = turn(b, 'move 1', 'move 2');
		ok(log.includes('|-fieldstart|move: Sticky Terrain') && b.field.isTerrain('stickyterrain'), 'the terrain');
		const blocked = turn(b, 'move 3', 'move 1');
		ok(lost(b.me) === 0 && blocked.includes('|-activate|p1a: Snorlax|move: Sticky Terrain') && lost(b.foe) > 0, 'no priority move, any other');
		turn(b, 'move 2', 'switch 2');
		turn(b, 'move 2', 'move 1');
		ok(lost(b.p2.active[0]) > 0, 'one off the ground is hit');
		is(b.field.terrain, 'stickyterrain', 'four turns on');
		ok(turn(b, 'move 3', 'move 1').includes('|-fieldend|move: Sticky Terrain'), 'gone after five');
		const long = battle(mon('Snorlax', 'Terrain Extender', ['stickyterrain'], PLAIN), wall());
		turn(long);
		is(long.field.terrainState.duration, 7, 'eight with a Terrain Extender');
	},
	subduction() {
		const b = battle([without(['subduction']), wall()], [wall(), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([b.p1.active[1], ...b.p2.active].map(p => [lost(p) > 0, p.boosts.spe]), [[true, -2], [true, -2], [true, -2]], 'everybody around');
		ok(b.me.volatiles['confusion'], 'the user is confused');
		is(use(without(), 'subduction', wall(['splash'], { ability: 'Soundproof' })).damage, 0, 'a sound');
	},
	suddenstrike() {
		strength('suddenstrike', 'bodyslam', 40 / 85 / 1.5);
		ok(/\|move\|p1a[^]*\|move\|p2a/.test(turn(battle(without(['suddenstrike']), mon('Jolteon', '', ['swift'], PLAIN)))), 'goes first');
	},
	thunderstorm() {
		const b = battle([plain('Snorlax', ['thunderstorm', 'splash']), wall()], plain('Jolteon'));
		const log = turn(b);
		ok(log.includes('|-weather|Thunderstorm') && b.field.isWeather('thunderstorm'), 'the weather');
		ok(lost(b.me) === part(b.me, 8) && log.includes('[from] Thunderstorm'), 'an eighth where Electric is neutral');
		is(lost(b.foe), 0, 'nothing for an Electric type');
		const turns = [2, 3, 4, 5].map(() => { const before = b.me.hp; turn(b, 'move 2'); return before - b.me.hp; });
		is(turns, [0, part(b.me, 8), 0, 0], 'again on the third turn alone');
		is(b.field.weather, '', 'and it is over after five');
		const hurt = foe => { const b = battle(plain('Jolteon'), foe, { weather: 'thunderstorm' }); turn(b); return [lost(b.foe), b.foe]; };
		for (const [species, of] of [['Gyarados', 2], ['Lapras', 4], ['Dragonite', 8], ['Celebi', 16]]) {
			const [hp, foe] = hurt(plain(species));
			is(hp, part(foe, of), `1/${of} for ${species}`);
		}
		is(hurt(plain('Garchomp'))[0], 0, 'nothing for a Ground type');
		for (const ability of ['Lightning Rod', 'Motor Drive', 'Volt Absorb', 'Magic Guard']) is(hurt(has(ability))[0], 0, `nor with ${ability}`);
		is(hurt(plain('Snorlax', ['fly']))[0], 0, 'nor high in the air');
		const hit = (move, weather) => use(without(), move, wall(), { weather }).damage;
		near(hit('thunderbolt', 'thunderstorm') / hit('thunderbolt', ''), 1.5, 'Electric moves are stronger');
		near(hit('icebeam', 'thunderstorm') / hit('icebeam', ''), 1, 'no others', 0.001);
		is(['', 'raindance', 'sunnyday', 'thunderstorm'].map(weather => accuracy('thunder', weather)), [70, true, 50, true], 'Thunder does not miss');
		is(accuracy('hurricane', 'thunderstorm'), 70, 'Hurricane does');
		ok(turn(battle(without(['thunderstorm']), wall(), { weather: 'thunderstorm' })).includes('|-fail|p1a'), 'fails in a Thunderstorm');
	},
};
kit.run(MOVE_TESTS, Object.keys(MOVES), 'the moves');

// ---- One Pokemon and its formes are one to Species Clause; two that shared a number are two.
{
	kit.now = 'the numbers';
	const team = (...names) => TeamValidator.get(GAME).validateTeam(names.map(name => ({ ...mon(name, '', ['protect']), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } })));
	is(team('Actan', 'Urayne'), null, 'Actan and Urayne');
	ok(team('Actan', 'Actan-Nuclear'), 'not Actan and Actan-Nuclear');
	ok(team('Baariette', 'Baariette-Nuclear'), 'nor both Baariettes');
}
// ---- Sketch: an official move or one of Uranium's here, another fan game's in Everything only.
{
	kit.now = 'Sketch';
	const team = (name, move, format = GAME) => TeamValidator.get(format).validateTeam([{ ...mon(name, '', [move]), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }]);
	for (const name of ['Ratsy', 'Raffiti']) {
		is(['spore', 'gammaray', 'sketch'].map(move => team(name, move)), [null, null, null], `${name}: official ones, and the game's own`);
		is(team(name, 'magmadrift'), [`${name}'s move Magma Drift is not from Uranium. Partner: Everything takes them all.`], `${name}: none of Rejuvenation's`);
		is(team(name, 'magmadrift', kit.FORMAT), null, `${name}: but in Everything`);
	}
	is(TeamValidator.get('gen9partnerdigimon').validateTeam([{ ...mon('Agumon', '', ['pepperbreath']), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }]), null, 'the Digimon learn theirs, whose code is Infinity\'s');
}
kit.done('partner-uranium');
