"""One-way transfer. This module has no facility to change the source."""
import argparse
import base64
import copy
import hashlib
import json
import os
import secrets
import stat
import subprocess
import sys
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from cryptography.exceptions import InvalidSignature

FORMAT = b"team-calendar.snapshot.v1"
FIELDS = {
    "profiles": "id name role team_lead_id extra_lead_ids mentor_id verified disabled deleted_at city metro is_admin",
    "schedules": "id user_id user_name team_lead_id date type start_time end_time is_to note status reviewed_by reviewed_at reviewer_note created_at pending_delete pending_change",
    "schedule_history": "id schedule_id target_user_id date action changed_by changed_by_name old_data new_data changed_at",
    "team_schedule_settings": "lead_id schedule_enabled collect_enabled allow_change_after_approve updated_by updated_at",
    "notifications": "id user_id type title body payload link read_at created_at",
}
REFS = {
    "profiles": ("id", "team_lead_id", "mentor_id"),
    "schedules": ("user_id", "team_lead_id", "reviewed_by"),
    "schedule_history": ("changed_by", "target_user_id"),
    "team_schedule_settings": ("lead_id", "updated_by"),
    "notifications": ("user_id",),
}
SEQUENCES = ("schedules", "schedule_history", "notifications")
TYPES = ("schedule_pending", "schedule_reminder")


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def read_roster(text):
    ids = [str(uuid.UUID(line.strip())) for line in text.splitlines() if line.strip()]
    if not ids or len(ids) != len(set(ids)):
        raise ValueError("Empty roster or duplicate UUID")
    return ids


def sign_envelope(data, private):
    return Ed25519PrivateKey.from_private_bytes(private).sign(data) + data


def verify_envelope(signed, public):
    try:
        Ed25519PublicKey.from_public_bytes(public).verify(signed[:64], signed[64:])
    except InvalidSignature as exc:
        raise ValueError("Invalid source signature") from exc
    return signed[64:]


def check_fields(row, fields):
    if not isinstance(row, dict) or set(row) - set(fields.split()):
        raise ValueError("Unexpected columns. Reconcile the source schema before transfer.")


def valid_schedule(row):
    check_fields(row, FIELDS["schedules"])
    change = row.get("pending_change")
    if change is not None:
        check_fields(change, "type periods is_to note")
        for period in change.get("periods", []):
            check_fields(period, "start_time end_time")


def validate(rows):
    if set(rows) != set(FIELDS):
        raise ValueError("Expected five data sets")
    for table, allowed in FIELDS.items():
        seen = set()
        for row in rows[table]:
            check_fields(row, allowed)
            key = row["lead_id" if table == "team_schedule_settings" else "id"]
            if key is None or key in seen:
                raise ValueError("Missing or duplicate key in " + table)
            seen.add(key)
            if table == "schedules":
                valid_schedule(row)
            if table == "schedule_history":
                for name in ("old_data", "new_data"):
                    if row.get(name) is not None:
                        valid_schedule(row[name])
            if table == "notifications":
                if row["type"] not in TYPES or row.get("link") not in (None, "/notifications", "/schedule"):
                    raise ValueError("Unrecognized notification or destination")
                check_fields(row["payload"], "schedule_id target_user_id from_user_id from_name date month")
    if not rows["profiles"]:
        raise ValueError("Empty directory")


def transform(rows, mapping):
    validate(rows)
    participants = {p["id"] for p in rows["profiles"]}
    if participants != set(mapping) or len(set(mapping.values())) != len(mapping):
        raise ValueError("Missing or ambiguous mapping")
    result = copy.deepcopy(rows)

    def mapped(value):
        if value is None:
            return None
        if value not in mapping:
            raise ValueError("Unresolved identity. Review missing historical participants.")
        return mapping[value]

    def apply(row, fields):
        for field in fields:
            if field in row:
                row[field] = mapped(row[field])

    for table, records in result.items():
        for row in records:
            apply(row, REFS[table])
            if table == "profiles" and "extra_lead_ids" in row:
                row["extra_lead_ids"] = [mapped(i) for i in row["extra_lead_ids"]]
            if table == "schedule_history":
                for field in ("old_data", "new_data"):
                    if row.get(field) is not None:
                        apply(row[field], REFS["schedules"])
            if table == "notifications":
                apply(row["payload"], ("target_user_id", "from_user_id"))
    return result


