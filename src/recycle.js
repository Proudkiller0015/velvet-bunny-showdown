'use strict';
/**
 * When the bots' process (src/bots.js) starts itself fresh, and which of them log in first after it.
 *
 * 31 Dec 2026, 22:50 UTC: the box was killed at 512 MB in the middle of a battle. The bots had been waiting
 * for 450 MB and then for a quiet half minute, and somebody playing one bot after another never gives them
 * one. A battle adds up to ~90 MB, so the time to go is before the next one: over HARD in the first moment
 * without a battle, over SOFT once it has been quiet for a minute. A fresh box holds 250 to 330.
 */
const number = (name, or) => Number(process.env[name] || or);

const HEAP_MB = number('PS_BOTS_RECYCLE_MB', 120);
const SOFT_MB = number('PS_BOTS_PRESSURE_MB', 380);
const HARD_MB = number('PS_BOTS_PRESSURE_HARD_MB', 415);
// Three Partner battles took the box from 320 to 432 MB, and letting their Pokemon go gave 45 back.
const PARTNER_MB = number('PS_BOTS_PARTNER_PRESSURE_MB', 370);
// A fresh process is ~155 MB on Render and ~200 after a game. Below this there is nothing to give back,
// and with the server holding the rest it would restart again and again.
const WORTH_MB = number('PS_BOTS_PRESSURE_MIN_RSS_MB', 175);
const QUIET_S = number('PS_BOTS_QUIET_S', 60);
const MIN_UPTIME_S = number('PS_BOTS_MIN_UPTIME_S', 600);
const PRESSURE_MIN_UPTIME_S = number('PS_BOTS_PRESSURE_MIN_UPTIME_S', 300);

/**
 * Why to restart now, or ''. Sizes in MB; `anon` is null where there is no Linux control group;
 * `quiet` is how many seconds nobody has been playing, null while somebody is.
 */
function due({ anon, heap, rss, uptime, quiet, afterPartner = false }) {
	if (quiet === null) return '';
	if (heap > HEAP_MB && uptime >= MIN_UPTIME_S && quiet >= QUIET_S) return `heap ${Math.round(heap)}MB`;
	if (anon === null || uptime < PRESSURE_MIN_UPTIME_S) return '';
	const limit = quiet < QUIET_S ? HARD_MB : afterPartner ? PARTNER_MB : SOFT_MB;
	if (anon <= limit || (rss <= WORTH_MB && !afterPartner)) return '';
	return `container at ${Math.round(anon)}MB (bots ${Math.round(rss)}MB)`;
}

/** `names` in the order to log in: the ones played last come first, the rest stay as they are. */
function loginOrder(names, played = {}) {
	return names.slice().sort((a, b) => (played[b] || 0) - (played[a] || 0));
}

module.exports = { due, loginOrder, HEAP_MB };
