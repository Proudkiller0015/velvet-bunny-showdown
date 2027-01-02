'use strict';
/**
 * One avatar, straight from this project's repository onto the running server: /addavatar (config/showdown-config.js).
 * Without it a new avatar waited for a deploy, and a deploy for everybody's battles to end. Only ever a picture from our
 * own avatars/ folder, so what it hands out is there after the next deploy as well (with its line in
 * scripts/setup-config.js).
 */
const fs = require('fs');
const path = require('path');

const REPO = process.env.GITHUB_REPO || 'Proudkiller0015/velvet-bunny-showdown';
const NAME = /^[a-z0-9-]{1,40}\.(png|gif)$/;
const MAX_BYTES = 2 * 1024 * 1024;
const SIZE = 80;

/** Width and height of a PNG or GIF, or null if it is neither. */
function sizeOf(bytes) {
	if (bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47 && bytes.toString('latin1', 12, 16) === 'IHDR') {
		return { type: 'png', w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
	}
	if (bytes.length > 10 && /^GIF8[79]a$/.test(bytes.toString('latin1', 0, 6))) {
		return { type: 'gif', w: bytes.readUInt16LE(6), h: bytes.readUInt16LE(8) };
	}
	return null;
}

/** Fetches avatars/<file> and writes it into `dir`. Throws, in words for the person who asked, if it can't. */
async function fetchAvatar(file, { dir = 'config/avatars', get = fetch } = {}) {
	if (!NAME.test(file)) throw new Error('The file is a name like "velvet-fox.png" or "velvet-fox.gif": small letters, numbers and dashes.');
	const headers = { Accept: 'application/vnd.github.raw+json', 'User-Agent': 'velvet-bunny-showdown' };
	if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
	let bytes;
	try {
		const res = await get(`https://api.github.com/repos/${REPO}/contents/avatars/${file}?ref=main`, { headers, signal: AbortSignal.timeout(15000) });
		if (res.status === 404) throw new Error(`There is no avatars/${file} in the repository.`);
		if (!res.ok) throw new Error(`GitHub answered ${res.status}. Try again in a minute.`);
		if (Number(res.headers.get('content-length')) > MAX_BYTES) throw new Error(`${file} is over 2 MB.`);
		bytes = Buffer.from(await res.arrayBuffer());
	} catch (e) {
		throw /^(There is no|GitHub answered|\S+ is over)/.test(e.message) ? e : new Error('GitHub could not be reached. Try again in a minute.');
	}
	if (bytes.length > MAX_BYTES) throw new Error(`${file} is over 2 MB.`);
	const size = sizeOf(bytes);
	if (!size || !file.endsWith(size.type)) throw new Error(`${file} is not a ${file.slice(-3).toUpperCase()}.`);
	if (size.w !== SIZE || size.h !== SIZE) throw new Error(`${file} is ${size.w}x${size.h}; avatars are ${SIZE}x${SIZE}.`);
	// Whole or not at all: somebody may be loading the old one.
	fs.mkdirSync(dir, { recursive: true });
	const to = path.join(dir, file);
	fs.writeFileSync(`${to}.new`, bytes);
	fs.renameSync(`${to}.new`, to);
	return size;
}

module.exports = { fetchAvatar, sizeOf };
