'use strict';
/**
 * Fangames: Digimon Showdown (Let's Go Digimon), what is its own beyond the numbers in fangame-digimon.json: the
 * attributes, the X-Antibody and the random teams. Everybody in it is a Digimon of its own list, with a pool of moves,
 * and gets six of them with four moves each: there is nothing to build.
 *
 * Credit: Let's Go Digimon (github.com/DieterReinert/Lets-Go-Digimon), MIT License, copyright (c) its authors; the
 * notice is in partner-licenses.txt. The attributes, Cross Counter and the way a team is drawn are ported from it.
 *
 *   Data, Virus, Vaccine   1.2x against the one it beats, 0.8x against the one that beats it. Heals a status one turn in three.
 *   X-Antibody             at half its HP or less the holder becomes its X form at the end of the turn, whose attribute has 1.3x
 *                          power. The text there says so; its code asked for the wrong Pokemon, and nothing came of it. At
 *                          most one in a team, as there.
 *
 * Left out: its moves nobody in this format has (90, with the conditions Panic, Dot and Bug, which only they give), and
 * the Pokemon of Let's Go, who play in the other formats of it.
 */

const says = (shortDesc, desc = shortDesc) => ({ shortDesc, desc });

/** Who beats whom. */
const BEATS = { data: 'vaccine', vaccine: 'virus', virus: 'data' };
const attribute = pokemon => pokemon.ability.replace(/^x/, '');
function ability(num, name) {
	const id = name.toLowerCase().replace('-', '');
	const x = id !== attribute({ ability: id });
	const [strong, weak] = [BEATS[id.replace(/^x/, '')], Object.keys(BEATS).find(other => BEATS[other] === id.replace(/^x/, ''))];
	const called = it => it[0].toUpperCase() + it.slice(1);
	return {
		num, name, rating: 3, flags: {},
		onStart(pokemon) { this.add('-ability', pokemon, name); },
		onModifyDamage(damage, source, target) {
			if (attribute(target) === strong) return this.chainModify(1.2);
			if (attribute(target) === weak) return this.chainModify(0.8);
		},
		...(x ? { onBasePowerPriority: 22, onBasePower() { return this.chainModify([0x14CD, 0x1000]); } } : {}),
		onResidualOrder: 999,
		onResidual(pokemon) {
			if (!pokemon.hp) return;
			if (pokemon.status && this.randomChance(1, 3)) {
				this.add('-activate', pokemon, `ability: ${name}`);
				pokemon.cureStatus();
			}
			if (x || pokemon.item !== 'xantibody' || pokemon.hp > pokemon.maxhp / 2) return;
			const form = this.dex.species.get(`${pokemon.species.name}-X`);
			if (!form.exists) return;
			this.add('-activate', pokemon, 'item: X-Antibody');
			pokemon.formeChange(form, this.effect, true);
			this.add('-start', pokemon, 'typechange', pokemon.types.join('/'), '[silent]');
		},
		...says(`1.2x to ${called(strong)}, 0.8x to ${called(weak)}. 1/3 chance to heal a status each turn.${x ? ' 1.3x power.' : ''}`,
			`Attacks deal 1.2x damage to ${called(strong)} Digimon and 0.8x to ${called(weak)} ones. At the end of each turn, 1/3 chance to heal its status.` +
			(x ? ' The X-Antibody gives its attacks 1.3x power.' : ' Holding an X-Antibody, it takes its X form at the end of a turn at 1/2 or less of its HP.')),
	};
}
const ABILITIES = {
	data: ability(-2333, 'Data'), virus: ability(-2334, 'Virus'), vaccine: ability(-2335, 'Vaccine'),
	xdata: ability(-2336, 'X-Data'), xvirus: ability(-2337, 'X-Virus'), xvaccine: ability(-2338, 'X-Vaccine'),
};

