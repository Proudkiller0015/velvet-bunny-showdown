'use strict';
// The owner's top picks of RP OU (src/staples.js) and how much our own usage weighs in a draft.
const assert = require('assert');
const { Teams, TeamValidator } = require('pokemon-showdown');
const { STAPLES, WHOLE, wear } = require('../src/staples');
const { TeamBuilder } = require('../src/teambuilder');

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
	for (const { team } of WHOLE.gen9rpou) {
		const six = Teams.import(team);
		assert.strictEqual(six.length, 6);
		assert.deepStrictEqual(validator.validateTeam(six) || [], [], "the owner's team is legal");
		// It really comes out of the builder, as written.
		const always = new TeamBuilder();
		const [entry] = WHOLE.gen9rpou;
		const was = entry.share;
		entry.share = 1;
		let got;
		for (let i = 0; i < 6 && !(got && got.some(s => s.species === 'Azelf' && got.some(x => x.item === 'Firium Z'))); i++) got = Teams.unpack(await always.build('gen9rpou'));
		entry.share = was;
		assert.deepStrictEqual(got.map(s => [s.species, s.item, s.moves.length]), six.map(s => [s.species, s.item, 4]));
	}
	const teams = [];
	for (const end = Date.now() + 25000; Date.now() < end && teams.length < 40;) teams.push(Teams.unpack(await builder.build('gen9rpou')));
	const share = f => teams.filter(t => t.some(f)).length / teams.length;
	const flygon = share(s => s.species === 'Flygon' && s.item === 'Flygonite X');
	const zamazenta = share(s => s.species === 'Zamazenta');
	console.log(`${teams.length} teams: Mega Flygon X ${Math.round(100 * flygon)}%, Zamazenta ${Math.round(100 * zamazenta)}%`);
	assert(teams.length >= 8 && flygon + zamazenta > 0.05 && flygon < 0.75 && zamazenta < 0.75);
	for (const t of teams) {
		assert.strictEqual(t.length, 6);
		assert(!validator.validateTeam(t), 'legal');
		for (const s of t) if (s.species === 'Flygon' && s.item === 'Flygonite X') assert(s.moves.includes('Earthquake') && !s.moves.includes('Boomburst'), s.moves.join('/'));
	}
	console.log('staples: all checks passed');
	process.exit(0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
