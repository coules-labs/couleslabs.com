import type { APIRoute } from 'astro';
import { SMTP_USER, SMTP_PASSWORD, CONTACT_FROM, CONTACT_TO } from 'astro:env/server';
import nodemailer from 'nodemailer';
import { createLimiter, handleContact } from '../../lib/contact';

export const prerender = false;

const limiter = createLimiter({ max: 3, windowMs: 10 * 60_000 });

export const POST: APIRoute = async ({ request, clientAddress }) => {
	const transport = nodemailer.createTransport({
		host: 'smtp.fastmail.com',
		port: 465,
		secure: true,
		auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
		connectionTimeout: 10_000,
		socketTimeout: 10_000,
	});

	return handleContact(request, clientAddress, {
		from: CONTACT_FROM,
		to: CONTACT_TO,
		limiter,
		send: async (mail) => {
			if (!SMTP_USER || !SMTP_PASSWORD) throw new Error('SMTP_USER or SMTP_PASSWORD is not set');
			await transport.sendMail(mail);
		},
	});
};
