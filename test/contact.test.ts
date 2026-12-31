import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleContact, createLimiter } from '../src/lib/contact.ts';

const ORIGIN = 'https://couleslabs.com';
const good = { name: 'Ada', email: 'ada@example.com', message: 'Hello there' };

function setup(overrides: { fail?: (to: string) => boolean } = {}) {
	const sent: any[] = [];
	const deps = {
		from: 'info@couleslabs.com',
		to: 'info@couleslabs.com',
		limiter: createLimiter({ max: 3, windowMs: 60_000 }),
		send: async (mail: any) => {
			if (overrides.fail?.(mail.to)) throw new Error('smtp secret detail');
			sent.push(mail);
		},
	};
	return { sent, deps };
}

function request(fields: Record<string, string>, headers: Record<string, string> = {}) {
	return new Request(`${ORIGIN}/api/contact`, {
		method: 'POST',
		headers: { origin: ORIGIN, ...headers },
		body: new URLSearchParams(fields),
	});
}

test('delivers to the owner with reply-to, then sends the sender a copy', async () => {
	const { sent, deps } = setup();
	const res = await handleContact(request(good), '1.1.1.1', deps);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { ok: true, copySent: true });
	assert.equal(sent.length, 2);
	assert.equal(sent[0].to, 'info@couleslabs.com');
	assert.equal(sent[0].replyTo, 'ada@example.com');
	assert.match(sent[0].text, /Hello there/);
	assert.equal(sent[1].to, 'ada@example.com');
	assert.match(sent[1].text, /Hello there/);
});

test('sender-controlled text never reaches a subject or the copy greeting', async () => {
	const { sent, deps } = setup();
	await handleContact(request({ ...good, name: 'Win-a-prize' }), '1.1.1.1', deps);
	assert.doesNotMatch(sent[0].subject + sent[1].subject, /Win-a-prize/);
	assert.doesNotMatch(sent[1].text, /Win-a-prize/);
});

for (const [label, fields] of Object.entries({
	'missing name': { ...good, name: '  ' },
	'newline in name': { ...good, name: 'a\r\nBcc: x@example.com' },
	'bad email': { ...good, email: 'nope' },
	'two recipients': { ...good, email: 'a@example.com,b@example.com' },
	'display-name address': { ...good, email: 'X <a@example.com>' },
	'long email': { ...good, email: `${'a'.repeat(250)}@example.com` },
	'empty message': { ...good, message: '' },
	'long message': { ...good, message: 'x'.repeat(5001) },
})) {
	test(`rejects ${label} without sending`, async () => {
		const { sent, deps } = setup();
		const res = await handleContact(request(fields), '1.1.1.1', deps);
		assert.equal(res.status, 400);
		assert.equal(sent.length, 0);
	});
}

test('a filled honeypot looks successful but sends nothing', async () => {
	const { sent, deps } = setup();
	const res = await handleContact(request({ ...good, website: 'http://spam.example' }), '1.1.1.1', deps);
	assert.equal(res.status, 200);
	assert.equal(sent.length, 0);
});

test('rejects a foreign or missing origin', async () => {
	const { sent, deps } = setup();
	for (const origin of ['https://evil.example', '']) {
		const res = await handleContact(request(good, { origin }), '1.1.1.1', deps);
		assert.equal(res.status, 403);
	}
	assert.equal(sent.length, 0);
});

test('rejects an oversized or unreadable body', async () => {
	const { deps } = setup();
	const big = await handleContact(request({ ...good, message: 'x'.repeat(100_000) }), '1.1.1.1', deps);
	assert.equal(big.status, 413);
	const junk = new Request(`${ORIGIN}/api/contact`, {
		method: 'POST',
		headers: { origin: ORIGIN, 'content-type': 'multipart/form-data' },
		body: 'junk',
	});
	assert.equal((await handleContact(junk, '1.1.1.1', deps)).status, 400);
});

test('accepts a full-length message in a non-Latin script', async () => {
	const { deps } = setup();
	const res = await handleContact(request({ ...good, message: '\u6f22'.repeat(5000) }), '1.1.1.1', deps);
	assert.equal(res.status, 200);
});

test('limits repeat submissions from one address', async () => {
	const { deps } = setup();
	const statuses = [];
	for (let i = 0; i < 4; i++) {
		statuses.push((await handleContact(request({ ...good, email: `u${i}@example.com` }), '2.2.2.2', deps)).status);
	}
	assert.deepEqual(statuses, [200, 200, 200, 429]);
});

test('limits copies to one recipient across client addresses', async () => {
	const { sent, deps } = setup();
	for (let i = 0; i < 4; i++) {
		await handleContact(request(good), `3.3.3.${i}`, deps);
	}
	assert.equal(sent.filter((m) => m.to === 'ada@example.com').length, 3);
});

test('owner delivery failure is reported without leaking details', async () => {
	const { sent, deps } = setup({ fail: () => true });
	const res = await handleContact(request(good), '1.1.1.1', deps);
	assert.equal(res.status, 502);
	assert.doesNotMatch(await res.text(), /smtp secret/);
	assert.equal(sent.length, 0);
});

test('a failed copy still counts as delivered', async () => {
	const { deps } = setup({ fail: (to) => to === 'ada@example.com' });
	const res = await handleContact(request(good), '1.1.1.1', deps);
	assert.deepEqual(await res.json(), { ok: true, copySent: false });
});
