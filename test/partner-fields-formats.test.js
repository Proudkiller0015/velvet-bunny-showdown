'use strict';
/**
 * The other formats fought on the Fields: two on a side, everybody for themselves, Random Crest, and Mix and
 * Mega (data/velvet/partner.js, partner-mix.js, partner-random.js).  node test/partner-fields-formats.test.js
 * What each field does is partner-fields.test.js; here it is that it does so to the right ones of four Pokemon.
 */

const kit = require('./partner-kit.js');
const { ok, is, near, mon, wall, turn, dex, PLAIN, Dex, TeamValidator } = kit;
const { PRNG, Teams } = require('pokemon-showdown');
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const F = require('pokemon-showdown/dist/data/velvet/partner-fields.js');
const FIELDS = Object.keys(F.FIELDS);
// (Rejuvenation / Reborn OU is one more, on a mod of its own: fangame.test.js.)
const FORMATS = partner.FIELDS_FORMATS.filter(partner.isFormat);
const [SINGLES, DOUBLES, FFA, CREST, MIX] = FORMATS;
const seeds = +process.argv[2] || 1; // more random battles: node test/partner-fields-formats.test.js 5

const on = (format, field, options = {}) => ({ format, preview: b => ok(b.choose('p1', `field ${field}`), 'picked'), ...options });
/** Two against two. */
const pair = (field, mine, theirs, options) => kit.battle(mine, theirs, on(DOUBLES, field, options));
/** Four players. */
const four = (field, [mine, ...rest], options) => kit.battle(mine, rest[0], on(FFA, field, { more: rest.slice(1), ...options }));
const plain = (moves = ['splash'], extra = {}) => mon('Snorlax', '', moves, { ...PLAIN, ...extra });
const seeded = (extra = {}) => plain(['splash'], { item: 'Prism Scale', ...extra });
const active = b => b.getAllActive();
const having = (b, id) => active(b).map(p => (p.volatiles[id] ? p.side.id : '')).join('');