def compare(actual, expected):
    validate(actual)
    validate(expected)
    for table in FIELDS:
        a, b = (Counter(canonical(row) for row in data[table]) for data in (actual, expected))
        if a != b:
            raise ValueError(f"{table}: extra {sum((a-b).values())}, missing {sum((b-a).values())}")


def packet(rows, key, counters=None):
    validate(rows)
    mapping = {p["id"]: str(uuid.uuid4()) for p in rows["profiles"]}
    transform(rows, mapping)
    data = {"rows": rows, "map": mapping, "counters": counters or {},
            "created": datetime.now(timezone.utc).isoformat(),
            "counts": {t: len(rows[t]) for t in FIELDS}}
    nonce = secrets.token_bytes(12)
    return FORMAT + nonce + AESGCM(key).encrypt(nonce, canonical(data).encode(), FORMAT)


def unpack(data, key):
    if not data.startswith(FORMAT):
        raise ValueError("Unsupported packet format")
    n = len(FORMAT)
    decoded = json.loads(AESGCM(key).decrypt(data[n:n+12], data[n+12:], FORMAT))
    validate(decoded["rows"])
    if decoded["counts"] != {t: len(decoded["rows"][t]) for t in FIELDS}:
        raise ValueError("Invalid inventory")
    return decoded


