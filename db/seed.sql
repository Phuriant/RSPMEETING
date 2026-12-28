-- Sample seed data for Meeting Room – Workspace for admins (Web App + Excel Quotation/EO)
-- Run as meeting_owner after db/schema.sql:
--   psql -d meeting_project -v ON_ERROR_STOP=1 -f db/seed.sql
\set ON_ERROR_STOP on
SET search_path=meeting,pg_catalog;

BEGIN;

-- 1. Thai Holidays (Screen 1 Calendar)
INSERT INTO holiday(day, name) VALUES
  ('2026-01-01', 'วันขึ้นปีใหม่')
ON CONFLICT (day) DO NOTHING;

-- 2. Rooms (Excel SCIENCE STONE + Web App rooms)
INSERT INTO room(code, title, floor, room_number, accent_color, capacity, daily_hours, enabled, self_service) VALUES
  ('SCIENCE_STONE', 'SCIENCE STONE (ไซน์ สโตน)', 'Floor 2', 'Room 201', '#1A0058', 30, 9.00, true, true),
  ('SAPPHIRE',      'Grand Sapphire Hall',       'Floor 5', 'Room 501', '#2563EB', 40, 9.00, true, true),
  ('ORCHID',        'Orchid Executive',          'Floor 4', 'Room 402', '#7C3AED', 16, 9.00, true, true),
  ('LOTUS',         'Lotus Studio',              'Floor 3', 'Room 305', '#0D9488', 12, 9.00, true, true),
  ('SKYLINE',       'Skyline Boardroom',         'Floor 8', 'Room 801', '#EA580C', 24, 9.00, true, true),
  ('JASMINE',       'Jasmine Pod',               'Floor 2', 'Room 204', '#DB2777',  8, 9.00, true, true),
  ('EMERALD',       'Emerald Auditorium',        'Floor 6', 'Room 601', '#16A34A', 60, 9.00, true, false)
ON CONFLICT (code) DO NOTHING;

-- 3. Table Setting Styles (Excel ใบ EO + Web App Screen 2)
INSERT INTO layout(room_code, style, seats) VALUES
  ('SCIENCE_STONE', 'U-Shape',   20),
  ('SCIENCE_STONE', 'Classroom', 24),
  ('SCIENCE_STONE', 'Boardroom', 16),
  ('SAPPHIRE',      'Boardroom', 30),
  ('SAPPHIRE',      'Theater',   40),
  ('ORCHID',        'U-Shape',   14),
  ('ORCHID',        'Boardroom', 16),
  ('LOTUS',         'Classroom', 12),
  ('SKYLINE',       'Boardroom', 24),
  ('JASMINE',       'Boardroom',  8),
  ('EMERALD',       'Theater',   60),
  ('EMERALD',       'Banquet',   48)
ON CONFLICT (room_code, style) DO NOTHING;

-- 4. Equipment / Assets (Excel ใบ EO rows 39-44 + Web App Screen 2)
INSERT INTO asset(tag, title) VALUES
  ('TV_55',           'ทีวี 55 นิ้ว'),
  ('POINTER_01',      'พ้อยเตอร์'),
  ('NOTEBOOK_01',     'โน้ตบุค'),
  ('CAM_LOGITECH',    'กล้อง Logitech'),
  ('MIC_WIRELESS_01', 'ไมค์ลอย'),
  ('MIC_DESK_01',     'ไมค์ตั้งโต๊ะ'),
  ('OFFICE_SUPPLY',   'อุปกรณ์สำนักงาน'),
  ('SWITCHER_5CH',    '5 Channel Switching'),
  ('POWER_STRIP',     'ปลั๊กพ่วง'),
  ('HDMI_CABLE',      'สาย HDMI'),
  ('LAN_CABLE',       'Lan cable'),
  ('TRIPOD',          'ขาตั้งกล้อง'),
  ('PODIUM',          'โพเดี้ยม'),
  ('FLIPCHART',       'Flipchart'),
  ('PROOF_PAPER',     'กระดาษพรู้ฟ'),
  ('ACRYLIC_TRI',     'อะคริลิค 3 เหลี่ยม'),
  ('ACRYLIC_A4',      'อะคริลิค A4'),
  ('ACRYLIC_A5',      'อะคริลิค A5'),
  ('REPORT_FOLDER',   'แฟ้มกล่าวรายงาน'),
  ('WHITEBOARD',      'กระดาน Whiteboard'),
  ('WHITEBOARD_PEN',  'ปากกา Whiteboard'),
  ('ROUND_HIGH_TBL',  'โต๊ะทรงสูงหัวกลม'),
  ('STUDIO_STOOL',    'เก้าอี้สูง (Studio)'),
  ('PROJECTOR_01',    'Projector'),
  ('VIDEO_CONF',      'Video Conference')
ON CONFLICT (tag) DO NOTHING;

-- 5. Initial Web Users (Screen 4 Manage users & Sidebar Profile)
INSERT INTO app_user(full_name, email, role, status, avatar_color) VALUES
  ('Fedir Davydov',       'fedir.davydov@meetspace.io', 'Admin', 'Active',  '#1A0058'),
  ('Siriporn Kanjana',    'siriporn.k@meetspace.io',    'Admin', 'Active',  '#2563EB'),
  ('Nattapong Srisai',    'nattapong.s@meetspace.io',   'User',  'Active',  '#7C3AED'),
  ('Ploychompoo Wattana', 'ploy.w@meetspace.io',        'User',  'Invited', '#DB2777'),
  ('Kittisak Phanich',    'kittisak.p@meetspace.io',    'User',  'Pending', '#EA580C')
ON CONFLICT (email) DO NOTHING;

-- 6. Sample Customer & Contact from Excel ใบเสนอราคา 69-12-001
WITH c AS (
  INSERT INTO customer(company, branch, tax_id, address)
  VALUES (
    'บริษัท ไทม์ คอนซัลติ้ง จำกัด',
    'สำนักงานใหญ่',
    '0105556076323',
    'เลขที่ 944 อาคารมิตรทาวน์ ออฟฟิศ ทาวเวอร์ โครงการสามย่านมิตรทาวน์ ห้อง 1101-1102 ชั้น 11 ถนนพระราม 4 แขวงวังใหม่ เขตปทุมวัน กรุงเทพมหานคร 10330'
  )
  ON CONFLICT DO NOTHING
  RETURNING id
)
INSERT INTO contact(customer_id, person, phone, email)
SELECT id, 'สุชญา จตุรภูมิทรัพย์', '0811378070', 'suchaya.c@timeconsulting.co.th'
FROM c;

COMMIT;
