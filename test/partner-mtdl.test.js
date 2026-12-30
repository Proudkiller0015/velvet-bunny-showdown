'use strict';
/**
 * Partner, MTDL Super Staff Bros (data/velvet/ruleset-mtdl.js): what every ability and move does, the random
 * teams, what the bot makes of it (src/staff.js), games of it, and that nobody else has any of it.
 *
 *   node test/partner-mtdl.test.js [games]
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const kit = require('./partner-kit.js');
const { ok, is, near, battle, turn, total, Dex, Battle } = kit;
const { Teams, BattleStream, getPlayerStreams } = require('pokemon-showdown');
const mtdl = require('pokemon-showdown/dist/data/velvet/ruleset-mtdl.js');
const rules = require('pokemon-showdown/dist/data/velvet/ruleset.js');
const every = require('pokemon-showdown/dist/data/velvet/every-ability.js');
const { BattleAI } = require('../src/ai');
const { BattleState } = require('../src/battle');
const { FORMAT } = require('../src/staff');

const GAMES = +process.argv[2] || 20;
const { CAST } = mtdl;
const plain = () => JSON.stringify(['gen9', 'gen9rp'].map(gen => [...['gholdengo', 'golbat', 'kyogre', 'grimmsnarl', 'samantha', 'araquanid', 'reuniclus'].map(id => Dex.mod(gen).species.get(id)),
	...['queenwrath', 'illusion', 'waterbubble', 'embodyaspectteal', 'protosynthesis'].map(id => Object.entries(Dex.mod(gen).abilities.get(id)).map(([key, value]) => [key, String(value)])),
	...['makeitrain', 'queenbeam', 'queensblitz', 'queensheal'].map(id => Object.entries(Dex.mod(gen).moves.get(id)).map(([key, value]) => [key, String(value)])),
	...['foxmonkey', 'head', 'larpbeam'].map(id => Dex.mod(gen).moves.get(id).exists), Dex.mod(gen).abilities.get('embodyaspect').exists, Dex.mod(gen).items.get('merchantite').exists, Dex.mod(gen).species.get('samanthaathome').exists]));
const before = plain();
const dex = Dex.forFormat(FORMAT);

/** Somebody of the cast with these moves (the first of each choice if not said). */
const who = (id, moves, extra = {}) => ({ ...new mtdl.Teams(null, [1, 2, 3, 4]).set(id), ...(moves ? { moves } : {}), ...extra });
const foe = (moves = ['splash'], extra = {}) => kit.wall(moves, { name: 'Foe', ...extra });
const mon = (species, moves = ['splash'], extra = {}) => ({ ...kit.mon('Snorlax', '', moves, { ability: 'No Ability' }), species, ...extra });
const fight = (mine, theirs = foe(), options = {}) => battle(mine, theirs, { format: FORMAT, ...options });
const hit = (mine, move, theirs = foe(), options = {}) => kit.use(mine, move, theirs, { format: FORMAT, ...options }).damage;
const said = (log, line) => log.split('\n').includes(line);
const text = b => b.log.join('\n');

