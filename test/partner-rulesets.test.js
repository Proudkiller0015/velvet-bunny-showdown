'use strict';
/**
 * What every ruleset with changed official Pokemon (data/velvet/ruleset.js) is asked: its formats and who plays in
 * which, the Pokemon in a battle as its data has them, the bot's teams in every format and a game of the bot against itself, the
 * client's file, and that it all goes from memory again. What only one of them has is in partner-rebalanced.test.js,
 * partner-gpt.test.js, partner-touhoumons.test.js and partner-pokemmo.test.js.
 *
 *   npm run setup && node test/partner-rulesets.test.js [ruleset]
 */

const fs = require('fs');
const path = require('path');
const { Dex, TeamValidator, Teams, BattleStream, getPlayerStreams } = require('pokemon-showdown');
const rules = require('pokemon-showdown/dist/data/velvet/ruleset.js');
const fangame = require('pokemon-showdown/dist/data/velvet/fangame.js');
const kit = require('./partner-kit');
const { ok, is, near } = kit;
const { TeamBuilder } = require('../src/teambuilder');
const { BattleAI } = require('../src/ai');
const { BattleState } = require('../src/battle');
const aiDex = require('../src/ai-dex');
const calcDex = require('../src/calc-dex');

const toID = Dex.toID;
const words = text => (text || '').split(' ').filter(Boolean);
const only = process.argv[2];
let id, dex, first;

const mon = (species, moves = ['splash'], extra = {}) => ({
	name: '', species, item: '', ability: dex.species.get(species).abilities[0], moves, nature: 'Serious', level: 100, gender: dex.species.get(species).gender || '',
	evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, ...extra,
});

/** Whoever its tiers have plays with what its data gives, in its own tier; whoever they have not does not. */
function members(data) {
	const all = Object.entries(data.tiers).flatMap(([tier, ids]) => words(ids).map(one => [one, tier]));
	const wrong = [];
	const none = [];
	const { Ubers, OU } = rules.RULESETS[id].formats;
	const top = new TeamValidator(Ubers ? rules.nameOf(id, 'Ubers') : `${first}@@@!${OU ? 'Sleep Moves Clause' : 'Terastal Clause'}`);
	const [cap] = Ubers ? [''] : [rules.spec(id, OU ? 'OU' : '').cap];
	const above = Object.keys(data.tiers).slice(0, Math.max(0, Object.keys(data.tiers).indexOf(cap)));
	for (const [one, tier] of all) {
		const s = dex.species.get(one);
		if (!s.exists || s.isNonstandard || s.tier !== tier) { wrong.push(`${one}: ${s.tier}, not ${tier}`); continue; }
		for (const ability of Object.values(s.abilities)) if (!dex.abilities.get(ability).exists) wrong.push(`${one}: ${ability}`);
		if (tier === 'AG' || above.includes(tier) || s.battleOnly || s.requiredItem || s.requiredItems || s.requiredMove) continue;
		const move = ['protect', ...dex.species.getMovePool(s.id)].filter(m => dex.species.getMovePool(s.id).has(m)).find(m => !dex.moves.get(m).isNonstandard && !top.ruleTable.isBanned(`move:${m}`));
		const ability = Object.values(s.abilities).find(a => !top.ruleTable.isBanned(`ability:${toID(a)}`));
		if (!ability) { none.push(one); continue; }
		const problems = top.validateSet(mon(s.name, [move], { ability }), {});
		if (problems) wrong.push(`${s.name}: ${problems}`);
	}
	is(wrong.slice(0, 10), [], `${wrong.length} are wrong`);
	is(none, id === 'pokemmo' ? ['cacnea', 'cacturne'] : [], 'who has no ability that is allowed'); // Sand Veil alone
	const there = new Set(all.map(([one]) => one));
	const outside = Dex.mod('gen9partner').species.all().filter(s => s.exists && (s.game || s.num > 0) && !s.isCosmeticForme && !/Gmax$/.test(s.forme) && !s.battleOnly && !there.has(s.id));
	const step = Math.max(1, Math.floor(outside.length / 200));
	const custom = new TeamValidator(first);
	is(outside.filter((s, i) => i % step === 0 && dex.species.get(s.name).id === s.id && !custom.validateSet({ ...mon('Pikachu', ['protect']), species: s.name, ability: s.abilities[0] }, {})).map(s => s.name), [], 'who is not in it is refused');
	return all.length;
}

