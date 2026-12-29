'use strict';
/**
 * Memory given back at a moment nobody is waiting (the box has 512 MB for three processes).
 *
 * V8 only collects everything when its own limit comes near, and until then the garbage of building a team
 * stays: 30 MB and more. Here a process says when: it stops everything for 25-90 ms (more after loading,
 * less later), so between things, and only once PS_TIDY_MB have piled up. Nothing but memory changes.
 */
const v8 = require('v8');
const vm = require('vm');

const MB = 1048576;
const GROWN = Number(process.env.PS_TIDY_MB || 15);
let after = 0;   // what was in use after the last time

/** Collect, if at least GROWN MB have come in since the last time. The milliseconds it took, 0 for not needed. */
exports.tidy = () => {
	if (process.memoryUsage().heapUsed < after + GROWN * MB) return 0;
	const start = Date.now();
	try {
		v8.setFlagsFromString('--expose-gc');
		const gc = vm.runInNewContext('gc');
		// "last-resort" also lets go of compiled code and tables that are only kept in case. A V8 that does not know it collects as usual.
		gc({ type: 'major', execution: 'sync', flavor: 'last-resort' });
	} catch (e) {
		// Without it the process is as it was before this file.
	}
	after = process.memoryUsage().heapUsed;
	return Date.now() - start || 1;
};