def sql(text, service=None):
    # Use only named libpq services. SQL is sent through stdin, never argv or log files.
    env = {**os.environ, "PGTZ": "UTC", "PGCLIENTENCODING": "UTF8"}
    if service:
        for name in ("PGHOST", "PGHOSTADDR", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD", "PGOPTIONS"):
            env.pop(name, None)
        env["PGSERVICE"] = service
    run = subprocess.run(["psql", "-XqAt", "-v", "ON_ERROR_STOP=1"], env=env, input=text,
                         capture_output=True, text=True, check=False)
    if run.returncode:
        # A SQL error's DETAIL / CONTEXT may include a user's name or the full JSON payload.
        safe = ("sealed", "existing rows", "different packet", "comparison failed",
                "unknown notification", "unverified", "missing sequence", "wrong target")
        msg = next((s for s in safe if s in run.stderr), "check service, fields, grants and schema")
        raise ValueError("Database rejected operation: " + msg)
    return run.stdout.strip()


def snapshot(service=None, source=False, roster=None):
    queries = []
    for table in FIELDS:
        projection = "t.*"
        condition = ""
        if source and table == "profiles":
            projection = ",".join("t."+k for k in FIELDS["profiles"].split())
            if roster is not None:
                ids = ",".join(str(uuid.UUID(item)) for item in roster)
                condition = f"where t.id = any('{{{ids}}}'::uuid[])"
        if source and table == "notifications":
            condition = "where type in ('schedule_pending','schedule_reminder')"
        queries.append(f"select '{table}',to_jsonb(r) from (select {projection} from public.{table} t {condition}) r")
    # One row per line. JSON escapes tabs and line breaks in free text.
    prefix = """begin isolation level repeatable read read only;
set local row_security=off;
set local timezone='UTC';
"""
    if source:
        prefix += """do $$ begin
 if exists(select from public.notifications where type not in ('schedule_pending','schedule_reminder')
   and (type like 'schedule%' or link in ('/schedule','/admin/schedules') or payload ? 'schedule_id'))
 then raise exception 'unknown notification'; end if;
end $$;
"""
    suffix = ""
    if source:
        for name in SEQUENCES:
            suffix += f"select '_sequence',json_build_object('{name}',last_value) from public.{name}_id_seq;\n"
    output = sql(prefix + "\nunion all\n".join(queries) + ";\n" + suffix + "commit;", service)
    rows = {t: [] for t in FIELDS}
    counters = {}
    for line in output.split("\n"):
        if not line:
            continue
        table, raw = line.split("|", 1)
        if table == "_sequence":
            counters.update(json.loads(raw))
        else:
            rows[table].append(json.loads(raw))
    validate(rows)
    if roster is not None and set(roster) != {p["id"] for p in rows["profiles"]}:
        raise ValueError("Directory does not match authorized roster")
    return rows, counters


def import_sql(data, digest, release=False):
    rows = transform(data["rows"], data["map"])
    if set(data["counters"]) != set(SEQUENCES):
        raise ValueError("Missing sequence inventory")
    if not all(c in "0123456789abcdef" for c in digest) or len(digest) != 64:
        raise ValueError("Invalid receipt")
    sql_parts = ["""begin;
set local timezone='UTC';
set local row_security=off;
lock table private.migration_receipt in access exclusive mode;
lock table public.profiles,public.schedules,public.schedule_history,
 public.notifications,public.team_schedule_settings in access exclusive mode;
do $$ begin
 if (select count(*) from private.migration_receipt)<>1 then raise exception 'wrong target'; end if;
 if exists(select from private.migration_receipt where released_at is not null)
   or exists(select from private.account_links) then raise exception 'target is not sealed'; end if;
 if exists(select from private.migration_receipt where fingerprint is null) and
   (exists(select from public.profiles) or exists(select from public.schedules) or
    exists(select from public.notifications) or exists(select from public.schedule_history)
    or exists(select from public.team_schedule_settings)) then raise exception 'existing rows'; end if;
end $$;""", f"""do $$ begin
 if exists(select from private.migration_receipt where fingerprint<>'{digest}')
 then raise exception 'different packet'; end if;
end $$;
-- No business triggers during the sealed import. Constraints and FK checks stay active.
alter table public.schedules disable trigger user;"""]
    for name in FIELDS:
        # Typed staging, no fields from input are interpolated as SQL identifiers or literals.
        sql_parts += [f"create temp table stage_{name} (like public.{name}) on commit drop;",
                      "create temp table raw_"+name+"(data text) on commit drop;",
                      f"copy raw_{name} from stdin;"]
        sql_parts += [base64.b64encode(canonical(r).encode()).decode() for r in rows[name]]
        sql_parts.append("\\.")
        sql_parts.append(f"""insert into stage_{name}
 select (jsonb_populate_record(null::public.{name},convert_from(decode(data,'base64'),'UTF8')::jsonb)).*
 from raw_{name};
insert into public.{name} select * from stage_{name} where
 exists(select from private.migration_receipt where fingerprint is null);
do $$ begin
 if exists((table stage_{name} except all table public.{name})
 union all (table public.{name} except all table stage_{name}))
 then raise exception 'comparison failed {name}'; end if;
end $$;""")
    sql_parts += ["alter table public.schedules enable trigger user;", "set constraints all immediate;"]
    for name in SEQUENCES:
        ids = [int(x["id"]) for x in rows[name]]
        if name == "schedules":
            ids += [int(x["schedule_id"]) for x in rows["schedule_history"] if x.get("schedule_id")]
            ids += [int(x["payload"]["schedule_id"]) for x in rows["notifications"] if x["payload"].get("schedule_id")]
        start = max(ids+[int(data["counters"][name]), 0])+1
        sql_parts.append(f"alter sequence public.{name}_id_seq restart with {start};")
    if release:
        sql_parts += [f"""do $$ begin
          if not exists(select from private.migration_receipt where fingerprint='{digest}'
             and verified_at is not null and released_at is null) then raise exception 'unverified'; end if;
        end $$;
        update private.migration_receipt set released_at=clock_timestamp();
        commit;"""]
        return "\n".join(sql_parts)
    sql_parts.append(f"""update private.migration_receipt set fingerprint='{digest}',
 imported_at=coalesce(imported_at,now()),verified_at=null;
commit;""")
    return "\n".join(sql_parts)


def verify(data, digest, service=None):
    actual, _ = snapshot(service)
    reverse = {new: old for old, new in data["map"].items()}
    compare(transform(actual, reverse), data["rows"])
    if len(digest) != 64 or not all(c in "0123456789abcdef" for c in digest):
        raise ValueError("Invalid receipt")
    if sql(f"""update private.migration_receipt set verified_at=clock_timestamp()
        where fingerprint='{digest}' and released_at is null returning 1;""", service) != "1":
        raise ValueError("Not the imported snapshot or already open")


def save(path, data):
    with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as out:
        out.write(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["keygen","export","import","verify","accept","check-source"])
    parser.add_argument("--key", required=True, type=Path)
    parser.add_argument("--file", type=Path)
    parser.add_argument("--service")
    parser.add_argument("--frozen", action="store_true")
    parser.add_argument("--approved-sha256")
    parser.add_argument("--roster", type=Path)
    parser.add_argument("--signing-key", type=Path)
    parser.add_argument("--verify-key", required=True, type=Path)
    args = parser.parse_args()
    if args.command == "keygen":
        if not args.signing_key:
            parser.error("Keygen needs --signing-key")
        if any(path.exists() for path in (args.key,args.signing_key,args.verify_key)):
            parser.error("Keys already exist. Refusing to overwrite.")
        identity=Ed25519PrivateKey.generate()
        save(args.key, AESGCM.generate_key(bit_length=256))
        save(args.signing_key,identity.private_bytes_raw())
        save(args.verify_key,identity.public_key().public_bytes_raw())
        return
    if not args.file or not args.service:
        parser.error("--file and --service required")
    if args.key.is_symlink() or stat.S_IMODE(args.key.stat().st_mode) & 0o077:
        raise ValueError("Protect key permissions")
    key = args.key.read_bytes()
    if args.command in ("export", "check-source"):
        if not args.roster:
            parser.error("Approved UUID list required")
        roster=read_roster(args.roster.read_text(encoding="utf-8"))
    if args.command == "export":
        if not args.frozen:
            parser.error("Confirm the independent write freeze with --frozen")
        if not args.signing_key or args.signing_key.is_symlink() or stat.S_IMODE(args.signing_key.stat().st_mode) & 0o077:
            parser.error("Provide protected source signing key")
        rows,counters=snapshot(args.service,source=True,roster=roster)
        envelope=sign_envelope(packet(rows,key,counters), args.signing_key.read_bytes())
        verify_envelope(envelope,args.verify_key.read_bytes())
        save(args.file,envelope)
    else:
        envelope=args.file.read_bytes()
    digest=hashlib.sha256(envelope).hexdigest()
    data=unpack(verify_envelope(envelope,args.verify_key.read_bytes()),key)
    if args.command == "check-source":
        if not args.frozen:
            parser.error("Source must still be frozen")
        source,counters=snapshot(args.service, source=True, roster=roster)
        compare(source,data['rows'])
        if counters!=data["counters"]:
            raise ValueError("Source sequences changed")
    if args.command == "accept":
        if not secrets.compare_digest(args.approved_sha256 or "",digest):
            raise ValueError("Supply the independently approved digest")
        verify(data,digest,args.service)
        sql(import_sql(data,digest,release=True),args.service)
    if args.command == "import":
        sql(import_sql(data,digest),args.service)
    if args.command in ("import","verify"):
        verify(data,digest,args.service)
    print(canonical({"action":args.command,"counts":data["counts"],"sha256":digest}))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        sys.exit(str(error) if type(error) is ValueError else "Transfer stopped: " + type(error).__name__)
