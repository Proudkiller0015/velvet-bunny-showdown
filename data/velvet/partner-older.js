'use strict';
/**
 * The generations before the ninth that the Fangames section's formats bring into memory: the one a game is laid
 * over, and those a National Dex looks into when it checks a team. Some 20 MB of a box with 512: they go when
 * the last of the section's dexes does (partner.js, fangame.js, ruleset.js: `forget`).
 *
 * What was there before the first of them stays, and so does what an official battle that is on plays with.
 */
const path = require('path');

const sim = () => require('../../sim/dex').Dex;
const OLDER = /^gen[1-8](?!\d)/;
let had = null;

const loaded = () => Object.keys(sim().dexes).filter(id => OLDER.test(id) && sim().dexes[id].dataCache);
/** The section's dexes in memory. */
const ours = () => require('./partner.js').loaded() || require('./fangame.js').loaded().length > 0;

/**
 * A mod's files, out of Node's memory: Showdown lays the next generation into the very tables they hold, so
 * they are read anew the next time. (Whoever asked for a file keeps it among its `children` too.)
 */
exports.unload = id => {
	const dir = path.join(__dirname, '..', 'mods', id) + path.sep;
	const files = new Set(Object.keys(require.cache).filter(file => file.startsWith(dir)).map(file => require.cache[file]));
	for (const file of files) delete require.cache[file.id];
	for (const module of Object.values(require.cache)) if (module.children.some(child => files.has(child))) module.children = module.children.filter(child => !files.has(child));
};
/** One of the section's dexes is about to be read. */
exports.mark = () => { had ||= new Set(loaded()); };
/** One was let go of: with the last of them go the generations that came since. `used`: whether somebody plays one. */
exports.release = (used = () => false) => {
	if (!had || ours()) return [];
	const { dexes, ModdedDex } = sim();
	const gone = loaded().filter(id => !had.has(id) && !used(id));
	for (const id of gone) {
		dexes[id] = new ModdedDex(id);
		exports.unload(id);
	}
	had = null;
	return gone;
};
