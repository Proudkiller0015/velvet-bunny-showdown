'use strict';
/** Chilling Mist frostbites everybody but Ice types, Fire types too, in RP; Draft Season 2 keeps them immune (the owner, 1 Jan 2027).  node test/chilling-mist.test.js */
const assert = require('assert');
const { Battle, Teams, Dex } = require('pokemon-showdown');

const mon = (species, ability, moves) => ({ name: species, species, ability, item: '', nature: 'Serious', evs: { hp: 4 }, ivs: {}, level: 100, moves });
for (const format of ['gen9rpou', 'gen9rpag', 'gen9rpdraft']) {
	const after = (target, ability) => {
		// Weavile is an Ice type, so it cannot miss.
		const b = new Battle({ formatid: format, seed: [1, 2, 3, 4], p1: { name: 'A', team: Teams.pack([mon('Weavile', 'Pressure', ['chillingmist'])]) }, p2: { name: 'B', team: Teams.pack([mon(target, ability, ['rest'])]) } });
		if (b.requestState === 'teampreview') b.makeChoices('default', 'default');
		b.makeChoices('move chillingmist', 'move rest');
		return { status: b.p2.active[0].status, log: b.log.join('\n') };
	};
	for (const [target, ability] of [['Cinderace', 'Blaze'], ['Infernape', 'Blaze'], ['Chandelure', 'Flash Fire'], ['Heatran', 'Flash Fire'], ['Vaporeon', 'Water Absorb']]) {
		const safe = format === 'gen9rpdraft' && Dex.species.get(target).types.includes('Fire');
		assert.strictEqual(after(target, ability).status, safe ? '' : 'frb', `${format}: ${target}`);
	}
	for (const [target, ability] of [['Articuno', 'Pressure'], ['Ninetales-Alola', 'Snow Cloak']]) assert.strictEqual(after(target, ability).status, '', `${format}: ${target} is an Ice type`);
	assert.strictEqual(/fire/i.test(Dex.forFormat(format).moves.get('chillingmist').desc), format === 'gen9rpdraft', `${format}: the text`);
}
console.log('chilling mist: all checks passed');