const ABILITIES = {
	queenwrathathome() {
		const sam = moves => who('samantha', moves);
		const without = who('samantha', ['weightedswing'], { ability: 'No Ability' });
		is(kit.use(sam(), 'weightedswing', foe(), { format: FORMAT }).hits.length, 1, 'no second hit');
		near(hit(sam(), 'weightedswing'), hit(without, 'weightedswing'), 'no doubled attack');
		const [first, second] = (() => {
			const b = fight(sam(['splash']), foe(['nightshade', 'triattack']));
			const hits = [];
			for (let i = 0; i < 2; i++) { turn(b, 'move 1', 'move 2'); hits.push(total(b.dealt)); }
			return hits;
		})();
		near(first * 2, second, 'half damage at full HP', 0.05);
		const b = fight(sam(['splash']), foe(['toxic', 'machpunch', 'sandstorm', 'head', 'growl']));
		turn(b, 'move 1', 'move 1');
		is([b.me.status, b.me.hp], ['', b.me.maxhp], 'no status move');
		ok(/\|cant\|/.test(turn(b, 'move 1', 'move 2')) && b.me.hp === b.me.maxhp, 'no priority move');
		turn(b, 'move 1', 'move 3');
		is(b.me.hp, b.me.maxhp, 'nor sand');
		turn(b, 'move 1', 'move 4');
		is(b.me.hp, b.me.maxhp, 'nor Head');
		turn(b, 'move 1', 'move 5');
		is(b.me.boosts.atk, 0, 'nor a lowered stat');
		const one = fight(sam(['splash']), foe(['fissure', 'explosion'], { evs: { hp: 252, atk: 252, def: 0, spa: 0, spd: 0, spe: 0 } }));
		one.foe.setBoost({ atk: 6 });
		one.me.setBoost({ def: -6 });
		turn(one, 'move 1', 'move 2');
		is(one.me.hp, 1, 'and it survives any one hit from full HP');
		const slow = turn(fight(sam(['splash']), foe(['tackle'], { species: 'Ninjask', nature: 'Jolly', evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 252 } })), 'move 1', 'move 1');
		ok(slow.indexOf('|Tackle|') < slow.indexOf('|Splash|') && slow.includes('|Tackle|'), 'and it waits for whoever is faster');
	},
	hightide() {
		const b = fight(who('kora', ['splash'], { item: '' }));
		is([b.field.weather, b.field.weatherState.duration], ['raindance', 5], 'five turns of rain');
		b.me.sethp(100);
		turn(b);
		is(b.me.hp, 100 + Math.floor(b.me.baseMaxhp / 16), 'a sixteenth a turn');
		b.field.clearWeather();
		turn(b);
		is(b.me.hp, 100 + Math.floor(b.me.baseMaxhp / 16), 'not without rain');
	},
	larpbond() {
		const team = [who('justin', ['splash']), who('kora', ['splash'])];
		for (const move of ['bodyslam', 'closecombat', 'shadowball', 'head', 'willowisp', 'earthquake', 'judgment']) {
			const b = fight(team, [foe([move]), foe()]);
			is([b.me.species.name, b.me.illusion && b.me.illusion.name], ['Zoroark-Hisui', 'Kora'], 'it looks like Kora');
			ok(b.log.some(line => line.startsWith('|switch|p1a: Kora|Kyogre')) && !/switch\|p1a: Justin/.test(b.log.filter(line => !/^\|(request|sideupdate)/.test(line)).join('\n').split('\n').filter((line, i, all) => all[i - 2] !== '|split|p1').join('\n')), 'to the foe');
			const log = turn(b);
			const falls = ['bodyslam', 'closecombat', 'shadowball', 'judgment'].includes(move);
			is(b.foe.fainted, falls, `${move}: ${falls ? 'the foe faints' : 'nothing happens'}`);
			if (move !== 'head') is([b.me.boosts.atk, b.me.boosts.spa, b.me.boosts.spe], falls ? [1, 1, 1] : [0, 0, 0], `${move}: the boosts`);
			if (falls) ok(!b.me.illusion && said(log, '|-message|Foe fell for the larp!'), 'and the disguise is off');
		}
		// Seen, and a second time.
		const b = fight(who('justin', ['splash', 'terablast']), [foe(['bodyslam', 'protect']), foe(['bodyslam', 'tackle'])]);
		is(b.me.illusion, null, 'alone it is nobody else');
		turn(b);
		b.choose('p2', 'switch 2');
		turn(b, 'move 1', 'move 2');
		is([b.p2.active[0].fainted, b.p2.pokemonLeft, b.me.boosts.atk], [true, 0, 1], 'every time, the boost once');
		// A miss, Protect, a status move, a move that ignores immunity.
		const away = fight(who('justin', ['protect', 'fly']), foe(['bodyslam', 'growl']));
		turn(away);
		ok(!away.foe.fainted, 'not through Protect');
		turn(away, 'move 2', 'move 1');
		ok(!away.foe.fainted, 'nor a miss');
		turn(away, 'move 1', 'move 2');
		ok(!away.foe.fainted, 'nor a status move');
		const scrappy = fight(who('justin', ['splash']), foe(['bodyslam'], { ability: 'Scrappy' }));
		turn(scrappy);
		ok(!scrappy.foe.fainted && scrappy.me.hp < scrappy.me.maxhp, 'nor one that does hit it (Scrappy)');
		const tera = fight(who('justin', ['splash'], { teraType: 'Fighting' }), foe(['bodyslam']));
		turn(tera, 'move 1 terastallize');
		ok(!tera.foe.fainted && tera.me.hp < tera.me.maxhp, 'nor when it is of another type');
	},
	merchantsynthesis() {
		const b = fight(who('epic', ['splash', 'dragonclaw'], { nature: 'Adamant' }));
		turn(b, 'move 1 mega');
		is([b.me.species.name, b.me.getAbility().name, b.me.getTypes()], ['Gouging Fire-Merchant', 'Merchantsynthesis', ['Fire', 'Dragon']], 'the Mega');
		is(b.me.species.bst, Dex.species.get('Gouging Fire').bst + 100, '100 more than Gouging Fire');
		is([b.field.weather, b.me.item, b.me.volatiles.merchantsynthesis.bestStat], ['', 'merchantite', 'atk'], 'without sun or an item');
		const strong = b.runEvent('ModifyAtk', b.me, b.foe, dex.getActiveMove('dragonclaw'), 1000);
		is(strong, 1300, '1.3x');
		// A Mold Breaker besides, and W Seed's gas doesn't stop it.
		const quake = against => { const f = fight(who('epic', ['splash', 'earthquake'], { nature: 'Adamant' }), against); turn(f, 'move 1 mega'); turn(f, 'move 2'); return f; };
		const levitating = quake(foe(['splash'], { ability: 'Levitate' }));
		ok(levitating.foe.hp < levitating.foe.maxhp, 'through Levitate');
		const seeded = quake(who('wseed', ['splash'], { item: '' }));
		ok(!seeded.me.ignoringAbility() && seeded.foe.hp < seeded.foe.maxhp, "through W Seed's Wonder Guard");
		const fast = fight(who('epic', ['splash'], { nature: 'Jolly', evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 252 } }));
		turn(fast, 'move 1 mega');
		is([fast.me.volatiles.merchantsynthesis.bestStat, fast.me.getStat('spe')], ['spe', Math.floor(fast.me.getStat('spe', false, true) * 1.5)], 'or 1.5x Speed');
		is(fight(who('epic')).me.trySetStatus && !!fight(who('epic', ['splash']), foe(['knockoff'])).me.item, true, 'it holds the stone');
	},
	embodyaspect() {
		const spider = moves => who('araquanid', moves);
		near(hit(spider(), 'liquidation'), hit(who('araquanid', null, { ability: 'No Ability' }), 'liquidation') * 2, 'Water is 2x');
		near(hit(mon('Charizard'), 'flamethrower', spider(['splash'])) * 2, hit(mon('Charizard'), 'flamethrower', who('araquanid', ['splash'], { ability: 'No Ability' })), 'Fire a half', 0.05);
		const b = fight(spider(['splash']), foe(['taunt', 'encore', 'willowisp']));
		turn(b);
		is([!!b.me.volatiles.taunt, b.me.m.herbUsed, b.me.item], [false, true, 'focussash'], 'the herb against Taunt, and the sash stays');
		turn(b, 'move 1', 'move 2');
		ok(b.me.volatiles.encore, 'once');
		turn(b, 'move 1', 'move 3');
		is(b.me.status, '', 'no burn');
		is([dex.abilities.get('Embody Aspect').id, dex.abilities.get('Embody Aspect (Teal)').id], ['embodyaspect', 'embodyaspectteal'], "none of Ogerpon's");
		is(String(dex.abilities.get('embodyaspectteal').onStart), String(Dex.abilities.get('embodyaspectteal').onStart), 'which are as they were');
		const pon = fight(mon('Ogerpon-Teal-Tera', ['splash'], { ability: 'Embody Aspect (Teal)' }));
		is(pon.me.getAbility().id, 'embodyaspectteal', 'and work');
	},
	everyability() {
		const seed = (moves = ['splash'], extra) => who('wseed', moves, { item: '', ...extra });
		const real = every.list();
		const official = Dex.mod('gen9').abilities.all().filter(ability => ability.num > 0 && ability.isNonstandard !== 'CAP').map(ability => ability.id);
		is([real.length, official.filter(id => !real.includes(id))], [official.length - 2, ['imposter', 'klutz']], 'every one but Imposter and Klutz');
		ok(['wonderguard', 'truant', 'slowstart', 'defeatist', 'neutralizinggas', 'illusion', 'trace', 'drizzle', 'drought'].every(id => real.includes(id)), 'the bad ones too');
		const b = fight([seed(), who('cuane', ['splash'])], [who('araquanid', ['liquidation', 'closecombat', 'thunderwave', 'splash']), foe(['bugbuzz', 'splash'])]);
		const at = b.log.findIndex(line => /abilities start at once/.test(line));
		const entry = b.log.slice(at);
		ok(at > 0 && entry.length < 20, `${entry.length} lines for all of it`);
		is([b.me.illusion.name, b.field.weather, b.field.terrain, b.me.getTypes()], ['Cuane', 'desolateland', 'psychicterrain', ['Psychic']], 'a disguise, a weather, a terrain and its type');
		is(real.every(id => b.me.hasAbility(id)), true, 'all of them are on');
		is([b.foe.ignoringAbility(), b.me.ignoringAbility(), b.me.ignoringItem()], [true, false, false], 'its gas is not for itself, and it can use its item');
		turn(b, 'move 1', 'move 2');
		is(b.me.hp, b.me.maxhp, 'Wonder Guard: not Fighting on Psychic');
		turn(b, 'move 1', 'move 3');
		is(b.me.status, '', 'no status move');
		// (It came in with a loafing turn to come: Truant.)
		ok(b.log.some(line => /\|cant\|p1a[^|]*\|ability: Truant/.test(line)), 'Truant');
		turn(b, 'switch 2');
		const [left] = b.p1.pokemon.filter(p => p.name === 'W Seed');
		is([left.m.every, Object.keys(left.volatiles), b.foe.ignoringAbility(), b.field.weather], [null, [], false, ''], 'nothing stays behind');
		turn(b, 'switch 2');
		is(b.p1.active[0].hasAbility('hugepower'), true, 'and back again');
		// The berry comes back every time, by Mega Sol, for Cloud Nine takes the sun out of the weather: a hit, a full bar, a new berry.
		// (Splash makes it Normal, Protean; each hit makes it the hit's type, Color Change. So the same move never lands twice.)
		const sun = fight(who('wseed', ['splash']), foe(['closecombat', 'aerialace', 'smackdown', 'splash']));
		is([sun.me.level, sun.me.maxhp, sun.me.item, sun.field.weather, sun.field.effectiveWeather()], [1, 12, 'oranberry', 'desolateland', ''], 'level 1, its berry, and a sun that Cloud Nine hides');
		for (let i = 0; i < 5; i++) {
			sun.me.hp = 1;
			sun.me.eatItem();
			is([sun.me.hp, sun.me.item], [12, ''], 'berry ' + (i + 1) + ': eaten and full again');
			turn(sun, 'default', 'move 4');
			is([sun.me.hp, sun.me.item], [12, 'oranberry'], 'and harvested');
		}
		// A real hit: Sturdy, the berry, Harvest. (Its type is the last thing it did or was hit by, so not every one lands.)
		let landed = 0;
		for (let i = 0; i < 40 && !landed && !sun.ended; i++) if (/-damage\|p1a/.test(turn(sun, 'default', 'move ' + (i % 3 + 1)))) landed++;
		is([landed, sun.me.hp, sun.me.item], [1, 12, 'oranberry'], 'hit: full and with a berry again at the end of the turn');
		// So do the others at the end of a turn.
		ok(sun.me.boosts.spe || sun.log.some(line => /Speed Boost|Moody/.test(line)), 'Speed Boost and Moody');
		// Whatever else is there or comes later, the sky is Desolate Land's.
		ok(real.includes('primordialsea'), 'Primordial Sea too');
		for (const ability of ['Drizzle', 'Primordial Sea', 'Delta Stream', 'Desolate Land', 'Trace', 'Cloud Nine']) {
			const sky = fight([seed(), who('cuane', ['splash'])], [foe(['raindance', 'splash'], { ability, item: 'Shed Shell' }), who('kora', ['splash'], { item: 'Shed Shell' })]);
			const seen = [sky.field.weather];
			for (const [mine, theirs] of [['move 1', 'move 1'], ['move 1', 'switch 2'], ['move 1', 'switch 2'], ['switch 2', 'move 2'], ['switch 2', 'move 2']]) { turn(sky, mine, theirs); if (sky.p1.active[0].name === 'W Seed') seen.push(sky.field.weather); }
			is(seen, Array(5).fill('desolateland'), 'the sun, against ' + ability);
		}
		// Baton Pass takes none along.
		const pass = fight([seed(['batonpass']), who('cuane', ['splash'])], foe());
		pass.choose('p1', 'move 1'); pass.choose('p2', 'move 1');
		if (pass.p1.requestState === 'switch') pass.choose('p1', 'switch 2');
		is([pass.p1.active[0].name, !!pass.p1.active[0].m.every, pass.p1.active[0].getAbility().name], ['Cuane', false, 'Something Stinks'], 'not to a teammate');
		// Mold Breaker's kind goes through; Trace adds.
		const sam = fight(seed(), who('samantha', ['queenbeamathome']));
		ok(!sam.foe.ignoringAbility(), 'Samantha at Home keeps hers');
		turn(sam);
		ok(sam.me.hp < sam.me.maxhp, 'and goes through it');
		const kora = fight(seed(), who('kora', ['splash']));
		is([kora.me.ability, kora.me.hasAbility('hightide')], ['everyability', true], 'Trace comes on top');
		const two = fight(seed(), who('wseed', ['splash'], { item: '' }));
		for (let i = 0; i < 4; i++) turn(two, 'default', 'default');
		ok(!two.log.some(line => /STACK|object Object/.test(line)), 'two of them');
		// Somebody with nothing against it.
		for (const [mine, theirs] of [[seed(['splash']), foe(['bodyslam', 'recover'])], [who('wseed'), [foe(['bodyslam', 'recover']), foe(['swift', 'softboiled'])]]]) {
			const long = fight(mine, theirs);
			const start = Date.now();
			let slowest = 0;
			while (!long.ended) {
				const from = Date.now();
				for (const side of long.sides) if (side.requestState && !side.isChoiceDone()) long.choose(side.id, side.id === 'p2' && long.turn % 2 && side.requestState === 'move' && !side.activeRequest.active[0].moves[1]?.disabled && side.activeRequest.active[0].moves[1] ? 'move 2' : 'default');
				slowest = Math.max(slowest, Date.now() - from);
			}
			ok(long.turn <= 1000, `it ends (turn ${long.turn}, ${Date.now() - start} ms, the slowest ${slowest} ms)`);
			console.log(`  W Seed against nothing that hurts it: over on turn ${long.turn}, ${((Date.now() - start) / long.turn).toFixed(1)} ms a turn, the slowest ${slowest} ms`);
		}
	},
	somethingstinks() {
		for (const [move, status] of [['tackle', 'tox'], ['swift', '']]) {
			const b = fight(who('cuane', ['splash']), foe([move]));
			turn(b);
			is(b.foe.status, status, move);
		}
	},
	cheesestrat() {
		for (const [ability, status] of [['Cheese Strat', 'par'], ['Prankster', '']]) {
			const b = fight(who('cheese', ['thunderwave'], { ability }), mon('Umbreon', ['splash']));
			const log = turn(b);
			is(b.foe.status, status, `${ability} on a Dark type`);
			if (ability === 'Cheese Strat') ok(log.indexOf('Thunder Wave') < log.indexOf('Splash'), 'first');
		}
		const b = fight(who('cheese', ['thunderwave']), mon('Regieleki', ['splash', 'quickattack']));
		ok(/Thunder Wave[^]*Splash/.test(turn(b)), 'before somebody faster');
	},
	eternalaura() {
		const v2 = moves => who('v2', moves, { item: '' });
		const kyogre = mon('Kyogre', ['splash']);
		const log = fight(v2(['splash']), kyogre).log.join('\n');
		ok(/\|-ability\|p1a: V2\|Eternal Aura/.test(log), 'said so');
		// Fairy moves at 1.33x, whoever uses them, and nothing else.
		const none = { ability: 'Honey Gather' };
		const plain = who('v2', ['splash'], { item: '', ...none });
		near(hit(v2(), 'moonblast', kyogre), hit(plain, 'moonblast', kyogre) * 1.33, 'its own Fairy move', 0.03);
		near(hit(mon('Mew'), 'moonblast', v2(['splash'])), hit(mon('Mew'), 'moonblast', plain) * 1.33, "the foe's as well", 0.03);
		near(hit(v2(), 'bugbuzz', kyogre), hit(plain, 'bugbuzz', kyogre), 'not another one', 0.03);
		// One aura, not two.
		const mirror = mon('Kyogre', ['splash'], { ability: 'Fairy Aura' });
		near(hit(v2(), 'moonblast', mirror), hit(v2(), 'moonblast', kyogre), 'one aura at a time', 0.03);
		near(hit(mirror, 'moonblast', v2(['splash'])), hit(kyogre, 'moonblast', v2(['splash'])), 'the other way round too', 0.03);
		// Magic Guard: only attacks.
		const b = fight([who('kora', ['splash']), v2(['lightofruin', 'splash'])], foe(['stealthrock', 'toxic', 'leechseed', 'nightshade']));
		turn(b);
		turn(b, 'switch 2', 'move 2');
		const me = () => b.p1.active[0];
		turn(b, 'move 1', 'move 3');
		is([me().species.name, me().hp === me().maxhp, me().status], ['Swadloon-Eternal', true, 'tox'], 'no rocks, poison, seeds or recoil');
		turn(b, 'move 2', 'move 4');
		is(me().maxhp - me().hp, 100, 'an attack does');
	},
	goldenweb() {
		const b = fight([who('toast', ['splash']), who('kora', ['splash'])], [foe(['thunderwave', 'splash']), who('cuane', ['splash'])]);
		is(Object.keys(b.p2.sideConditions), ['stickyweb'], 'Sticky Web on entry');
		is(Object.keys(b.p1.sideConditions), [], 'not on its own side');
		turn(b, 'move 1', 'move 1');
		is(b.me.status, '', 'no status move works on it');
		turn(b, 'move 1', 'switch 2');
		is(b.p2.active[0].boosts.spe, -1, 'who comes in is slower');
		turn(b, 'switch 2');
		const log = turn(b, 'switch 2');
		ok(!/Golden Web/.test(log), 'nothing to say when it is there already');
	},
	bubblebath() {
		const b = fight(who('frubah', ['splash'], { item: '' }), foe(['surf', 'toxic', 'willowisp', 'splash']));
		b.me.sethp(100);
		const max = b.me.maxhp, tick = Math.floor(max / 16);
		turn(b, 'move 1', 'move 1');
		is(b.me.hp, 100 + Math.floor(max / 4) + tick, 'Surf heals it, and so does the turn');
		for (const move of [2, 3]) {
			const hp = b.me.hp;
			const log = turn(b, 'move 1', `move ${move}`);
			ok(log.includes(`|-status|p1a: ${CAST.frubah.name}|`) && /Bubble Bath/.test(log), 'a status is one for the turn');
			is([b.me.status, b.me.hp], ['', hp + tick], 'and has not hurt it');
		}
		b.me.sethp(max);
		ok(!/-heal/.test(turn(b, 'move 1', 'move 4')), 'nothing at full HP');
	},
	merchantdeal() {
		const { merchant, wseed } = CAST;
		const log = [];
		const sale = (theirs, terrain = false) => {
			const b = fight([who('merchant'), who('kora', ['splash'])], [{ ...theirs, moves: ['splash'] }, foe()]);
			if (!terrain) b.field.clearTerrain();
			log.push(b.log.join('\n'));
			const hp = b.me.hp;
			log.push(turn(b));
			return { b, hp, lost: total(b.dealt) };
		};
		// RP's own three, with their own effects.
		const { b, hp, lost } = sale(foe());
		is(who('merchant').moves, ["Merchant's Call"], 'one move');
		ok(/\|-ability\|p1a: Merchant\|Merchant Deal/.test(log[0]), 'said so');
		is(lost, hp, "Merchant's Call hits with all its HP");
		const me = b.p1.active[0];
		is([me.name, me.species.name, Object.values(me.species.baseStats), me.getAbility().name, me.hp, me.item, me.fainted, b.p1.pokemonLeft], ['Merchant', 'Nuzleaf-SOLD', [10, 190, 10, 190, 10, 190], 'No Refunds', me.maxhp, '', false, 2], 'and it comes back as Nuzleaf-SOLD');
		ok(/\|detailschange\|p1a: Merchant\|Nuzleaf-SOLD/.test(log[1]) && !log[1].includes(merchant.faint), 'under the same name, and not as one that fainted');
		is(b.p1.activeRequest.active[0].moves.map(move => move.move), ["Merchant's Call"], 'with the move');
		b.foe.sethp(b.foe.maxhp);
		ok(turn(b).includes(`|c|•Merchant|${merchant.faint}`), 'the second time is the last');
		is(b.p1.pokemonLeft, 1, 'then it has fainted');
		// A Mold Breaker, until it is sold.
		ok(sale(who('wseed')).lost > 0 && wseed.ability === 'Every Ability', "through W Seed's Wonder Guard");
		is(sale(who('wseed'), true).lost, 0, 'but no priority move gets through its Psychic Terrain');
		is(sale(mon('Shedinja', ['splash'], { ability: 'Sturdy' })).b.p2.pokemonLeft, 1, 'and Sturdy');
		const later = fight([who('merchant'), who('kora', ['splash'])], [foe(), who('wseed', ['splash'])]);
		turn(later);
		turn(later, 'move 1', 'switch 2');
		const seed = later.p2.active[0];
		is([seed.name, seed.hp], ['W Seed', seed.maxhp], 'not any more after it');
		// Out of PP.
		const out = fight([who('merchant'), who('kora', ['splash'])]);
		out.me.moveSlots[0].pp = 0;
		out.me.baseMoveSlots[0].pp = 0;
		turn(out, 'default');
		ok(/\|move\|p1a: Merchant\|Struggle/.test(turn(out, 'default')), 'without PP it struggles');
	},
	shrug() {
		const b = fight(who('richard', ['splash']), foe(['frostbreath']));
		turn(b);
		is([b.me.boosts.def, b.dealt[0].crit], [1, false], '+1 Defense, and Frost Breath is no critical hit');
	},
};

