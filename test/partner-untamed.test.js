'use strict';
/**
 * Project Untamed (data/velvet/partner-untamed.js): every ability, move and stone of its Pokemon doing in a
 * battle what its text says, and who may play where.
 *
 *   node test/partner-untamed.test.js
 */

const kit = require('./partner-kit');
const { Dex, TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use, total } = kit;
const GAME = 'gen9partnerprojectuntamed';
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const { MOVES, ABILITIES, STONES, SHARED } = require('pokemon-showdown/dist/data/velvet/partner-untamed.js');

/** Faster than the wall, and nothing about it matters. */
const me = (moves, extra = {}) => mon('Mew', '', moves, { ...PLAIN, ...extra });
/** One that no type of theirs is lost on. */
const target = (moves = ['splash'], extra = {}) => mon('Slowbro', '', moves, { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 }, ...extra });
const hit = (move, options = {}, foe = target(), extra = {}) => {
	const out = use(me([move], extra), move, foe, options);
	ok(out.hits.length > 0 && out.damage > 0, 'it hits');
	return out;
};
const given = log => (/\|-status\|p2a: Slowbro\|(\w+)/.exec(log) || ['', ''])[1];
const status = (move, what) => is([given(hit(move, { lucky: true }).log), given(hit(move).log)], [what, ''], `${what}, by chance`);
const sometimes = (move, check, what) => {
	ok(check(hit(move, { lucky: true }).b), what);
	ok(!check(hit(move).b), `not always: ${what}`);
};
const crits = move => {
	const { b } = hit(move);
	let odds;
	b.randomChance = (a, of) => { if (a === 1 && [24, 8, 2].includes(of)) odds = of; return false; };
	b.foe.sethp(b.foe.maxhp);
	b.randomChance = ((own) => function (a, of) { own(a, of); return of === 100; })(b.randomChance);
	turn(b);
	is(odds, 8, 'one critical hit in eight');
};
const half = move => { const out = use(me([move]), move, target(), { before: b => b.me.sethp(50) }); near(out.b.me.hp - 50, out.damage / 2, 'half of it back', 0.05); };
const plain = move => { const { b } = hit(move, { lucky: true }); is([b.foe.status, b.me.hp, Object.values(b.foe.boosts).some(Boolean), Object.values(b.me.boosts).some(Boolean)], ['', b.me.maxhp, false, false], 'nothing besides'); };
const spread = (move, who, choice = 'move 1') => {
	const b = battle([me([move]), me(['splash'])], [target(), target()], { doubles: true });
	turn(b, `${choice}, move 1`, 'move 1, move 1');
	is([...b.p1.active, ...b.p2.active].map(p => b.dealt.some(h => h.to === p)), who, 'whom it hits');
};
/** How much more a move of someone's does with an ability than with none. */
const times = (ability, move, foe = target(), options = {}, by = me) => {
	const one = a => { const out = use(by([move], { ability: a }), move, foe, options); ok(out.damage > 0, `${move} hits`); return out.damage; };
	return one(ability) / one('No Ability');
};
const weather = id => ({ before: b => b.field.setWeather(id, b.me) });

