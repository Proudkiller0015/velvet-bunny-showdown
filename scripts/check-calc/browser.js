'use strict';
/**
 * A real browser for scripts/check-calc-page.js: headless Chrome with a profile of its own, and the client's
 * folder served to it as the server does. Nothing to install: it is spoken to over its own debugging socket.
 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const CLIENT = path.join(__dirname, '..', '..', 'client');
const TYPES = { '.html': 'text/html;charset=utf-8', '.js': 'application/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(file => fs.existsSync(file));
const wait = ms => new Promise(done => setTimeout(done, ms));

/** `under`: files of somewhere else in the place of the client's, by path (for a before and after). */
exports.open = async ({ port = 8263, width = 1400, height = 1000, phone = false, from = CLIENT } = {}) => {
	const asked = [];
	const server = http.createServer((req, res) => {
		const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
		const file = path.join(from, name);
		if (!file.startsWith(path.resolve(from)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { asked.push(`404 ${name}`); res.writeHead(404); return res.end(); }
		asked.push(name);
		res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
		fs.createReadStream(file).pipe(res);
	});
	await new Promise((done, failed) => server.once('error', failed).listen(port, '127.0.0.1', done));
	const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'check-calc-'));
	const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
	const close = async () => {
		const over = new Promise(done => chrome.once('exit', done));
		await send('Browser.close').catch(() => chrome.kill());
		await Promise.race([over, wait(5000).then(() => chrome.kill())]);
		server.close();
		server.closeAllConnections();
		for (let i = 0; i < 10; i++) try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch (e) { await wait(300); }
	};
	let at;
	for (let i = 0; i < 100 && !at; i++) {
		await wait(100);
		try { at = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch (e) { /* not up yet */ }
	}
	const target = (await (await fetch(`http://127.0.0.1:${at}/json`)).json()).find(t => t.type === 'page');
	const socket = new WebSocket(target.webSocketDebuggerUrl);
	await new Promise((done, failed) => { socket.onopen = done; socket.onerror = failed; });
	let last = 0;
	const waiting = {};
	const said = [];
	const heard = [];
	socket.onmessage = event => {
		const message = JSON.parse(event.data);
		if (message.id) {
			if (!waiting[message.id]) return;
			const { done, failed } = waiting[message.id];
			delete waiting[message.id];
			return message.error ? failed(new Error(message.error.message)) : done(message.result);
		}
		// A question box holds up the whole page until it is answered.
		if (message.method === 'Page.javascriptDialogOpening') { said.push(`it asked: ${message.params.message}`); send('Page.handleJavaScriptDialog', { accept: true }); }
		if (message.method === 'Runtime.exceptionThrown') { const d = message.params.exceptionDetails; said.push(`error: ${(d.exception && d.exception.description) || d.text}`); }
		if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) said.push(`${message.params.type}: ${message.params.args.map(a => a.value || a.description).join(' ')}`);
		if (message.method === 'Network.loadingFinished') heard.push(message.params.encodedDataLength);
	};
	socket.onclose = () => { for (const { failed } of Object.values(waiting)) failed(new Error('the browser is gone')); };
	const send = (method, params = {}) => new Promise((done, failed) => {
		if (socket.readyState !== 1) return failed(new Error('the browser is gone'));
		const id = ++last;
		// (A page that is stuck says nothing.)
		const late = setTimeout(() => { delete waiting[id]; failed(new Error(`no answer in a minute: ${method}`)); }, 60000);
		waiting[id] = { done: value => { clearTimeout(late); done(value); }, failed: error => { clearTimeout(late); failed(error); } };
		socket.send(JSON.stringify({ id, method, params }));
	});
	const run = async code => {
		const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
		if (exceptionDetails) throw new Error((exceptionDetails.exception && exceptionDetails.exception.description) || exceptionDetails.text);
		return result.value;
	};
	await send('Runtime.enable');
	await send('Page.enable');
	await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: phone ? 2 : 1, mobile: phone });
	return {
		run, send, said, asked, close, wait,
		async go(page) {
			await send('Page.navigate', { url: `http://127.0.0.1:${port}/${page}` });
			for (let i = 0; i < 300; i++) { await wait(100); if (await run('document.readyState === "complete"').catch(() => false)) return; }
			throw new Error(`${page} did not load`);
		},
		async until(code, seconds = 30) {
			for (let i = 0; i < seconds * 10; i++) { if (await run(code).catch(() => false)) return; await wait(100); }
			throw new Error(`never: ${code}`);
		},
		async picture(file, whole) {
			const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!whole });
			fs.writeFileSync(file, Buffer.from(data, 'base64'));
		},
	};
};
