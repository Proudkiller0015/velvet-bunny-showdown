'use strict';
/**
 * Logging in while Showdown's login server is down.
 *
 * Names here are proven by Showdown's own login server (see src/http-hooks.js).
 * When that server is down - Cloudflare answering 521 for play.pokemonshowdown.com,
 * as on 11 Dec 2026 - nobody can get an assertion, so nobody can pick a name at
 * all and the whole server is unusable. Owner's call that day: while it is down,
 * let people take a name without proof.
 *
 * So this watches the login server, and while it is down the relay answers the
 * client's `getassertion` itself with a token signed by a secret that only this
 * process knows. The server accepts that token as an unproven name - user type
 * '1', exactly what Showdown gives an unregistered name - and the config gives
 * such a user no rank, so a borrowed staff name carries no staff powers. The
 * client needs no change: it gets an assertion back and sends it as usual.
 *
 * What this cannot stop: someone taking another player's name (when that
 * player is offline) and playing as them, rated games included. That is the
 * price of names without proof, and it ends when the login server is back.
 *
 * PS_LOGIN_FALLBACK=0 turns it off. PS_LOGIN_FORCE_DOWN=1 pretends the login
 * server is down (for testing).
 */
const crypto = require('crypto');
const https = require('https');

const HOST = 'play.pokemonshowdown.com';
const PROBE_PATH = '/~~showdown/action.php?act=upkeep';
const PREFIX = 'velvetnologin,';
const EVERY_MS = Number(process.env.PS_LOGIN_PROBE_MS || 60 * 1000);
const TIMEOUT_MS = 10 * 1000;
// Two misses in a row before calling it down, two answers before calling it back.
const FLIP_AFTER = 2;

const enabled = process.env.PS_LOGIN_FALLBACK !== '0';
const forced = process.env.PS_LOGIN_FORCE_DOWN === '1';
// Per boot, never written anywhere: a token made by one boot is worthless to the next.
const SECRET = crypto.randomBytes(32);

const state = { down: forced, since: forced ? Date.now() : null, lastCheck: null, lastStatus: null, misses: 0, answers: 0 };
const listeners = [];
let timer = null;

function setDown(down, why) {
	if (state.down === down) return;
	state.down = down;
	state.since = Date.now();
	for (const fn of listeners) {
		try { fn(down, why); } catch (e) { /* a listener's problem, not ours */ }
	}
}

/** One answer from the login server (or none). 5xx, a timeout or no connection count as down. */
function noteResult(ok, status) {
	state.lastCheck = Date.now();
	state.lastStatus = status;
	if (forced) return;
	if (ok) {
		state.misses = 0;
		if (++state.answers >= FLIP_AFTER) setDown(false, `login server answered (${status})`);
	} else {
		state.answers = 0;
		if (++state.misses >= FLIP_AFTER) setDown(true, `login server not answering (${status})`);
	}
}

function probe() {
	const req = https.request({ host: HOST, path: PROBE_PATH, method: 'GET', timeout: TIMEOUT_MS, headers: { 'User-Agent': 'velvet-bunny-showdown' } }, res => {
		res.resume();
		const code = res.statusCode || 0;
		noteResult(code > 0 && code < 500, String(code));
	});
	req.on('timeout', () => req.destroy(new Error('timeout')));
	req.on('error', e => noteResult(false, e.message));
	req.end();
}

/** Start watching (once per process). */
function start(onChange) {
	if (onChange) listeners.push(onChange);
	if (!enabled || timer || forced) return;
	probe();
	timer = setInterval(probe, EVERY_MS);
	if (timer.unref) timer.unref();
}

function onChange(fn) { listeners.push(fn); }

/** True while names are taken without proof. */
function isDown() { return enabled && state.down; }

/*
 * Signed for the name alone, not the connection. While the login server is down
 * anyone can ask for a token for any name, so tying it to a challstr proved
 * nothing - and the client's own request carried the challstr in a form that
 * never matched the connection's, so every real login was refused (11 Dec 2026,
 * "Auth token invalid"). What the signature still does: only this boot's relay
 * can make one, so nobody can hand-craft a token, and a restart voids them all.
 */
function sign(userid) {
	return crypto.createHmac('sha256', SECRET).update(String(userid)).digest('hex');
}

/** What the relay hands the client instead of the login server's assertion. */
function assertionFor(userid, challstr) {
	return `${PREFIX}${userid};${sign(userid)}`;
}

function isFallbackToken(token) {
	return typeof token === 'string' && token.startsWith(PREFIX);
}

/** Whether a token is one of ours, for this name. */
function check(token, userid) {
	if (!enabled || !isFallbackToken(token)) return false;
	const [data, sig] = token.split(';');
	if (!sig || data !== PREFIX + userid) return false;
	const want = Buffer.from(sign(userid), 'hex');
	const got = Buffer.from(sig, 'hex');
	return got.length === want.length && crypto.timingSafeEqual(got, want);
}

function status() {
	return { enabled, down: isDown(), since: state.since, lastCheck: state.lastCheck, lastStatus: state.lastStatus };
}

module.exports = { start, onChange, isDown, noteResult, assertionFor, isFallbackToken, check, status };
