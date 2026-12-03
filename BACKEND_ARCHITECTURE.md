# สถาปัตยกรรมระบบส่วนหลังและแบบจำลองข้อมูล (Backend Architecture & Data Model)
**ระบบสวัสดิการออมทรัพย์กลุ่มครูปราสาท**

เอกสารฉบับนี้ออกแบบสถาปัตยกรรม Backend และ Database ใหม่ทั้งหมดในฐานะ Senior Software Architect และ Senior Backend Engineer โดยยึดหลัก **"Event-Driven Monthly Calculation"** เพื่อแก้ปัญหาการแก้ไขข้อมูลย้อนหลัง รองรับการสร้างใบเรียกเก็บรายเดือนอัตโนมัติ และคงการทำงานของ Frontend ปัจจุบันไว้ 100% (ไม่มีการเพิ่มเมนู หรือเปลี่ยน UX/UI)

---

## 1. Backend Architecture

ระบบออกแบบด้วยแนวคิด **N-Tier Architecture** ผสมผสานกับ **Event-Driven / Snapshot Pattern** เพื่อให้มั่นใจว่าข้อมูลในอดีต (Snapshot) จะไม่ถูกกระทบจากการแก้ไขในปัจจุบัน

*   **API Layer (Controller):**
    *   ทำหน้าที่รับ Request แบบ REST API จาก Frontend ปัจจุบัน
    *   จัดการ Request Validation และ Authentication / Authorization
*   **Service Layer (Business Logic):**
    *   `MonthlyCycleService`: ควบคุมวงจรชีวิตของรอบเดือน (เปิดรอบ, ยืนยัน, ปิดรอบ)
    *   `BillingService`: รวบรวมข้อมูลใบเรียกเก็บรายโรงเรียน (School Billing Engine) เพื่อให้ Frontend ดึงไปสร้าง PDF
    *   `MemberService`: จัดการทะเบียนสมาชิก และสร้าง Event การเปลี่ยนแปลง
    *   `AccountingService`: จัดการบัญชีรายรับ-รายจ่าย (Income/Expense) และบัญชีทุนดำเนินการ (Operating Capital)
*   **Calculation Engine Layer (Core Logic):**
    *   `LoanEngine`: คำนวณดอกเบี้ย เงินต้นคงเหลือ และงวดชำระอัตโนมัติจาก `loan_contracts`
    *   `ShareEngine`: คำนวณยอดหุ้นสะสมรายเดือน และคำนวณการบังคับใช้ Event (เพิ่ม/ลดหุ้น) ตาม `effective_month`
    *   `DividendEngine`: คำนวณเงินปันผลหุ้นและเงินเฉลี่ยคืน พร้อมจัดการการจ่ายเงิน (หักเข้าหุ้น หรือ จ่ายสด)
*   **Repository Layer:**
    *   ทำหน้าที่เป็น Data Access Layer จัดการการเชื่อมต่อฐานข้อมูล (เช่น Prisma ORM)

---

## 2. Database Design (PostgreSQL / Relational DB)

ฐานข้อมูลออกแบบแบบ Relational Schema (ER Diagram Concept) โดยใช้ Snapshot Pattern ข้อมูลถูกเก็บเป็น Immutable ในระดับ Transaction รายเดือน

### Master Data (ข้อมูลคงที่)
**1. `schools` (ตารางโรงเรียน)**
*   `id` (PK, Integer, Auto Increment)
*   `name` (Varchar, Unique) - ค่าคงที่ 9 โรงเรียน เช่น "ศูนย์วิชาการกลุ่ม", "โรงเรียนนิคมสร้างตนเอง 2"

**2. `settings` (การตั้งค่าระบบ)**
*   `key` (PK, Varchar) - เช่น `emergency_loan_rate`, `president_name`
*   `value` (JSONB) - ข้อมูลค่าตั้งต้นต่างๆ

### Core Business Entities
**3. `members` (ทะเบียนสมาชิก)**
*   `id` (PK, UUID)
*   `member_code` (Varchar, Unique) - รหัสสมาชิก
*   `name` (Varchar)
*   `school_id` (FK -> schools.id)
*   `employment_type` (Varchar) - (`civil_servant`, `gov_employee`)
*   `status` (Varchar) - (`ACTIVE`, `RESIGNED`, `RETIRED`)
*   `base_monthly_share` (Decimal) - ยอดส่งหุ้นรายเดือนตั้งต้น (อัปเดตจาก Event)
*   `created_at` (Timestamp)

