'use strict';
/**
 * Fangames, Touhoumons: Showdown's own Pet Mod (upstream/data/mods/gen9touhoumons) on this package's engine, which
 * is older than it, what is ours in it (data/velvet/ruleset-touhoumons.js), and that RP's Touhou is another thing.
 *
 *   node test/partner-touhoumons.test.js [games]
 */

const kit = require('./partner-kit.js');
const { ok, is, near, battle, wall, turn, Dex, Battle, TeamValidator } = kit;
const { Teams } = require('pokemon-showdown');
const rules = require('pokemon-showdown/dist/data/velvet/ruleset.js');

const FORMAT = 'gen9touhoumons';
const before = JSON.stringify(['reimuhakurei', 'hecatia', 'keine'].map(id => Dex.mod('gen9rp').species.get(id)));
const dex = Dex.forFormat(FORMAT);
const mon = (species, ability, moves = ['splash'], item = '', extra = {}) => ({ ...kit.mon('Snorlax', item, moves, { ability }), species, ...extra });
const foe = (moves = ['splash'], extra = {}) => wall(moves, extra);
const fight = (mine, theirs = foe(), options = {}) => battle(mine, theirs, { format: FORMAT, ...options });
const hit = (mine, move, theirs, options = {}) => kit.use(mine, move, theirs, { format: FORMAT, ...options }).damage;