const MOVES = {
	queenbeamathome() {
		is(dex.moves.get('queenbeamathome').basePower * 2, Dex.mod('gen9rp').moves.get('queenbeam').basePower, 'half as strong as the real one');
		ok(hit(who('samantha'), 'queenbeamathome') > 0, 'it hits');
	},
	queensblitzathome() {
		is([dex.moves.get('queensblitzathome').basePower, Dex.mod('gen9rp').moves.get('queensblitz').basePower], [60, 200], 'weaker than the real one');
		const b = fight(who('samantha', ['queensblitzathome']), [foe(['splash']), foe(['splash'], { name: 'Other' })]);
		const log = turn(b, 'move 1', 'switch 2');
		ok(log.indexOf('|move|') > -1 && log.indexOf('|move|') < log.indexOf('|switch|'), 'still before a switch');
		ok(/\|-crit\|/.test(log), 'and always a critical hit');
	},
	queenshealathome() {
		const b = fight(who('samantha', ['queenshealathome'], { item: '' }), foe(['splash']));
		b.me.sethp(10);
		b.me.setStatus('brn');
		turn(b);
		is([b.me.hp, b.me.status], [10 + Math.ceil(b.me.maxhp / 2), ''], 'half of it, and no status');
	},
	weightedswing() {
		near(hit(who('samantha'), 'weightedswing', foe(), { before: b => b.field.addPseudoWeather('gravity', b.foe) }), hit(who('samantha'), 'weightedswing') * 1.5, '1.5x under Gravity');
		is([dex.moves.get('weightedswing').basePower, dex.moves.get('weightedswing').priority], [90, 1], 'as the owner said');
	},
	prog() {
		const b = fight(who('kora', ['prog', 'splash']), foe(['recover', 'splash']));
		const powers = [];
		const read = b.runEvent;
		b.runEvent = function (id, target, source, effect, relay, ...rest) {
			if (id === 'BasePower' && effect.id === 'prog') powers.push(relay);
			return read.call(this, id, target, source, effect, relay, ...rest);
		};
		const heal = () => b.foe.sethp(b.foe.maxhp);
		for (let i = 0; i < 6; i++) { heal(); turn(b); }
		heal();
		turn(b, 'move 2');
		turn(b, 'move 1');
		is(powers, [95, 135, 175, 215, 240, 240, 240], 'the power of each, whatever is in between');
		const back = fight([who('kora', ['prog']), who('cuane', ['splash'])], foe(['recover', 'splash']));
		turn(back);
		turn(back);
		turn(back, 'switch 2');
		turn(back, 'switch 2');
		is(back.p1.active[0].volatiles.prog, undefined, 'from the start again when it has left');
	},
	larpbeam() {
		const b = fight(who('justin', ['larpbeam']), mon('Registeel', ['calmmind', 'splash'], { evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 252, spe: 0 } }));
		turn(b, 'move 1', 'move 2');
		const plain = total(b.dealt);
		b.foe.sethp(b.foe.maxhp);
		b.foe.setBoost({ spa: 2, spd: 2, atk: -1 });
		turn(b, 'move 1', 'move 2');
		is([b.me.boosts.spa, b.me.boosts.spd, b.foe.boosts.spa, b.foe.boosts.spd, b.foe.boosts.atk], [2, 2, 0, 0, -1], 'the raised ones change hands');
		near(total(b.dealt), plain * 2, 'before the hit');
	},
	foxmonkey() {
		for (const [epic, mega] of [[who('epic', ['splash']), ''], [who('epic', ['splash']), ' mega']]) {
			const b = fight(who('toast', ['foxmonkey', 'splash']), [epic, foe()]);
			if (mega) turn(b, 'move 2', `move 1${mega}`);
			b.foe.setBoost({ evasion: 6 });
			turn(b, 'move 1');
			is([b.foe.fainted, /\|-mega\|/.test(text(b))], [true, !!mega], 'Epic faints');
			is(b.me.boosts, { atk: 1, def: 1, spa: 1, spd: 1, spe: 1, accuracy: 0, evasion: 0 }, 'and it is up in everything');
			is(b.me.moveSlots[0].maxpp, 1, 'once a battle');
		}
		const guard = fight(who('toast', ['foxmonkey']), who('epic', ['protect']));
		turn(guard);
		ok(!guard.foe.fainted && !guard.me.boosts.atk, 'not through Protect');
		const other = fight(who('toast', ['foxmonkey']), foe());
		turn(other);
		near(total(other.dealt), hit(who('toast'), 'flashcannon') * 90 / 80, 'on everybody else 90 power', 0.05);
		const zoroark = fight(who('toast', ['foxmonkey']), [who('justin', ['splash']), who('epic')]);
		turn(zoroark);
		ok(total(zoroark.dealt) > 0 && total(zoroark.dealt) !== zoroark.foe.maxhp, 'and on somebody who only looks like Epic');
	},
	soggytoast() {
		const b = fight(who('araquanid', ['soggytoast']), who('toast', ['thunderbolt']));
		const log = turn(b);
		ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), 'before a faster one');
		near(hit(who('araquanid'), 'soggytoast'), hit(who('araquanid'), 'liquidation') * 70 / 85, '70 power, doubled like its other Water moves', 0.03);
	},
	letsmerchant() {
		const b = fight(who('epic', ['letsmerchant']));
		ok(said(turn(b), "|c|•Epic|let's merchant, just this once"), 'Epic says it');
		is([b.me.boosts.atk, b.me.boosts.spe], [2, 2], '+2 and +2');
	},
	houseodds() {
		const seen = new Set();
		for (let seed = 1; seed < 20; seed++) seen.add(Math.round(hit(who('cuane'), 'houseodds', foe(), { before: b => { b.randomChance = (a, of) => of === 100 || (of === 2 && seed % 2 > 0); } })));
		const [low, high] = [...seen].sort((a, b) => a - b);
		is(seen.size, 2, 'two outcomes');
		near(high, low * 4, '200 and 50', 0.05);
	},
	baxshot() {
		const chill = who('toast', ['splash', 'encore']);
		const b = fight([who('misery'), who('kora', ['splash'])], [chill, foe()]);
		const names = () => b.p1.pokemon[b.p1.pokemon[0].species.baseSpecies === 'Baxcalibur' ? 0 : 1].moveSlots.map(slot => slot.move);
		const log = turn(b, 'move 3 mega');
		ok(/\|move\|p1a: Lord Misery\|Baxshot\|/.test(log) && !/\|move\|p1a: Lord Misery\|Icicle Spear/.test(log), 'the Icicle Spear of the turn it Mega Evolves is one already');
		is(log.split('\n').filter(line => line === '|-message|Lord Misery is now Mega Baxshot, and its Icicle Spear is now Baxshot!').length, 1, 'said once');
		is(b.p1.activeRequest.active[0].moves.map(move => [move.move, move.pp]).slice(2, 3), [['Baxshot', 7]], 'and in the list, with PP of its own');
		is(names(), ['Glaive Rush', 'Dragon Dance', 'Baxshot', 'Earthquake'], 'the other three as they were');
		turn(b, 'switch 2');
		const back = turn(b, 'switch 2');
		is(names(), ['Glaive Rush', 'Dragon Dance', 'Baxshot', 'Earthquake'], 'after a switch too');
		// One and the same Pokemon to everybody who reads the log.
		ok(/\|switch\|p1a: Lord Misery\|Baxcalibur-Mega/.test(back) && back.includes('|c|•Mega Baxshot|'), 'the log has its first name, the chat the new one');
		is(b.p1.pokemon.map(one => one.name).sort(), ['Kora', 'Lord Misery'], 'still two');
		// Held to its Icicle Spear, it goes on with what that has become.
		const held = fight(who('misery'), chill);
		turn(held, 'move 3');
		turn(held, 'move 3', 'move 2');
		held.foe.sethp(held.foe.maxhp);
		const after = turn(held, 'move 3 mega');
		ok(/\|move\|p1a: Lord Misery\|Baxshot\|/.test(after), 'after Encore as well');
		is(held.p1.activeRequest.active[0].moves.filter(move => !move.disabled).map(move => move.move), ['Baxshot'], 'and stays held to it');
		const mega = { ...who('misery'), species: 'Baxcalibur-Mega' };
		near(hit(mega, 'baxshot'), hit(mega, 'icepunch') * 2, '150 power', 0.03);
		const flags = dex.moves.get('baxshot');
		is([flags.category, flags.type, !!flags.flags.contact, flags.secondary], ['Physical', 'Ice', false, { chance: 10, status: 'frz' }], 'Ice, physical, no contact, 10% freeze');
	},
	extracheese() {
		const b = fight(who('cheese', ['extracheese']), foe(['growl']));
		turn(b);
		is([!!b.foe.volatiles.taunt, !!b.foe.volatiles.leechseed], [true, true], 'both');
		is(b.log.filter(line => /^\|move\|p1a/.test(line)).map(line => line.split('|')[3]), ['Extra Cheese', 'Taunt', 'Leech Seed'], 'one after the other');
		is(b.me.moveSlots[0].pp, b.me.moveSlots[0].maxpp - 1, 'for one PP');
		turn(b, 'move 1', 'move 1');
		ok(b.foe.volatiles.leechseed, 'still there after another one');
		const grass = fight(who('cheese', ['extracheese']), mon('Venusaur', ['growl']));
		turn(grass);
		is([!!grass.foe.volatiles.taunt, !!grass.foe.volatiles.leechseed], [true, false], 'a Grass type is taunted alone');
		const gold = fight(who('cheese', ['extracheese']), who('toast', ['splash']));
		turn(gold);
		is([!!gold.foe.volatiles.taunt, !!gold.foe.volatiles.leechseed], [false, false], 'not Toast');
		// It drains when Cheese is gone as well, and then feeds whoever comes in.
		const last = fight([who('cheese', ['extracheese'], { item: '' }), who('kora', ['splash'], { item: '' })], mon('Snorlax', ['closecombat', 'splash'], { evs: { hp: 252, atk: 252, def: 0, spa: 0, spd: 0, spe: 0 } }));
		turn(last);
		is([last.p1.pokemon.some(one => one.fainted), last.foe.maxhp - last.foe.hp], [true, Math.floor(last.foe.maxhp / 8)], 'the turn it faints');
		last.choose('p1', 'switch 2');
		turn(last, 'move 1', 'move 1');
		is(last.foe.maxhp - last.foe.hp, 2 * Math.floor(last.foe.maxhp / 8), 'and after');
	},
	cheeserind() {
		const b = fight(who('cheese', ['cheeserind'], { item: '' }), foe(['tackle']));
		const log = turn(b);
		is([b.me.maxhp - b.me.hp, !!b.me.volatiles.substitute], [Math.floor(b.me.maxhp / 4), true], 'a substitute, and no other damage');
		ok(/\|-activate\|p1a: Cheese\|(move: )?Protect/.test(log), 'and protected');
		const low = fight(who('cheese', ['cheeserind'], { item: '' }), foe(['tackle']));
		low.me.sethp(Math.floor(low.me.maxhp / 4));
		turn(low);
		is([low.me.hp, !!low.me.volatiles.substitute], [Math.floor(low.me.maxhp / 4), false], 'without the HP it only protects');
		const slow = fight(who('cheese', ['cheeserind'], { item: '' }), mon('Regieleki', ['extremespeed']));
		turn(slow);
		is(slow.me.maxhp - slow.me.hp, Math.floor(slow.me.maxhp / 4), 'before Extreme Speed');
		const taunted = fight(who('cheese', ['cheeserind', 'playrough']), foe(['taunt']));
		turn(taunted, 'move 2', 'move 1');
		ok(taunted.p1.activeRequest.active[0].moves[0].disabled, 'not under Taunt');
	},
	didyouknow() {
		// (Files of its own: did-you-know.txt is the owner's, and says what it likes.)
		const { FACTS } = mtdl;
		const file = path.join(os.tmpdir(), `did-you-know-${process.pid}.txt`);
		const load = text => { fs.writeFileSync(file, text); return FACTS.load(file); };
		const use = seed => turn(fight(who('frubah', ['didyouknow']), foe(), { seed: [seed, 5, 5, 5] })).split('\n');
		const said = messages => {
			Object.defineProperty(FACTS, 'all', { value: messages, configurable: true });
			const heard = new Set(Array.from({ length: 80 }, (_, i) => use(i + 1).filter(line => line.startsWith(`|c|•${CAST.frubah.name}|`)).join('\n')));
			is([...heard].sort(), messages.map(lines => lines.map(line => `|c|•${CAST.frubah.name}|${line}`).join('\n')).sort(), 'one of them each time, and in time all of them');
			is(use(1), use(1), "by the battle's own random numbers");
		};
		const words = Array.from({ length: 200 }, (_, i) => `word${i}`).join(' ');
		const was = FACTS.all;
		try {
			ok(was.length && was.every(lines => lines.length && lines.every(line => line.length <= 301 && !/[|\r\n]|^[/!]/.test(line))), 'what there is now can be said');
			const normal = load('# how it works\n\none\ntwo\nthree\n');
			is(normal, [['one'], ['two'], ['three']], 'a normal file');
			said(normal);
			const odd = load(`\ufeff# a comment\r\n\r\n   \r\nplain é😀 [from] here\r\n  # another\r\n/raw <b>x</b> | pipe\r\n!code | \r\n${words}\r\n${'x'.repeat(700)}\r\nlast`);
			is(odd.length, 6, 'an odd one: comments and empty lines are no messages');
			is(odd.slice(0, 3), [['plain é😀 [from] here'], [' /raw <b>x</b> ¦ pipe'], [' !code ¦']], 'no commands and no "|"');
			ok(odd[3].length > 4 && odd[3].every(line => line.length <= 300) && odd[3].join(' ') === words, 'a long one over several lines, all of it, split at spaces');
			is(odd[4].map(line => line.length), [300, 300, 100], 'a word too long as well');
			said(odd);
			const none = load('\r\n# nothing\r\n \r\n');
			is([none, load(''), FACTS.load(`${file}.none`)], Array(3).fill([[FACTS.otherwise]]), 'an empty one, and none at all');
			said(none);
		} finally {
			Object.defineProperty(FACTS, 'all', { value: was, configurable: true });
			fs.rmSync(file, { force: true });
		}
		const foes = foe(['splash'], { ability: 'No Ability' });
		near(hit(who('frubah'), 'didyouknow', foes), hit(who('frubah'), 'scald', foes) * 200 / 80, '200 power', 0.03);
	},
	uhhidk() {
		const seen = {};
		for (let seed = 1; seed < 40; seed++) {
			const b = fight(who('richard', ['uhhidk']), mon('Mew'), { seed: [seed, 5, 5, 5] });
			const log = turn(b);
			const [, move] = /\|move\|p1a: Richard\|(?!Uhh Idk)([^|]+)\|/.exec(log);
			seen[move] = total(b.dealt);
		}
		is(Object.keys(seen).sort(), [...mtdl.IDK.moves].sort(), 'all four');
		for (const move in seen) near(seen[move], hit(who('richard'), dex.moves.get(move).id, mon('Mew')) * 1.5, `${move} at 1.5x`, 0.04);
		const taunted = fight(who('richard', ['uhhidk']), mon('Mew', ['taunt']));
		turn(taunted);
		turn(taunted);
		ok(total(taunted.dealt) > 0, 'and Taunt does not stop it');
	},
	head() {
		const b = fight(who('spect', ['head']), [foe(), who('samantha', ['splash'])]);
		turn(b);
		ok(b.foe.fainted, 'one hit');
		b.choose('p2', 'switch 2');
		turn(b);
		ok(!b.p2.active[0].fainted, 'not Samantha at Home');
		is(b.me.moveSlots[0].maxpp, 5, 'five times at most');
	},
	triphazard() {
		const b = fight(who('spect', ['triphazard']));
		turn(b);
		const there = () => Object.entries(b.p2.sideConditions).map(([id, state]) => [id, state.layers || 1]).sort();
		is(there(), [['spikes', 1], ['stealthrock', 1], ['stickyweb', 1], ['toxicspikes', 1]], 'all of them, once');
		ok(/\|-fail\|/.test(turn(b)), 'a second one fails');
		is(there().map(([, layers]) => layers), [1, 1, 1, 1], 'and adds nothing');
	},
};

