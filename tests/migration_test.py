from pathlib import Path
import sys, unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from transfer import transform, compare, validate, packet, unpack
import copy, secrets

A='00000000-0000-0000-0000-000000000011'
B='00000000-0000-0000-0000-000000000012'

def fixture():
    change={'type':'work','periods':[{'start_time':'09:15','end_time':'12:30'}]}
    row=dict(id=1,user_id=A,team_lead_id=B,date='2027-02-10',type='work',pending_change=change,
             start_time='08:15:00',end_time='12:45:00',status='pending',reviewed_by=B)
    return dict(profiles=[dict(id=A,name='Тест',role='agent',team_lead_id=B),dict(id=B,name='Тест',role='team_lead')],
      schedules=[row,dict(row,id=2,start_time='14:00:00',end_time='18:00:00',pending_change=None,pending_delete=True)],
      schedule_history=[dict(id=3,target_user_id=A,changed_by=B,action='delete',schedule_id=88,old_data=dict(row,id=88),new_data=None)],
      team_schedule_settings=[dict(lead_id=B,updated_by=B,collect_enabled=False)],
      notifications=[dict(id=4,user_id=B,type='schedule_pending',payload=dict(schedule_id=1,target_user_id=A),link='/notifications')])

class TestMigration(unittest.TestCase):
    def test_link(self):
        src=fixture()
        result=transform(src,{A:B,B:A})
        self.assertEqual(result['schedule_history'][0]['old_data']['user_id'],B)
        self.assertEqual(result['notifications'][0]['payload']['target_user_id'],B)
        self.assertEqual(result['team_schedule_settings'][0]['lead_id'],A)
        compare(transform(result,{A:B,B:A}),src)
    def test_foreign(self):
        for ids in [{A:B},{A:B,B:B}]:
            with self.assertRaises(ValueError): transform(fixture(),ids)
    def test_diff(self):
        orig=fixture()
        changed=copy.deepcopy(orig)
        changed['schedules'][0]['pending_change']['periods'][0]['start_time']='09:16'
        with self.assertRaises(ValueError):compare(changed,orig)
        with self.assertRaises(ValueError):compare(dict(orig,notifications=[]),orig)
    def test_no_other_data(self):
        src=fixture()
        for table,key in [('profiles','email'),('schedules','other')]:
            data=copy.deepcopy(src)
            data[table][0][key]='unwanted'
            with self.assertRaises(ValueError):validate(data)
        src['notifications'][0]['type']='other'
        with self.assertRaises(ValueError):validate(src)
    def test_tamper(self):
        key=secrets.token_bytes(32)
        data=packet(fixture(),key)
        self.assertEqual(unpack(data,key)['rows'],fixture())
        with self.assertRaises(Exception):unpack(data[:-1]+bytes([data[-1]^1]),key)
    def test_manifest(self):
        from transfer import sign_envelope, verify_envelope
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
        key=Ed25519PrivateKey.generate()
        data=packet(fixture(),secrets.token_bytes(32))
        signed=sign_envelope(data,key.private_bytes_raw())
        self.assertEqual(verify_envelope(signed,key.public_key().public_bytes_raw()),data)
        with self.assertRaises(ValueError):verify_envelope(signed[:-1]+bytes([signed[-1]^1]),key.public_key().public_bytes_raw())

    def test_roster(self):
        from transfer import read_roster
        self.assertEqual(read_roster(A+'\\n'+B),[A,B])
        for roster in ('', A+'\\n'+A,'not-a-uuid'):
            with self.assertRaises(ValueError):read_roster(roster)
if __name__=='__main__':unittest.main()