/** A sample of the changed ones in a battle, and its movepools. */
function changes(data) {
	const list = Object.entries(data.species).filter(([one]) => !dex.species.get(one).battleOnly && !dex.species.get(one).requiredItem && !dex.species.get(one).requiredItems);
	const every = Math.floor(list.length / 40);
	for (const [one, row] of list.filter((_, i) => i % every === 0)) {
		const s = dex.species.get(one);
		const ability = Object.values(s.abilities).pop();
		const b = kit.battle(mon(s.name, ['splash'], { ability }), mon('Magikarp', ['splash'], { ability: 'No Ability' }), { format: first });
		const { p1: { active: [me] } } = b;
		if (me.species.name === s.name && row.baseStats) is(['atk', 'def', 'spa', 'spd', 'spe'].map(k => me.baseStoredStats[k]), ['atk', 'def', 'spa', 'spd', 'spe'].map(k => 2 * row.baseStats[k] + 36), `${one}'s stats in battle`);
		if (me.species.name === s.name && row.types && !/Forecast|Multitype|RKS|Protean|Libero|Mimicry/.test(ability)) is(me.getTypes(), [...row.types], `${one}'s types in battle`);
		is(toID(me.baseAbility), toID(ability), `${one}'s ability in battle`);
	}
	const has = move => dex.moves.get(move).exists && (!dex.moves.get(move).isNonstandard || (rules.RULESETS[id].learn === 'all' && /Past|Unobtainable/.test(dex.moves.get(move).isNonstandard)));
	for (const [one, [came, went]] of Object.entries(data.learnsets)) {
		const { learnset } = dex.species.getLearnsetData(one);
		ok(words(came).every(move => learnset[move] && has(move)) && words(went).every(move => !learnset[move]), `${one}'s moves: ${words(came).filter(move => !learnset[move] || !has(move))}`);
	}
	return list.length;
}

const CASES = {
	rebalancedclassic() {
		is([dex.species.get('greendon').tier, dex.abilities.get('heavykicks').exists, dex.items.get('rayquazite').exists, dex.items.get('tealmask').exists], ['Uber', true, false, false], 'Rebalanced\'s, without the two items that came later');
		is([dex.species.get('snorlax').tier, dex.species.get('volcarona').tier], ['Illegal', Object.keys(rules.data(id).tiers).find(tier => words(rules.data(id).tiers[tier]).includes('volcarona'))], 'only who was in Paldea at the start');
		const hit = kit.use(mon('Annihilape', ['ragefist'], { ability: 'No Ability' }), 'ragefist', mon('Slowbro', ['splash'], { ability: 'No Ability' }), { format: 'gen9rebalancedclassicou' });
		is([hit.damage > 0, hit.b.me.boosts.atk], [true, -2], 'its moves are Rebalanced\'s');
		near(hit.damage, kit.use(mon('Annihilape', ['shadowpunch'], { ability: 'No Ability' }), 'shadowpunch', mon('Slowbro', ['splash'], { ability: 'No Ability' }), { format: 'gen9rebalancedclassicou' }).damage * 130 / 75, 'with their numbers');
	},
};

