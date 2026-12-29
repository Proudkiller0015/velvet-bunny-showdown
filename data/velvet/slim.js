'use strict';
/**
 * The learnsets in a third of the memory, for every process that has a dex (512 MB for all three).
 *
 * Showdown's table names every way to learn 91,000 moves in an array of its own, 12,000 of which are
 * different; and an object written out in a file remembers the order of its keys once for each prefix.
 * Put together again key by key it becomes a plain dictionary. The same names in the same order with the
 * same content: nothing that reads them can tell. The arrays are shared, so replace one, never push to it
 * (as buffs.js and the others do).
 */
exports.learnsets = table => {
	const shared = new Map();
	for (const id in table) {
		const { learnset } = table[id] || {};
		if (!learnset) continue;
		const slim = {};
		for (const move in learnset) {
			const key = learnset[move].join();
			if (!shared.has(key)) shared.set(key, learnset[move]);
			slim[move] = shared.get(key);
		}
		table[id].learnset = slim;
	}
	return table;
};

/**
 * Lets go of the text of a data file that has been read: a module's getters keep all of it, 4 MB for the
 * learnsets. A plain module with the same tables takes its place, for whoever asks for the file next.
 */
exports.forgetText = file => {
	const old = require.cache[file];
	if (!old || !old.loaded) return;
	const plain = require.cache[file] = Object.assign(new old.constructor(file), { filename: file, loaded: true, exports: { ...old.exports } });
	for (const { children } of Object.values(require.cache)) {
		if (children.includes(old)) children[children.indexOf(old)] = plain;
	}
};