kit.now = 'what it is';
{
	const format = Dex.formats.get(FORMAT);
	is([format.exists, format.name, format.section, format.mod, format.rated, !!format.ladder, !!format.searchShow, !!format.challengeShow], [true, '[Gen 9] MTDL Super Staff Bros', 'Partner', 'gen9mtdl', true, false, true, true], 'the format, with a ladder');
	is(Dex.formats.all().filter(one => one.section === 'Partner').map(one => one.id), [FORMAT], 'the only one of its section');
	is([dex.species.get('samanthaathome').bst, dex.species.get('samanthaathome').types, dex.species.get('gholdengo').baseStats.spe], [510, ['Dark', 'Fairy'], 111], 'stats');
	is([dex.species.get('golbat').nfe, dex.species.get('ferroseed').nfe], [true, true], 'Eviolite works for both');
	{
		const b = fight(who('misery'));
		const { canMegaEvo } = b.p1.activeRequest.active[0];
		turn(b, 'move 2 mega');
		is([!!canMegaEvo, b.me.species.name, Object.values(b.me.species.baseStats), b.me.getAbility().name, b.me.boosts.atk], [true, 'Baxcalibur-Mega', [115, 175, 117, 105, 101, 87], 'Thermal Exchange', 1], 'Lord Misery Mega Evolves');
		is(who('misery').moves, ['Glaive Rush', 'Dragon Dance', 'Icicle Spear', 'Earthquake'], 'with exactly these');
		ok([1, 2, 3, 4, 5].every(seed => ['Did You Know', 'Acid Armor'].every(move => new mtdl.Teams(null, [seed, 2, 3, 4]).set('frubah').moves.includes(move))), 'the Vaporeon always has Acid Armor');
	}
	{
		// Cheese's Mega, without a stone.
		const mega = b => [b.me.species.name, Object.values(b.me.species.baseStats), b.me.species.types, b.me.getAbility().name];
		const big = ['Liepard-Mega', [64, 160, 60, 91, 60, 111], ['Dark', 'Fairy'], 'Adaptability'];
		const b = fight([who('cheese', ['splash']), who('epic', ['splash']), who('misery')]);
		is(b.me.getAbility().name, 'Cheese Strat', 'before it');
		const log = turn(b, 'move 1 mega');
		is(mega(b), big, 'Cheese Mega Evolves');
		ok(/\|-mega\|p1a: Cheese\|Liepard\|(\n|$)/.test(log), 'without a stone in the log');
		// No limit: everybody who can, but each only once.
		for (const [slot, move, into] of [[2, 1, 'Gouging Fire-Merchant'], [3, 2, 'Baxcalibur-Mega']]) {
			is(b.p1.activeRequest.active[0].canMegaEvo, undefined, `${b.p1.active[0].name} only once`);
			turn(b, `switch ${slot}`);
			turn(b, `move ${move} mega`);
			is(b.p1.active[0].species.name, into, `${b.p1.active[0].name} as well`);
		}
		is(b.p1.pokemon.map(one => one.species.name).sort(), ['Baxcalibur-Mega', 'Gouging Fire-Merchant', 'Liepard-Mega'], 'three Megas on one side');
		is(b.p2.pokemon.some(one => one.canMegaEvo), false, 'and nothing for who has none');
		const first = fight([who('epic', ['splash']), who('cheese', ['splash'])]);
		turn(first, 'move 1 mega');
		turn(first, 'switch 2');
		turn(first, 'move 1 mega');
		is(first.p1.active[0].species.name, 'Liepard-Mega', 'the other way round too');
		// Whatever happens to its item.
		for (const [move, item] of [['knockoff', 'Leftovers'], ['trick', 'Leftovers'], ['splash', '']]) {
			const lost = fight(who('cheese', ['splash'], { item }), mon('Mew', [move], { item: 'Choice Scarf' }));
			lost.me.sethp(lost.me.maxhp);
			turn(lost);
			ok(lost.p1.activeRequest.active[0].canMegaEvo, `it still can after ${move}`);
			turn(lost, 'move 1 mega');
			is(mega(lost), big, `and does after ${move}`);
		}
		const attacker = { ...who('cheese', ['playrough'], { item: '' }), species: 'Liepard-Mega', ability: 'Adaptability' };
		near(hit(attacker, 'playrough'), hit({ ...attacker, ability: 'Honey Gather' }, 'playrough') * 4 / 3, 'Adaptability', 0.03);
	}
	is(JSON.stringify(mtdl.TEXT).match(/\[[A-Z]+\]/), null, "its lines have the client's {POKEMON}");
	const swadloon = dex.species.get('swadlooneternal');
	is([swadloon.name, swadloon.baseSpecies, swadloon.types, Object.values(swadloon.baseStats), swadloon.bst], ['Swadloon-Eternal', 'Swadloon', ['Bug', 'Fairy'], [80, 50, 110, 130, 110, 80], 560], "V2's own");
	{
		const b = fight(who('v2', ['geomancy', 'lightofruin']));
		turn(b);
		is([b.me.boosts.spa, b.me.boosts.spd, b.me.boosts.spe, b.me.item], [2, 2, 2, ''], 'Geomancy in one turn, with the herb');
	}
	for (const id in CAST) {
		const person = CAST[id];
		const pool = Dex.species.getMovePool(Dex.toID(person.species), true);
		for (const move of person.moves.flatMap(slot => slot.split(' / '))) ok(dex.moves.get(move).exists && pool.has(dex.moves.get(move).id), `${id}: ${move} is of its real movepool`);
		const others = new Set(person.moves.flatMap(slot => slot.split(' / ')));
		ok(others.size <= 9 && (person.signature || []).length + person.moves.length === (id === 'merchant' ? 1 : 4), `${id}: its moves, ${others.size} to choose from`);
		ok(!/@|\d{17}/.test(JSON.stringify(person)), 'nicknames and nothing else');
	}
	for (const [table, entries] of [['abilities', mtdl.ABILITIES], ['moves', mtdl.MOVES]]) {
		for (const id in entries) {
			const it = dex[table].get(id);
			ok(it.exists && it.id === Dex.toID(it.name) && it.desc && it.shortDesc && it.shortDesc.length <= 110, `${id}: a name and what it does`);
			is([Dex[table].get(id).exists, Dex.mod('gen9rp')[table].get(id).exists], [false, mtdl.FROM_RP.includes(id)], `${id} is nowhere else`);
		}
	}
}

