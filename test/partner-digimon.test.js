'use strict';
/**
 * The Digimon (data/velvet/partner-digimon.js): their evolution lines, the three learnsets that are ours,
 * every one of them in a battle with the moves only fan games have, and a picture, an animation and a cry for
 * each. What those moves do is in partner-infinity.test.js, whose game they are; that stats, types and the
 * other learnsets are the source's is in partner.test.js.
 *
 *   node test/partner-digimon.test.js
 */

const fs = require('fs');
const path = require('path');
const kit = require('./partner-kit');
const { TeamValidator, dex, ok, is, mon, PLAIN, battle, turn } = kit;
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const GAME = 'gen9partnerdigimon';
const IDS = partner.speciesOf('digimon');
const CLIENT = path.join(__dirname, '..', 'client');
const learned = id => Object.keys(dex.species.getLearnsetData(id).learnset);

kit.now = 'who';
is(IDS.length, 59, '59 of them');
is(partner.FORMES.filter(id => dex.species.get(id).game === 'digimon'), [], 'and no formes');
for (const id of IDS) {
	const s = dex.species.get(id);
	ok(s.types.every(type => dex.types.names().includes(type)), `${id} has official types`);
	for (const a of Object.values(s.abilities)) ok(!partner.ABILITY_IDS.includes(dex.toID(a)), `${id}: ${a} is an official ability`);
}

kit.now = 'evolutions';
for (const id of IDS) {
	const s = dex.species.get(id);
	ok(typeof s.prevo === 'string' && (!s.evoLevel || typeof s.evoLevel === 'number'), `${id}: one Pokemon before it, and a level that is a number`);
	for (const evo of s.evos) ok(IDS.includes(dex.toID(evo)) && dex.species.get(evo).prevo, `${id} evolves into ${evo}, which evolves from something`);
	if (s.prevo) ok(dex.species.get(s.prevo).evos.includes(s.name), `${s.prevo} evolves into ${s.name}`);
}
const line = id => [id, ...(dex.species.get(id).prevo ? line(dex.toID(dex.species.get(id).prevo)) : [])];
is(line('wargreymon'), ['wargreymon', 'metalgreymon', 'greymon', 'agumon', 'koromon', 'botamon'], 'WarGreymon to Botamon');
is(line('metalgarurumon'), ['metalgarurumon', 'weregarurumon', 'garurumon', 'gabumon', 'tsunomon', 'botamon'], 'MetalGarurumon to Botamon');

// Where the source has none, what every evolution shares, as it is with the ones it has (Gabumon's).
kit.now = 'learnsets';
const shared = (...ids) => learned(ids[0]).filter(m => ids.every(id => learned(id).includes(m))).sort();
is(learned('gomamon').sort(), shared('frigimon', 'ikkakumon', 'mojyamon'), "Gomamon's");
is(learned('elecmon').sort(), shared('leomon', 'mojyamon', 'unimon', 'drimogemon'), "Elecmon's");
is(learned('motimon').sort(), shared('palmon', 'kabuterimon', 'kuwagamon'), "Motimon's");
for (const id of ['tsunomon', 'gabumon']) ok(shared(...dex.species.get(id).evos.map(dex.toID)).every(m => learned(id).includes(m)), `what the evolutions of ${id} share, it learns`);

// Each fights: sent out, and every fan game's move it learns used once.
kit.now = 'battles';
const ownMoves = new Set(partner.MOVE_IDS);
let used = 0;
for (const id of IDS) {
	const s = dex.species.get(id);
	const moves = learned(id).filter(m => ownMoves.has(m));
	for (const move of moves.length ? moves : learned(id).slice(0, 1)) {
		const b = battle(mon(s.name, '', [move]), mon('Vaporeon', '', ['splash'], PLAIN));
		is([b.me.species.id, b.me.getTypes()], [id, s.types], `${id} is itself`);
		const log = turn(b);
		ok(log.includes(`|move|p1a: ${s.name}|${dex.moves.get(move).name}|`), `${id} uses ${move}`);
		if (ownMoves.has(move) && dex.moves.get(move).category !== 'Status') ok(b.dealt.some(hit => hit.by === 'p1' && hit.damage > 0), `${id}: ${move} deals damage`);
		used++;
	}
}
is([...new Set(IDS.flatMap(learned))].filter(m => !dex.moves.get(m).exists), [], 'every move they learn exists');

kit.now = 'teams';
const legal = (species, format, moves) => TeamValidator.get(format).validateTeam([{ ...mon(species, '', moves), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, gender: dex.species.get(species).gender }]);
// Every move, but for what the clauses take from everybody.
const CLAUSES = ['horndrill', 'guillotine', 'doubleteam'];
const four = id => learned(id).filter(m => !CLAUSES.includes(m)).slice(0, 4);
for (const id of IDS) {
	const { name } = dex.species.get(id);
	is(legal(name, kit.FORMAT, four(id)), null, `${id} in Everything`);
	is(learned(id).filter(m => legal(name, GAME, [m])), learned(id).filter(m => CLAUSES.includes(m)), `${id}: its moves are legal`);
}
ok(legal('Agumon', 'gen9partnerinfinity', four('agumon')), "not in Infinity's own format");
ok(legal('Garchomp', GAME, ['earthquake']), 'nor an official one in this');
ok(legal('Agumon', 'gen9nationaldex', four('agumon')) && legal('Agumon', 'gen9rpbattle', four('agumon')), 'and nowhere else');

kit.now = 'pictures';
const data = JSON.parse(fs.readFileSync(path.join(CLIENT, 'partner', 'digimon.json'), 'utf8'));
let bytes = 0;
const there = (...file) => {
	const at = path.join(CLIENT, ...file);
	ok(fs.existsSync(at), `${file.join('/')} is there`);
	bytes += fs.statSync(at).size;
	return fs.readFileSync(at);
};
for (const id of IDS) {
	for (const end of ['.png', '-back.png', '-icon.png']) there('sprites', 'partner', id + end);
	const { ani, cry } = data.art[id][2];
	ok(ani, `${id} moves`);
	for (const end of ['-ani.webp', '-back-ani.webp']) {
		const file = there('sprites', 'partner', id + end);
		const frames = file.toString('latin1').split('ANMF').length - 1;
		ok(file.includes('ANIM') && frames > 1 && file.length < 20000, `${id + end}: ${frames} frames, ${file.length} bytes`);
	}
	// Nobody has a cry for these three.
	ok(!cry === ['flymon', 'okuwamon', 'wizardmon'].includes(id), `${id}: a cry`);
	if (cry) there('audio', 'cries', 'partner', `${id}.mp3`);
}
ok(bytes < 2e6, `${bytes} bytes in all`);
is(Object.keys(data.moves).sort(), [...new Set(IDS.flatMap(learned))].filter(m => ownMoves.has(m)).sort(), 'the client has the moves they learn');

console.log(`  ${IDS.length} Digimon, ${used} times one of their moves, ${(bytes / 1024).toFixed(0)} KB of pictures and cries`);
kit.done('partner digimon');
