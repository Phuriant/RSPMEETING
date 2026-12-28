BEGIN;

ALTER TABLE meeting.room ADD COLUMN IF NOT EXISTS description text;

-- ข้อมูลห้องทั้งหมด 17 ห้อง พร้อมชั้นและสีประจำห้องสำหรับปฏิทิน/รายงาน
INSERT INTO meeting.room (code, title, floor, room_number, accent_color, capacity, enabled, self_service, description)
VALUES
 ('SEA_SUN','ห้องประชุม SEA SUN','LG',NULL,'#0284C7',1,true,false,
  'พื้นที่ให้บริการห้องประชุมสัมมนาขนาดใหญ่ สามารถปรับเปลี่ยนรูปแบบการจัดห้องประชุมได้ตามความต้องการ พร้อมระบบเครื่องเสียง Projector และอุปกรณ์อำนวยความสะดวก'),
 ('SCIENCE_STONE','ห้องประชุม SCIENCE STONE','LG',NULL,'#1A0058',1,true,false,
  'พื้นที่ให้บริการห้องประชุมสัมมนาขนาดกลาง อยู่ในรูปแบบการจัดห้องแบบ U-shape พร้อมระบบเครื่องเสียง Projector และอุปกรณ์อำนวยความสะดวกที่ครบครันและทันสมัย'),
 ('SPARK','ห้องประชุม SPARK','LG',NULL,'#EA580C',1,true,false,
  'พื้นที่ให้บริการห้องประชุมสัมมนาขนาดกลาง สามารถปรับเปลี่ยนรูปแบบการจัดห้องประชุมได้ตามความต้องการ พร้อมระบบเครื่องเสียง Projector และอุปกรณ์อำนวยความสะดวก'),
 ('SKY_BLUE','ห้องประชุม SKY BLUE (Auditorium)','LG',NULL,'#2563EB',1,true,false,
  'รูปแบบการจัดห้อง Theatre Style เหมาะสำหรับประชุมสัมมนา หรือ กิจกรรมอบรมวิชาการ พร้อมเครื่องฉาย Projector พร้อมด้วยระบบแสง สี เสียง เต็มรูปแบบ'),
 ('HALL_LG','พื้นที่โถงชั้น LG','LG',NULL,'#6D28D9',1,true,false,'พื้นที่โถงกลาง Foyer ชั้น LG ขนาดพื้นที่ 600 ตารางเมตร'),

 ('IDEA_TANK','IDEA TANK','ชั้น G',NULL,'#D97706',1,true,false,'ลาน Co-working Space'),
 ('HALL_G','พื้นที่โถงด้านหน้าชั้น G','ชั้น G',NULL,'#B45309',1,true,false,'พื้นที่ว่างขนาด 500 ตารางเมตร'),

 ('A105','ห้องประชุม A-105','ชั้น 1','A-105','#0D9488',40,true,true,
  'เหมาะสำหรับงานประชุมแบบ Workshop ขนาดย่อม ความจุ 40 ท่าน'),
 ('A106','ห้องประชุม A-106 Innovation','ชั้น 1','A-106','#16A34A',20,true,true,
  'บริการพื้นที่ห้องประชุมขนาดเล็กพร้อมทีวี ขนาด 55" และสาย HDMI ไว้บริการ เหมาะสำหรับการประชุมหารือกลุ่มย่อยจำนวน 5-20 คน'),
 ('A107','ห้องประชุม A-107 Intelligent','ชั้น 1','A-107','#059669',20,true,true,
  'บริการพื้นที่ห้องประชุมขนาดเล็กพร้อมทีวี ขนาด 55" และสาย HDMI ไว้บริการ เหมาะสำหรับการประชุมหารือกลุ่มย่อยจำนวน 5-20 คน'),
 ('A137','A-137 ห้องประชุมสำหรับผู้ประกอบการภายในตึก','ชั้น 1','A-137','#4F46E5',1,true,false,NULL),
 ('A138','A-138 ห้องประชุมสำหรับผู้ประกอบการภายในตึก','ชั้น 1','A-138','#7C3AED',1,true,false,NULL),

 ('A205','ห้องประชุม A-205 Inspiration','ชั้น 2','A-205','#DB2777',20,true,true,
  'บริการพื้นที่ห้องประชุมขนาดเล็กพร้อมทีวี ขนาด 55" และสาย HDMI ไว้บริการ เหมาะสำหรับการประชุมหารือกลุ่มย่อยจำนวน 5-20 คน'),
 ('A206','ห้องประชุม A-206 Invention','ชั้น 2','A-206','#E11D48',20,true,true,
  'บริการพื้นที่ห้องประชุมขนาดเล็กพร้อมทีวี ขนาด 55" และสาย HDMI ไว้บริการ เหมาะสำหรับการประชุมหารือกลุ่มย่อยจำนวน 5-20 คน'),
 ('A231','A-231 ห้องประชุมสำหรับผู้ประกอบการภายในตึก','ชั้น 2','A-231','#9333EA',1,true,false,'ห้องประชุมชั้น 2 ให้กับผู้ประกอบการ'),

 ('DINING_F3','ห้องทานอาหารชั้น 3','ชั้น 3',NULL,'#DC2626',50,true,false,'ห้องทานอาหาร จุคนได้ 50 คน'),
 ('ROOFTOP','ดาดฟ้า','ชั้น 3',NULL,'#0891B2',1,true,false,NULL)
ON CONFLICT (code) DO UPDATE SET
  floor = EXCLUDED.floor,
  accent_color = EXCLUDED.accent_color,
  description = EXCLUDED.description,
  enabled = EXCLUDED.enabled;

-- Ensure every room has at least one layout for booking
INSERT INTO meeting.layout (room_code, style, seats)
SELECT code,
       CASE code
         WHEN 'SCIENCE_STONE' THEN 'U-Shape'
         WHEN 'SKY_BLUE' THEN 'Theater'
         WHEN 'DINING_F3' THEN 'Banquet'
         ELSE 'Boardroom'
       END,
       greatest(capacity, 1)
FROM meeting.room
ON CONFLICT (room_code, style) DO NOTHING;

COMMIT;