const TESTS = {
	// ---- The moves.
	slimeshot() {
		sometimes('slimeshot', b => b.foe.boosts.spe === -1, 'Speed -1');
		is(use(me(['slimeshot']), 'slimeshot', target(['splash'], { ability: 'Bulletproof' })).hits.length, 0, 'Bulletproof stops it');
	},
	excite() {
		const b = battle([me(['excite']), me(['splash'])], [target(), target()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([...b.p1.active, ...b.p2.active].map(p => p.boosts.spa), [1, 1, 0, 0], 'the user and its ally');
	},
	zealousdance() {
		sometimes('zealousdance', b => b.foe.boosts.spd === -1, 'Sp. Def -1');
		const after = (first, idle = 0, second = 'flamethrower') => {
			const b = battle(me([first, 'splash', second]), target());
			turn(b);
			for (let i = 0; i < idle; i++) turn(b, 'move 2');
			turn(b, 'move 3');
			return total(b.dealt);
		};
		near(after('zealousdance') / after('splash'), 1.5, 'the Fire move after it');
		near(after('zealousdance', 0, 'surf') / after('splash', 0, 'surf'), 1, 'no other');
		near(after('zealousdance', 1) / after('splash'), 1, 'nor a turn later');
		const b = battle([me(['zealousdance']), mon('Quetzillian', '', ['splash'], { ability: 'Dancer' })], [target(), target()], { doubles: true });
		turn(b, 'move 1 1, move 1', 'move 1, move 1');
		is(b.dealt.filter(h => h.id === 'zealousdance').length, 2, 'a dance, for Dancer');
	},
	scouringwinds() {
		sometimes('scouringwinds', b => b.foe.boosts.spd === -1, 'Sp. Def -1');
		is(use(me(['scouringwinds']), 'scouringwinds', target(['splash'], { ability: 'Wind Rider' })).hits.length, 0, 'a wind');
	},
	psysonic() {
		spread('psysonic', [false, false, true, true]);
		const b = battle(me(['psysonic']), target());
		b.randomChance = () => false;
		turn(b);
		ok(b.dealt.length, 'it does not check accuracy');
		is(use(me(['psysonic']), 'psysonic', target(['splash'], { ability: 'Soundproof' })).hits.length, 0, 'a sound');
	},
	psycrush() {
		const boosted = stat => use(me(['psycrush']), 'psycrush', target(), { before: b => { b.me.boosts[stat] = 2; } }).damage;
		near(boosted('spd') / hit('psycrush').damage, 2, 'its Sp. Def counts');
		near(boosted('spa') / hit('psycrush').damage, 1, 'its Sp. Atk does not');
	},
	sweettooth() {
		const flinched = lucky => hit('sweettooth', { lucky }).log.includes('|cant|p2a: Slowbro|flinch');
		is([flinched(true), flinched(false)], [true, false], 'flinches by chance');
	},
	scatterdust() { sometimes('scatterdust', b => b.foe.boosts.spe === -1, 'Speed -1'); spread('scatterdust', [false, false, true, true]); },
	bitingcold() {
		chill('bitingcold');
		const b = battle(me(['bitingcold']), target());
		b.randomChance = () => false;
		turn(b);
		is(b.foe.status, '', 'it can miss');
	},
	joltkick() { crits('joltkick'); status('joltkick', 'par'); },
	forcewave() { plain('forcewave'); },
	haunt() { half('haunt'); },
	chillingwail() { status('chillingwail', 'frz'); },
	venomstrike() {
		const b = battle(me(['venomstrike']), mon('Ninjask', '', ['quickattack'], PLAIN));
		turn(b);
		is(b.dealt[0].by, 'p1', 'before a Quick Attack');
		near(times('Strong Jaw', 'venomstrike'), 1.5, 'a bite');
	},
	mysticblade() { crits('mysticblade'); near(times('Sharpness', 'mysticblade'), 1.5, 'a blade'); },
	forgebreath() { status('forgebreath', 'brn'); },
	geodeburst() { plain('geodeburst'); },
	frostkick() { crits('frostkick'); status('frostkick', 'frz'); },
	pepperspray() {
		const b = battle(me(['pepperspray', 'splash']), target(['tackle']));
		const log = turn(b);
		is([b.foe.status, log.includes('|cant|p2a: Slowbro|flinch')], ['brn', true], 'a burn and a flinch');
		const off = () => b.p1.activeRequest.active[0].moves[0].disabled;
		const seen = [];
		for (let i = 0; i < 3; i++) { seen.push(!!off()); if (off()) turn(b, 'move 2'); }
		is(seen, [true, true, false], 'not for two turns');
		const fire = battle(me(['pepperspray']), mon('Magcargo', '', ['tackle'], PLAIN));
		ok(turn(fire).includes('|cant|p2a: Magcargo|flinch') && !fire.foe.status, 'a Fire type only flinches');
	},
	impactevent() {
		const b = battle([me(['impactevent']), me(['splash']), me(['splash'])], [target(), target()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([b.p1.pokemon.filter(p => p.fainted).length > 0, b.dealt.length], [true, 3], 'its user goes, and hits all around it');
	},
	subzerochill() { chill('subzerochill'); const b = battle(me(['subzerochill']), target()); b.randomChance = () => false; turn(b); is(b.foe.status, 'frb', 'it does not miss'); },
	crimsonsurge() {
		const on = (before, foe = target()) => { const { b, log } = use(me(['crimsonsurge']), 'crimsonsurge', foe, { before }); return [b.foe.status, log]; };
		is(on(() => {})[0], 'psn', 'poison');
		for (const old of ['brn', 'par', 'slp', 'frz', 'frb']) is(on(b => b.foe.setStatus(old, b.me))[0], 'psn', `in place of ${old}`);
		is(on(b => b.foe.setStatus('tox', b.me))[0], 'tox', 'a bad poisoning stays');
		is(on(b => b.foe.setStatus('par', b.me), mon('Skarmory', '', ['splash'], PLAIN))[0], 'par', 'a Steel type keeps what it had');
		is(on(b => b.foe.setStatus('par', b.me), target(['splash'], { ability: 'Immunity' }))[0], 'par', 'and one with Immunity');
	},
	titanswrath() {
		const by = (species, extra = {}) => {
			const b = battle(mon(species, '', ['titanswrath'], { ...PLAIN, ...extra }), target());
			const categories = [];
			const { getDamage } = b.actions;
			b.actions.getDamage = function (source, foe, move, ...rest) { categories.push(this.battle.getCategory(move)); return getDamage.call(this, source, foe, move, ...rest); };
			turn(b);
			return [b.dealt[0].type, categories[0]];
		};
		is([by('Regibrute'), by('Regiternal'), by('Regiwood'), by('Regiwood', { evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 0, spe: 0 } })],
			[['Fighting', 'Physical'], ['Fairy', 'Special'], ['Grass', 'Special'], ['Grass', 'Physical']], 'by its user');
	},
	sirensong() { status('sirensong', 'slp'); },
	rebalancing() {
		const b = battle([me(['rebalancing']), mon('Blissey', '', ['splash'], PLAIN)], [mon('Machamp', '', ['splash'], PLAIN), target()], { doubles: true });
		turn(b, 'move 1 1, move 1', 'move 1, move 1');
		turn(b, 'move 1 -2, move 1', 'move 1, move 1');
		is([b.p2.active[0].boosts.atk, b.p1.active[1].boosts.spd], [-2, 1], "the foe's best stat down two, the ally's up one");
		is(b.p2.active[1].boosts, { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, accuracy: 0, evasion: 0 }, 'nobody else');
	},
	frigidmaw() { ok(hit('frigidmaw').b.foe.boosts.spe === -1, 'Speed -1'); near(times('Strong Jaw', 'frigidmaw'), 1.5, 'a bite'); },
	manadrain() { half('manadrain'); },
	steamburst() {
		const none = hit('steamburst').damage;
		near(hit('steamburst', weather('raindance')).damage / none, 1.125, 'in rain, over its half');
		near(hit('steamburst', weather('sunnyday')).damage / none, 1.5, 'in sun as any other');
		plain('steamburst');
	},
	quesoblast() {
		const { hits } = hit('quesoblast');
		ok(hits.length >= 3 && hits.length <= 5, `${hits.length} hits`);
		is(hit('quesoblast', {}, target(), { ability: 'Skill Link' }).hits.length, 5, 'up to five');
		for (const species of ['Slowbro', 'Skarmory', 'Gengar', 'Clefable']) is(use(me(['quesoblast']), 'quesoblast', mon(species, '', ['splash'], PLAIN)).hits[0].mod, 0, species);
	},

	// ---- The abilities.
	artillerist() { near(times('Artillerist', 'shadowball'), 1.5, 'a ball'); near(times('Artillerist', 'surf'), 1, 'nothing else'); },
	amplifier() { near(times('Amplifier', 'hypervoice'), 1.3, 'a sound'); near(times('Amplifier', 'surf'), 1, 'nothing else'); },
	seance() {
		const faints = (ability, on = 'foe') => {
			const b = battle([me(['splash'], { ability: 'Seance' }), me(['splash'], { ability })], [target(['splash'], { ability }), target(), target()], { doubles: true });
			(on === 'foe' ? b.p2.active[0] : b.p1.active[1]).faint();
			turn(b, 'move 1, move 1', 'move 1, move 1');
			return b.me;
		};
		is([faints('Huge Power').ability, faints('Huge Power', 'ally').ability], ['hugepower', 'hugepower'], "a foe's and an ally's");
		for (const no of ['Wonder Guard', 'Protean', 'Schooling']) is(faints(no).ability, 'seance', `not ${no}`);
		const b = battle([me(['splash'], { ability: 'Seance' }), me(['splash'])], [target(['splash'], { ability: 'Intimidate' }), target()]);
		b.foe.faint();
		turn(b);
		is([b.me.ability, b.foe.boosts.atk], ['intimidate', 0], 'and it works from there');
		b.choose('p2', 'switch 2');
		turn(b, 'switch 2');
		turn(b, 'switch 2');
		is(b.me.ability, 'seance', 'until it goes out');
	},
	grimtears() {
		const drop = (foe, before) => {
			const b = battle([me(['splash']), me(['splash'], { ability: 'Grim Tears' })], foe);
			if (before) before(b);
			turn(b, 'switch 2');
			return b.foe.boosts.spa;
		};
		is(drop(target()), -1, 'Sp. Atk -1');
		for (const ability of ['Unnerve', 'Soundproof', 'Insomnia', 'Oblivious', 'Clear Body']) is(drop(target(['splash'], { ability })), 0, `not past ${ability}`);
		is(drop(target(), b => b.foe.addVolatile('substitute')), 0, 'nor a substitute');
	},
	fervor() {
		const b = battle([me(['tackle', 'swift', 'splash'], { ability: 'Fervor' }), me(['splash'])], target());
		turn(b, 'move 2');
		is(b.me.boosts.spe, 0, 'not without contact');
		turn(b, 'move 1');
		turn(b, 'move 1');
		is(b.me.boosts.spe, 1, 'Speed +1, once');
		turn(b, 'switch 2');
		turn(b, 'switch 2');
		turn(b, 'move 1');
		is(b.p1.active[0].boosts.spe, 1, 'and again when it is back');
	},
	momentum() {
		const run = (choices, item = '', ability = 'Momentum') => {
			const b = battle(mon('Mew', item, ['tackle', 'splash'], { ability }), wall());
			const out = [];
			for (const choice of choices) { b.foe.sethp(b.foe.maxhp); turn(b, `move ${choice}`); out.push(total(b.dealt)); }
			return out;
		};
		const damage = run([1, 1, 1, 1, 1, 1, 1]);
		[1, 1.2, 1.4, 1.6, 1.8, 2, 2].forEach((n, i) => near(damage[i] / damage[0], n, `turn ${i + 1}`));
		const again = run([1, 1, 2, 1]);
		near(again[3] / again[0], 1, 'from the start after another move');
		const both = run([1, 1], 'Metronome');
		near(both[1] / both[0], 1.44, 'on top of the item');
	},
	crystaljaw() {
		// As hard to hurt either way.
		const even = mon('Mew', '', ['splash'], PLAIN);
		const b = battle(me(['crunch'], { ability: 'Crystal Jaw' }), even);
		b.foe.boosts.def = 6;
		turn(b);
		const out = use(me(['crunch']), 'crunch', even);
		near(total(b.dealt) / out.damage, 1.3, 'special, so past a raised Defense', 0.05);
		near(times('Crystal Jaw', 'tackle'), 1, 'no other move');
	},
	baitedline() {
		const free = (foe, ability = 'Baited Line') => battle(me(['splash'], { ability }), [foe, target()]).foe.trapped;
		is([!!free(target()), !!free(wall()), !!free(target(), 'No Ability')], [true, false, false], 'a Water type and no other');
		const b = battle(me(['splash'], { ability: 'Baited Line' }), [target(['splash'], { item: 'Shed Shell' }), target()]);
		ok(b.choose('p2', 'switch 2'), 'but a Shed Shell gets it out');
	},
	partypopper() {
		const b = battle([me(['splash'], { ability: 'Party Popper' }), me(['splash']), me(['splash'])], target());
		b.p1.pokemon[2].hp = 10;
		b.me.faint();
		turn(b);
		b.choose('p1', 'switch 2');
		ok(b.p1.slotConditions[0]['partypopper'], 'kept while nobody is hurt');
		turn(b, 'switch 3');
		is([b.p1.active[0].hp, !!b.p1.slotConditions[0]['partypopper']], [b.p1.active[0].maxhp, false], 'the one that is hurt is healed, once');
	},
	microstrike() { near(times('Micro Strike', 'tackle', mon('Snorlax', '', ['splash'], PLAIN)), 1.2, 'heavier'); near(times('Micro Strike', 'tackle', mon('Joltik', '', ['splash'], PLAIN)), 1, 'not a target of its weight or less'); },
	healingsun() {
		const heals = (sky, item = '') => { const b = battle(mon('Mew', item, ['splash'], { ability: 'Healing Sun' }), target(), sky ? { weather: sky } : {}); b.me.sethp(100); turn(b); return b.me.hp - 100; };
		const [mew] = battle(me(['splash']), target()).p1.active;
		is([heals('sunnyday'), heals('desolateland'), heals('raindance'), heals(''), heals('sunnyday', 'Utility Umbrella')], [mew.maxhp >> 4, mew.maxhp >> 4, 0, 0, 0], '1/16 in sun');
	},
	thermocool() { near(times('Thermocool', 'icebeam', target(), weather('sunnyday')), 1.5, 'Ice in sun'); near(times('Thermocool', 'icebeam'), 1, 'not without it'); near(times('Thermocool', 'surf', target(), weather('sunnyday')), 1, 'nor another type'); },
	thermoheat() { for (const sky of ['hail', 'snowscape']) near(times('Thermoheat', 'flamethrower', target(), weather(sky)), 1.5, `Fire in ${sky}`); near(times('Thermoheat', 'flamethrower'), 1, 'not without it'); },
	carpenter() {
		for (const move of ['ironhead', 'energyball', 'rockslide']) near(times('Carpenter', move), 1.3, move);
		near(times('Carpenter', 'surf'), 1, 'no other type');
		const ally = ability => { const b = battle([me(['ironhead']), me(['splash'], { ability })], [target(), target()], { doubles: true }); turn(b, 'move 1 1, move 1', 'move 1, move 1'); return total(b.dealt); };
		near(ally('Carpenter') / ally('No Ability'), 1.3, "its ally's too");
	},
	slipperypeel() {
		const b = battle([me(['tackle', 'swift']), me(['tackle'])], target(['splash'], { ability: 'Slippery Peel' }));
		turn(b, 'move 2');
		is(b.p1.active[0], b.me, 'not without contact');
		ok(turn(b, 'move 1').includes('|drag|p1a'), 'out it goes');
		ok(!turn(b, 'move 1').includes('|drag|'), 'once');
		const cups = battle([me(['tackle'], { ability: 'Suction Cups' }), me(['tackle'])], target(['splash'], { ability: 'Slippery Peel' }));
		ok(!turn(cups).includes('|drag|'), 'Suction Cups hold');
	},
	blademaster() {
		near(times('Blademaster', 'nightslash'), 1.2, 'a blade');
		near(times('Blademaster', 'crunch'), 1, 'nothing else');
		const odds = (move, ability) => { const b = battle(me([move], { ability }), target()); let seen; b.randomChance = (a, of) => { if ([24, 8, 2].includes(of)) seen = of; return of === 100; }; turn(b); return seen; };
		is([odds('aerialace', 'Blademaster'), odds('nightslash', 'Blademaster'), odds('crunch', 'Blademaster')], [8, 2, 24], 'critical hits one stage up');
	},
	trickster() {
		for (const room of ['trickroom', 'wonderroom', 'magicroom']) {
			const lasts = ability => { const b = battle(me([room, 'splash'], { ability }), target()); turn(b); let n = 1; while (b.field.pseudoWeather[room]) { turn(b, 'move 2'); n++; } return n; };
			is([lasts('Trickster'), lasts('No Ability')], [7, 5], room);
		}
	},
	warriorspirit() { near(times('Warrior Spirit', 'thunderbolt'), 1.5, 'super effective'); near(times('Warrior Spirit', 'swift'), 1, 'neutral'); near(times('Warrior Spirit', 'surf'), 1, 'resisted'); },
	freezeover() {
		const b = battle([mon('Croacrozen', '', ['splash']), me(['splash'])], target());
		is(b.me.species.name, 'Croacrozen', 'as it is');
		b.field.setWeather('snowscape', b.foe);
		is([b.me.species.name, b.me.getTypes(), b.me.ability], ['Croacrozen-Frozen', ['Poison', 'Ice'], 'freezeover'], 'frozen in snow');
		b.field.clearWeather();
		is(b.me.species.name, 'Croacrozen', 'and thawed after');
		b.field.setWeather('hail', b.foe);
		is(b.me.species.name, 'Croacrozen-Frozen', 'in hail too');
		const rock = battle(mon('Croacrozen', 'Icy Rock', ['splash']), target());
		is([rock.field.weather, rock.field.weatherState.duration, rock.me.species.name], ['snowscape', 5, 'Croacrozen-Frozen'], 'its Icy Rock brings the snow');
	},
	swarming() {
		const b = battle([mon('Strelavison', '', ['splash']), me(['splash'])], target());
		is([b.me.species.name, b.me.getTypes()], ['Strelavison-Swarm', ['Bug', 'Electric']], 'a swarm');
		b.me.sethp(b.me.maxhp >> 2);
		turn(b);
		is(b.me.species.name, 'Strelavison', 'alone at a quarter');
		b.me.sethp(b.me.maxhp);
		turn(b);
		is([b.me.species.name, b.me.ability], ['Strelavison-Swarm', 'swarming'], 'and back');
	},
	junglefury() {
		const odds = terrain => { const b = battle(me(['tackle'], { ability: 'Jungle Fury' }), target()); if (terrain) b.field.setTerrain(terrain, b.me); let seen; b.randomChance = (a, of) => { if ([24, 8, 2].includes(of)) seen = of; return of === 100; }; turn(b); return seen; };
		is([odds('grassyterrain'), odds('mistyterrain'), odds('')], [8, 24, 24], 'one stage up on Grassy Terrain');
	},
	overwrite() {
		const b = battle(mon('Porygon-Z', 'Porygonzite', ['icebeam', 'splash']), target());
		const log = turn(b, 'move 1 mega', 'move 1');
		is([b.me.species.name, b.me.getTypes()], ['Porygon-Z-Mega', ['Ice']], 'of its first move');
		ok(log.includes('typechange|Ice|[from] ability: Overwrite'), 'and it is said');
	},
	premonition() {
		const b = battle(me(['psychic', 'splash', 'swift', 'futuresight'], { ability: 'Premonition' }), [target(), target()]);
		b.randomChance = (a, of) => of === 100 && a === 100;
		const step = (choice, foe = 'move 1') => { turn(b, `move ${choice}`, foe); return b.dealt.map(h => [h.id, h.damage]); };
		const [[, first]] = step(1);
		const [[id, second]] = step(2);
		is(id, 'psychic', 'again at the end of the next turn');
		near(second / first, 0.5, 'with half the power', 0.04);
		is(step(2), [], 'and not a third time');
		step(3);
		is(step(2), [], 'only a move of its own type');
		step(1);
		is(step(1).length, 2, 'the one before, and its own');
		is(step(2), [], 'one at a time');
		step(1);
		const switched = step(2, 'switch 2');
		is([switched.length, b.dealt[0].to === b.p2.active[0]], [1, true], 'on whoever is there');
		const sight = (moves, ability) => {
			const c = battle(me(['futuresight', 'splash', 'psychic'], { ability }), target());
			const out = [];
			for (const m of moves) { turn(c, `move ${m}`); out.push(c.dealt.map(h => [h.id, h.damage])); }
			return out;
		};
		near(sight([1, 2, 2], 'Premonition')[2][0][1] / sight([1, 2, 2], 'No Ability')[2][0][1], 1.5, 'Future Sight 1.5x');
		is(sight([1, 3, 2, 2], 'Premonition').map(l => l.map(([m]) => m)), [[], ['psychic'], ['psychic'], []], 'which fails where both would land');
		const gone = battle([me(['psychic'], { ability: 'Premonition' }), me(['splash'])], target());
		turn(gone);
		gone.me.faint();
		turn(gone, 'switch 2');
		is(gone.dealt.length, 0, 'not once its user has fainted');
		const quiet = battle(me(['psychic', 'splash'], { ability: 'Premonition' }), target(), { lucky: true });
		turn(quiet);
		is(quiet.foe.boosts.spd, -1, 'its secondary effect the first time');
		turn(quiet, 'move 2');
		is(quiet.foe.boosts.spd, -1, 'and not the second');
		const two = battle([me(['expandingforce'], { ability: 'Premonition' }), me(['splash'])], [target(), target()], { doubles: true });
		two.field.setTerrain('psychicterrain', two.me);
		turn(two, 'move 1 1, move 1', 'move 1, move 1');
		ok(!two.p2.slotConditions.some(s => s['premonition']), 'not after a hit on several');
	},
};

/** Frostbite: Special Attack halved, 1/16 a turn, none for Ice types, cured by an Aspear Berry. */
function chill(move) {
	const b = battle(me([move, 'splash']), target(['surf']));
	const log = turn(b);
	const hurt = b.foe.maxhp - b.foe.hp;
	is([b.foe.status, log.includes('|-status|p2a: Slowbro|frb'), hurt], ['frb', true, Math.floor(b.foe.maxhp / 16)], 'frostbite');
	const surf = total(b.dealt.filter(h => h.by === 'p2'));
	const plainOne = battle(me(['splash']), target(['surf']));
	turn(plainOne);
	near(surf / total(plainOne.dealt), 0.5, 'half the Special Attack');
	const ice = battle(me([move]), mon('Glaceon', '', ['splash'], PLAIN));
	turn(ice);
	is(ice.foe.status, '', 'no Ice type');
	const berry = battle(me([move]), target(['splash'], { item: 'Aspear Berry' }));
	turn(berry);
	is([berry.foe.status, berry.foe.item], ['', ''], 'an Aspear Berry cures it');
}

kit.run(TESTS, [...Object.keys(MOVES), ...Object.keys(ABILITIES), ...Object.keys(SHARED)], 'the moves and the abilities');

// ---- The stones.
kit.now = 'the stones';
for (const { name, of, into = `${of}-Mega` } of Object.values(STONES)) {
	const b = battle(mon(of, name, ['splash']), target());
	ok(b.me.canMegaEvo === into, `${name}: ${of} can become ${into}`);
	turn(b, 'move 1 mega');
	const s = dex.species.get(into);
	is([b.me.species.name, b.me.species.game, Dex.toID(s.abilities[0])], [into, 'untamed', b.me.ability === 'overwrite' ? 'overwrite' : b.me.ability], into);
	ok(b.log.some(l => l.startsWith('|-mega|p1a')), `${into}: it is said`);
	if (into !== 'Porygon-Z-Mega') is(b.me.getTypes(), s.types, `${into}: its types`);
}
is(Object.keys(STONES).length, partner.FORMES.filter(id => dex.species.get(id).game === 'untamed').length - 2, 'a stone for each Mega');

// ---- Who they are.
kit.now = 'the Pokemon';
const validateSet = (set, format) => TeamValidator.get(format).validateSet({ ...set, evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }, {});
const theirs = partner.speciesOf('untamed');
{
	is([theirs.length, partner.FORMES.filter(id => dex.species.get(id).game === 'untamed').length], [123, 27], '123 of them, 25 Megas and two forms');
	is(theirs.filter(id => dex.species.get(id).forme === 'Mazah').length, 15, '15 Mazah forms');
	for (const id of theirs) {
		const s = dex.species.get(id);
		const moves = [...dex.species.getMovePool(id, true)].filter(m => MOVES[m]).slice(0, 4);
		for (const ability of Object.values(s.abilities).filter(a => a !== 'Sand Veil')) {
			const set = mon(s.name, '', moves.length ? moves : [[...dex.species.getMovePool(id, true)][0]], { gender: s.gender, ability });
			for (const format of [GAME, kit.FORMAT]) is(validateSet(set, format), null, `${s.name} with ${ability} and ${set.moves}`);
		}
		for (const format of ['gen9nationaldex', 'gen9rpou', 'gen9partnerinfinity']) ok(validateSet(mon(s.name, '', ['protect'], { gender: s.gender }), format), `${s.name} is not for ${format}`);
		for (const evo of s.evos) is(dex.species.get(evo).prevo, s.name, `${s.name} evolves into ${evo}`);
	}
	const { borrowed } = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'art', 'partner', 'untamed.json'), 'utf8'));
	is(borrowed.length, 37, 'the ones that learn what they do in the game');
	for (const id of borrowed) {
		const learnset = dex.species.getLearnsetData(id).learnset;
		ok(dex.species.get(id).nfe && Object.keys(learnset).length > 8 && ['attract', 'facade', 'protect', 'substitute'].every(m => learnset[m]), `${id}: more than Dawn's four, and those`);
	}
	is([!!dex.species.getLearnsetData('ekansmazah').learnset.venomstrike, !!dex.species.getLearnsetData('mollucotta').learnset.shellsmash], [true, true], 'their own moves among them');
	is(validateSet(mon('Milotic', 'Miloticite', ['surf'], { ability: 'Marvel Scale' }), GAME), null, 'an official Pokemon with its stone of this game');
	ok(validateSet(mon('Milotic', '', ['surf'], { ability: 'Marvel Scale' }), GAME), 'not without it');
	ok(validateSet(mon('Pikachu', '', ['thunderbolt']), GAME), 'nor the official ones without one');
	is(validateSet(mon('Furfrou-Heart-Untamed', '', ['moonblast', 'cottonguard']), GAME), null, "a trim learns its own move and Furfrou's");
	ok(validateSet(mon('Furfrou-Heart-Untamed', '', ['tripleaxel']), GAME), "and not another trim's");
	for (const id of [...Object.keys(MOVES), ...Object.keys(ABILITIES), ...Object.keys(STONES)]) for (const d of [Dex, Dex.mod('gen9rp')]) ok(!d.data.Moves[id] && !d.data.Abilities[id] && !d.data.Items[id], `${id} is not in ${d.currentMod}`);
	// Frostbite and the rooms are this mod's own copies.
	ok(!Dex.data.Conditions.frb && dex.data.Conditions.frb, 'frostbite here and not in the official games');
	for (const id of ['trickroom', 'magicroom', 'wonderroom']) ok(Dex.data.Moves[id] !== dex.data.Moves[id], `${id} elsewhere is as it was`);
}

kit.done('partner-untamed');
process.exit();
