'use strict';
/** /addavatar's fetch: only our own 80x80 pictures reach the server's avatar folder (src/avatar-fetch.js). */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { fetchAvatar, sizeOf } = require('../src/avatar-fetch');

let bad = 0;
const check = (what, ok) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatars-'));
const real = fs.readFileSync(path.join(__dirname, '..', 'avatars', 'queen.png'));
const gif = (w, h) => { const b = Buffer.alloc(20); b.write('GIF89a', 'latin1'); b.writeUInt16LE(w, 6); b.writeUInt16LE(h, 8); return b; };
let asked = '';
const web = (body, status = 200) => async url => { asked = url; return { status, ok: status === 200, headers: new Map(), arrayBuffer: async () => body }; };
const fails = async (file, get, words) => { try { await fetchAvatar(file, { dir, get }); return false; } catch (e) { return words.test(e.message); } };

(async () => {
	await fetchAvatar('queen.png', { dir, get: web(real) });
	check('a picture of ours is written', fs.readFileSync(path.join(dir, 'queen.png')).equals(real));
	check('from our avatars folder', /\/velvet-bunny-showdown\/contents\/avatars\/queen\.png\?ref=main$/.test(asked));
	await fetchAvatar('rain.gif', { dir, get: web(gif(80, 80)) });
	check('a GIF too', fs.existsSync(path.join(dir, 'rain.gif')));
	asked = '';
	for (const name of ['../config.js', 'a/b.png', 'Queen.png', 'x.svg', 'x.png?y', '', 'https://example.com/x.png']) check(`no: "${name}"`, await fails(name, web(real), /The file is a name/));
	check('and none of those were asked for', asked === '');
	check('not in the repository', await fails('no.png', web(real, 404), /There is no avatars\/no\.png/));
	check('GitHub busy', await fails('no.png', web(real, 403), /answered 403/));
	check('no connection', await fails('no.png', async () => { throw new Error('ECONNRESET'); }, /could not be reached/));
	check('a page instead of a picture', await fails('no.png', web(Buffer.from('<html>nothing to see here, really</html>')), /is not a PNG/));
	check('a GIF called PNG', await fails('no.png', web(gif(80, 80)), /is not a PNG/));
	check('the wrong size', await fails('no.gif', web(gif(120, 80)), /is 120x80/));
	check('too big', await fails('no.png', web(Buffer.alloc(2 * 1024 * 1024 + 1)), /over 2 MB/));
	check('nothing of those was left behind', fs.readdirSync(dir).sort().join() === 'queen.png,rain.gif');
	check('every avatar here would pass', fs.readdirSync(path.join(__dirname, '..', 'avatars')).every(f => { const s = sizeOf(fs.readFileSync(path.join(__dirname, '..', 'avatars', f))); return s && s.w === 80 && s.h === 80; }));
	fs.rmSync(dir, { recursive: true });
	console.log(bad ? `${bad} failed` : 'all passed');
	process.exit(bad ? 1 : 0);
})();
