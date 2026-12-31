// Contact form handling. Mail transport is injected so this stays testable.

export interface Mail {
	from: string;
	to: string;
	replyTo?: string;
	subject: string;
	text: string;
}

export interface ContactDeps {
	from: string;
	to: string;
	send: (mail: Mail) => Promise<unknown>;
	limiter: (key: string) => boolean;
}

export const LIMITS = { name: 100, email: 254, message: 5000, body: 32_000 };

// One plain address only: no display names, lists or line breaks.
const EMAIL = /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\]]{2,}$/;

// Best effort: counts are per server instance and reset on cold start.
export function createLimiter({ max, windowMs }: { max: number; windowMs: number }) {
	const hits = new Map<string, number[]>();
	return (key: string) => {
		const now = Date.now();
		const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
		if (recent.length >= max) return false;
		if (hits.size > 5000) hits.clear();
		hits.set(key, [...recent, now]);
		return true;
	};
}

const reply = (status: number, body: Record<string, unknown>) =>
	Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

const fail = (status: number, error: string) => reply(status, { ok: false, error });

export async function handleContact(request: Request, clientAddress: string, deps: ContactDeps) {
	if (request.headers.get('origin') !== new URL(request.url).origin) {
		return fail(403, 'Request not allowed.');
	}

	const raw = await request.text();
	if (raw.length > LIMITS.body) return fail(413, 'Message is too long.');
	if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) {
		return fail(400, 'Unreadable request.');
	}
	const form = new URLSearchParams(raw);
	const field = (key: string) => (form.get(key) ?? '').trim();

	// Honeypot: people never see this field, so only bots fill it.
	if (field('website')) return reply(200, { ok: true, copySent: true });

	const name = field('name');
	const email = field('email');
	const message = field('message');

	if (!name || name.length > LIMITS.name || /[\x00-\x1f\x7f]/.test(name)) {
		return fail(400, 'Please enter your name.');
	}
	if (email.length > LIMITS.email || !EMAIL.test(email)) {
		return fail(400, 'Please enter a valid email address.');
	}
	if (!message || message.length > LIMITS.message) {
		return fail(400, `Please enter a message of up to ${LIMITS.message} characters.`);
	}
	if (!deps.limiter(`ip:${clientAddress}`) || !deps.limiter(`to:${email.toLowerCase()}`)) {
		return fail(429, 'Too many messages. Please try again later.');
	}

	try {
		await deps.send({
			from: deps.from,
			to: deps.to,
			replyTo: email,
			subject: 'Website contact form',
			text: `Name: ${name}\nEmail: ${email} (not verified)\n\n${message}\n`,
		});
	} catch (error) {
		console.error('contact: delivery failed', error);
		return fail(502, 'Your message could not be sent. Please try again later.');
	}

	try {
		await deps.send({
			from: deps.from,
			to: email,
			subject: 'Your message to Coules Labs',
			text:
				'Thanks for getting in touch with Coules Labs. Here is a copy of the message ' +
				`sent with this email address:\n\n${message}\n\n` +
				'If you did not send this, you can ignore it.\n',
		});
	} catch (error) {
		console.error('contact: copy failed', error);
		return reply(200, { ok: true, copySent: false });
	}

	return reply(200, { ok: true, copySent: true });
}
