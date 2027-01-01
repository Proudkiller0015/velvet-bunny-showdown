'use strict';
// The owner's top picks of RP OU (src/staples.js) and how much our own usage weighs in a draft.
const assert = require('assert');
const { Teams, TeamValidator } = require('pokemon-showdown');
const { ONLY, STAPLES, WHOLE, wholeTeam, drawStaples, wear } = require('../src/staples');
const { TeamBuilder } = require('../src/teambuilder');
const toId = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

(async () => {
	const builder = new TeamBuilder();
	await builder.prefetch('gen9rpou');
	const validator = TeamValidator.get('gen9rpou');
	const ctx = builder.context('gen9rpou');
	for (const { species, sets } of STAPLES.gen9rpou) {
		assert(ctx.pool.some(s => s.name === species), `${species} is legal`);
		for (const own of sets || []) {
			const set = wear({ name: species, species, level: 100, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } }, own);
			const problems = (validator.validateSet(set, {}) || []);
			assert.deepStrictEqual(problems, [], `${species}: ${own.moves.join('/')}`);
			assert.notStrictEqual(set.moves, own.moves, 'the table is never shared');
		}
	}
	for (const entry of WHOLE.gen9rpou || []) {
		const six = Teams.import(entry.team);
		assert.strictEqual(six.length, 6);
		assert.deepStrictEqual(validator.validateTeam(Teams.import(entry.team)) || [], [], "the owner's team is legal");
		// It really comes out of the builder, as written, and only as often as asked.
		const always = new TeamBuilder();
		const was = entry.share;
		const read = team => team.map(s => [s.species || s.name, toId(s.item), s.moves.map(toId)]);
		entry.share = 1;
		let got;
		for (let i = 0; i < 6 && !(got && got[0].item === six[0].item && got[0].species === six[0].species); i++) got = Teams.unpack(await always.build('gen9rpou'));
		entry.share = was;
		assert.deepStrictEqual(read(got), read(six));
		let drawn = 0;
		for (let i = 0; i < 200000; i++) if (wholeTeam('gen9rpou', Math.random)) drawn++;
		assert(Math.abs(drawn / 200000 - was) < was / 2, `brought ${drawn} times in 200,000`);
	}
	// Voltaic Lance, never Supercell Slam, wherever the format has it (owner, 31 Dec 2026).
	const slam = (format, species, ability, extra = []) => {
		const c = builder.context(format);
		const set = { name: species, species, ability, item: 'Leftovers', level: 100, moves: ['Supercell Slam', 'Drain Punch', 'Ice Punch', 'Fake Out'].slice(0, 4 - extra.length).concat(extra) };
		builder.sane(c, c.dex.species.get(species), set, Math.random);
		return set.moves.map(m => m.toLowerCase().replace(/[^a-z]/g, ''));
	};
	let moves = slam('gen9rpou', 'Iron Hands', 'Quark Drive');
	assert(moves.includes('voltaiclance') && !moves.includes('supercellslam'), moves.join('/'));
	moves = slam('gen9rpou', 'Iron Hands', 'Quark Drive', ['Voltaic Lance']);
	assert(moves.length === 4 && moves.filter(m => m === 'voltaiclance').length === 1 && !moves.includes('supercellslam'), moves.join('/'));
	moves = slam('gen9ou', 'Pawmot', 'Volt Absorb');
	assert(!moves.includes('voltaiclance'), `the official format has no Voltaic Lance: ${moves.join('/')}`);
	// High Horsepower, never Earthquake, in its own Grassy Terrain (owner, 31 Dec 2026).
	const quake = (format, species, ability, moves) => {
		const c = builder.context(format);
		const set = { name: species, species, ability, item: 'Leftovers', level: 100, moves };
		builder.sane(c, c.dex.species.get(species), set, Math.random);
		return set.moves;
	};
	for (const format of ['gen9rpou', 'gen9ou']) {
		for (const rest of [['Grassy Glide', 'Knock Off', 'U-turn'], ['Grassy Glide', 'High Horsepower', 'U-turn']]) {
			const got = quake(format, 'Rillaboom', 'Grassy Surge', ['Earthquake', ...rest]);
			assert(got.length === 4 && got.filter(m => m === 'High Horsepower').length === 1 && !got.includes('Earthquake'), `${format}: ${got.join('/')}`);
		}
	}
	// Dragon Darts, never Outrage, for who has it (owner, 31 Dec 2026).
	for (const format of ['gen9rpou', 'gen9ou']) {
		for (const rest of [['Phantom Force', 'U-turn', 'Sucker Punch'], ['Dragon Darts', 'U-turn', 'Sucker Punch']]) {
			const got = quake(format, 'Dragapult', 'Clear Body', ['Outrage', ...rest]);
			assert(got.length === 4 && got.filter(m => m === 'Dragon Darts').length === 1 && !got.includes('Outrage'), `${format}: ${got.join('/')}`);
		}
	}
	assert(quake('gen9rpou', 'Garchomp', 'Rough Skin', ['Earthquake', 'Dragon Claw', 'Swords Dance', 'Stone Edge']).includes('Earthquake'), 'everyone else keeps it');
	for (const [species, sets] of Object.entries(ONLY.gen9rpou)) {
		for (const own of sets) {
			const set = wear({ name: species, species, level: 100, ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 } }, own);
			assert.deepStrictEqual(validator.validateSet(set, {}) || [], [], `${species}: ${own.moves.join('/')}`);
			assert.strictEqual(set.ivs.atk, 31, 'a physical set hits with full Attack');
		}
	}
	// No Choice Scarf on what is already faster than everybody (owner, 31 Dec 2026, on a Zeraora).
	for (const species of ['Zeraora', 'Dragapult', 'Jolteon', 'Regieleki']) {
		if (!ctx.pool.some(s => s.name === species)) continue;
		for (let i = 0; i < 15; i++) {
			const set = builder.buildSet(ctx, ctx.dex.species.get(species), {}, Math.random, {});
			assert(!set || (set.item && set.item !== 'Choice Scarf'), `${species} @ ${set && set.item}: ${set && set.moves.join('/')}`);
		}
		const set = { name: species, species, ability: ctx.dex.species.get(species).abilities[0], item: 'Choice Scarf', level: 100, moves: ['Volt Switch', 'Thunderbolt', 'U-turn', 'Hidden Power Ice'] };
		builder.sane(ctx, ctx.dex.species.get(species), set, Math.random);
		assert(set.item && set.item !== 'Choice Scarf', `${species} came with one and keeps ${set.item}`);
	}
	let hands = 0;
	for (let i = 0; i < 40; i++) {
		const set = await Promise.resolve(builder.buildSet(ctx, ctx.dex.species.get('Iron Hands'), {}, Math.random, {}));
		if (!set) continue;
		hands++;
		assert(!set.moves.some(m => m.toLowerCase().replace(/[^a-z]/g, '') === 'supercellslam'), set.moves.join('/'));
	}
	assert(hands > 20, `${hands} Iron Hands sets`);
	// Its Mega X is banned here: it gets the other stone, and every staple can be built.
	assert.strictEqual(builder.megaStoneFor(ctx, ctx.dex.species.get('Flygon')), 'Flygonite Y');
	for (const { species } of STAPLES.gen9rpou) {
		assert(Array.from({ length: 10 }).some(() => builder.buildSet(ctx, ctx.dex.species.get(species), {}, Math.random, {})), `${species} gets a set`);
	}
	const teams = [];
	for (const end = Date.now() + 25000; Date.now() < end && teams.length < 40;) teams.push(Teams.unpack(await builder.build('gen9rpou')));
	const share = f => teams.filter(t => t.some(f)).length / teams.length;
	const flygon = share(s => s.species === 'Flygon'); // as Mega Y; X is Uber since 31 Dec 2026
	const zamazenta = share(s => s.species === 'Zamazenta');
	console.log(`${teams.length} teams: Flygon ${Math.round(100 * flygon)}%, Zamazenta ${Math.round(100 * zamazenta)}%`);
	assert(teams.length >= 8 && zamazenta < 0.75 && flygon < 0.65);
	// Ten teams can miss a one-in-four by chance: that it is put on a team at all is asked of the draw.
	assert(Array.from({ length: 300 }, () => drawStaples('gen9rpou', Math.random)).some(drawn => drawn.some(s => s.species === 'Zamazenta')));
	for (const t of teams) {
		assert.strictEqual(t.length, 6);
		assert(!validator.validateTeam(t), 'legal');
		for (const s of t) {
			if (s.species === 'Luxray') assert.strictEqual(s.ability, 'Prankster', 'Luxray only with Prankster');
			if (s.species === 'Zamazenta') assert(ONLY.gen9rpou.Zamazenta.some(own => own.moves.every(m => s.moves.map(toId).includes(toId(m)))), `Zamazenta @ ${s.item}: ${s.moves.join('/')}`);
			if (s.species === 'Raichu') assert.strictEqual(s.item, 'Raichunite X', 'Raichu only as a Mega');
		}
		assert(!t.some(s => s.item === 'Flygonite X'), 'Mega Flygon X is banned from RP OU');
	}
	console.log('staples: all checks passed');
	process.exit(0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
