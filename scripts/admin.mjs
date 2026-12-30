// Operator-side tool only. No private API key is read from a Vite variable.
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function administrator(url, key) {
  if (
    !(
      url === 'http://127.0.0.1:57421' ||
      (/^https:\/\/[a-z0-9.-]+$/.test(url) && url === process.env.CALENDAR_APPROVED_ORIGIN)
    ) ||
    !key
  )
    throw Error('Check the calendar origin and server-side key');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
function handle({ data, error }) {
  if (error) throw Error(error.code || 'Operation failed');
  return data;
}
export async function createCard(client, input) {
  const {
    name,
    role = 'agent',
    team_lead_id = null,
    extra_lead_ids = [],
    mentor_id = null,
    city = null,
    metro = null,
  } = input;
  if (!name?.trim()) throw Error('Missing display name');
  return handle(
    await client
      .from('profiles')
      .insert({
        name: name.trim(),
        role,
        team_lead_id,
        extra_lead_ids,
        mentor_id,
        city,
        metro,
        verified: true,
      })
      .select('id')
      .single(),
  ).id;
}
export async function invite(client, { member, email, first = false }) {
  if (!member || !email || typeof first !== 'boolean')
    throw Error('Missing member, address or bootstrap parameter');
  handle(
    await client
      .from('profiles')
      .select('id')
      .eq('id', member)
      .eq('disabled', false)
      .is('deleted_at', null)
      .single(),
  );
  // Pre-provision a passwordless address so OTP login works with signups disabled.
  // Access still needs a user session from the email OTP, a claimed link and manual approval.
  const { user } = handle(
    await client.auth.admin.createUser({ email: email.trim().toLowerCase(), email_confirm: true }),
  );
  const { error } = await client.rpc('provision_invite', {
    p_account: user.id,
    p_member: member,
    p_first: first,
  });
  if (error) {
    // Never relink a pre-existing account by its email address.
    // A transport failure could have happened after the database committed, so leave it closed for inspection.
    throw Error(
      'Verify the newly created auth record and link before retrying. No automatic reassignment.',
    );
  }
  return { invited: true, member };
}
export async function execute(client, input) {
  if (input.action === 'create') return { member: await createCard(client, input) };
  if (input.action === 'invite') return invite(client, input);
  if (input.action === 'transfer') {
    if (!input.member || !input.lead || input.lead === input.member) throw Error('Check member and lead');
    handle(
      await client
        .from('profiles')
        .select('id')
        .eq('id', input.lead)
        .eq('role', 'team_lead')
        .eq('disabled', false)
        .single(),
    );
    return handle(
      await client
        .from('profiles')
        .update({ team_lead_id: input.lead })
        .eq('id', input.member)
        .in('role', ['agent', 'outsource'])
        .select('id')
        .single(),
    );
  }
  throw Error('Unsupported action');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    const client = administrator(process.env.CALENDAR_URL, process.env.CALENDAR_SERVICE_KEY);
    console.log(JSON.stringify(await execute(client, input)));
  } catch (err) {
    console.error(err.name === 'SyntaxError' ? 'Invalid input' : err.message);
    process.exitCode = 1;
  }
}
