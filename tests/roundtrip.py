"""Real psql export, sealed import and verification in two disposable databases."""
import os
from pathlib import Path
import subprocess
import sys
import hashlib
import secrets
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'))
from transfer import sql, packet, unpack, import_sql, verify, snapshot

assert os.environ['PGHOST'].startswith('/tmp/calendar-test.')
subprocess.run(['createdb','-T','template0','cal_source'],check=True)
os.environ['PGDATABASE']='cal_source'
# Construct the source with independent keys and true time columns.
schema=Path('supabase/migrations/20261230000100_identity.sql').read_text()
members=schema[schema.index('create table public.profiles'):schema.index('create table private.account_links')]
ddl=Path('supabase/migrations/20261230000200_calendar.sql').read_text().split('alter table public.schedules enable')[0]
ddl=ddl.replace('start_time text, end_time text','start_time time, end_time time')
ddl=ddl.replace("check(type in ('schedule_pending','schedule_reminder'))","")
sql(members+ddl+"""
insert into profiles(id,name,verified,role,team_lead_id) values
(md5('1')::uuid,'Тест',true,'team_lead',null),
(md5('2')::uuid,'Тест',true,'agent',md5('1')::uuid),
(md5('3')::uuid,'Без интервалов',true,'agent',md5('1')::uuid);
insert into schedules(user_id,team_lead_id,date,type,start_time,end_time,status,pending_change,pending_delete,note)
values
(md5('2')::uuid,md5('1')::uuid,'2027-02-12','work','08:15','12:45','approved',null,false,E'Тест | текст\nдве строки'),
(md5('2')::uuid,md5('1')::uuid,'2027-02-12','work','13:30','18:00','approved',null,false,null),
(md5('2')::uuid,md5('1')::uuid,'2027-02-13','work','10:00','16:00','pending',
'{"type":"work","periods":[{"start_time":"09:15","end_time":"11:30"}]}',false,null),
(md5('2')::uuid,md5('1')::uuid,'2027-02-14','vacation',null,null,'pending',null,true,null);
insert into schedule_history(schedule_id,target_user_id,action,changed_by,old_data)
select 99,user_id,'delete',team_lead_id,to_jsonb(s)||'{"id":99}'::jsonb from schedules s where id=3;
insert into team_schedule_settings(lead_id,collect_enabled) values(md5('1')::uuid,false);
insert into notifications(user_id,type,payload,link) values
(md5('1')::uuid,'schedule_pending',jsonb_build_object('target_user_id',md5('2')::uuid,'schedule_id',3),'/notifications'),
(md5('2')::uuid,'schedule_reminder',jsonb_build_object('from_user_id',md5('1')::uuid),'/schedule'),
(md5('2')::uuid,'unrelated','{}',null);
""")
rows,counters=snapshot(source=True)
assert len(rows['notifications'])==2
assert len(rows['profiles'])==3
key=secrets.token_bytes(32)
blob=packet(rows,key,counters)
digest=hashlib.sha256(blob).hexdigest()
data=unpack(blob,key)
os.environ['PGDATABASE']='postgres'
for n in range(2):
    sql(import_sql(data,digest))
    verify(data,digest)
assert sql("select count(*) from schedule_history")=='1'
assert sql("select count(*) from private.account_links")=='0'
assert sql("select nextval('public.schedules_id_seq')::text")=='100'
assert sql("select count(*) from private.migration_receipt where verified_at is not null and released_at is null")=='1'
assert sql("select count(*) from pg_trigger where tgrelid='public.schedules'::regclass and tgenabled='D'")=='0'
try:
    sql(import_sql(data,'0'*64,release=True))
except ValueError: pass
else: raise AssertionError('A different receipt was accepted')
sql("""update schedules set pending_change=jsonb_set(pending_change,'{periods,0,start_time}','"09:16"')
 where id=3""")
for action in (lambda:verify(data,digest),lambda:sql(import_sql(data,digest)),lambda:sql(import_sql(data,digest,release=True))):
    try: action()
    except ValueError: pass
    else: raise AssertionError("A changed minute should have failed")
assert sql("select count(*) from schedules")=='4'
print('PASS full encrypted roundtrip, UUIDs, precise time, history of missing row, sequence, replay, corrupt minute')

# Exercise the public CLI, including trusted services, a signed roster-filtered file and release gate.
import json, tempfile
with tempfile.TemporaryDirectory() as dirname:
    tmp=Path(dirname)
    subprocess.run(['createdb','-T','template0','cal_target'],check=True)
    os.environ['PGDATABASE']='cal_target'
    sql("create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;")
    for file in sorted(Path('supabase/migrations').glob('*.sql')):
        sql(file.read_text())
    service=tmp/'pg_service.conf'
    service.write_text(''.join(f"[{name}]\nhost={os.environ['PGHOST']}\nport={os.environ['PGPORT']}\nuser=postgres\ndbname=cal_{name}\n" for name in ['source','target']))
    os.environ['PGSERVICEFILE']=str(service)
    roster=tmp/'users.roster'
    roster.write_text(''.join(p['id']+'\n' for p in rows['profiles']))
    def run(command,*extra,fail=False):
        args=[sys.executable,'scripts/transfer.py',command,'--key',tmp/'export.key','--verify-key',tmp/'sign.pub','--file',tmp/'data.snapshot',*extra]
        proc=subprocess.run(args,capture_output=True,text=True)
        if fail:
            assert proc.returncode!=0,command
        else:
            assert proc.returncode==0,(command,proc.stderr)
        return proc.stdout
    run('keygen','--signing-key',tmp/'private.sign')
    source=['--service','source','--roster',roster,'--frozen']
    target=['--service','target']
    result=json.loads(run('export',*source,'--signing-key',tmp/'private.sign'))
    assert len(result['sha256'])==64
    run('import',*target)
    run('import',*target)
    run('verify',*target)
    run('check-source',*source)
    run('accept',*target,'--approved-sha256','0'*64,fail=True)
    run('accept',*target,'--approved-sha256',result['sha256'])
    assert sql("select count(*) from private.migration_receipt where released_at is not null")=='1'
    run('import',*target,fail=True)
    os.environ['PGDATABASE']='cal_source'
    sql("update schedules set note='changed after export' where id=1")
    run('check-source',*source,fail=True)
print('PASS signed CLI, roster, source drift, independent release, reimport lock')