**4. `monthly_cycles` (รอบบิลรายเดือน)**
*   `id` (PK, Varchar) - เช่น "2024-10" (YYYY-MM)
*   `year` (Integer)
*   `month` (Integer)
*   `status` (Varchar) - (`DRAFT`, `ACTIVE`, `CLOSED`)
*   `opened_at` (Timestamp)
*   `closed_at` (Timestamp)

### Snapshots & Transactions (ข้อมูลที่ไม่เปลี่ยนย้อนหลัง)
**5. `member_monthly_records` (Snapshot / บิลรายเดือนของสมาชิก)**
*   `id` (PK, UUID)
*   `cycle_id` (FK -> monthly_cycles.id)
*   `member_id` (FK -> members.id)
*   `school_id` (FK -> schools.id) - เพื่อประสิทธิภาพการ Query ใบเรียกเก็บรายโรงเรียน
*   `share_accumulated_prev` (Decimal) - หุ้นสะสมยกมา
*   `share_monthly_billed` (Decimal) - ยอดเรียกเก็บหุ้นเดือนนี้
*   `loan_emergency_principal_billed` (Decimal) - เรียกเก็บต้นฉุกเฉิน
*   `loan_emergency_interest_billed` (Decimal) - เรียกเก็บดอกเบี้ยฉุกเฉิน
*   `loan_normal_principal_billed` (Decimal) - เรียกเก็บต้นสามัญ
*   `loan_normal_interest_billed` (Decimal) - เรียกเก็บดอกเบี้ยสามัญ
*   `fee_billed` (Decimal) - ค่าธรรมเนียม
*   `total_billed` (Decimal) - ยอดเรียกเก็บรวมสุทธิ
*   `status` (Varchar) - (`PENDING`, `PAID`)

**6. `loan_contracts` (สัญญาเงินกู้)**
*   `id` (PK, UUID)
*   `member_id` (FK -> members.id)
*   `loan_type` (Varchar) - (`NORMAL`, `EMERGENCY`)
*   `principal_amount` (Decimal) - วงเงินกู้ที่อนุมัติ
*   `interest_rate` (Decimal) - อัตราดอกเบี้ย ณ วันทำสัญญา
*   `status` (Varchar) - (`ACTIVE`, `CLOSED`, `DEFAULTED`)
*   `created_at` (Timestamp)

**7. `loan_transactions` (ความเคลื่อนไหวเงินกู้)**
*   `id` (PK, UUID)
*   `contract_id` (FK -> loan_contracts.id)
*   `cycle_id` (FK -> monthly_cycles.id, Nullable)
*   `transaction_type` (Varchar) - (`DISBURSE`, `REPAYMENT_MONTHLY`, `PAYOFF_EARLY`)
*   `principal_paid` (Decimal)
*   `interest_paid` (Decimal)
*   `balance_after` (Decimal)
*   `created_at` (Timestamp)

**8. `member_events` (ระบบ Event การเปลี่ยนแปลง)**
*   `id` (PK, UUID)
*   `member_id` (FK -> members.id)
*   `event_type` (Varchar) - (`CHANGE_SHARE`, `RESIGN`)
*   `effective_cycle_id` (FK -> monthly_cycles.id)
*   `payload` (JSONB) - เช่น `{"old_share": 500, "new_share": 1000}`
*   `is_processed` (Boolean) - สถานะการนำไปคำนวณ

**9. `dividend_records` (ประวัติปันผลและเฉลี่ยคืน)**
*   `id` (PK, UUID)
*   `cycle_id` (FK -> monthly_cycles.id) - รอบเดือนที่ทำการปันผล (เช่น ปลายปี)
*   `member_id` (FK -> members.id)
*   `dividend_amount` (Decimal) - ยอดปันผลจากหุ้น
*   `average_return_amount` (Decimal) - ยอดเฉลี่ยคืนจากดอกเบี้ยกู้
*   `payment_method` (Varchar) - (`REINVEST` หักเข้าหุ้น, `CASH` จ่ายสด)
*   `created_at` (Timestamp)

**10. `income_expense_transactions` (บัญชีรายรับ-รายจ่าย)**
*   `id` (PK, UUID)
*   `cycle_id` (FK -> monthly_cycles.id)
*   `date` (Date)
*   `description` (Varchar)
*   `income` (Decimal)
*   `expense` (Decimal)

