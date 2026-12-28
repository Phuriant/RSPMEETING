-- Run once with psql as cluster administrator on a NEW project only.
-- Stops on any existing role or database with these names. No DROP commands.
-- PostgreSQL 18 (compatible with 15+). Unified schema for:
--   1) Next.js Meeting Room Admin Web App (Screens 1-5 + Edit Profile)
--   2) Admin Excel Workflow (ใบเสนอราคา / Quotation & ใบ EO / Event Order Form)
\set ON_ERROR_STOP on
\encoding UTF8

CREATE ROLE meeting_owner NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE DATABASE meeting_project OWNER meeting_owner TEMPLATE template0 ENCODING 'UTF8';
\connect meeting_project

BEGIN;
DO $$ BEGIN IF current_database()<>'meeting_project' THEN RAISE EXCEPTION 'Use an empty meeting_project database'; END IF; END $$;
REVOKE ALL ON DATABASE meeting_project FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
ALTER DATABASE meeting_project SET timezone='Asia/Bangkok';
CREATE EXTENSION IF NOT EXISTS btree_gist;
SET LOCAL ROLE meeting_owner;

-- ============================================================================
-- SCHEMA: meeting (Core booking, rooms, users, quotation, EO, ops tasks)
-- ============================================================================
CREATE SCHEMA meeting;
REVOKE ALL ON SCHEMA meeting FROM PUBLIC;
SET LOCAL search_path=meeting,pg_catalog;

CREATE DOMAIN label AS text CHECK (btrim(value)<>'');
CREATE DOMAIN baht AS numeric(16,2) CHECK (value>=0 AND value<'Infinity'::numeric);

CREATE TABLE staff (
  login name PRIMARY KEY,
  duties text[] NOT NULL,
  CHECK (duties <@ ARRAY['desk','approve','finance','ops','report']),
  CONSTRAINT valid_duties CHECK (array_position(duties, NULL) IS NULL)
);

CREATE TABLE customer (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company label NOT NULL,
  branch text,
  tax_id text CHECK (tax_id ~ '^[0-9]{13}$'),
  address text,
  UNIQUE NULLS NOT DISTINCT (tax_id, branch, company)
);
CREATE UNIQUE INDEX customer_tax_branch ON customer(tax_id, branch) NULLS NOT DISTINCT WHERE tax_id IS NOT NULL;

CREATE TABLE contact (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customer,
  person label NOT NULL,
  phone text,
  email text,
  UNIQUE (customer_id, id)
);

CREATE TABLE account_link (
  login name PRIMARY KEY,
  contact_id uuid NOT NULL UNIQUE REFERENCES contact,
  enabled boolean NOT NULL DEFAULT true
);

