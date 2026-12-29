/**
 * The bottom of the calculator's engine (scripts/build-calc-engine.js): just enough of Node for Showdown's
 * simulator to run in a browser. Each file of it is a function in FILES by its path; `require` finds them
 * there, relative to who asks, and `fs` answers for the few that look on the disk.
 */
const FILES = Object.create(null);
const loaded = Object.create(null);

const path = {
	resolve(...parts) {
		let out = [];
		for (const part of parts) {
			if (part.startsWith('/')) out = [];
			for (const step of part.split('/')) {
				if (step === '..') out.pop();
				else if (step && step !== '.') out.push(step);
			}
		}
		return '/' + out.join('/');
	},
	join: (...parts) => path.resolve('/', ...parts),
};
path.default = path;

const missing = name => Object.assign(new Error(`Cannot find module '${name}'`), { code: 'MODULE_NOT_FOUND' });
/** The mods that are here, for the dex, which lists their folder. */
const fs = {
	readdirSync: dir => [...new Set(Object.keys(FILES).filter(file => file.startsWith(dir + '/')).map(file => file.slice(dir.length + 1).split('/')[0]))],
	readFileSync(file) {
		if (!(file in FILES)) throw missing(file);
		return FILES[file];
	},
	existsSync: file => file in FILES,
};
const NODE = {
	fs, path, crypto: globalThis.crypto, 'ts-chacha20': {},
	util: { isDeepStrictEqual: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
};

function requireFrom(dir) {
	const require = asked => {
		// (data/velvet asks for one of the package's own files by its full name.)
		const name = asked.replace(/^pokemon-showdown\/dist\//, '/');
		if (!/^[./]/.test(name)) {
			const found = NODE[name.replace(/^node:/, '')];
			if (!found) throw missing(name);
			return found;
		}
		const file = require.resolve(name);
		if (loaded[file]) return loaded[file].exports;
		const module = loaded[file] = { exports: {} };
		if (typeof FILES[file] === 'function') FILES[file].call(module.exports, module, module.exports, requireFrom(path.resolve(file, '..')), path.resolve(file, '..'));
		else module.exports = JSON.parse(FILES[file]);
		return module.exports;
	};
	require.resolve = name => {
		const at = path.resolve(dir, name);
		for (const end of ['', '.js', '/index.js']) if (at + end in FILES) return at + end;
		throw missing(name);
	};
	require.cache = {};
	return require;
}
