'use strict';
/** Super Stockfish's login and when it is sent to a player (src/super-rung.js). */
const crypto = require('crypto');
const { SuperRung, SUPER, READY_MS, COVER_MS } = require('../src/super-rung');
const { verify } = require('../src/rp-server');

let bad = 0;
const check = (what, ok) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const ours = crypto.generateKeyPairSync('ed25519'), theirs = crypto.generateKeyPairSync('ed25519');
const token = (payload, key = ours.privateKey, at = Date.now()) => {
	const bytes = Buffer.from(JSON.stringify({ kind: 'superstockfish', at, ...payload }));
	return `${bytes.toString('base64')}.${crypto.sign(null, bytes, key).toString('base64')}`;
};
let clock = 1e6;
const users = new Map();
const make = () => new SuperRung({ verify: body => verify(body, ours.publicKey), getUser: id => users.get(id) || null, now: () => clock });
const connect = challenge => { const c = { challenge }; c.user = { connected: true, connections: [c], disconnectAll() { this.connected = false; } }; return c; };

const rung = make(), here = connect('abc');
check('no token', !rung.login('', here));
check('nonsense', !rung.login('a.b.c', here) && !rung.login('{}', here));
check('somebody else\'s key', !rung.login(token({ challenge: 'abc' }, theirs.privateKey), here));
check('a token for another connection', !rung.login(token({ challenge: 'xyz' }), here));
check('a connection without a challenge', !rung.login(token({}), {}));
check('a signature made for an RP battle', !rung.login(token({ kind: 'encounter', challenge: 'abc' }), here));
check('an old token', !rung.login(token({ challenge: 'abc' }, ours.privateKey, Date.now() - 3600e3), here));
check('none of them made it a bot', !rung.botIds.size && !rung.rungs.size);

check('its own token', rung.login(token({ challenge: 'abc' }), here));
users.set(SUPER.id, here.user);
check('it is a bot on the Stockfish rung', rung.botIds.has(SUPER.id) && rung.rungs.get(SUPER.id) === 'stockfish');
check('not sent before it is ready', !rung.takes('gen9rpou'));
check('only it can say so', !!rung.command('ready', connect('q')) && !rung.takes('gen9rpou'));
check('ready', rung.command('ready', here) === null && rung.takes('gen9rpou'));
check('only in its formats', !rung.takes('gen9rpuu') && !rung.takes('gen9rpdraft'));
check('away', rung.command('away', here) === null && !rung.takes('gen9rpou'));
rung.command('ready', here); clock += READY_MS + 1;
check('silent for too long is away', !rung.takes('gen9rpou'));

const again = connect('def');
check('a new connection replaces a stale one', rung.login(token({ challenge: 'def' }), again) && !here.user.connected);
users.set(SUPER.id, again.user);
rung.command('ready', again); rung.check();
check('and plays on', rung.takes('gen9rpou'));
again.user.connected = false; rung.check();
check('gone: out of the bot lists', !rung.takes('gen9rpou') && !rung.botIds.size && !rung.rungs.size);

// Under cover: another name, in the token only.
{
	let roll = 0;
	const r = new SuperRung({ verify: body => verify(body, ours.publicKey), getUser: id => users.get(id) || null, now: () => clock, random: () => roll });
	const c = connect('u1');
	check('a token for one name is no use for another', !r.login(token({ challenge: 'u1', name: 'Some Body' }), c, 'superstockfish') && !r.login(token({ challenge: 'u1' }), c, 'somebody'));
	const person = connect('p'); users.set('somebody', person.user);
	check('a person who has the name keeps it', !r.login(token({ challenge: 'u1', name: 'Some Body' }), c, 'somebody') && person.user.connected);
	users.delete('somebody');
	check('under cover', r.login(token({ challenge: 'u1', name: 'Some Body' }), c, 'somebody') && r.isUndercover('somebody'));
	users.set('somebody', c.user);
	check('and not in the bot lists', !r.botIds.size && !r.rungs.size);
	check('not before it is ready', r.undercoverFor('gen9rpou') === null);
	r.command('ready', c);
	const cover = r.undercoverFor('gen9rpou');
	check('ready', cover === 'somebody' && r.undercoverFor('gen9rpuu') === null);
	check('comes for a player, once', r.plan({ userid: 'a', time: 1 }, cover, false) === 'ring' && r.plan({ userid: 'a', time: 1 }, cover, false) === 'wait' && r.meets('a'));
	check('only for the one it was rung for', !r.meets('b'));
	clock += COVER_MS + 1;
	check('no game after a while: the bots take over', r.plan({ userid: 'a', time: 1 }, cover, false) === null && !r.meets('a'));
	check('somebody waiting for a person waits a little', r.plan({ userid: 'b', time: 1 }, cover, true) === null && !r.meets('b'));
	clock += 4000;
	check('then it comes', r.plan({ userid: 'b', time: 1 }, cover, true) === 'ring');
	roll = 0.99;
	check('not every time', r.plan({ userid: 'c', time: 1 }, cover, false) === null);
	r.prune(() => false); check('forgotten once they stop searching', !r.meets('b'));
	r.command('ready', c);
	check('no game against a bot while somebody plays', r.grind('gen9rpou', ['x'], () => false) === null);
	clock += 30e3;
	check('nor right after', r.grind('gen9rpou', ['x'], () => true) === null);
	clock += 31e3;
	const game = r.grind('gen9rpou', ['x'], () => true);
	check('one a minute later', !!game && game.bot === 'x' && r.grinds('x') && !r.grinds('y'));
	const fight = (...ids) => ({ players: ids.map(id => ({ id })) });
	r.botIds.add('x');
	check('only its games against bots go without a replay', r.justBots(fight('somebody', 'x')) && !r.justBots(fight('somebody', 'person')) && !r.justBots(fight('person', 'x')));
	check('and not another right after', r.grind('gen9rpou', ['x'], () => true) === null);
}

console.log(bad ? `${bad} failed` : 'all ok');
process.exit(bad ? 1 : 0);