kit.now = 'the lines';
{
	const b = fight([who('justin', ['splash', 'larpbeam']), who('epic'), who('kora')], [foe(['darkpulse', 'splash']), foe()]);
	ok(said(text(b), `|c|•Kora|${CAST.kora.enter}`) && !said(text(b), `|c|•Justin|${CAST.justin.enter}`), 'a disguise says the line of whom it looks like');
	b.me.sethp(1);
	ok(said(turn(b), `|c|•Justin|${CAST.justin.faint}`), 'and its own at the end');
	b.choose('p1', 'switch 2');
	ok(said(text(b), `|c|•Epic|${CAST.epic.enter}`), 'entry');
	const seen = [];
	for (let seed = 1; seed <= 200; seed++) {
		const rain = fight(who('toast', ['makeitrain']), foe(), { seed: [seed, 2, 3, 4] });
		seen.push(...turn(rain).split('\n').filter(line => line.startsWith('|c|•Toast|')));
		if (seed > 25) continue;
		ok(!fight(mon('Mew', ['makeitrain'])).log.concat(turn(fight(mon('Mew', ['makeitrain']))).split('\n')).some(line => line.startsWith('|c|•Toast')), "only Toast's");
	}
	is(seen.length, 200, 'one each time');
	for (const line of seen) {
		const parts = (/\|(\d+(?:\.\d+){3}),/.exec(line) || ['', ''])[1].split('.').map(Number);
		if (parts.length !== 4 || !parts.every(part => part > 255 && part < 1000)) ok(false, `${line} could be an address`);
	}
	ok(new Set(seen).size > 190, 'another one every time');
	const again = [1, 2].map(() => turn(fight(who('toast', ['makeitrain']), foe(), { seed: [9, 9, 9, 9] })).split('\n').find(line => line.startsWith('|c|•Toast')));
	is(again[0], again[1], "from the battle's own random numbers");
}

