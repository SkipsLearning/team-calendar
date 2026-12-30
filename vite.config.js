import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
  if (mode !== 'test') {
    const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
    const url = env.VITE_CALENDAR_URL;
    const key = env.VITE_CALENDAR_KEY;
    const approved =
      url === 'http://127.0.0.1:57421' ||
      (url && url === env.CALENDAR_APPROVED_ORIGIN && /^https:\/\/[a-z0-9.-]+$/.test(url));
    let legacyAnon = false;
    try {
      legacyAnon = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'anon';
    } catch {}
    if (!approved || !(legacyAnon || key?.startsWith('sb_publishable_'))) {
      throw new Error('Настройте адрес отдельной базы и публичный ключ календаря');
    }
  }
  return {
    plugins: [react()],
    server: {
      fs: {
        deny: [
          '.env',
          '.env.*',
          '**/*.{age,key,pem,sign,snapshot,calendar,roster,backup,dump,xlsx,log}',
          '**/.local/**',
          '**/.git/**',
          '**/.*log*',
        ],
      },
    },
  };
});