kit.now = 'who is in it';
{
	const here = dex.species.all().filter(s => s.tier === 'Touhoumons');
	is(here.length, 138, 'Pokemon and formes');
	is([dex.species.get('Pikachu').tier, dex.species.get('Reimu Hakurei').types, dex.species.get('Reimu Hakurei').baseStats], ['Illegal', ['Flying', 'Fighting'], { hp: 90, atk: 100, def: 70, spa: 115, spd: 125, spe: 60 }], 'and nobody else');
	// The owner's changes are RP's.
	is([dex.species.get('Marisa Kirisame').types, Dex.mod('gen9rp').species.get('Marisa Kirisame').types], [['Fire', 'Normal'], ['Electric', 'Fire']], 'as the mod has them, not as RP');
	for (const s of here) {
		for (const ability of Object.values(s.abilities)) ok(dex.abilities.get(ability).exists, `${s.name}: ${ability}`);
		if (!s.battleOnly) ok(dex.species.getMovePool(s.id, true).size > 10, `${s.name} learns something`);
	}
	const v = new TeamValidator(FORMAT);
	const check = set => { const team = [set]; const said = v.validateTeam(team); return said ? said.join(' ') : team[0].species; };
	const evs = { hp: 1, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
	is(check(mon('Reimu Hakurei', 'Cloud Nine', ['dreamseal'], '', { evs })), 'Reimu Hakurei', 'legal');
	ok(/Pikachu is not in Touhoumons/.test(check(mon('Pikachu', 'Static', ['thunderbolt'], '', { evs }))), 'no Pikachu');
	ok(/can't learn Earthquake/.test(check(mon('Reimu Hakurei', 'Cloud Nine', ['earthquake'], '', { evs }))), 'nor a move she has not');
	is(check(mon('Keine-Hakutaku', 'Were-Hakutaku', ['dragonclaw'], '', { evs })), 'Keine', 'who is turned into comes as who turns');
	ok(check(mon('Hecatia-Moon', 'Dazzling', ['moonblast'], '', { evs })) !== 'Hecatia-Moon', 'nor Hecatia\'s other bodies');
	is(rules.formatIds('touhoumons').map(id => Dex.formats.get(id).section), Array(3).fill('Fangames'), 'three formats, in Fangames');
	is(Dex.formats.all().filter(f => /Touhoumons/.test(f.name)).length, 3, 'and once each');
}

const WEATHER = weather => ({ before: b => b.field.setWeather(weather, b.foe) });
const TERRAIN = terrain => ({ before: b => b.field.setTerrain(terrain, b.foe) });
const TESTS = {
	growbigger() {
		const b = fight(mon('Shinmyoumaru Sukuna', 'Grow Bigger', ['megahorn']));
		is(!!b.p1.activeRequest.active[0].canDynamax, true, 'may Dynamax');
		is(!!b.p2.activeRequest.active[0].canDynamax, false, 'the other may not');
		const { maxhp } = b.me;
		const log = turn(b, 'move 1 dynamax');
		ok(/\|-start\|p1a[^\n]*\|Dynamax/.test(log) && /Max /.test(log), 'does');
		ok(/\|-end\|p1a[^\n]*\|Dynamax/.test(log), 'and is small again after the turn');
		is([b.me.maxhp, !!b.p1.activeRequest.active[0].canDynamax], [maxhp, false], 'once');
	},
	echo() {
		const b = fight(mon('Reimu Hakurei', 'Cloud Nine', ['splash']), mon('Kyouko Kasodani', 'Echo', ['splash']));
		const log = kit.use(mon('Reimu Hakurei', 'Cloud Nine'), 'hypervoice', mon('Kyouko Kasodani', 'Echo', ['splash']), { format: FORMAT }).log;
		ok(b.foe.hasAbility('echo') && /\|-immune\|p2a[^\n]*Echo/.test(log), 'sound does nothing to it');
		ok(/\|-activate\|p2a[^\n]*Echo/.test(log) && /\|move\|p2a[^\n]*Hyper Voice/.test(log) && /\|-damage\|p1a/.test(log), 'and comes back');
	},
	lunatictorch() {
		const clown = mon('Clownpiece', 'Lunatic Torch');
		near(hit(clown, 'flamethrower', foe(), TERRAIN('psychicterrain')), hit(clown, 'flamethrower') * 1.5, 'Fire is 1.5x in Psychic Terrain');
		ok(hit(clown, 'solarbeam', foe(), TERRAIN('psychicterrain')) > 0, 'Solar Beam at once');
		is(hit(clown, 'solarbeam'), 0, 'not without');
	},
	hakkero() {
		const fire = (ability, options) => hit(mon('Marisa Kirisame', ability), 'flamethrower', foe(), options);
		near(fire('Hakkero', WEATHER('raindance')), fire('Hakkero'), 'rain does not weaken it');
		near(fire('No Ability', WEATHER('raindance')), fire('No Ability') / 2, 'as it does others');
	},
	fourseasons() {
		const b = fight(mon('Okina Matara', 'Four Seasons', ['splash', 'soak']), foe(['soak']));
		const seen = {};
		for (const weather of ['sunnyday', 'raindance', 'sandstorm', 'snowscape']) {
			b.field.setWeather(weather, b.foe);
			seen[weather] = b.me.species.name;
		}
		b.field.clearWeather();
		is([...Object.values(seen), b.me.species.name], ['Okina Matara-Summer', 'Okina Matara-Spring', 'Okina Matara-Autumn', 'Okina Matara-Winter', 'Okina Matara'], 'a forme for each weather, snow too');
	},
	winterhearth() {
		const hot = (options) => hit(mon('Letty Whiterock', 'Winter Hearth'), 'flamethrower', foe(), options);
		near(hot(WEATHER('snowscape')), hot() * 2, 'Fire is 2x in snow');
	},
	netherworldsspring() {
		const b = fight(mon('Letty Whiterock', 'Netherworld\'s Spring'));
		b.field.setWeather('snowscape', b.foe);
		b.me.sethp(10);
		turn(b);
		is([b.field.weather, b.me.hp], ['', 10 + Math.floor(b.me.baseMaxhp / 3)], 'the snow for a third of its HP');
	},
	werehakutaku() {
		const b = fight(mon('Keine', 'Were-Hakutaku', ['ironhead']), [foe(), foe()]);
		b.foe.sethp(1);
		turn(b);
		is(b.me.species.name, 'Keine-Hakutaku', 'after a KO');
	},
	summonnyuudou() {
		const b = fight([mon('Ichirin Kumoi', 'Summon Nyuudou'), mon('Cirno', 'Hustle')]);
		turn(b, 'switch 2');
		turn(b, 'switch 2');
		is([b.p1.active[0].species.name, b.p1.active[0].getAbility().name], ['Ichirin and Unzan', 'Iron Fist'], 'together from the second time on');
	},
	summerbackdoor() {
		const b = fight(mon('Cirno', 'Hustle', ['splash'], 'Summer Backdoor'));
		is([b.me.species.name, b.me.getAbility().name, b.field.weather], ['Cirno-Tanned', 'Drought', 'sunnyday'], 'Cirno is tanned');
	},
	bodyswap() {
		const b = fight(mon('Hecatia-Otherworld', 'Pressure', ['bodyswap']));
		const seen = [];
		for (let i = 0; i < 3; i++) { b.me.sethp(50); turn(b); seen.push(`${b.me.species.name} ${b.me.getAbility().name}`); }
		is(seen, ['Hecatia-Earth Natural Cure', 'Hecatia-Moon Dazzling', 'Hecatia-Otherworld Pressure'], 'one body after another');
	},
	moonstone() {
		const b = fight(mon('Hecatia-Otherworld', 'Pressure', ['splash'], 'Moon Stone'));
		is([b.me.species.name, b.me.getAbility().name, b.me.item], ['Hecatia-Moon', 'Dazzling', ''], 'at once, and the stone is gone');
	},
	recollection() {
		const b = fight(mon('Satori Komeiji', 'Recollection', ['splash']), foe(['tackle', 'growl']));
		is(b.me.moveSlots.map(slot => slot.id), ['splash', 'tackle', 'growl'], 'the foe\'s moves too');
		ok(/\|move\|p1a[^\n]*\|Tackle/.test(turn(b, 'move 2')), 'and can use them');
	},
	void() {
		const b = fight(mon('Yuyuko Saigyouji', 'Void'), mon('Cirno', 'Hustle'));
		ok(b.foe.ignoringAbility(), 'no ability across from it');
	},
	corruptdata() {
		const b = fight(mon('Reimu Hakurei', 'Cloud Nine', ['tackle']), mon('Cirno', 'Corrupt Data'));
		turn(b);
		is(b.me.getTypes(), ['???'], 'who touches it has no type');
	},
	swordofhisou() {
		const cut = options => hit(mon('Tenshi Hinanawi', 'Sword of Hisou'), 'tackle', foe(), options);
		near(cut(WEATHER('sandstorm')), cut() / 0.75, 'the foe\'s Defense is 0.75x while there is weather');
	},
	marchingorders() {
		const [a, slow] = [mon('Cirno', 'Hustle', ['tackle']), mon('Reimu Hakurei', 'Marching Orders', ['tackle'])];
		const b = fight([a, slow], [mon('Koakuma', 'No Ability', ['tackle']), foe(['tackle'])], { doubles: true });
		const log = turn(b, 'move 1 1, move 1 1', 'move 1 1, move 1 1');
		is((log.match(/\|move\|p\d[ab]/g) || []).slice(0, 2), ['|move|p1a', '|move|p1b'], 'right behind its ally');
	},
	wickedpower() {
		const dark = hurt => {
			const b = fight(mon('Rumia', 'Wicked Power', ['splash', 'darkpulse']), foe(['tackle']));
			if (hurt) turn(b);
			turn(b, 'move 2');
			return kit.total(b.dealt.filter(one => one.by === 'p1'));
		};
		near(dark(true), dark(false) * 2, 'after a hit its Dark move is 2x');
	},
	libero() {
		const types = item => {
			const b = fight(mon('Hata no Kokoro', 'Libero', ['ember', 'watergun'], item));
			turn(b);
			turn(b, 'move 2');
			return b.me.getTypes();
		};
		is([types(''), types('Mask of Hope')], [['Fire'], ['Water']], 'again and again with a Mask of Hope');
	},
	drinkup() {
		const b = fight(mon('Yuugi Hoshiguma', 'No Ability', ['drinkup']));
		turn(b);
		is([b.me.boosts.atk, b.me.boosts.spd], [1, 1], 'Attack and Special Defense');
	},
	dustupheaval() {
		const b = fight(mon('Cirno', 'No Ability', ['dustupheaval']));
		turn(b);
		is([b.field.weather, b.dealt.length], ['sandstorm', 1], 'a sandstorm, and a hit');
	},
};
kit.run(TESTS, Object.keys(TESTS), 'what the older engine might get wrong');

(async () => {
	kit.now = 'games';
	const games = +process.argv[2] || 150;
	const used = { moves: new Set(), abilities: new Set() };
	let turns = 0;
	for (let i = 0; i < games; i++) {
		const format = ['gen9touhoumonsrandombattle', 'gen9touhoumonsdoubles'][+(i % 3 === 2)];
		const teams = [1, 2].map(side => Teams.generate('gen9touhoumonsrandombattle', { seed: [i, side, 3, 4] }));
		for (const team of teams) {
			is(team.length, 6, 'six in a random team');
			for (const set of team) { ok(rules.refused('touhoumons', '', dex.species.get(set.species)) === '', set.species); used.abilities.add(Dex.toID(set.ability)); }
		}
		const b = new Battle({ formatid: format, seed: [i, 7, 7, 7] });
		b.setPlayer('p1', { team: teams[0] });
		b.setPlayer('p2', { team: teams[1] });
		for (let n = 0; n < 1500 && !b.ended; n++) {
			for (const side of b.sides) {
				if (side.isChoiceDone() || !side.activeRequest || side.activeRequest.wait) continue;
				const pick = side.activeRequest.active && format.endsWith('battle') ? [`move ${1 + n % 4}${side.activeRequest.active[0].canDynamax ? ' dynamax' : ''}`, `switch ${2 + n % 5}`][+(n % 7 === 6)] : 'default';
				if (!side.choose(pick)) side.choose('default');
			}
			if (b.allChoicesDone()) b.commitChoices();
		}
		ok(b.ended, `game ${i} ends`);
		turns += b.turn;
		for (const line of b.log) if (line.startsWith('|move|')) used.moves.add(Dex.toID(line.split('|')[3]));
	}
	const own = table => Object.keys(dex.data[table]).filter(id => !Object.prototype.hasOwnProperty.call(Dex.mod('gen9').data[table], id));
	const unseen = own('Moves').filter(id => !used.moves.has(id));
	console.log(`  ${games} games, ${turns} turns; used in them: ${own('Moves').length - unseen.length} of its ${own('Moves').length} moves${unseen.length ? ` (not ${unseen.join(', ')})` : ''}, ${own('Abilities').filter(id => used.abilities.has(id)).length} of its ${own('Abilities').length} abilities`);

	kit.now = 'RP';
	is(JSON.stringify(['reimuhakurei', 'hecatia', 'keine'].map(id => Dex.mod('gen9rp').species.get(id))), before, 'its Touhou is as it was');
	is([Dex.mod('gen9').species.get('reimuhakurei').exists, Dex.mod('gen9').moves.get('dreamseal').exists], [false, false], 'and the ninth generation knows nobody of them');
	rules.forget([]);
	is([rules.loaded(), Dex.mod('gen9touhoumons').species.all().filter(s => s.tier === 'Touhoumons').length, dex.abilities.get('winterhearth').exists], [[], 138, true], 'let go of, and the same when asked for again');
	kit.done('Touhoumons');
})().catch(e => { console.error(e); process.exit(1); });
