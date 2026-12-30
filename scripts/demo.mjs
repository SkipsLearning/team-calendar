import { local } from './local-env.mjs';
import { createCard, invite } from './admin.mjs';
const { client, sql } = local();
// Never mix a demo with a migration or run it in a non-empty project.
if (
  sql(`update private.migration_receipt set released_at=now()
 where fingerprint is null and released_at is null and not exists(select from public.profiles)
 and not exists(select from auth.users) returning 'demo'`) !== 'demo'
)
  throw Error('Only an empty local demo project is allowed');
const owner = await createCard(client, { name: 'Администратор', role: 'admin' });
const lead = await createCard(client, { name: 'Руководитель команды', role: 'team_lead' });
const member = await createCard(client, { name: 'Участник команды', role: 'agent', team_lead_id: lead });
for (const [prefix, id] of [
  ['admin', owner],
  ['lead', lead],
  ['member', member],
]) {
  await invite(client, { member: id, email: prefix + '@example.test', first: prefix === 'admin' });
}
console.log(
  'Локальные адреса admin@example.test, lead@example.test и member@example.test. Письма остаются на http://127.0.0.1:57424',
);
