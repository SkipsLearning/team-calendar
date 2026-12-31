import { it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
const schema = readdirSync('supabase/migrations')
  .filter((x) => x.endsWith('.sql'))
  .sort()
  .map((x) => readFileSync('supabase/migrations/' + x, 'utf8'))
  .join('\n');
it('requires separate backed account links with approval and confirmed address', () => {
  expect(schema).toMatch(/create table private.account_links/i);
  expect(schema).toContain('email_confirmed_at');
  expect(schema).toContain('approved_at');
});
it('only invited users can enter', () => {
  const cfg = readFileSync('supabase/config.toml', 'utf8');
  expect(cfg.split('[auth]')[1].split('[auth.email]')[0]).toContain('enable_signup = false');
  expect(cfg.split('[auth.email]')[1]).toContain('enable_signup = true');
  expect(cfg).toContain('[auth.email.template.magic_link]');
});
it('protects schedules, history, profiles, inbox and settings', () => {
  for (const t of ['profiles', 'schedules', 'schedule_history', 'notifications', 'team_schedule_settings'])
    expect(schema.toLowerCase()).toContain('alter table public.' + t + ' enable row level security');
});
it('keeps the new instance closed until the owner initializes it', () => {
  expect(schema).toContain('private.migration_receipt');
  expect(schema).toContain('released_at');
});
it('makes an additional admin grant visible before approval', async () => {
  const { roleLabel } = await import('../js/utils.js');
  expect(roleLabel({ role: 'team_lead', is_admin: true })).toContain('администратор');
  expect(roleLabel({ role: 'team_lead', is_admin: false })).not.toContain('администратор');
});
it('offers an owner-operated clean installation without a transfer executable', () => {
  expect(readdirSync('scripts')).not.toContain('transfer.py');
  expect(readFileSync('scripts/initialize-empty.sql','utf8')).toContain('auth.users');
  expect(readFileSync('AGENTS.md','utf8')).toContain('docs/AI_SERVER_SETUP.md');
});
