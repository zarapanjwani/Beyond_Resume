import { defineConfig } from 'vitest/config';

// Unit tests must run on a fresh checkout without a .env file or a database.
// dotenv never overrides variables that are already set, so a real .env does not change these values.
export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgres://test:test@localhost:5432/careerapp_test',
      JWT_ACCESS_SECRET: 'test_access_secret_0123456789_abcdefghijklmnop',
      JWT_REFRESH_SECRET: 'test_refresh_secret_0123456789_abcdefghijklmn',
      CLIENT_ORIGIN: 'http://localhost:5173',
    },
  },
});