**11. `operating_capital_transactions` (บัญชีทุนดำเนินการ)**
*   `id` (PK, UUID)
*   `cycle_id` (FK -> monthly_cycles.id)
*   `reference_phase` (Varchar) - เช่น "2567-1"
*   `date` (Date)
*   `description` (Varchar)
*   `income` (Decimal)
*   `expense` (Decimal)

**12. `audit_logs` (ระบบประวัติโปร่งใส)**
*   `id` (PK, UUID)
*   `user` (Varchar)
*   `action` (Varchar) - (`CREATE`, `UPDATE`, `DELETE`)
*   `entity_table` (Varchar)
*   `entity_id` (Varchar)
*   `old_values` (JSONB)
*   `new_values` (JSONB)
*   `created_at` (Timestamp)

---

## 3. Monthly Cycle Workflow (การจัดการวัฏจักรรายเดือน)

ระบบถูกผลักดันด้วยรอบเดือน ป้องกันการแก้ข้อมูลดิบแบบข้ามรอบ

1.  **เปิดรอบเดือนใหม่ (Open Cycle):**
    *   เปิดรอบเดือน (เช่น 2024-11) ระบบสร้าง record สถานะ `DRAFT`
    *   **Apply Events:** `MonthlyCycleService` ตรวจสอบ `member_events` ที่มีผลใน 2024-11 (เช่น เปลี่ยนค่า `base_monthly_share`)
    *   **Generate Snapshot:** คัดลอกข้อมูลหุ้นสะสมเดือนก่อนมาตั้งต้นใหม่ คำนวณหนี้ผ่าน `LoanEngine` และสร้าง `member_monthly_records` ประจำเดือน
2.  **รับชำระเงิน (Active Phase):**
    *   ยืนยันรอบบิล เปลี่ยนสถานะเป็น `ACTIVE`
    *   กรรมการเช็กยอดเก็บเงินจากโรงเรียน หากครบถ้วน ปรับสถานะบิลเป็น `PAID`
    *   ระบบสับสวิตช์สร้าง `loan_transactions` อัตโนมัติ เพื่อลดยอดหนี้คงเหลือ
3.  **ปิดรอบเดือน (Close Cycle):**
    *   สิ้นเดือน เปลี่ยนสถานะเป็น `CLOSED` ข้อมูล `member_monthly_records` จะกลายเป็น Immutable 100%

---

## 4. Event System (การทำงานตามเหตุการณ์)

*   **เพิ่มหุ้น/ลดหุ้น (Share Change):** ไม่มีการเข้าไปแก้ยอดเก็บย้อนหลัง หากขอเพิ่มหุ้นวันนี้ แต่มีผลเดือนหน้า ระบบจะสร้าง `member_events` ประเภท `CHANGE_SHARE` ทิ้งไว้ เมื่อระบบเปิดรอบเดือนหน้า มันจะอัปเดต `base_monthly_share` ก่อนออกบิลอัตโนมัติ
*   **กู้เงิน (New Loan):** สร้าง `loan_contracts` ระบุประเภทและดอกเบี้ย เมื่อรอบเดือนมาถึง `LoanEngine` จะคำนวณดอกเบี้ยตามวันและยอดยกมา
*   **ปิดหนี้ (Payoff):** สมาชิกนำเงินก้อนมาโปะกลางเดือน สร้าง `loan_transactions` ประเภท `PAYOFF_EARLY` สัญญาจะถูกเปลี่ยนเป็น `CLOSED` และรอบเดือนถัดไปจะไม่มีการเรียกเก็บ
*   **ลาออก (Resignation):** สร้าง Event `RESIGN` หักลบกลบหนี้ (หุ้นสะสม + ปันผล - หนี้คงค้าง) และเปลี่ยน Status เป็น `RESIGNED`
*   **ปันผล (Dividend):** สิ้นปีการศึกษา `DividendEngine` สร้าง `dividend_records` ให้สมาชิกแต่ละคน หากสมาชิกเลือก `REINVEST` ยอดปันผลจะถูกนำไปบวกเพิ่มเป็นหุ้นสะสมใน Snapshot เดือนถัดไปโดยอัตโนมัติ หากเลือก `CASH` จะเป็นการจ่ายเป็นรายจ่ายกองทุน

---

## 5. API Design (REST API)

RESTful API ออกแบบเพื่อรองรับ Data Fetching จาก Frontend โดยไม่ต้องทำ Backend Render