/** What goes wrong when the client's own script fetches a ruleset's file, with the least of a page around it. */
function arrives(id) {
	const root = path.join(__dirname, '..', 'client');
	const wrong = [];
	const node = () => ({ appendChild: child => child, style: {} });
	const page = {
		location: { pathname: '/' }, toID: text => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ''),
		BattleText: { en: { Default: {}, Moves: {}, Abilities: {}, Items: {} } }, BattleMoveAnims: {}, Dex: { resourcePrefix: '/' },
	};
	class Request {
		open(method, url) { this.file = path.join(root, url.split('?')[0]); }
		send() { this.status = 200; this.responseText = fs.readFileSync(this.file, 'utf8'); }
	}
	const say = { error: (...what) => wrong.push(what.map(String).join(' ')), log() {}, warn() {} };
	for (const file of ['velvet-partner-data.js', 'velvet-partner.js']) {
		new Function('window', 'document', 'Dex', 'XMLHttpRequest', 'console', 'setInterval', 'clearInterval', fs.readFileSync(path.join(root, 'js', file), 'utf8'))(
			page, { head: node(), createElement: node }, page.Dex, Request, say, () => 0, () => {});
	}
	let came = '';
	page.VelvetPartner.takeFan = game => { came = game; };
	page.VelvetPartner.need(`fangame-${id}`);
	if (came !== id) wrong.push('it did not arrive');
	return wrong;
}

/** The client's file says the same (scripts/build-fangame.js). */
function client(data) {
	const file = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'client', 'partner', `fangame-${id}.json`), 'utf8'));
	const head = {};
	new Function('window', fs.readFileSync(path.join(__dirname, '..', 'client', 'js', 'velvet-partner-data.js'), 'utf8'))(head);
	for (const format of rules.formatIds(id)) is([head.VelvetPartner.fan[format].mod, head.VelvetPartner.fan[format].id], [rules.modOf(id), id], `the client knows ${format}`);
	is(file.tiers, Object.entries(data.tiers), 'and the tiers');
	for (const [one, row] of Object.entries(data.species)) for (const f of ['types', 'baseStats', 'abilities']) if (row[f]) is(file.species[one] && file.species[one][f], row[f], `the client's ${one}: ${f}`);
	const ids = file.moveIds.split(' ');
	const natdex = rules.RULESETS[id].learn === 'all';
	const pool = text => (text.match(/../g) || []).map(two => ids[parseInt(two, 36)]);
	for (const one of Object.keys(file.learnsets).filter((_, i) => i % 40 === 0)) {
		is(pool(file.learnsets[one]), [...dex.species.getMovePool(one, natdex)].filter(move => !dex.moves.get(move).isNonstandard || (natdex && /Past|Unobtainable/.test(dex.moves.get(move).isNonstandard))).sort(), `the client's movepool of ${one}`);
	}
	const { MOVES = {}, ABILITIES = {} } = rules.code(id);
	for (const move in MOVES) ok(file.moves[move] || file.own.moves[move], `the client has ${move}`);
	for (const ability in ABILITIES) ok(file.abilities[ability] || file.own.abilities[ability], `the client has ${ability}`);
	is(arrives(id), [], `${id}: the client takes its file in`);
	return fs.statSync(path.join(__dirname, '..', 'client', 'partner', `fangame-${id}.json`)).size;
}

/** The bot against itself. */
async function play(format, teams) {
	const streams = getPlayerStreams(new BattleStream());
	const errors = [];
	let turns = 0, over = '';
	const side = async who => {
		const state = new BattleState(`battle-${format}-1`);
		state.myPlayer = who;
		const ai = new BattleAI({ difficulty: 'hard' });
		ai.setFormat(format);
		for await (const chunk of streams[who]) for (const line of chunk.split('\n')) {
			const parts = line.slice(1).split('|');
			if (parts[0] === 'error') { errors.push(line); void streams[who].write('default'); } // as src/bot.js answers
			if (parts[0] === 'turn') turns = +parts[1];
			if (parts[0] === 'win' || parts[0] === 'tie') over = line;
			if (parts[0] !== 'request') { if (line.startsWith('|')) state.line(parts); continue; }
			const request = JSON.parse(parts.slice(1).join('|') || 'null');
			const choice = request && ai.decide(request, state);
			if (choice) void streams[who].write(choice); else if (request && !request.wait) errors.push(`no choice: ${JSON.stringify(request).slice(0, 200)}`);
		}
	};
	void streams.omniscient.write(`>start ${JSON.stringify({ formatid: format, seed: [1, 2, 3, 4] })}\n>player p1 ${JSON.stringify({ name: 'One', team: teams[0] })}\n>player p2 ${JSON.stringify({ name: 'Two', team: teams[1] })}`);
	const stuck = setTimeout(() => { console.error(`${format}: no end, turn ${turns}, ${errors}`); process.exit(1); }, 60000);
	await Promise.all([side('p1'), side('p2')]);
	clearTimeout(stuck);
	// (In doubles it picks for each of its two by itself, in every format there is, and now and then the two don't go together: then it takes the default.)
	if (!/doubles(ou)?$/.test(format)) is(errors, [], `${format}: no choice of its is refused`);
	ok(over, `${format}: the game ends`);
	return turns;
}