/** Counter, and Normal. */
const MOVES = {
	crosscounter: {
		num: -2328, name: 'Cross Counter', type: 'Normal', category: 'Physical', basePower: 0, accuracy: 100, pp: 20, priority: -5, target: 'scripted', secondary: null,
		flags: { contact: 1, protect: 1 },
		damageCallback(pokemon) { return pokemon.volatiles['counter'] ? pokemon.volatiles['counter'].damage || 1 : 0; },
		beforeTurnCallback(pokemon) { pokemon.addVolatile('counter'); },
		onTry(source) { return !!source.volatiles['counter'] && source.volatiles['counter'].slot !== null; },
		...says('If hit by physical attack, returns double damage.', "Deals to the last foe that hit the user with a physical attack this turn twice the HP it lost from that attack. Fails if there was none."),
	},
};

const ITEMS = {
	xantibody: {
		num: 4795, name: 'X-Antibody', spritenum: 599, itemUser: [], onTakeItem: false,
		...says('A Digimon holding it takes its X form at 1/2 HP or less.', 'At the end of a turn at 1/2 or less of its HP, the Digimon holding it takes its X form, whose attacks have 1.3x power.'),
	},
};

/** The generator the server asks for a team (scripts/setup-config.js puts it where it looks). */
class Teams {
	constructor(format, seed) {
		const { Dex } = require('../../sim/dex');
		const { PRNG } = require('../../sim/prng');
		this.dex = Dex.forFormat(format);
		this.setSeed = to => { this.prng = to instanceof PRNG ? to : new PRNG(to); };
		this.setSeed(seed);
	}
	getTeam() {
		const { learnsets } = require('./fangame.js').data('digimon');
		const pool = Object.keys(learnsets);
		const team = [];
		while (team.length < 6) {
			const [mon] = pool.splice(this.prng.random(pool.length), 1);
			// Whoever has an X form brings it, and one of them is enough.
			const x = this.dex.species.get(`${mon}x`).exists;
			if (x && team.some(set => set.item)) continue;
			team.push(this.set(this.dex.species.get(mon), learnsets[mon][0].split(' '), x));
		}
		return team;
	}
	/** Four moves: the first an attack of its own type, the second an attack too. */
	set(species, moves, x) {
		const picked = [];
		while (picked.length < 4) {
			const move = this.dex.moves.get(this.prng.sample(moves));
			if (picked.includes(move.name) || (picked.length < 2 && move.category === 'Status') || (!picked.length && !species.types.includes(move.type))) continue;
			picked.push(move.name);
		}
		const all = value => ({ hp: value, atk: value, def: value, spa: value, spd: value, spe: value });
		return { name: species.name, species: species.name, gender: 'N', ability: species.abilities[0], item: x ? 'X-Antibody' : '', moves: picked, nature: 'Serious', evs: all(85), ivs: all(31), level: level(species.baseStats) };
	}
}
/** The weaker the higher: the level at which its stats together reach what a middling one has at 100. */
function level(stats) {
	const at = (stat, now) => (stats[stat] * 2 + 152) * now / 100 + (stat === 'hp' ? 10 : 5);
	let now = Math.floor(138100 / Object.keys(stats).reduce((sum, stat) => sum + at(stat, 100), 0));
	// (Attacks count for the level twice: damage goes by it as well.)
	const sum = () => Object.keys(stats).reduce((all, stat) => all + Math.floor(stat === 'atk' || stat === 'spa' ? at(stat, now) * now / 100 : at(stat, now)), 0);
	while (now < 100 && sum() < 1381) now++;
	return Math.min(now, 100);
}

const FORMAT = {
	desc: 'Random teams of Digimon, by their attributes: Data beats Vaccine, Vaccine beats Virus, Virus beats Data. Unranked.',
	team: 'random',
	onBegin() {
		this.add('raw', "<div class=\"infobox\"><strong>Let's Go Digimon!</strong><br />Vaccine beats Virus, Virus beats Data, Data beats Vaccine: 1.2x damage one way, 0.8x the other.<br />" +
			'With the X-Antibody, a Digimon at half its HP takes its X form: 1.3x power.</div>');
	},
	// Nobody knows their types by heart: they are shown.
	onSwitchIn(pokemon) { this.add('-start', pokemon, 'typechange', pokemon.types.join('/'), '[silent]'); },
};

module.exports = { ABILITIES, MOVES, ITEMS, FORMAT, Teams, LIKE: { crosscounter: 'counter' } };