kit.now = '500 teams';
{
	const drawn = {}, sets = {};
	const speeds = { toast: Infinity, justin: 0 };
	for (let i = 0; i < 500; i++) {
		const team = Teams.generate(FORMAT, { seed: [i, 7, 7, 7] });
		if (team.length !== 6 || new Set(team.map(set => set.species)).size !== 6) ok(false, `team ${i} is six different ones`);
		for (const set of team) {
			const species = dex.species.get(set.species);
			const bad = [
				!species.exists, set.moves.length !== (set.name === CAST.merchant.name ? 1 : 4), new Set(set.moves).size !== set.moves.length, set.moves.some(move => !dex.moves.get(move).exists), !dex.items.get(set.item).exists,
				!dex.abilities.get(set.ability).exists, species.abilities[0] !== set.ability, !dex.natures.get(set.nature).exists, !dex.types.isName(set.teraType),
				Object.values(set.evs).reduce((a, b) => a + b) > 510, set.level !== (set.name === 'W Seed' ? 1 : 100), set.name.length > 18, !dex.moves.get(set.moves[0]).exists,
			].findIndex(Boolean);
			if (bad >= 0) ok(false, `${set.name}: ${bad} of ${JSON.stringify(set)}`);
			drawn[set.name] = (drawn[set.name] || 0) + 1;
			(sets[set.name] ||= new Set()).add([...set.moves].sort().join());
			const speed = () => fight(set).me.getStat('spe');
			if (set.name === 'Toast') speeds.toast = Math.min(speeds.toast, sets.Toast.size < 8 ? speed() : Infinity);
			if (set.name === 'Justin') { speeds.justin = Math.max(speeds.justin, sets.Justin.size < 8 ? speed() : 0); if (set.item === 'Choice Scarf') ok(false, 'no Scarf on Justin'); }
		}
	}
	is(Object.keys(drawn).length, Object.keys(CAST).length, 'everybody is drawn');
	ok(Math.min(...Object.values(drawn)) > 500 * 6 / Object.keys(CAST).length * 0.8, `about as often (${JSON.stringify(drawn)})`);
	ok(Object.entries(sets).every(([name, all]) => all.size >= Math.min(4, Object.values(CAST).find(one => one.name === name).moves.reduce((n, slot) => n * slot.split(' / ').length, 1))), 'and not always with the same moves');
	ok(speeds.toast > speeds.justin, `Toast is faster than Justin (${speeds.toast}, ${speeds.justin})`);
	is(Math.min(...Array.from({ length: 200 }, (_, i) => Teams.generate(FORMAT, { seed: [i, 1, 1, 1] })).filter(team => team.some(set => set.name === "Toast's Araquanid")).map(team => team.find(set => set.name === "Toast's Araquanid").moves.includes('Sticky Web') ? 1 : 0)), 1, 'Araquanid always has Sticky Web');
}