-- Web App Screen 4 (Manage users) & Sidebar (Edit profile)
CREATE TABLE app_user (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name label NOT NULL,
  email label NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'User' CHECK (role IN ('Admin', 'User')),
  status text NOT NULL DEFAULT 'Invited' CHECK (status IN ('Active', 'Invited', 'Pending')),
  avatar_color text NOT NULL DEFAULT '#1A0058',
  staff_login name UNIQUE REFERENCES staff(login),
  contact_id uuid UNIQUE REFERENCES contact(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX app_user_status ON app_user(status);

-- Web App Screen 1 (Calendar holiday tags e.g. วันขึ้นปีใหม่) & Screen 5 working-day math
CREATE TABLE holiday (
  day date PRIMARY KEY,
  name label NOT NULL
);

CREATE TABLE room (
  code label PRIMARY KEY,
  title label NOT NULL,
  floor text,
  room_number text,
  thumbnail_url text,
  accent_color text NOT NULL DEFAULT '#2563EB',
  capacity int NOT NULL CHECK (capacity>0),
  daily_hours numeric(4,2) NOT NULL DEFAULT 9.00 CHECK (daily_hours>0 AND daily_hours<=24),
  enabled boolean NOT NULL DEFAULT false,
  self_service boolean NOT NULL DEFAULT false
);

CREATE TABLE layout (
  room_code label REFERENCES room,
  style label,
  seats int NOT NULL CHECK (seats>0),
  PRIMARY KEY (room_code, style)
);

CREATE TABLE job (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref label NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES customer,
  contact_id uuid NOT NULL,
  applicant name REFERENCES account_link(login),
  title label NOT NULL,
  department text,
  requester label NOT NULL,
  coordinator_name text,
  coordinator_phone text,
  organization_name text,
  notes text,
  reject_reason text,
  created_by name NOT NULL DEFAULT session_user,
  created_at timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','approved','rejected','cancelled','done')),
  FOREIGN KEY (customer_id, contact_id) REFERENCES contact(customer_id, id)
);
CREATE INDEX jobs_by_applicant ON job(applicant, created_at);
CREATE INDEX job_contact ON job(customer_id, contact_id);

CREATE TABLE slot (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES job,
  room_code label NOT NULL REFERENCES room,
  style label,
  people int CHECK (people>0),
  purpose label NOT NULL,
  starts timestamptz NOT NULL,
  ends timestamptz NOT NULL,
  occupied tstzrange NOT NULL,
  released boolean NOT NULL DEFAULT false,
  FOREIGN KEY (room_code, style) REFERENCES layout,
  CHECK ((job_id IS NULL AND style IS NULL AND people IS NULL) OR
         (job_id IS NOT NULL AND style IS NOT NULL AND people IS NOT NULL)),
  CHECK (isfinite(starts) AND isfinite(ends) AND starts<ends AND
         lower_inc(occupied) AND NOT upper_inc(occupied) AND NOT upper_inf(occupied) AND
         isfinite(lower(occupied)) AND isfinite(upper(occupied)) AND occupied @> tstzrange(starts,ends,'[)')),
  EXCLUDE USING gist (room_code WITH =, occupied WITH &&) WHERE (NOT released)
);
CREATE INDEX slot_job ON slot(job_id);
CREATE INDEX slot_start ON slot(starts) WHERE NOT released;

CREATE TABLE asset (
  tag label PRIMARY KEY,
  title label NOT NULL,
  enabled boolean NOT NULL DEFAULT true
);

CREATE TABLE assignment (
  slot_id uuid REFERENCES slot,
  tag label REFERENCES asset,
  qty int NOT NULL DEFAULT 1 CHECK (qty>0),
  occupied tstzrange NOT NULL,
  released boolean NOT NULL DEFAULT false,
  PRIMARY KEY (slot_id, tag),
  EXCLUDE USING gist (tag WITH =, occupied WITH &&) WHERE (NOT released)
);

CREATE TABLE quote (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES job,
  doc_no label NOT NULL,
  rev int NOT NULL CHECK (rev>0),
  issued date NOT NULL,
  snapshot jsonb NOT NULL,
  terms label NOT NULL,
  payment_terms label NOT NULL,
  bank_details text,
  evidence text,
  discount baht NOT NULL,
  deposit_due baht NOT NULL,
  deposit_due_date date,
  state text NOT NULL CHECK (state IN ('issued','accepted','replaced')),
  author name NOT NULL DEFAULT session_user,
  UNIQUE (doc_no, rev),
  UNIQUE (job_id, id)
);
CREATE UNIQUE INDEX active_quote ON quote(job_id) WHERE state<>'replaced';

CREATE TABLE line (
  quote_id uuid REFERENCES quote,
  pos integer CHECK (pos>0),
  description label NOT NULL,
  qty numeric(10,3) NOT NULL CHECK (qty>0 AND qty<'Infinity'::numeric),
  unit label NOT NULL,
  price baht NOT NULL,
  amount numeric(20,2) GENERATED ALWAYS AS (round(qty*price,2)) STORED,
  PRIMARY KEY (quote_id, pos)
);

CREATE TABLE cash (
  ref label PRIMARY KEY,
  quote_id uuid NOT NULL REFERENCES quote,
  amount baht NOT NULL CHECK (amount>0),
  refund_of label REFERENCES cash,
  paid_at timestamptz NOT NULL CHECK (isfinite(paid_at)),
  verified_by name NOT NULL DEFAULT session_user,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cash_quote ON cash(quote_id);
CREATE INDEX cash_origin ON cash(refund_of);
CREATE INDEX cash_date ON cash(paid_at);

CREATE TABLE eo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES job,
  quote_id uuid,
  doc_no label NOT NULL,
  rev int NOT NULL CHECK (rev>0),
  snapshot jsonb NOT NULL,
  signage text,
  catering text,
  notes text,
  layout_file text,
  author name NOT NULL DEFAULT session_user,
  published timestamptz NOT NULL DEFAULT now(),
  current_rev boolean NOT NULL DEFAULT true,
  UNIQUE (doc_no, rev),
  FOREIGN KEY (job_id, quote_id) REFERENCES quote(job_id, id)
);
CREATE UNIQUE INDEX active_eo ON eo(job_id) WHERE current_rev;
CREATE INDEX eo_job ON eo(job_id, rev);

CREATE TABLE task (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  eo_id uuid NOT NULL REFERENCES eo,
  team label NOT NULL,
  assignee name NOT NULL REFERENCES staff(login),
  instruction label NOT NULL,
  acknowledged timestamptz,
  completed timestamptz,
  CHECK (completed IS NULL OR acknowledged IS NOT NULL)
);
CREATE INDEX task_assignee ON task(assignee, eo_id);

CREATE TABLE history (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at_time timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor name NOT NULL DEFAULT session_user,
  entity text NOT NULL,
  operation text NOT NULL,
  record_key text NOT NULL,
  old_state text,
  new_state text
);

-- Fixed: coalesce(sum(amount),0) prevents NULL subtotal/total on empty quotes
CREATE VIEW balances AS
  SELECT q.job_id, q.id AS quote_id, q.doc_no, q.rev, q.state,
         l.subtotal, q.discount, l.subtotal - q.discount AS total,
         q.deposit_due, q.deposit_due_date,
         p.net_received, l.subtotal - q.discount - p.net_received AS outstanding
  FROM quote q
  CROSS JOIN LATERAL (
    SELECT coalesce(sum(amount), 0)::numeric(20,2) AS subtotal FROM line WHERE quote_id=q.id
  ) l
  CROSS JOIN LATERAL (
    SELECT coalesce(sum(CASE WHEN refund_of IS NULL THEN amount ELSE -amount END), 0)::numeric(20,2) AS net_received
    FROM cash WHERE quote_id=q.id
  ) p;

-- ============================================================================
-- TRIGGERS & GUARDS
-- ============================================================================
CREATE FUNCTION guard(d text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'use READ COMMITTED'; END IF;
  IF NOT EXISTS (SELECT FROM staff WHERE login=session_user AND d=ANY(duties)) THEN
    RAISE insufficient_privilege USING message='duty denied';
  END IF;
END
$$;

CREATE FUNCTION log_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  INSERT INTO history(entity, operation, record_key, old_state, new_state)
  VALUES (
    tg_table_name,
    tg_op,
    coalesce(to_jsonb(NEW)->>tg_argv[0], to_jsonb(OLD)->>tg_argv[0]),
    coalesce(to_jsonb(OLD)->>'state', to_jsonb(OLD)->>'status'),
    coalesce(to_jsonb(NEW)->>'state', to_jsonb(NEW)->>'status')
  );
  RETURN NULL;
END
$$;

CREATE FUNCTION link_job() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  SELECT login INTO NEW.applicant FROM account_link WHERE contact_id=NEW.contact_id AND enabled;
  RETURN NEW;
END
$$;

CREATE TRIGGER link_before BEFORE INSERT ON job FOR EACH ROW EXECUTE FUNCTION link_job();

CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON staff FOR EACH ROW EXECUTE FUNCTION log_change('login');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON customer FOR EACH ROW EXECUTE FUNCTION log_change('id');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON contact FOR EACH ROW EXECUTE FUNCTION log_change('id');
CREATE TRIGGER audit_link AFTER INSERT OR UPDATE OR DELETE ON account_link FOR EACH ROW EXECUTE FUNCTION log_change('login');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON app_user FOR EACH ROW EXECUTE FUNCTION log_change('id');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON holiday FOR EACH ROW EXECUTE FUNCTION log_change('day');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON room FOR EACH ROW EXECUTE FUNCTION log_change('code');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON layout FOR EACH ROW EXECUTE FUNCTION log_change('room_code');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON job FOR EACH ROW EXECUTE FUNCTION log_change('id');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON slot FOR EACH ROW EXECUTE FUNCTION log_change('id');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON asset FOR EACH ROW EXECUTE FUNCTION log_change('tag');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON assignment FOR EACH ROW EXECUTE FUNCTION log_change('slot_id');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON quote FOR EACH ROW EXECUTE FUNCTION log_change('id');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON line FOR EACH ROW EXECUTE FUNCTION log_change('quote_id');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON cash FOR EACH ROW EXECUTE FUNCTION log_change('ref');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON eo FOR EACH ROW EXECUTE FUNCTION log_change('id');
CREATE TRIGGER audit_row AFTER INSERT OR UPDATE OR DELETE ON task FOR EACH ROW EXECUTE FUNCTION log_change('id');

-- ============================================================================
-- STAFF / ADMIN WORKFLOW FUNCTIONS (Excel Quotation + EO + Approvals)
-- ============================================================================
CREATE FUNCTION new_customer(company_name text, branch_name text, tax text, addr text, person_name text, tel text, mail text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE c uuid; p uuid;
BEGIN
  PERFORM guard('desk');
  INSERT INTO customer(company, branch, tax_id, address) VALUES (company_name, branch_name, tax, addr) RETURNING id INTO c;
  INSERT INTO contact(customer_id, person, phone, email) VALUES (c, person_name, tel, mail) RETURNING id INTO p;
  RETURN p;
END
$$;

CREATE FUNCTION add_contact(existing_contact uuid, person_name text, tel text, mail text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE p uuid;
BEGIN
  PERFORM guard('desk');
  INSERT INTO contact(customer_id, person, phone, email)
  SELECT customer_id, person_name, tel, mail FROM contact WHERE id=existing_contact
  RETURNING id INTO STRICT p;
  RETURN p;
END
$$;

CREATE FUNCTION new_job(
  reference text, p uuid, event_title text, dept text, requested text,
  coord_name text DEFAULT NULL, coord_phone text DEFAULT NULL, org_name text DEFAULT NULL, other_notes text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE j uuid;
BEGIN
  PERFORM guard('desk');
  INSERT INTO job(ref, customer_id, contact_id, title, department, requester, coordinator_name, coordinator_phone, organization_name, notes)
  SELECT reference, c.customer_id, c.id, event_title, dept, requested,
         coalesce(nullif(btrim(coord_name),''), c.person),
         coalesce(nullif(btrim(coord_phone),''), c.phone),
         coalesce(nullif(btrim(org_name),''), cu.company),
         nullif(btrim(other_notes),'')
  FROM contact c JOIN customer cu ON cu.id=c.customer_id
  WHERE c.id=p
  RETURNING id INTO STRICT j;
  RETURN j;
END
$$;

CREATE FUNCTION add_slot(
  j uuid, r text, style_name text, n int, reason text,
  a timestamptz, b timestamptz, prep timestamptz, clear_at timestamptz, tags text[]
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE s uuid; t text;
BEGIN
  PERFORM guard('desk');
  IF j IS NOT NULL THEN
    PERFORM FROM job WHERE id=j AND state='pending' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'pending job required'; END IF;
    PERFORM FROM room x JOIN layout l ON l.room_code=x.code
    WHERE x.code=r AND x.enabled AND l.style=style_name AND n BETWEEN 1 AND least(x.capacity, l.seats) FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'room or capacity invalid'; END IF;
  END IF;
  INSERT INTO slot(job_id, room_code, style, people, purpose, starts, ends, occupied)
  VALUES (j, r, style_name, n, reason, a, b, tstzrange(prep, clear_at, '[)')) RETURNING id INTO s;
  FOR t IN SELECT unnest(coalesce(tags, ARRAY[]::text[])) ORDER BY 1 LOOP
    PERFORM FROM asset WHERE tag=t AND enabled FOR SHARE;
    IF NOT FOUND OR j IS NULL THEN RAISE EXCEPTION 'invalid asset'; END IF;
    INSERT INTO assignment(slot_id, tag, occupied) VALUES (s, t, tstzrange(prep, clear_at, '[)'));
  END LOOP;
  RETURN s;
END
$$;

-- Extended: supports 'rejected' (Screen 3 status badge) in addition to approved/cancelled/done
CREATE FUNCTION decide(j uuid, target text, reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE x job;
BEGIN
  PERFORM guard('approve');
  SELECT * INTO STRICT x FROM job WHERE id=j FOR UPDATE;
  IF target='approved' AND x.state='pending' AND x.created_by<>session_user AND EXISTS (SELECT FROM slot WHERE job_id=j) THEN
    NULL;
  ELSIF target IN ('cancelled','rejected') AND x.state IN ('pending','approved')
        AND NOT EXISTS (SELECT FROM balances WHERE job_id=j AND net_received<>0) THEN
    IF target='rejected' AND x.state<>'pending' THEN
      RAISE EXCEPTION 'only pending jobs can be rejected';
    END IF;
    UPDATE assignment SET released=true WHERE slot_id IN (SELECT id FROM slot WHERE job_id=j);
    UPDATE slot SET released=true WHERE job_id=j;
    UPDATE eo SET current_rev=false WHERE job_id=j;
  ELSIF target='done' AND x.state='approved'
        AND NOT EXISTS (SELECT FROM slot WHERE job_id=j AND ends>now())
        AND NOT EXISTS (SELECT FROM task t JOIN eo e ON e.id=t.eo_id WHERE e.job_id=j AND current_rev AND completed IS NULL) THEN
    NULL;
  ELSE
    RAISE EXCEPTION 'invalid decision';
  END IF;
  UPDATE job SET state=target, reject_reason=CASE WHEN target='rejected' THEN nullif(btrim(reason),'') ELSE reject_reason END WHERE id=j;
END
$$;

CREATE FUNCTION freeze_job(j uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE snap jsonb;
BEGIN
  SELECT jsonb_build_object(
    'event', x.title,
    'customer', to_jsonb(c),
    'contact', to_jsonb(p),
    'notes', x.notes,
    'sessions', (
      SELECT jsonb_agg(
        to_jsonb(s) || jsonb_build_object(
          'room', r.title,
          'floor', r.floor,
          'room_number', r.room_number,
          'assets', (
            SELECT jsonb_agg(jsonb_build_object('tag', a.tag, 'title', a.title, 'qty', m.qty) ORDER BY a.tag)
            FROM assignment m JOIN asset a ON m.tag=a.tag WHERE m.slot_id=s.id
          )
        ) ORDER BY s.starts, s.id
      )
      FROM slot s JOIN room r ON r.code=s.room_code WHERE s.job_id=j
    )
  ) INTO STRICT snap
  FROM job x JOIN customer c ON c.id=x.customer_id JOIN contact p ON p.id=x.contact_id
  WHERE x.id=j AND x.state='approved' FOR UPDATE OF x;
  RETURN snap;
END
$$;

-- Fixed NULL-safe check on prev.id IS NOT NULL + optional deposit_due_date (Quotation C39)
CREATE FUNCTION issue(
  j uuid, num text, version_no int, issued_on date, items jsonb,
  off_amount numeric, deposit numeric, conditions text, pay_terms text, bank text,
  deposit_by date DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE q uuid; snap jsonb; prev quote;
BEGIN
  PERFORM guard('desk');
  snap := freeze_job(j);
  SELECT * INTO prev FROM quote WHERE job_id=j AND state<>'replaced';
  IF version_no <> coalesce(prev.rev, 0) + 1
     OR (prev.id IS NOT NULL AND (prev.doc_no <> num OR prev.state='accepted'))
     OR NOT isfinite(issued_on)
     OR EXISTS (SELECT FROM eo WHERE job_id=j) THEN
    RAISE EXCEPTION 'invalid revision';
  END IF;
  IF prev.id IS NOT NULL THEN
    UPDATE quote SET state='replaced' WHERE id=prev.id;
  END IF;
  INSERT INTO quote(job_id, doc_no, rev, issued, snapshot, terms, payment_terms, bank_details, discount, deposit_due, deposit_due_date, state)
  VALUES (j, num, version_no, issued_on, snap, conditions, pay_terms, bank, off_amount, deposit, deposit_by, 'issued')
  RETURNING id INTO q;
  INSERT INTO line(quote_id, pos, description, qty, unit, price)
  SELECT q, i, v->>'description', (v->>'qty')::numeric, v->>'unit', (v->>'price')::numeric
  FROM jsonb_array_elements(items) WITH ORDINALITY AS x(v, i);
  IF NOT EXISTS (SELECT FROM balances WHERE quote_id=q AND total>=deposit_due) THEN
    RAISE EXCEPTION 'invalid totals';
  END IF;
  RETURN q;
END
$$;

CREATE FUNCTION accept_quote(q uuid, evidence_key text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  PERFORM guard('approve');
  PERFORM FROM job WHERE id=(SELECT job_id FROM quote WHERE id=q) AND state='approved' FOR UPDATE;
  IF NOT FOUND OR nullif(btrim(evidence_key),'') IS NULL THEN RAISE EXCEPTION 'need approval and evidence'; END IF;
  UPDATE quote SET state='accepted', evidence=evidence_key WHERE id=q AND state='issued' AND author<>session_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'not acceptable'; END IF;
END
$$;

CREATE FUNCTION post_cash(q uuid, reference text, value_thb numeric, paid timestamptz, original text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE j uuid; js text;
BEGIN
  PERFORM guard('finance');
  SELECT job_id INTO STRICT j FROM quote WHERE id=q AND state='accepted';
  SELECT state INTO STRICT js FROM job WHERE id=j FOR UPDATE;
  IF js NOT IN ('approved','done') OR paid>clock_timestamp() OR value_thb<>round(value_thb,2) THEN
    RAISE EXCEPTION 'invalid posting';
  END IF;
  IF original IS NOT NULL AND NOT EXISTS (
    SELECT FROM cash c WHERE c.ref=original AND c.quote_id=q AND c.refund_of IS NULL AND
    c.amount >= value_thb + coalesce((SELECT sum(amount) FROM cash WHERE refund_of=original), 0)
  ) THEN
    RAISE EXCEPTION 'invalid refund';
  END IF;
  INSERT INTO cash(ref, quote_id, amount, refund_of, paid_at) VALUES (reference, q, value_thb, original, paid);
  IF EXISTS (SELECT FROM balances WHERE quote_id=q AND outstanding<0) THEN RAISE EXCEPTION 'overpayment'; END IF;
END
$$;

-- Fixed NULL-safe check on prev.id IS NOT NULL
CREATE FUNCTION publish(j uuid, num text, version_no int, sign_text text, food text, remarks text, plan_key text, work_items jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE e uuid; snap jsonb; prev eo; q uuid;
BEGIN
  PERFORM guard('desk');
  snap := freeze_job(j);
  SELECT id INTO q FROM quote WHERE job_id=j AND state='accepted';
  IF q IS NULL AND EXISTS (SELECT FROM quote WHERE job_id=j) THEN RAISE EXCEPTION 'pending quote'; END IF;
  SELECT * INTO prev FROM eo WHERE job_id=j AND current_rev;
  IF version_no <> coalesce(prev.rev, 0) + 1 OR (prev.id IS NOT NULL AND prev.doc_no <> num) THEN
    RAISE EXCEPTION 'invalid EO revision';
  END IF;
  IF prev.id IS NOT NULL THEN
    UPDATE eo SET current_rev=false WHERE id=prev.id;
  END IF;
  INSERT INTO eo(job_id, quote_id, doc_no, rev, snapshot, signage, catering, notes, layout_file)
  VALUES (
    j, q, num, version_no,
    snap || jsonb_build_object('received', coalesce((SELECT net_received FROM balances WHERE quote_id=q), 0)),
    sign_text, food, remarks, plan_key
  ) RETURNING id INTO e;
  INSERT INTO task(eo_id, team, assignee, instruction)
  SELECT e, v->>'team', v->>'login', v->>'instruction' FROM jsonb_array_elements(work_items) v;
  IF NOT FOUND OR EXISTS (SELECT FROM task t JOIN staff s ON s.login=t.assignee WHERE t.eo_id=e AND NOT ('ops'=ANY(s.duties))) THEN
    RAISE EXCEPTION 'invalid tasks';
  END IF;
  RETURN e;
END
$$;

CREATE FUNCTION mark_task(t uuid, finish boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  PERFORM guard('ops');
  PERFORM FROM job WHERE id=(SELECT e.job_id FROM eo e JOIN task k ON k.eo_id=e.id WHERE k.id=t AND k.assignee=session_user) AND state='approved' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not active'; END IF;
  UPDATE task SET acknowledged=coalesce(acknowledged, clock_timestamp()), completed=CASE WHEN finish THEN clock_timestamp() END
  WHERE id=t AND assignee=session_user AND completed IS NULL AND (NOT finish OR acknowledged IS NOT NULL)
    AND eo_id IN (SELECT id FROM eo WHERE current_rev);
  IF NOT FOUND THEN RAISE EXCEPTION 'stale or denied'; END IF;
END
$$;

CREATE FUNCTION my_tasks()
RETURNS TABLE(task_id uuid, number text, revision int, sessions jsonb, team_name text, instructions text, ack timestamptz, done timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  PERFORM guard('ops');
  RETURN QUERY
  SELECT t.id, e.doc_no::text, e.rev, e.snapshot->'sessions', t.team::text, t.instruction::text, t.acknowledged, t.completed
  FROM task t JOIN eo e ON e.id=t.eo_id WHERE e.current_rev AND t.assignee=session_user;
END
$$;

CREATE FUNCTION statement() RETURNS SETOF balances LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM staff WHERE login=session_user AND duties && ARRAY['finance','report','approve','desk']) THEN
    RAISE insufficient_privilege;
  END IF;
  RETURN QUERY SELECT b.* FROM balances b JOIN job j ON j.id=b.job_id WHERE j.state NOT IN ('cancelled','rejected') AND b.state<>'replaced';
END
$$;

-- Extended for Screen 1 Dashboard Calendar (title, room_title, accent_color, starts/ends)
CREATE FUNCTION agenda(from_day date DEFAULT NULL, to_day date DEFAULT NULL)
RETURNS TABLE(
  slot_key uuid, job_key uuid, title text, room_code text, room_title text,
  accent_color text, starts timestamptz, ends timestamptz, period tstzrange, job_state text
) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM staff WHERE login=session_user AND duties && ARRAY['desk','approve','report']) THEN
    RAISE insufficient_privilege;
  END IF;
  RETURN QUERY
  SELECT s.id, s.job_id, coalesce(j.title::text, s.purpose::text), s.room_code::text, r.title::text,
         r.accent_color, s.starts, s.ends, s.occupied, coalesce(j.state, 'blocked')
  FROM slot s
  JOIN room r ON r.code=s.room_code
  LEFT JOIN job j ON j.id=s.job_id
  WHERE NOT s.released
    AND (from_day IS NULL OR s.ends >= from_day::timestamp AT TIME ZONE 'Asia/Bangkok')
    AND (to_day IS NULL OR s.starts < (to_day + 1)::timestamp AT TIME ZONE 'Asia/Bangkok')
  ORDER BY s.starts, s.id;
END
$$;

CREATE FUNCTION dossier(j uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM staff WHERE login=session_user AND duties && ARRAY['desk','approve']) THEN
    RAISE insufficient_privilege;
  END IF;
  RETURN (
    SELECT jsonb_build_object(
      'job', to_jsonb(x),
      'customer', to_jsonb(c),
      'contact', to_jsonb(p),
      'slots', (SELECT jsonb_agg(to_jsonb(s)) FROM slot s WHERE s.job_id=j),
      'quotes', (
        SELECT jsonb_agg(
          to_jsonb(q) || jsonb_build_object(
            'lines', (SELECT jsonb_agg(to_jsonb(l) ORDER BY pos) FROM line l WHERE l.quote_id=q.id),
            'totals', to_jsonb(b)
          ) ORDER BY q.rev
        ) FROM quote q JOIN balances b ON b.quote_id=q.id WHERE q.job_id=j
      ),
      'orders', (
        SELECT jsonb_agg(
          to_jsonb(e) || jsonb_build_object('tasks', (SELECT jsonb_agg(to_jsonb(t)) FROM task t WHERE t.eo_id=e.id))
          ORDER BY e.rev
        ) FROM eo e WHERE e.job_id=j
      )
    )
    FROM job x JOIN customer c ON c.id=x.customer_id JOIN contact p ON p.id=x.contact_id WHERE x.id=j
  );
END
$$;

CREATE FUNCTION directory() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  PERFORM guard('desk');
  RETURN jsonb_build_object(
    'contacts', (SELECT jsonb_agg(jsonb_build_object('contact_id', p.id, 'person', p.person, 'company', c.company, 'branch', c.branch)) FROM contact p JOIN customer c ON p.customer_id=c.id),
    'layouts', (SELECT jsonb_agg(to_jsonb(l) || jsonb_build_object('title', r.title, 'floor', r.floor, 'room_number', r.room_number, 'max', least(r.capacity, l.seats))) FROM layout l JOIN room r ON r.code=l.room_code WHERE r.enabled),
    'assets', (SELECT jsonb_agg(to_jsonb(a)) FROM asset a WHERE enabled),
    'ops', (SELECT jsonb_agg(login) FROM staff WHERE 'ops'=ANY(duties))
  );
END
$$;

CREATE FUNCTION release_block(s uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  PERFORM guard('approve');
  UPDATE slot SET released=true WHERE id=s AND job_id IS NULL AND NOT released;
  IF NOT FOUND THEN RAISE EXCEPTION 'not an active closure'; END IF;
END
$$;

-- ============================================================================
-- WEB APP FUNCTIONS (Screen 1 Holidays, Screen 2 New Booking, Screen 3 My Bookings, Screen 4 Manage Users)
-- ============================================================================
CREATE FUNCTION holidays_in(a date, b date)
RETURNS TABLE(day date, name text) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
  SELECT h.day, h.name::text FROM holiday h WHERE h.day BETWEEN a AND b ORDER BY h.day
$$;

-- Extended Screen 2 New Booking: supports all 13 form fields including Equipment multi-select & Other notes
CREATE FUNCTION request_room(
  r text, form text, n int, event_title text, dept text, reason text,
  a timestamptz, b timestamptz,
  tags text[] DEFAULT '{}',
  other_notes text DEFAULT NULL,
  coord_name text DEFAULT NULL,
  coord_phone text DEFAULT NULL,
  org_name text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE j uuid; s uuid; t text;
BEGIN
  IF a < now() OR a >= b THEN RAISE EXCEPTION 'check booking dates'; END IF;
  PERFORM FROM room x JOIN layout l ON x.code=l.room_code
  WHERE x.code=r AND x.self_service AND x.enabled AND l.style=form AND n BETWEEN 1 AND least(x.capacity, l.seats) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'room unavailable or capacity exceeded'; END IF;

  INSERT INTO job(ref, customer_id, contact_id, title, department, requester, coordinator_name, coordinator_phone, organization_name, notes)
  SELECT 'WEB-' || gen_random_uuid(), p.customer_id, p.id, event_title, dept, p.person,
         coalesce(nullif(btrim(coord_name),''), p.person),
         coalesce(nullif(btrim(coord_phone),''), p.phone),
         coalesce(nullif(btrim(org_name),''), cu.company),
         nullif(btrim(other_notes),'')
  FROM account_link m
  JOIN contact p ON p.id=m.contact_id
  JOIN customer cu ON cu.id=p.customer_id
  WHERE m.login=session_user AND m.enabled
  RETURNING id INTO STRICT j;

  INSERT INTO slot(job_id, room_code, style, people, purpose, starts, ends, occupied)
  VALUES (j, r, form, n, reason, a, b, tstzrange(a, b, '[)')) RETURNING id INTO s;

  FOR t IN SELECT unnest(coalesce(tags, ARRAY[]::text[])) ORDER BY 1 LOOP
    PERFORM FROM asset WHERE tag=t AND enabled FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'invalid asset'; END IF;
    INSERT INTO assignment(slot_id, tag, occupied) VALUES (s, t, tstzrange(a, b, '[)'));
  END LOOP;

  RETURN j;
END
$$;

-- Extended Screen 3 My Bookings History (includes room details, floor, room_number, thumbnail, purpose, people)
CREATE FUNCTION my_bookings()
RETURNS TABLE(
  reference text, event_name text, status text, room_code text, room_title text,
  floor text, room_number text, thumbnail_url text, purpose text, department text,
  people int, starts_at timestamptz, ends_at timestamptz, notes text
) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
  SELECT j.ref::text, j.title::text, j.state, s.room_code::text, r.title::text,
         r.floor, r.room_number, r.thumbnail_url, s.purpose::text, j.department,
         s.people, s.starts, s.ends, j.notes
  FROM job j
  JOIN account_link m ON j.applicant=m.login AND j.contact_id=m.contact_id
  JOIN slot s ON s.job_id=j.id
  JOIN room r ON r.code=s.room_code
  WHERE m.enabled AND m.login=session_user
  ORDER BY s.starts DESC
$$;

CREATE FUNCTION available_rooms()
RETURNS TABLE(
  room_code text, room_title text, floor text, room_number text,
  thumbnail_url text, accent_color text, layout_name text, capacity int
) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
  SELECT r.code::text, r.title::text, r.floor, r.room_number, r.thumbnail_url, r.accent_color,
         l.style::text, least(l.seats, r.capacity)
  FROM room r JOIN layout l ON r.code=l.room_code
  WHERE r.enabled AND r.self_service
    AND EXISTS (SELECT FROM account_link WHERE login=session_user AND enabled)
$$;

CREATE FUNCTION busy_periods(a date)
RETURNS TABLE(room_name text, period tstzrange)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
  SELECT s.room_code::text, s.occupied
  FROM slot s JOIN room r ON r.code=s.room_code
  WHERE NOT s.released AND r.enabled AND r.self_service
    AND s.occupied && tstzrange(a::timestamp AT TIME ZONE 'Asia/Bangkok', (a+1)::timestamp AT TIME ZONE 'Asia/Bangkok', '[)')
    AND EXISTS (SELECT FROM account_link WHERE login=session_user AND enabled)
$$;

-- Screen 4 Manage users CRUD (Admin duty)
CREATE FUNCTION list_users(search text DEFAULT NULL, filter_status text DEFAULT NULL)
RETURNS SETOF app_user LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  PERFORM guard('approve');
  RETURN QUERY
  SELECT * FROM app_user u
  WHERE (filter_status IS NULL OR filter_status='All' OR u.status=filter_status)
    AND (search IS NULL OR btrim(search)='' OR u.full_name ILIKE '%' || search || '%' OR u.email ILIKE '%' || search || '%')
  ORDER BY u.created_at DESC, u.full_name;
END
$$;

CREATE FUNCTION upsert_user(
  user_id uuid, p_name text, p_email text, p_role text, p_status text, p_color text DEFAULT '#1A0058'
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
DECLARE uid uuid;
BEGIN
  PERFORM guard('approve');
  IF user_id IS NULL THEN
    INSERT INTO app_user(full_name, email, role, status, avatar_color)
    VALUES (p_name, lower(btrim(p_email)), p_role, p_status, coalesce(nullif(btrim(p_color),''), '#1A0058'))
    RETURNING id INTO uid;
  ELSE
    UPDATE app_user
    SET full_name=p_name, email=lower(btrim(p_email)), role=p_role, status=p_status,
        avatar_color=coalesce(nullif(btrim(p_color),''), avatar_color), updated_at=now()
    WHERE id=user_id
    RETURNING id INTO STRICT uid;
  END IF;
  RETURN uid;
END
$$;

CREATE FUNCTION delete_user(user_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,meeting,pg_temp AS $$
BEGIN
  PERFORM guard('approve');
  DELETE FROM app_user WHERE id=user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'user not found'; END IF;
END
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA meeting FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA meeting FROM PUBLIC;

-- ============================================================================
-- SCHEMA: bridge (Excel archive, mail outbox, Screen 5 Room Utilization Report)
-- ============================================================================
CREATE SCHEMA bridge;
REVOKE ALL ON SCHEMA bridge FROM PUBLIC;
SET LOCAL search_path=bridge,pg_catalog;

CREATE TABLE archive (
  digest text PRIMARY KEY CHECK (digest ~ '^[a-f0-9]{64}$'),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object'),
  issues text[] NOT NULL,
  accepted boolean NOT NULL,
  imported_by name DEFAULT session_user,
  imported_at timestamptz DEFAULT now(),
  CHECK (NOT accepted OR cardinality(issues)=0)
);
CREATE UNIQUE INDEX unique_accepted ON archive((payload->>'number')) WHERE accepted;

CREATE TABLE outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject text NOT NULL,
  detail text NOT NULL,
  attempts int DEFAULT 0 NOT NULL,
  retry timestamptz DEFAULT now(),
  lease uuid,
  sent timestamptz,
  failure text,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX due_mail ON outbox(retry) WHERE sent IS NULL AND attempts<5;

-- Extended: tracks PDF vs Excel export format (Screen 5)
CREATE TABLE exports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor name DEFAULT session_user,
  format text NOT NULL DEFAULT 'excel' CHECK (format IN ('pdf','excel')),
  from_day date NOT NULL,
  to_day date NOT NULL,
  requested timestamptz DEFAULT now()
);

CREATE FUNCTION enqueue() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,bridge,pg_temp AS $$
DECLARE v jsonb := to_jsonb(NEW);
BEGIN
  INSERT INTO outbox(subject, detail) VALUES (
    CASE tg_table_name
      WHEN 'job' THEN 'การจอง'
      WHEN 'eo' THEN 'เผยแพร่ใบ EO'
      WHEN 'quote' THEN 'ใบเสนอราคา'
      WHEN 'cash' THEN 'รายการการเงิน'
      ELSE 'นำเข้า Excel'
    END,
    concat_ws(
      ' · ',
      coalesce(v->>'doc_no', v->>'ref', left(v->>'digest', 12)),
      v->>'state',
      CASE WHEN v ? 'rev' THEN 'ฉบับ ' || (v->>'rev') END,
      CASE WHEN v ? 'accepted' THEN CASE WHEN (v->>'accepted')::boolean THEN 'เข้าคลังแล้ว' ELSE 'รอตรวจสอบ' END END
    )
  );
  RETURN NULL;
END
$$;

CREATE TRIGGER mail_job AFTER INSERT OR UPDATE OF state ON meeting.job FOR EACH ROW EXECUTE FUNCTION enqueue();
CREATE TRIGGER mail_quote AFTER INSERT OR UPDATE OF state ON meeting.quote FOR EACH ROW EXECUTE FUNCTION enqueue();
CREATE TRIGGER mail_cash AFTER INSERT ON meeting.cash FOR EACH ROW EXECUTE FUNCTION enqueue();
CREATE TRIGGER mail_eo AFTER INSERT ON meeting.eo FOR EACH ROW EXECUTE FUNCTION enqueue();
CREATE TRIGGER mail_import AFTER INSERT ON archive FOR EACH ROW EXECUTE FUNCTION enqueue();

CREATE FUNCTION ingest(h text, p jsonb, errors text[]) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,bridge,pg_temp AS $$
DECLARE ok boolean;
BEGIN
  PERFORM meeting.guard('desk');
  IF nullif(trim(p->>'number'),'') IS NULL THEN errors := array_append(errors, 'missing document number'); END IF;
  ok := cardinality(errors)=0;
  INSERT INTO archive(digest, payload, issues, accepted) VALUES (h, p, errors, ok) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN
    IF EXISTS (SELECT FROM archive WHERE digest=h) THEN RETURN 'duplicate file'; END IF;
    INSERT INTO archive(digest, payload, issues, accepted)
    VALUES (h, p, array_append(errors, 'duplicate document'), false) ON CONFLICT DO NOTHING;
    RETURN 'duplicate document - review';
  END IF;
  RETURN CASE WHEN ok THEN 'archived' ELSE 'review' END;
END
$$;

CREATE FUNCTION claim() RETURNS TABLE(key bigint, token uuid, topic text, body text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,bridge,pg_temp AS $$
  UPDATE outbox SET lease=gen_random_uuid(), attempts=attempts+1, retry=now()+interval '10 minutes'
  WHERE id=(SELECT id FROM outbox WHERE sent IS NULL AND attempts<5 AND retry<=now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
  RETURNING id, lease, subject, detail
$$;

CREATE FUNCTION finish(k bigint, t uuid, error_code text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,bridge,pg_temp AS $$
  UPDATE outbox
  SET sent=CASE WHEN error_code IS NULL THEN now() END,
      failure=left(error_code, 80),
      lease=NULL,
      retry=now() + interval '5 minutes' * attempts
  WHERE id=k AND lease=t AND sent IS NULL
$$;

-- All non-cancelled/non-rejected bookings (for แนวโน้มการจอง (ทั้งหมด))
CREATE VIEW all_events AS
  SELECT (s.starts AT TIME ZONE 'Asia/Bangkok')::date AS day,
         j.ref::text AS ref, j.title::text AS title, j.department,
         s.room_code::text AS room, r.title::text AS room_title, r.accent_color,
         s.style::text AS style, s.people,
         round(extract(epoch FROM s.ends - s.starts)/3600, 2) AS hours,
         j.state,
         to_char(s.starts AT TIME ZONE 'Asia/Bangkok', 'HH24:MI') AS start_time,
         to_char(s.ends AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI') AS end_time
  FROM meeting.slot s
  JOIN meeting.job j ON s.job_id=j.id
  JOIN meeting.room r ON r.code=s.room_code
  WHERE NOT s.released AND j.state IN ('pending','approved','done');

-- Confirmed bookings only (for แนวโน้มการจอง (ยืนยันแล้ว) & original reports)
CREATE VIEW events AS
  SELECT day, ref, title, department, room, style, people, hours, state, start_time, end_time
  FROM all_events
  WHERE state IN ('approved','done');

-- Upgraded Screen 5 stats: KPIs, total vs confirmed trends, 0-100% room utilization, plus legacy keys
CREATE FUNCTION stats(a date, b date, export_format text DEFAULT 'excel')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,bridge,pg_temp AS $$
DECLARE
  result jsonb;
  working_days int;
BEGIN
  PERFORM meeting.guard('report');
  IF a > b OR b - a > 366 THEN RAISE EXCEPTION 'invalid period'; END IF;
  INSERT INTO exports(format, from_day, to_day) VALUES (export_format, a, b);

  SELECT count(*)::int INTO working_days
  FROM generate_series(a, b, interval '1 day') g(d)
  WHERE extract(isodow FROM g.d) <= 5
    AND NOT EXISTS (SELECT FROM meeting.holiday h WHERE h.day=g.d::date);
  working_days := greatest(working_days, 1);

  WITH
    e_all AS (SELECT * FROM all_events WHERE day BETWEEN a AND b),
    e_ok  AS (SELECT * FROM e_all WHERE state IN ('approved','done')),
    room_util AS (
      SELECT r.code::text AS room_code,
             r.title::text AS room_title,
             r.accent_color,
             count(e.ref)::int AS bookings,
             coalesce(sum(e.hours), 0)::numeric(10,2) AS hours,
             (working_days * r.daily_hours)::numeric(10,2) AS available_hours,
             least(100, round(coalesce(sum(e.hours), 0) * 100.0 / (working_days * r.daily_hours), 1)) AS utilization_pct
      FROM meeting.room r
      LEFT JOIN e_ok e ON e.room=r.code
      WHERE r.enabled
      GROUP BY r.code, r.title, r.accent_color, r.daily_hours
    )
  SELECT jsonb_build_object(
    'summary', jsonb_build_object(
      'total_bookings', (SELECT count(DISTINCT ref) FROM e_all),
      'confirmed_bookings', (SELECT count(DISTINCT ref) FROM e_ok),
      'overall_utilization_pct', coalesce((SELECT round(avg(utilization_pct), 1) FROM room_util), 0)
    ),
    'trend_all', (
      SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.day), '[]'::jsonb)
      FROM (SELECT day, count(*) AS bookings FROM e_all GROUP BY day) t
    ),
    'trend_confirmed', (
      SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.day), '[]'::jsonb)
      FROM (SELECT day, count(*) AS bookings FROM e_ok GROUP BY day) t
    ),
    'room_utilization', (
      SELECT coalesce(jsonb_agg(to_jsonb(ru) ORDER BY ru.utilization_pct DESC, ru.room_code), '[]'::jsonb)
      FROM room_util ru
    ),
    'events', (SELECT coalesce(jsonb_agg(jsonb_build_array(day, ref, title, department, room, style, people, start_time, end_time, hours, state) ORDER BY day, start_time), '[]'::jsonb) FROM e_ok),
    'rooms', (SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.hours DESC), '[]'::jsonb) FROM (SELECT room, count(DISTINCT ref) AS jobs, count(*) AS slots, sum(people) AS people, sum(hours) AS hours FROM e_ok GROUP BY room) r),
    'monthly', (SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.month), '[]'::jsonb) FROM (SELECT to_char(day,'YYYY-MM') AS month, count(DISTINCT ref) AS jobs, count(*) AS slots, sum(people) AS people, sum(hours) AS hours FROM e_ok GROUP BY 1) m),
    'money', (
      SELECT coalesce(jsonb_agg(jsonb_build_array(q.issued, q.doc_no, q.rev, j.ref, z.subtotal, z.discount, z.total, z.deposit_due, z.net_received, z.outstanding) ORDER BY q.issued), '[]'::jsonb)
      FROM meeting.balances z JOIN meeting.quote q ON q.id=z.quote_id JOIN meeting.job j ON j.id=q.job_id
      WHERE q.state='accepted' AND j.state NOT IN ('cancelled','rejected') AND q.issued BETWEEN a AND b
    ),
    'cash', (
      SELECT coalesce(jsonb_agg(jsonb_build_array((c.paid_at AT TIME ZONE 'Asia/Bangkok')::date, q.doc_no, CASE WHEN c.refund_of IS NULL THEN c.amount ELSE 0 END, CASE WHEN c.refund_of IS NULL THEN 0 ELSE c.amount END) ORDER BY c.paid_at), '[]'::jsonb)
      FROM meeting.cash c JOIN meeting.quote q ON c.quote_id=q.id
      WHERE (c.paid_at AT TIME ZONE 'Asia/Bangkok')::date BETWEEN a AND b
    ),
    'archive', (
      SELECT coalesce(jsonb_agg(jsonb_build_array(payload->>'date', payload->>'number', payload->>'event', payload->>'room', payload->'people', payload->'total') ORDER BY payload->>'date'), '[]'::jsonb)
      FROM archive WHERE accepted AND payload->>'date' BETWEEN to_char(a,'YYYY-MM-DD') AND to_char(b,'YYYY-MM-DD')
    )
  ) INTO result;
  RETURN result;
END
$$;

CREATE FUNCTION queue_status() RETURNS TABLE(pending bigint, exhausted bigint)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,bridge,pg_temp AS $$
  SELECT count(*) FILTER (WHERE attempts<5), count(*) FILTER (WHERE attempts>=5) FROM outbox WHERE sent IS NULL
$$;

CREATE FUNCTION review_list() RETURNS TABLE(file_hash text, doc text, problems text[], loaded timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,bridge,pg_temp AS $$
BEGIN
  PERFORM meeting.guard('desk');
  RETURN QUERY SELECT digest, payload->>'number', issues, imported_at FROM archive WHERE NOT accepted ORDER BY imported_at DESC;
END
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA bridge FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA bridge FROM PUBLIC;

-- ============================================================================
-- ROLES & GRANTS
-- ============================================================================
RESET ROLE;
CREATE ROLE mt_staff NOLOGIN;
CREATE ROLE mt_user NOLOGIN;
CREATE ROLE mt_mail NOLOGIN;

GRANT CONNECT ON DATABASE meeting_project TO mt_staff, mt_user, mt_mail;
GRANT USAGE ON SCHEMA meeting TO mt_staff, mt_user;
GRANT USAGE ON SCHEMA bridge TO mt_staff, mt_mail;

GRANT EXECUTE ON FUNCTION
  meeting.my_bookings(),
  meeting.request_room(text,text,int,text,text,text,timestamptz,timestamptz,text[],text,text,text,text),
  meeting.available_rooms(),
  meeting.busy_periods(date),
  meeting.holidays_in(date,date)
TO mt_user;

GRANT EXECUTE ON FUNCTION
  bridge.claim(),
  bridge.finish(bigint,uuid,text),
  bridge.queue_status()
TO mt_mail;

GRANT EXECUTE ON FUNCTION
  bridge.ingest(text,jsonb,text[]),
  bridge.stats(date,date,text),
  bridge.review_list()
TO mt_staff;

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN
    SELECT oid::regprocedure FROM pg_proc
    WHERE pronamespace='meeting'::regnamespace
      AND proname IN (
        'new_customer','new_job','add_slot','decide','issue','accept_quote','post_cash',
        'publish','mark_task','my_tasks','statement','agenda','dossier','directory',
        'add_contact','release_block','holidays_in','list_users','upsert_user','delete_user'
      )
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO mt_staff', f);
  END LOOP;
END
$$;

COMMIT;

SELECT schemaname, count(*) AS tables
FROM pg_tables
WHERE schemaname IN ('meeting','bridge')
GROUP BY schemaname
ORDER BY schemaname;
