import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Измислени стойности: Microsoft и id са имитация в самите тестове.
const bindings = { OSNOVA: 'https://support.test', ID_ADRES: 'https://id.test', ID_TAYNA: 'tayna', ADMINI: 'maria@firma.example.com' };
export default defineConfig({ plugins: [cloudflareTest({ config: true, miniflare: { bindings } })], test: { include: ['test/*.test.js'], testTimeout: 20_000 } });