/** One decision of the bot, as p1 of a battle in which nothing has happened but `turns`. */
function decides(mine, theirs, turns = []) {
	const b = fight(mine, theirs);
	for (const [p1, p2] of turns) turn(b, p1, p2);
	const state = new BattleState(`battle-${FORMAT}-1`);
	state.myPlayer = 'p1';
	for (let i = 0; i < b.log.length; i++) {
		// What a player gets: their own side's half of a split line.
		let line = b.log[i];
		if (line.startsWith('|split|')) { line = b.log[line === '|split|p1' ? i + 1 : i + 2]; i += 2; }
		if (line && line.startsWith('|')) state.line(line.slice(1).split('|'));
	}
	const ai = new BattleAI({ difficulty: 'hard', log: process.env.VELVET_AI_TRACE ? console.log : undefined });
	ai.setFormat(FORMAT);
	ai.cfg = { ...ai.cfg, blunder: 0 }; // (it does so on purpose now and then)
	const choice = ai.decide(JSON.parse(JSON.stringify(b.p1.activeRequest)), state);
	return { b, choice, ai };
}
const BOT = {
	larp() {
		const mine = [mon('Snorlax', ['bodyslam', 'closecombat', 'shadowball', 'icebeam']), mon('Mew', ['psychic'])];
		for (let i = 0; i < 5; i++) is(decides(mine, who('justin', ['splash'])).choice, 'move 4', 'the only one that is no trap');
		is(decides([mon('Snorlax', ['bodyslam', 'closecombat']), mon('Umbreon', ['foulplay'])], who('justin', ['splash'])).choice, 'switch 2', 'or somebody else');
		const { choice } = decides([mon('Snorlax', ['bodyslam', 'splash'], { evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 0, spe: 0 } })], [who('justin', ['splash']), who('toast', ['splash'], { species: 'Blissey' })]);
		ok(/^move 1/.test(choice), `disguised, it is whom it looks like (${choice})`);
	},
	head() {
		ok(/^move 1/.test(decides(who('spect', ['head', 'bravebird', 'roost']), foe(['splash'])).choice), 'a knockout');
		ok(!/^move 1/.test(decides(who('spect', ['head', 'bravebird', 'roost']), who('samantha', ['splash'])).choice), 'not on who is immune');
	},
	wseed() {
		// Psychic after its terrain.
		// (Not each time: against one of a low level it now and then sees something in a Tera type.)
		const choices = Array.from({ length: 9 }, () => decides([who('justin', ['hypervoice', 'focusblast', 'willowisp', 'larpbeam'])], who('wseed', ['splash'])).choice);
		ok(choices.filter(choice => /^move 4/.test(choice)).length >= 5, `what gets through Wonder Guard (${choices.join(', ')})`);
	},
	triphazard() {
		const theirs = [foe(['splash']), foe(), foe(), foe()];
		ok(/^move 1/.test(decides(who('spect', ['triphazard', 'uturn']), theirs).choice), 'four hazards are worth a turn');
		ok(!/^move 1/.test(decides(who('spect', ['triphazard', 'uturn']), theirs, [['move 1', 'move 1']]).choice), 'not a second one');
	},
	foxmonkey() {
		ok(/^move 1/.test(decides(who('toast', ['foxmonkey', 'thunderbolt', 'shadowball']), who('epic', ['splash'])).choice), 'on Epic');
	},
	extracheese() {
		ok(/^move 1/.test(decides(who('cheese', ['extracheese', 'uturn']), mon('Skarmory', ['roost'])).choice), 'on a wall');
		ok(!/^move 1/.test(decides(who('cheese', ['extracheese', 'uturn']), foe(['softboiled']), [['move 1', 'move 1']]).choice), 'not again');
		ok(!/^move 1/.test(decides(who('cheese', ['extracheese', 'foulplay']), who('toast', ['splash'])).choice), 'not on Toast');
		ok(/^move 2/.test(decides(who('cheese', ['extracheese', 'cheeserind']), foe(['softboiled', 'tackle']), [['move 1', 'move 2']]).choice), 'then it sits behind its rind');
		ok(!/^move 2/.test(decides(who('cheese', ['extracheese', 'cheeserind', 'playrough']), foe(['softboiled', 'tackle']), [['move 1', 'move 2'], ['move 2', 'move 2']]).choice), 'not twice in a row');
	},
	cheesestrat() {
		const { choice } = decides(who('cheese', ['thunderwave', 'splash']), who('cuane', ['splash']));
		ok(/^move 1/.test(choice), 'its Thunder Wave works on a Dark type');
	},
	cheese() {
		const { choice, ai, b } = decides([who('cheese', ['playrough', 'knockoff', 'suckerpunch', 'extracheese']), who('epic')], [foe(['splash']), foe()]);
		ok(/^move 1 mega$/.test(choice), `it Mega Evolves, and hits as what it will be (${choice})`);
		const { GENS } = require('../src/calc-dex');
		require('../src/ai-dex').use(FORMAT);
		const [cheese, epic] = b.p1.activeRequest.side.pokemon;
		const mine = entry => ai.myPokemon(GENS.get(9), JSON.parse(JSON.stringify(entry)), null);
		const mega = mine(cheese);
		is([mega.name, mega.ability, mega.types], ['Liepard-Mega', 'Adaptability', ['Dark', 'Fairy']], 'with Adaptability');
		near(mega.rawStats.atk, fight({ ...who('cheese'), species: 'Liepard-Mega' }).me.getStat('atk'), 'and its Attack', 0.03);
		is(mine(epic).name, 'Gouging Fire-Merchant', 'so does Epic');
		is(ai.foePokemon(GENS.get(9), { species: 'Liepard', hp: 100, maxhp: 100, level: 100, boosts: {} }).name, 'Liepard-Mega', "a foe's as well");
		is(ai.foeProfile('Liepard-Mega')[0].ids[0], 'extracheese', 'and is known');
		require('../src/ai-dex').use('');
	},
	misery() {
		const { choice } = decides(who('misery'), [foe(['softboiled']), foe(['splash'])]);
		ok(/ mega$/.test(choice), `it Mega Evolves (${choice})`);
		const { ai } = decides(who('misery'), foe());
		is(ai.foeProfile('Baxcalibur-Mega')[0].ids, ['glaiverush', 'dragondance', 'baxshot', 'earthquake'], 'and is known by its Mega');
		// An Ice move that knocks out, and the others don't: it counts on Baxshot.
		const { choice: shot } = decides(who('misery'), [mon('Tangrowth', ['splash'], { evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 } }), foe()]);
		is(shot, 'move 3 mega', 'it knows what Icicle Spear becomes');
		// The bot on the other side: one Pokemon, whatever it is called.
		const b = fight([who('misery'), who('kora', ['splash'])], [who('spect', ['splash']), who('cuane', ['splash'])]);
		turn(b, 'move 2 mega');
		turn(b, 'switch 2');
		turn(b, 'switch 2');
		const state = new BattleState(`battle-${FORMAT}-1`);
		state.myPlayer = 'p2';
		for (const line of b.log) if (line.startsWith('|') && !line.startsWith('|split|')) state.line(line.slice(1).split('|'));
		is([...Object.values(state.opponent).filter(Boolean), ...Object.values(state.theirBench)].map(one => one.species).sort(), ['Baxcalibur-Mega', 'Kyogre'], 'not a second one');
	},
	merchant() {
		const alone = [who('merchant'), who('kora', ['splash'])];
		is(decides([who('merchant')], foe()).choice.split(' ').slice(0, 2).join(' '), 'move 1', 'its only move');
		ok(/^move 1/.test(decides(alone, mon('Gengar', ['splash'])).choice), 'a knockout');
		const { ai, choice } = decides([who('merchant')], foe(), [['move 1', 'move 1']]);
		ok(/^move 1/.test(choice), `sold, it goes on (${choice})`);
		is(ai.foeProfile('Nuzleaf-SOLD')[0].ids, ['merchantscall'], 'and is known');
		const b = fight([who('merchant')]);
		b.me.moveSlots[0].pp = 0;
		b.makeRequest('move');
		const state = new BattleState(`battle-${FORMAT}-1`);
		state.myPlayer = 'p1';
		for (const line of b.log) if (line.startsWith('|') && !line.startsWith('|split|')) state.line(line.slice(1).split('|'));
		const request = JSON.parse(JSON.stringify(b.p1.activeRequest));
		is(request.active[0].moves.map(move => move.move), ['Struggle'], 'without PP');
		ok(/^move 1/.test(ai.decide(request, state)), 'Struggle');
	},
	bubblebath() {
		const { choice: kora } = decides(who('kora', ['prog', 'surf', 'icebeam', 'toxic']), who('frubah', ['splash']));
		ok(/^move 3/.test(kora), `no Water move on it, and no Toxic (${kora})`);
		ok(/^move 1/.test(decides(who('frubah', ['didyouknow', 'acidarmor', 'icebeam', 'scald']), [who('epic', ['splash']), foe()]).choice), 'Did You Know when it knocks out');
	},
	letsmerchant() {
		const { choice } = decides(who('epic', ['letsmerchant', 'flareblitz', 'closecombat', 'earthquake']), [foe(['softboiled']), foe(['splash']), foe(['splash'])]);
		ok(/ mega$/.test(choice), `it Mega Evolves (${choice})`);
	},
	numbers() {
		// The bot's figures against the battle's own.
		const ai = new BattleAI({ difficulty: 'hard' });
		ai.setFormat(FORMAT);
		const aiDex = require('../src/ai-dex');
		aiDex.use(FORMAT);
		const calc = require('@smogon/calc');
		const { GENS } = require('../src/calc-dex');
		const gen = GENS.get(9);
		const pokemon = pokemon => {
			const one = new calc.Pokemon(gen, pokemon.species.name, { ability: pokemon.getAbility().name, item: pokemon.getItem().name, nature: pokemon.set.nature, evs: pokemon.set.evs, boosts: { ...pokemon.boosts }, curHP: pokemon.hp });
			one.originalCurHP = pokemon.hp;
			return one;
		};
		const compare = (mine, move, theirs, setUp) => {
			const { b, damage } = kit.use(mine, move, theirs, { format: FORMAT, before: setUp });
			const fresh = fight({ ...mine, moves: [move] }, theirs);
			if (setUp) setUp(fresh);
			const said = ai.damagePct(gen, pokemon(fresh.me), pokemon(fresh.foe), dex.moves.get(move).name, new calc.Field({ weather: b.field.weather === 'raindance' ? 'Rain' : undefined }));
			near(said, damage * 0.925 / fresh.foe.hp * 100, `${move} on ${fresh.foe.name}`, 0.04); // (the highest roll and the average one)
		};
		const [kora, toast] = ['kora', 'toast'].map(id => who(id, ['splash'], { item: '' }));
		compare(who('samantha'), 'weightedswing', kora);
		compare(who('samantha'), 'queenbeamathome', kora);
		compare(who('samantha'), 'queenbeamathome', toast);
		compare(who('samantha'), 'queensblitzathome', kora);
		compare(who('kora'), 'prog', toast);
		compare(who('kora'), 'thunder', who('samantha', ['splash']));
		compare(who('kora'), 'prog', who('epic', ['splash']));
		compare(who('justin'), 'larpbeam', toast, b => b.foe.setBoost({ spa: 1 }));
		compare(who('araquanid'), 'liquidation', toast);
		compare(who('richard'), 'bodypress', kora);
		compare(who('misery'), 'glaiverush', toast);
		compare({ ...who('misery'), species: 'Baxcalibur-Mega' }, 'baxshot', kora);
		compare(who('frubah', null, { item: '' }), 'didyouknow', kora);
		is(Math.round(ai.damagePct(gen, pokemon(fight(who('merchant')).me), pokemon(fight(kora).me), "Merchant's Call", new calc.Field({}))), Math.round(100 * fight(who('merchant')).me.maxhp / fight(kora).me.maxhp), "Merchant's Call");
		aiDex.use('');
	},
};

