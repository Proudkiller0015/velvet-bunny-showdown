'use strict';
/**
 * Which files a mod is made of, asked of the server's own dex: everything it reads while it loads.
 * A process of its own (scripts/build-calc-engine.js), because a file is only read once.
 *
 *   node scripts/calc-engine/reads.js gen6infinity
 */
const fs = require('fs');
const path = require('path');

const DIST = path.join(path.dirname(require.resolve('pokemon-showdown/package.json')), 'dist');
const read = new Set();
const note = file => {
	const name = path.relative(DIST, String(file)).split(path.sep).join('/');
	if (/^data\/.+\.js(on)?$/.test(name)) read.add(name);
};
const { readFileSync } = fs;
fs.readFileSync = function (file, ...how) { note(file); return readFileSync.call(this, file, ...how); };

// The list of formats reads half of data/velvet for itself.
for (const formats of ['config/formats.js', 'config/custom-formats.js']) {
	const file = path.join(DIST, formats);
	if (fs.existsSync(file)) require.cache[file] = { id: file, filename: file, loaded: true, children: [], exports: { Formats: [] } };
}

const { Dex } = require(path.join(DIST, 'sim', 'dex.js'));
const mod = process.argv[2];
const dex = Dex.mod(mod).includeData();
for (const table of ['species', 'moves', 'abilities', 'items', 'types']) dex[table].all();
Object.keys(require.cache).forEach(note);
process.stdout.write(JSON.stringify([...read].sort()));