**School Billing & Monthly Cycle**
*   `POST /api/cycles` -> ทริกเกอร์เปิดรอบเดือน
*   `PUT /api/cycles/:cycle_id/close` -> ปิดรอบเดือน
*   `GET /api/cycles/:cycle_id/schools/:school_id/billing` -> ดึงรายการใบเรียกเก็บของโรงเรียนนั้นรวมสมาชิกทุกคน พร้อมยอดสรุป (ใช้สำหรับหน้า Income & Expense / PDF)
*   `PUT /api/billing/:record_id/pay` -> ปรับสถานะการชำระเงินรายบุคคล

**Members & Events**
*   `GET /api/members` -> แสดงรายการสมาชิกปัจจุบัน
*   `POST /api/members/:id/events` -> ยื่นคำร้องขอเปลี่ยนหุ้น หรือลาออก
*   `GET /api/members/:id/history` -> ดูหน้าประวัติรายเดือนจาก `member_monthly_records`

**Loans & Dividends**
*   `POST /api/members/:id/loans` -> อนุมัติสัญญาเงินกู้ใหม่
*   `POST /api/loans/:contract_id/payoff` -> โปะปิดสัญญาเงินกู้
*   `POST /api/dividends/calculate` -> สั่งรันคำนวณปันผลประจำปี

**Ledgers (บัญชี)**
*   `GET /api/transactions/income-expense`
*   `POST /api/transactions/income-expense`
*   `GET /api/transactions/operating-capital`
*   `POST /api/transactions/operating-capital`

---

## 6. Initial Data / Seed Strategy (การตั้งค่าข้อมูลเริ่มต้น)

ข้อมูลทั้งหมดจะเริ่มต้นจากกระบวนการ **Database Seeding** ไม่มีการพึ่งพาหรือทำระบบนำเข้า (Import Excel) ใดๆ ทั้งสิ้น:

1.  **Master Data:** รันสคริปต์ตอนตั้งระบบ (Deploy) ฝังรายชื่อโรงเรียนทั้ง 9 แห่งลงใน `schools` อย่างถาวร (ไม่ต้องมีหน้า UI สำหรับเพิ่ม/ลบโรงเรียน)
2.  **App Settings:** ฝังการตั้งค่าเริ่มต้นลงในตาราง `settings` เช่น อัตราดอกเบี้ย, รายชื่อประธาน/เหรัญญิก
3.  **Initial State:** ยอดเงินยกมา หุ้นสะสม หรือหนี้สินเดิม ของสมาชิก จะถูกกรอกผ่านการสร้าง `loan_contracts` (สำหรับหนี้) และตั้งยอด `base_monthly_share` ไว้ที่ `members`
4.  เมื่อทำการกด "เปิดรอบเดือนแรก" ในระบบ Backend จะดึงข้อมูลตั้งต้นเหล่านั้นไปผูกเป็น `member_monthly_records` ทันที ทำให้เริ่มใช้งานระบบได้อย่างสมบูรณ์

---

## 7. Future Scalability & Maintainability

1.  **Fixed Boundaries:** ระบบจำกัดโรงเรียนคงที่ (9 แห่ง) ทำให้โค้ดไม่ซับซ้อน (No Multi-Tenant / No Complex School Management) ง่ายต่อการบำรุงรักษา
2.  **Immutability:** การบันทึกข้อมูลในแบบ Snapshot รายเดือน ทำให้ใบเรียกเก็บเงินที่ถูกพิมพ์ PDF ไปแล้ว จะ**ไม่มีทางผิดเพี้ยนไปจากเดิม** แม้ว่าจะมีการเปลี่ยนอัตราดอกเบี้ย หรือมีใครไปแก้ค่าตั้งต้นของสมาชิก ลดข้อพิพาทและเคส Support ลงได้เกือบ 100%
3.  **Audit 100%:** กลไก `audit_logs` ครอบคลุมทุกเส้นทาง API เปลี่ยนแปลงอะไร ใครทำ เวลาไหน ตรวจสอบย้อนกลับได้เสมอ
4.  **Backend Agnostic:** Frontend เดิมแทบไม่ต้องปรับ Logic ภายใน เพียงสลับ Data Source จาก `localStorage` ไปเรียก `fetch()` ตาม Endpoint ที่เตรียมไว้ การประมวลผลทางคณิตศาสตร์ที่ซับซ้อนจะถูกยกมาให้ Node.js / Server-side จัดการทั้งหมด
