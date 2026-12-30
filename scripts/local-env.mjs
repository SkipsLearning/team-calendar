import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { administrator } from './admin.mjs';

export function local() {
  const socket = process.env.HOME + '/.colima/teamcalendar/docker.sock';
  if (!process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT && existsSync(socket))
    process.env.DOCKER_HOST = 'unix://' + socket;
  const status = execFileSync('supabase', ['status', '-o', 'env'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const env = Object.fromEntries([...status.matchAll(/^([A-Z_]+)="([^"]*)"$/gm)].map(([, k, v]) => [k, v]));
  const db = new URL(env.DB_URL);
  if (env.API_URL !== 'http://127.0.0.1:57421' || db.hostname !== '127.0.0.1' || db.port !== '57422')
    throw Error('Expected local calendar only');
  const sql = (input) =>
    execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], {
      input,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        PATH: process.env.PATH,
        PGHOST: db.hostname,
        PGPORT: db.port,
        PGUSER: db.username,
        PGDATABASE: db.pathname.slice(1),
        PGPASSWORD: decodeURIComponent(db.password),
      },
    }).trim();
  return {
    sql,
    client: administrator(env.API_URL, env.SERVICE_ROLE_KEY),
    key: env.ANON_KEY,
    url: env.API_URL,
  };
}