(async () => {
	const plain = JSON.stringify(['charizard', 'golem', 'volcarona'].map(s => Dex.mod('gen9').species.get(s)));
	for (id of Object.keys(rules.RULESETS).filter(one => !rules.RULESETS[one].written && (!only || one === only)) /* (a written one has a test of its own) */) {
		kit.now = id;
		dex = Dex.mod(rules.modOf(id));
		[first] = rules.formatIds(id);
		const data = rules.data(id);
		for (const one of rules.formatIds(id)) {
			const format = Dex.formats.get(one);
			const ranked = !/customgame$/.test(one);
			is([format.exists, format.section, format.mod, !!format.rated, format.ladder !== false, !!format.challengeShow, !!format.searchShow, !/Unranked/.test(format.desc)], [true, 'Fangames', rules.modOf(id), ranked, ranked, true, ranked, ranked], `${one}: by challenge, and on the ladder unless it is a Custom Game`);
			ok(!/partner|dawn/i.test(`${format.name} ${format.desc}`), `${one}: nobody else is named`);
			is([fangame.gameOf(one), aiDex.isPartner(one)], [id, true], `${one}: known to the bot`);
		}
		const here = members(data);
		const changed = changes(data);
		if (CASES[id]) CASES[id]();
		const size = fs.existsSync(path.join(__dirname, '..', 'client', 'partner', `fangame-${id}.json`)) ? client(data) : ok(false, 'no file for the client');
		const builder = new TeamBuilder();
		const teams = {};
		for (const one of rules.formatIds(id)) {
			if (Dex.formats.get(one).team) { // its own random teams, not the bot's
				teams[one] = [1, 2].map(seed => Teams.pack(Teams.generate(one, { seed: [seed, 2, 3, 4] })));
				continue;
			}
			const v = new TeamValidator(one);
			teams[one] = [];
			for (let seed = 1; seed <= (/ou$|megas$|edition$/.test(one) ? 4 : 2); seed++) {
				const packed = builder.build(one, seed * 7919);
				is(v.validateTeam(Teams.unpack(packed)), null, `${one}: team ${seed} is legal`);
				teams[one].push(packed);
			}
		}
		aiDex.use(first);
		is([aiDex().currentMod, calcDex.Dex.forGen(dex.gen).currentMod], [dex.currentMod, dex.currentMod], 'the AI thinks with its dex');
		aiDex.use('');
		const turns = [];
		for (const one of rules.formatIds(id).filter(format => /^gen\d(rebalanced|gpt|rebalancedclassic|pokemmo|touhoumons)(ou|oumegas|ouhecticedition|doubles|doublesou|randombattle|)$/.test(format))) turns.push(`${one.slice(4)} ${await play(one, teams[one])}`);
		ok(fangame.loaded().includes(id), 'in memory');
		aiDex.forgetPartner(builder);
		ok(!fangame.loaded().includes(id), 'and let go of');
		console.log(`  ${rules.RULESETS[id].name}: ${here} Pokemon, ${changed} of them changed (without Megas); ${rules.formatIds(id).length} formats; the client's file ${Math.round(size / 1024)} KB; turns of its games: ${turns.join(', ')}`);
	}
	is(JSON.stringify(['charizard', 'golem', 'volcarona'].map(s => Dex.mod('gen9').species.get(s))), plain, 'the ninth generation itself is as it was');
	kit.done('rulesets');
	process.exit();
})().catch(e => { console.error(e); process.exit(1); });