kit.run(ABILITIES, Object.keys(mtdl.ABILITIES).filter(id => !mtdl.FROM_RP.includes(id)), 'abilities');
kit.run(MOVES, Object.keys(mtdl.MOVES).filter(id => !mtdl.FROM_RP.includes(id)), 'moves');
kit.run(BOT, Object.keys(BOT), 'the bot');

/** Two bots, random teams. What each brought, who won, and what was refused. */
async function game(seed) {
	const streams = getPlayerStreams(new BattleStream());
	const errors = [], teams = {}, used = new Set();
	let turns = 0, winner = '', trapped = 0;
	const play = async who => {
		const state = new BattleState(`battle-${FORMAT}-1`);
		const ai = new BattleAI({ difficulty: 'hard' });
		ai.setFormat(FORMAT);
		let chose = '';
		for await (const chunk of streams[who]) {
			for (const line of chunk.split('\n')) {
				if (!line.startsWith('|')) continue;
				const parts = line.slice(1).split('|');
				if (parts[0] === 'player' && parts[2] === who.toUpperCase()) state.myPlayer = parts[1];
				if (parts[0] === 'turn') turns = +parts[1];
				if (parts[0] === 'win') winner = parts[1].toLowerCase();
				if (parts[0] === 'move') used.add(parts[2]);
				if (parts[0] === 'error') {
					// Trapped by something nobody could see: another request comes with it. (With a "default" on top, the answer to that
					// one is refused, and the next "default", without end: it filled the memory once.)
					if (/^\[Unavailable choice\]/.test(parts[1])) { trapped++; continue; }
					errors.push(`${who}: ${chose}: ${parts.slice(1).join(' ')}`);
					if (errors.length > 20) { void streams.omniscient.write('>forcetie\n'); continue; } // (default refused as well)
					void streams[who].write('default');
				} else if (parts[0] === 'request' && parts[1]) {
					const request = JSON.parse(parts.slice(1).join('|'));
					teams[who] ||= request.side.pokemon.map(p => p.ident.slice(4));
					setImmediate(() => {
						if (turns > 200) return void streams.omniscient.write('>forcetie\n');
						chose = ai.decide(request, state);
						if (chose) void streams[who].write(chose);
					});
				} else {
					state.line(parts);
				}
			}
		}
	};
	void streams.omniscient.write(`>start ${JSON.stringify({ formatid: FORMAT, seed: [seed, 2, 3, 4] })}\n>player p1 ${JSON.stringify({ name: 'P1', seed: [seed, 1, 1, 1] })}\n>player p2 ${JSON.stringify({ name: 'P2', seed: [seed, 9, 9, 9] })}\n`);
	await Promise.all([play('p1'), play('p2'), (async () => { for await (const chunk of streams.omniscient) void chunk; })()]);
	return { errors, teams, turns, winner, used, trapped };
}
exports.game = game;

(async () => {
	const errors = [], cast = new Set(), used = new Set();
	const share = {};
	let turns = 0;
	for (let i = 1; i <= GAMES; i++) {
		const r = await game(i);
		errors.push(...r.errors);
		turns += r.turns;
		for (const move of r.used) used.add(move);
		for (const who of ['p1', 'p2']) for (const name of r.teams[who]) {
			cast.add(name);
			const [won, of] = share[name] || [0, 0];
			share[name] = [won + (r.winner === who ? 1 : r.winner ? 0 : 0.5), of + 1];
		}
	}
	kit.now = `${GAMES} games of the bot`;
	if (errors.length) console.log(errors.slice(0, 10).join('\n'));
	is(errors.length, 0, 'only choices the battle takes');
	if (GAMES >= 20) is(cast.size, Object.keys(CAST).length, 'everybody was there');
	console.log(`  ${GAMES} games, ${turns} turns; wins with: ${Object.entries(share).sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1]).map(([name, [won, of]]) => `${name} ${Math.round(won / of * 100)}% of ${of}`).join(', ')}`);
	if (GAMES >= 20) ok(["Let's Merchant", 'Head', 'Extra Cheese', 'Trip Hazard'].filter(name => used.has(name)).length >= 3, 'the moves that need a decision are used'); // (each is in about one game of five)
	console.log(`  never used: ${Object.values(mtdl.MOVES).map(move => move.name).filter(name => !used.has(name)).join(', ') || 'none'}`);

	kit.now = 'and after it';
	ok(rules.loaded().includes('mtdl'), 'it was loaded');
	require('../src/ai-dex').forgetPartner(null, []);
	is([rules.loaded().includes('mtdl'), !!Dex.dexes.gen9mtdl.dataCache], [false, false], 'let go of');
	is(plain(), before, 'the ninth generation and RP are what they were');
	kit.done('partner mtdl');
})().catch(e => { console.error(`FAIL: ${e.stack}`); process.exitCode = 1; });
