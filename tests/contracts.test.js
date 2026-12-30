import {it,expect} from 'vitest'
import {readFileSync, readdirSync} from 'node:fs'
const schema = readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort().map(x=>readFileSync('supabase/migrations/'+x,'utf8')).join('\n')
it('requires separate backed account links with approval and confirmed address',()=>{
 expect(schema).toMatch(/create table private.account_links/i)
 expect(schema).toContain('email_confirmed_at')
 expect(schema).toContain('approved_at')
})
it('only invited users can enter',()=>{
 const cfg=readFileSync('supabase/config.toml','utf8')
 expect(cfg).not.toMatch(/^enable_signup = true/m)
 expect(cfg).toContain('[auth.email.template.magic_link]')
})
it('protects schedules, history, profiles, inbox and settings',()=>{
 for(const t of ['profiles','schedules','schedule_history','notifications','team_schedule_settings'])
    expect(schema.toLowerCase()).toContain('alter table public.'+t+' enable row level security')
})
it('holds imported data in isolation until accepted',()=>{
 expect(schema).toContain('private.migration_receipt')
 expect(schema).toContain('released_at')
})
