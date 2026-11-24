declare global {
	namespace App {
		interface Locals {
			/** Per-request CSP nonce (only set for the test-only /__csp route, see hooks.server.ts). */
			nonce?: string;
		}
	}
}

export {};
