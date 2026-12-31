// @ts-check
import { defineConfig, envField } from 'astro/config';
import vercel from '@astrojs/vercel';

const secret = envField.string({ context: 'server', access: 'secret', optional: true });
const address = envField.string({ context: 'server', access: 'secret', default: 'info@couleslabs.com' });

// Pages stay static; only /api/contact runs on the server.
// https://astro.build/config
export default defineConfig({
	adapter: vercel(),
	env: {
		schema: {
			SMTP_USER: secret,
			SMTP_PASSWORD: secret,
			CONTACT_FROM: address,
			CONTACT_TO: address,
		},
	},
});