const TESTS = {
	formats() {
		is([SINGLES, DOUBLES, FFA, CREST, MIX], ['gen9fields', 'gen9fieldsdoubles', 'gen9fieldsfreeforall', 'gen9randomcrest', 'gen9fieldsmixandmega'], 'ids');
		const formats = FORMATS.map(id => Dex.formats.get(id));
		is(formats.map(f => f.gameType), ['singles', 'doubles', 'freeforall', 'singles', 'singles'], 'how many play');
		is([...new Set(formats.map(f => f.mod))], ['gen9partner'], 'one dex, that of the other Fangames formats');
		ok(formats.every(f => f.challengeShow && f.section === 'Fangames'), 'by challenge');
		is(formats.filter(f => !f.searchShow || !f.rated || f.ladder === false).map(f => f.id), [FFA], 'and on the ladder, but for Free-For-All');
		is(formats.filter(f => /Unranked/.test(f.desc)).map(f => f.id), [FFA], 'which says so');
		ok(FORMATS.every(id => partner.MUSIC[id]), 'with music');
	},

	seeds() {
		// Both leads of one side use theirs, on every field.
		for (const field of FIELDS) {
			kit.now = `seeds: ${field}`;
			const b = pair(field, [seeded(), seeded({ item: 'Prism Scale' })], [plain(), plain()]);
			const used = b.log.filter(line => /^\|-(enditem|message|activate).*Prism Scale/.test(line) || /^\|-enditem\|p1.: Snorlax\|Prism Scale/.test(line));
			// (These two are for whoever comes in later.)
			if (['junglefield', 'acidicwasteland'].includes(field)) continue;
			is(b.p1.active.map(p => p.item), ['', ''], 'both used');
			ok(used.length >= 2, 'and said so');
		}
		kit.now = 'seeds';
		// What a seed does "to the opponents" it does to both of them, and to nobody else.
		is(having(pair('hauntedgraveyard', [seeded(), plain()], [plain(), plain()]), 'doom'), 'p2p2', 'Doom');
		is(having(four('hauntedgraveyard', [seeded(), plain(), plain(), plain()]), 'doom'), 'p2p3p4', 'Doom for three');
	},

	hazards() {
		// What clears hazards clears them for all four.
		const b = four('ashenbeach', [plain(['stealthrock', 'splash', 'defog']), plain(['splash', 'spikes']), plain(), plain()]);
		turn(b);
		is(b.sides.map(side => !!side.sideConditions.stealthrock), [false, true, true, true], 'Stealth Rock for each foe');
	},

	doom() {
		// Two knocked out at once: each side's Doom grows by both, and both killers' Doom comes down.
		const frail = () => plain(['splash'], { species: 'Pichu', level: 5 });
		const b = pair('hauntedgraveyard', [plain(['earthquake'], { level: 100 }), mon('Corviknight', '', ['splash'], PLAIN)], [frail(), frail(), wall(), wall()]);
		b.p1.active[0].addVolatile('doom', b.p2.active[0]);
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(b.p2.active.map(p => p.fainted), [true, true], 'both down');
		is(b.field.pseudoWeather['hauntedgraveyard'].doom['p2'], 2, 'two of them fell to the doomed one');
		b.choose('p2', 'switch 3, switch 4');
		ok(b.p1.active[0].volatiles['gastroacid'], 'Doom comes down on it');
		is(b.log.filter(line => line.includes('Doom comes down on Snorlax')).length, 1, 'once');
	},

	spread() {
		// A spread move that becomes one with a single target finds one, not always the same.
		const hit = new Set();
		for (let i = 0; i < 12; i++) {
			const b = pair('blessedsanctum', [plain(['hypervoice']), plain()], [wall(), wall()], { seed: [i, 1, 1, 1] });
			turn(b, 'move 1, move 1', 'move 1, move 1');
			is(b.dealt.map(d => d.id), ['judgment'], 'Judgment, once');
			hit.add(b.dealt[0].to.getSlot());
		}
		is([...hit].sort(), ['p2a', 'p2b'], 'either of them');
	},

	sturdy() {
		// Two Sturdy holders hit by one move: what the field gives for it is for both.
		const holder = () => plain(['splash'], { ability: 'Sturdy', level: 5 });
		const b = pair('undercolony', [plain(['earthquake']), mon('Corviknight', '', ['splash'], PLAIN)], [holder(), holder()]);
		const from = b.log.length;
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(b.p2.active.map(p => p.hp > 0), [true, true], 'both hold on');
		const lines = b.log.slice(from).filter(line => /^\|-(boost|activate|ability|heal|message|start)\|p2/.test(line));
		is(lines.filter(l => l.includes('p2a')).length, lines.filter(l => l.includes('p2b')).length, 'the same for both');
	},

	others() {
		// A priority move is stopped for the allies of who stops it, and for nobody else's.
		const quick = plain(['quickattack']);
		const stops = plain(['splash'], { ability: 'Magician' });
		let b = pair('ancientruins', [quick, plain()], [plain(), stops]);
		turn(b, 'move 1 1, move 1', 'move 1, move 1');
		is(b.dealt.length, 0, 'an ally of Magician');
		b = four('ancientruins', [quick, plain(), stops, plain()]);
		for (const player of [2, 3, 4]) {
			b.dealt.length = 0;
			ok(b.choose('p1', `move 1 ${b.me.getLocOf(b.sides[player - 1].active[0])}`), 'aimed');
			for (const id of ['p2', 'p3', 'p4']) b.choose(id, 'move 1');
			is(b.dealt.length, player === 3 ? 0 : 1, `at player ${player}`);
		}
		// The seed's Trick goes to a foe that has something to take.
		for (let i = 0; i < 6; i++) {
			b = pair('bewitchedwoods', [seeded(), plain()], [plain(), plain(['splash'], { item: 'Leftovers' })], { seed: [i, 1, 1, 1] });
			is([b.p1.active[0].item, b.p2.active[1].item], ['leftovers', ''], 'Trick');
		}
		// Corrosive Gas reaches every foe's team, and nobody of one's own.
		b = four('corrosivefield', [[plain(['corrosivegas']), plain()], [plain(), plain()], plain(), plain()], { preview(x) { ok(x.choose('p1', `field ${FIELDS.find(id => /corrosive/.test(id))}`), 'picked'); } });
		for (const p of b.getAllPokemon()) p.setStatus('psn');
		b.p2.pokemon[1].setStatus('psn');
		turn(b);
		is(b.getAllPokemon().filter(p => p.status !== 'psn' && !p.status).map(p => p.side.id).join(), 'p2,p2,p3,p4', 'whoever was poisoned detonates');
		// Swords Dance: somebody's fallen, whoever's.
		b = four('forgottenbattlefield', [plain(['swordsdance']), plain(), plain(), plain()]);
		b.sides[3].faintedLastTurn = b.sides[3].active[0];
		ok(turn(b).includes('dances for the fallen'), 'Swords Dance');
		// Healing Wish with two on the field: the partner that fell comes back, and the user goes.
		b = pair('blessedsanctum', [plain(['healingwish']), mon('Eevee', '', ['memento'], PLAIN), mon('Pichu', '', ['splash'], PLAIN)], [plain(), plain()]);
		const [wisher, down] = b.p1.pokemon;
		down.faint();
		b.faintMessages();
		turn(b, 'move 1, pass', 'move 1, move 1');
		is(b.requestState, 'switch', 'whom to bring back');
		ok(b.choose('p1', `switch ${b.p1.pokemon.indexOf(down) + 1}, pass`), b.p1.choice.error || 'chosen');
		is([down.fainted, wisher.fainted], [false, true], 'back, and the user faints');
	},

	allies() {
		// Redirection still redirects; an ally is not a foe.
		const b = pair('rainbowfield', [plain(['tackle']), plain()], [plain(['splash']), plain(['followme'])]);
		turn(b, 'move 1 1, move 1', 'move 1, move 1');
		is(b.dealt.map(d => d.to.getSlot()), ['p2b'], 'Follow Me');
		for (const field of FIELDS) {
			kit.now = `allies: ${field}`;
			const c = pair(field, [plain(['surf', 'helpinghand', 'protect']), plain(['tackle'])], [plain(['splash']), plain(['splash'])]);
			turn(c, 'move 2 -2, move 1 1', 'move 1, move 1');
			ok(c.dealt.length && c.dealt.every(d => d.by !== 'p1' || d.to.side.id === 'p2'), 'the ally is spared');
		}
	},

	pick() {
		// Four players, up to four picks.
		const seen = new Set();
		for (let i = 0; i < 60; i++) {
			const b = four('jungle', [plain(), plain(), plain(), plain()], { seed: [i, 2, 3, 4], preview(x) { for (const [side, field] of [['p1', 'jungle'], ['p2', 'dragon'], ['p3', 'eclipse'], ['p4', 'jungle']]) ok(x.choose(side, `field ${field}`), 'picked'); } });
			seen.add(FIELDS.find(id => b.field.pseudoWeather[id]));
		}
		is([...seen].sort(), ['dragonsden', 'eclipsefield', 'junglefield'], 'one of them');
	},

	crests() {
		// Entei's Fire moves hit all foes, each at full power: two of them, or three.
		const entei = mon('Entei', 'Entei Crest', ['flamethrower'], { ability: 'Inner Focus' });
		const one = kit.battle(entei, wall());
		turn(one);
		for (const b of [kit.battle([entei, wall()], [wall(), wall()], { format: DOUBLES, preview: x => x.choose('p1', 'field ringarena') }), four('ringarena', [entei, wall(), wall(), wall()])]) {
			turn(b, b.gameType === 'doubles' ? 'move 1 1, move 1' : 'move 1', b.gameType === 'doubles' ? 'move 1, move 1' : 'move 1');
			const hits = b.dealt.filter(d => d.by === 'p1');
			is(hits.length, b.gameType === 'doubles' ? 2 : 3, 'all foes');
			for (const hit of hits) near(hit.damage, one.dealt[0].damage, 'full power');
		}
		// Spiritomb counts whoever fainted among all foes; Samurott's Spikes lie where it hit.
		const b = four('ringarena', [mon('Samurott', 'Samurott Crest', ['sacredsword']), wall(), wall(), wall()]);
		turn(b, 'move 1 2');
		is(b.dealt.filter(d => d.by === 'p1').length, 1, 'one target');
		is(b.sides.map(side => !!side.sideConditions.spikes), b.sides.map(side => side === b.dealt.find(d => d.by === 'p1').to.side), 'Spikes where it hit');
	},

	mix() {
		const fight = (mine, theirs = wall(), options) => kit.battle(mine, theirs, on(MIX, 'ringarena', options));
		const mega = mine => { const b = fight(mine); const log = turn(b, 'move 1 mega'); return { b, log, me: b.me }; };
		// Another's stone: its changes on top of one's own.
		let { b, log, me } = mega(mon('Snorlax', 'Charizardite X', ['tackle'], { ability: 'Thick Fat' }));
		const [from, to] = ['Charizard', 'Charizard-Mega-X'].map(name => dex.species.get(name));
		const own = dex.species.get('Snorlax');
		is(me.species.baseStats, Object.fromEntries(Object.entries(own.baseStats).map(([stat, n]) => [stat, n + to.baseStats[stat] - from.baseStats[stat]])), 'the stats');
		is([me.ability, me.getTypes()], ['toughclaws', ['Normal', 'Dragon']], 'ability and types');
		ok(log.includes('|-mega|') && log.includes('|-start|p1a: Snorlax|Charizardite X|[silent]'), 'the client is told');
		is(me.details, 'Snorlax, M', 'still a Snorlax');
		// A stone nobody can take, whoever holds it.
		for (const [move, item] of [['knockoff', 'Charizardite X'], ['trick', 'Charizardite X'], ['thief', 'Charizardite X'], ['knockoff', 'Griseous Core'], ['knockoff', 'Rusted Shield'], ['knockoff', 'Flygonite U']]) {
			const x = fight(plain(['splash'], { item }), mon('Gengar', '', [move], PLAIN));
			turn(x);
			is(x.me.item, Dex.toID(item), `${move} on ${item}`);
		}
		const knock = item => { const x = fight(plain(['splash'], { item }), mon('Machamp', '', ['knockoff'], PLAIN)); turn(x); return x.dealt[0].damage; };
		near(knock('Leftovers') / knock('Charizardite X'), 1.5, 'no more power for Knock Off');
		// The others' Megas are not used up by one's own.
		b = fight([mon('Snorlax', 'Charizardite X', ['splash']), mon('Blissey', 'Scizorite', ['splash'])]);
		turn(b, 'move 1 mega');
		turn(b, 'switch 2');
		turn(b, 'move 1 mega');
		is(b.p1.active[0].ability, 'technician', 'each has its own');
		turn(b, 'switch 2');
		ok(b.log.filter(line => line.startsWith('|-end|p1a: Blissey|Scizorite')).length === 1, 'and leaves with it');
		// Its own stone makes its own Mega, the fan games' too.
		for (const [name, item, forme] of [['Scizor', 'Scizorite', 'Scizor-Mega'], ...dex.items.all().filter(i => i.game && i.megaStone).map(i => { const [[a, c]] = Object.entries(i.megaStone); return [a, i.name, c]; })]) {
			if (!dex.species.get(name).exists) continue;
			kit.now = `mix: ${name} with ${item}`;
			const x = mega(mon(name, item, ['splash'], { ability: Object.values(dex.species.get(name).abilities)[0] }));
			const want = dex.species.get(forme);
			is([x.me.species.baseStats, x.me.species.types.slice().sort(), dex.abilities.get(x.me.baseAbility).name], [{ ...want.baseStats }, want.types.slice().sort(), want.abilities[0]], 'as anywhere');
		}
		// And every stone of theirs works on somebody else.
		for (const item of dex.items.all().filter(i => i.game && i.megaStone)) {
			kit.now = `mix: Blissey with ${item.name}`;
			const x = mega(mon('Blissey', item.name, ['splash'], { ability: 'Natural Cure' }));
			ok(x.me.species.isMega && dex.abilities.get(x.me.ability).exists && Object.values(x.me.species.baseStats).every(n => n >= 1 && n <= 255), 'a mix');
			ok(!x.b.log.some(line => /undefined|NaN/.test(line)), 'a clean log');
		}
		kit.now = 'mix';
		// Formes from the start.
		me = fight(plain(['ironhead'], { item: 'Rusted Sword' })).me;
		is([me.ability, me.getTypes(), me.moveSlots[0].id], ['intrepidsword', ['Normal', 'Steel'], 'behemothblade'], 'Rusted Sword');
		me = fight(plain(['splash'], { item: 'Griseous Core' })).me;
		is([me.ability, me.species.baseStats.atk], ['levitate', own.baseStats.atk + 20], 'Griseous Core');
		me = fight(plain(['splash'], { item: 'Blue Orb' })).me;
		is([me.ability, me.species.baseStats.atk], ['primordialsea', own.baseStats.atk + 50], 'Blue Orb');
		for (const item of dex.items.all().filter(i => i.isPrimalOrb && i.game)) {
			b = fight([plain(['splash'], { item: item.name }), plain()]);
			ok(b.me.species.originalSpecies && !b.me.hasAbility('noability') && b.log.some(line => line === `|-start|p1a: Snorlax|${item.name}|[silent]`), item.name);
			const [ability, { baseStats }] = [b.me.ability, b.me.species];
			turn(b, 'switch 2');
			turn(b, 'switch 2');
			is([b.p1.active[0].ability, b.p1.active[0].species.baseStats], [ability, baseStats], 'and it stays so');
		}
		const power = (item, move) => { const x = fight(mon('Mew', item, [move], PLAIN)); turn(x); return x.dealt[0].damage; };
		near(power('Adamant Crystal', 'dragonpulse') / power('Clear Amulet', 'dragonpulse'), 1.2, 'the orbs give power');
		// Only here.
		ok(!kit.battle(plain(['splash'], { item: 'Charizardite X' }), wall(), on(SINGLES, 'ringarena')).me.canMegaEvo, 'nowhere else');
		// What is legal.
		const legal = (...team) => (TeamValidator.get(MIX).validateTeam(team.map(set => ({ ...set, evs: { hp: 4 } }))) || []).join(' ');
		const set = (name, item, move, ability) => mon(name, item, [move], ability ? { ability } : {});
		is(legal(set('Snorlax', 'Charizardite X', 'bodyslam')), '', 'any stone');
		is(legal(set('Snorlax', 'Rusted Sword', 'bodyslam')), '', 'any forme');
		is(legal(set('Mewtwo', 'Mewtwonite X', 'psychic')), '', 'a restricted one with its own');
		ok(/not allowed to hold/.test(legal(set('Mewtwo', 'Scizorite', 'psychic'))), 'not with another');
		ok(/Only one of each/.test(legal(set('Snorlax', 'Scizorite', 'bodyslam'), set('Blissey', 'Scizorite', 'softboiled'))), 'one of each stone');
		ok(/Gengarite/.test(legal(set('Gengar', 'Gengarite', 'shadowball'))), 'banned');
		ok(/banned|not allowed|not possible|must/i.test(legal(set('Koraidon', '', 'closecombat'))), 'banned');
	},

	randomcrest() {
		const teams = require('pokemon-showdown/dist/data/velvet/partner-random.js');
		const generator = Teams.getGenerator(CREST, [1, 2, 3, 4]);
		const everyone = dex.items.all().filter(item => /crest$/.test(item.id)).flatMap(item => item.itemUser.map(name => [name, item.name]));
		is(Object.fromEntries(everyone.map(([name, item]) => [Dex.toID(name), item])), teams.crestOf, 'everybody who has a Crest');
		const validator = new TeamValidator(SINGLES);
		for (const [name, item] of everyone) {
			const id = Dex.toID(name);
			kit.now = `Random Crest: ${name}`;
			const { level, sets } = generator.randomSets[id];
			ok(level > 60 && level <= 100 && sets.length, 'has a level and a set');
			for (const { movepool, abilities, role } of sets) {
				ok(movepool.length >= 4, `${role}: enough moves`);
				for (const ability of abilities) ok(Object.values(dex.species.get(name).abilities).includes(ability), ability);
				for (const move of movepool) is(validator.validateSet(mon(name, item, [move], { ability: abilities[0], evs: { hp: 4 } }), {}), null, move);
			}
		}
		kit.now = 'Random Crest';
		const seen = new Set();
		for (let i = 0; i < 300; i++) {
			const team = generator.getTeam();
			is([team.length, new Set(team.map(set => dex.species.get(set.species).baseSpecies)).size], [6, 6], 'six different ones');
			for (const set of team) {
				seen.add(set.speciesId);
				is([set.item, set.moves.length], [teams.crestOf[set.speciesId], 4], 'its Crest and four moves');
			}
			for (const set of team) if (set.speciesId === 'gothitelle') ok(['psychic', 'darkpulse'].includes(set.moves[0]), 'Gothitelle: the first move says what it is');
		}
		is(seen.size, everyone.length, 'everybody turns up');
		// Nobody picks the field, and it is not the same every time.
		const fields = new Set();
		for (let i = 0; i < 40; i++) {
			const b = new kit.Battle({ formatid: CREST, seed: [i, 2, 3, 4] });
			b.setPlayer('p1', {});
			b.setPlayer('p2', {});
			is([b.turn, b.requestState], [1, 'move'], 'it starts at once');
			ok(!b.log.some(line => line.includes('/setfield')) && b.log.some(line => /Drawn at random: /.test(line)), 'no picking');
			fields.add(FIELDS.find(id => b.field.pseudoWeather[id]));
		}
		ok(fields.size > 10, 'random fields');
	},

	/** The damage calculator (client/calc, packed by scripts/build-partner.js) knows what the panel tells it of these formats. */
	calculator() {
		const fs = require('fs');
		const vm = require('vm');
		const context = vm.createContext({ console });
		context.globalThis = context;
		for (const file of ['engine', 'fangames']) vm.runInContext(fs.readFileSync(`${__dirname}/../client/calc/${file}.js`, 'utf8'), context);
		const evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
		const most = (attacker, move, more = {}) => context.VelvetEngine.attack('gen9partner', { attacker, defender: { species: 'Blissey', ability: 'No Ability', evs: { ...evs, hp: 252, def: 252 } }, move: { name: move }, place: 'ringarena', ...more }).hits[0][15];
		// Mix and Mega: with another's stone, orb or sword.
		for (const [item, move, then] of [['Charizardite X', 'Body Slam', ' mega'], ['Flygonite U', 'Body Slam', ' mega'], ['Rusted Sword', 'Body Slam', ''], ['Griseous Core', 'Dragon Pulse', ''], ['Blue Orb', 'Surf', ''], ['Pixie Plate', 'Play Rough', '']]) {
			const b = kit.battle(mon('Snorlax', item, [Dex.toID(move)], PLAIN), wall(), on(MIX, 'ringarena'));
			turn(b, `move 1${then}`);
			const { ability, species } = b.me;
			// (Coming in with what it became, the ability has done its part: a boost, a weather.)
			is(most({ species: 'Snorlax', item, mixed: item, ability, evs, entry: false, boosts: { ...b.me.boosts } }, move, { weather: b.field.weather }), b.dealt[0].damage, `${item}: ${species.types}`);
		}
		// Free-For-All: half on all of three, whole on the last one.
		for (const left of [3, 1]) {
			const b = four('ringarena', [plain(['earthquake']), ...[1, 2, 3].map(() => wall())]);
			b.sides.slice(1 + left).forEach(side => side.pokemon.forEach(p => p.faint()));
			b.faintMessages();
			for (const side of b.sides) if (!side.isChoiceDone()) ok(b.choose(side.id, 'default'), 'chosen');
			is(b.dealt.filter(d => d.by === 'p1').map(d => d.damage), Array(left).fill(most({ species: 'Snorlax', ability: 'No Ability', evs }, 'Earthquake', { crowd: left > 1 })), `Earthquake on ${left}`);
		}
	},

	/** Whole battles on every field, with random moves: nothing breaks with four Pokemon out. */
	battles() {
		const prng = new PRNG([9, 9, 9, 9]);
		const species = dex.species.all().filter(s => !s.battleOnly && !s.requiredItem && !s.requiredItems && s.num && !['CAP', 'LGPE', 'Gigantamax'].includes(s.isNonstandard));
		const crests = Object.entries(require('pokemon-showdown/dist/data/velvet/partner-random.js').crestOf);
		const stones = dex.items.all().filter(item => (item.megaStone || item.forcedForme) && !item.zMove);
		const learns = name => {
			let s = dex.species.get(name);
			while (!dex.species.getLearnsetData(s.id).learnset && (s.changesFrom || s.baseSpecies !== s.name)) s = dex.species.get(s.changesFrom || s.baseSpecies);
			const moves = Object.keys(dex.species.getLearnsetData(s.id).learnset || { splash: 1 }).filter(id => dex.moves.get(id).exists);
			prng.shuffle(moves);
			return moves.slice(0, 4);
		};
		const member = format => {
			const [id, crest] = prng.sample(crests);
			const s = format !== MIX && prng.randomChance(1, 4) ? dex.species.get(id) : prng.sample(species);
			const item = s.id === id && format !== MIX ? crest : format === MIX ? prng.sample(stones).name : prng.sample(['Prism Scale', 'Prism Scale', 'Leftovers', 'Life Orb', 'Sitrus Berry']);
			return mon(s.name, item, learns(s.name), { ability: prng.sample(Object.values(s.abilities)), level: 60 + prng.random(40) });
		};
		const count = {};
		let turns = 0;
		for (let round = 0; round < seeds; round++) {
			for (const field of FIELDS) {
				for (const format of [DOUBLES, FFA, MIX, CREST]) {
					kit.now = `${format} on ${field}, round ${round}`;
					const random = format === CREST;
					const b = new kit.Battle({ formatid: format, seed: [round, FIELDS.indexOf(field), 3, 4] });
					for (const id of format === FFA ? ['p1', 'p2', 'p3', 'p4'] : ['p1', 'p2']) b.setPlayer(id, random ? {} : { team: Array.from({ length: format === FFA ? 3 : 6 }, () => member(format)) });
					if (!random) {
						b.choose('p1', `field ${field}`);
						for (const side of b.sides) b.choose(side.id, 'default');
						ok(!!b.field.pseudoWeather[field], 'on it');
					}
					while (!b.ended && b.turn < 120) {
						for (const side of b.sides) {
							for (let tries = 0; !side.isChoiceDone(); tries++) {
								const word = p => {
									if (!p || p.fainted) return 'pass';
									if (prng.randomChance(1, 7)) return `switch ${prng.random(2, 7)}`;
									return `move ${prng.random(1, 5)}${[MIX, CREST].includes(format) || tries > 9 ? '' : prng.sample([' 1', ' 2', ' -1', ' -2', ''])}${format === MIX && tries < 9 ? ' mega' : ''}`;
								};
								side.choose(side.activeRequest.active && tries < 25 ? side.active.map(word).join(', ') : 'default');
								if (tries > 30) throw new Error(`no choice for ${side.id}: ${side.choice.error}`);
							}
						}
						b.commitChoices();
					}
					// ("fallenundefined" is Showdown's own Supreme Overlord.)
					const odd = b.log.find(line => /NaN|undefined|\[object/.test(line.replace('fallenundefined', '')));
					ok(!odd, `a clean log: ${odd}`);
					for (const p of b.getAllPokemon()) ok(Number.isInteger(p.hp) && p.hp >= 0 && p.hp <= p.maxhp, `${p.name}: ${p.hp} of ${p.maxhp}`);
					count[format] = (count[format] || 0) + 1;
					turns += b.turn;
				}
			}
		}
		console.log(`  random battles: ${Object.entries(count).map(([id, n]) => `${n} ${id}`).join(', ')}; ${turns} turns`);
	},
};

kit.run(TESTS, Object.keys(TESTS), 'the other formats on the Fields');
kit.done('partner fields formats');
