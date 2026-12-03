# System Architecture & Business Design
**สวัสดิการออมทรัพย์กลุ่มครูปราสาท**

เอกสารฉบับนี้อธิบายการออกแบบระบบสวัสดิการออมทรัพย์กลุ่มครูปราสาท โดยยึดตาม Workflow การทำงานจริง (ประชุมรายเดือน) เพื่อลดภาระงานของเหรัญญิก ลดการคำนวณด้วยมือ และทำให้การสร้างใบเรียกเก็บ ตลอดจนการคำนวณปันผลเป็นไปอย่างอัตโนมัติ

---

## 1. Business Workflow Diagram (Monthly Cycle)

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Issued : อนุมัติในที่ประชุม (ห้ามแก้ไขอีก)
    Issued --> Received : ได้รับเงิน/กระทบยอด
    Received --> Closed : ปิดรอบเดือน
    Closed --> [*] : ทบยอดเข้าเดือนถัดไป

    note right of Draft
      - ระบบดึงข้อมูล สมาชิก หุ้น หนี้
      - สร้าง Draft อัตโนมัติสำหรับเดือนถัดไป
      - รับ Event ใหม่ (กู้, ลาออก, เพิ่มหุ้น)
    end note
    
    note right of Issued
      - ส่งใบเรียกเก็บให้โรงเรียน
      - Event ใหม่หลังจากนี้จะไปลง Draft เดือนถัดไป
    end note
    
    note right of Received
      - รับเงินจริง
      - ทำ Payment Reconciliation (กรณีขาดส่ง)
      - ไม่รับจัดการกรณีส่งเกิน (ตกลงกันเองนอกระบบ)
    end note
```

---

## 2. Backend Architecture

สถาปัตยกรรมเน้นการทำงานแบบ **Monthly Batch & Event-Driven**

*   **Core API Layer**: RESTful API สำหรับ Frontend
*   **Engine Layer**: แยก Business Logic ออกเป็นอิสระ (Member, Loan, Billing, Dividend, etc.)
*   **Reconciliation Layer**: จัดการการกระทบยอดเงินและจัดการ Life Support (ยอดค้างส่ง)
*   **Audit Layer**: บันทึกทุกการเปลี่ยนแปลง (Before/After) แบบ Soft Delete

---

## 3. Database Schema & 4. ERD Diagram

ใช้ PostgreSQL เพื่อรักษา Data Integrity

```mermaid
erDiagram
    SCHOOLS ||--o{ MEMBERS : "has"
    MEMBERS ||--o{ LOANS : "has"
    MEMBERS ||--o{ SHARES : "holds"
    MEMBERS ||--o{ BILLING_ITEMS : "billed"
    BILLINGS ||--o{ BILLING_ITEMS : "contains"
    LOANS ||--o{ GUARANTORS : "requires"
    
    MEMBERS {
        string member_no PK "Permanent ID"
        string name
        int school_id FK
        string status "active, resigned, deceased"
    }
    
    BILLINGS {
        int id PK
        string cycle "YYYY-MM"
        string status "draft, issued, received, closed"
    }
    
    BILLING_ITEMS {
        int id PK
        int billing_id FK
        string member_no FK
        decimal share_amount
        decimal loan_normal_prin
        decimal loan_normal_int
        decimal loan_emerg_prin
        decimal loan_emerg_int
        string status "pending, paid, partial"
    }
    
    LOANS {
        int id PK
        string member_no FK
        string type "normal, emergency"
        decimal principal
        decimal balance
    }
```

### รายละเอียด Table หลัก (หัวข้อ 16)
1.  **`members`**: `member_no` (PK), `name`, `school_id`, `status`, `joined_date`, `resigned_date`, `created_at`, `deleted_at` (Soft Delete)
2.  **`schools`**: `id` (PK), `name`
3.  **`member_shares`**: `id` (PK), `member_no`, `brought_forward`, `monthly_amount`, `accumulated`, `year`
4.  **`loans`**: `id`, `member_no`, `type`, `principal`, `balance`, `status`, `created_at`
5.  **`guarantors`**: `loan_id`, `guarantor_member_no`, `status`
6.  **`billings`**: `id`, `cycle_month`, `cycle_year`, `status`, `locked_at`
7.  **`billing_items`**: `id`, `billing_id`, `member_no`, `share_amt`, `loan_amt`, `interest_amt`, `is_life_support`, `missing_amt`
8.  **`dividends`**: `id`, `member_no`, `year`, `share_base`, `share_dividend`, `interest_rebate`, `total`, `transferred_to_share`, `transferred_to_operating`
9.  **`audit_logs`**: `id`, `user_id`, `action`, `old_data` (JSON), `new_data` (JSON), `reason`, `ip_address`, `timestamp`
10. **`settings`**: `key`, `value`, `effective_date` (สำหรับตั้งค่า % ปันผล, ดอกเบี้ย)

---

## 5. Monthly Meeting Engine

*   **หน้าที่**: เป็น Orchestrator หลัก เมื่อเข้าสู่วันที่กำหนด (เช่น วันที่ 1 ของเดือน) ระบบจะดึงข้อมูลสมาชิกที่ Active ทั้งหมด หุ้นรายเดือนที่ตั้งไว้ หนี้คงเหลือ มาคำนวณดอกเบี้ย (1.5%) และสร้าง `billings` สถานะ `draft` ประจำเดือนถัดไป
*   **การทำงาน**: รวบรวมผลลัพธ์ของเดือนก่อนหน้า (Received) มาสรุปเป็นรายงานเข้าที่ประชุม

## 6. Billing Engine

*   **Lifecycle Rules**:
    *   **Draft**: แก้ไขได้ เพิ่มลดคนได้ ถ้ารับสมาชิกใหม่ตอนสถานะนี้ ให้แทรกเข้าบิลนี้
    *   **Issued**: ล็อกข้อมูล ห้ามแก้ไข สมาชิกใหม่/กู้ใหม่ ให้รอรอบเดือนหน้า
    *   **Received**: บันทึกยอดเงินจริงที่ได้รับ
    *   **Closed**: ปิดรอบและยกยอดคงเหลือ/ยอดค้างไปเป็น Life Support ในบิลเดือนหน้า

## 7. Loan Engine

*   **Refinance Rule**: ห้ามเปิดสัญญาซ้อน ถ้ายื่นกู้สามัญใหม่ ให้หักลบหนี้เดิม (เงินกู้ใหม่ - หนี้เดิม = เงินรับจริง) ปิดสัญญาเก่า เปิดสัญญาใหม่
*   **Interest Rule**: คิดดอกเบี้ยรายเดือนจากยอดคงเหลือ (ตั้งค่าได้ เริ่มต้น 1.50%)

## 8. Guarantor Engine

*   **Validation**: ต้องมี 3 คน ห้ามเป็นผู้ติด Life Support ติดต่อกัน 3 งวด ห้ามเป็นผู้ขาดความสามารถชำระหนี้
*   **State**: ถ้าผู้ค้ำลาออก/ย้าย ไม่กระทบสัญญา ตราบใดที่ยังเหลือ 1 คน

## 9. Life Support Engine

*   **Trigger**: เมื่อเหรัญญิกทำ Payment Reconciliation แล้วระบุว่า สมาชิก ก. ส่งเงินขาด
*   **Action**: ยอดที่ขาดจะถูกมาร์คเป็นหนี้ค้างส่ง (กู้เพื่อชีวิต) และจะถูกบวกเพิ่มไปใน `billing_items` ของเดือนถัดไป
*   **Resolution**: ปิดยอดด้วยเงินสด หรือ ปิดยอดด้วยปันผลตอนสิ้นปี

## 10. Dividend Engine (Year-End)

*   **Cut-off**: 30 กันยายน
*   **คำนวณฐานปันผลหุ้น**: ยอดยกมา(12/12) + ต.ค.(11/12) + ... + ส.ค.(1/12)
*   **คำนวณเฉลี่ยคืน**: ดอกเบี้ยสะสมทั้งปี * % เฉลี่ยคืน (ค่าเริ่มต้น 15%)
*   **Forfeiture**: หากลาออก/ตาย ก่อน 30 ก.ย. ปันผลเป็น 0 ย้ายเข้า "ทุนดำเนินการ"
*   **Dividend to Share**: โอนปันผลเข้าหุ้นอัตโนมัติ (ลิมิต 2,000/เดือน) ส่วนเกินต้องโอนเงินสดคืน ห้ามทบยอด

## 11. Payment Reconciliation Engine

*   **หน้าจอรับชำระ**: หากโรงเรียนส่งเงินมาไม่ครบ เหรัญญิกจะระบุว่าเงินขาดที่ใคร (เช่น ขาดหุ้น นาย ก. 500)
*   **Allocation**: เงินที่ส่งมาจะถูกตัดตามลำดับที่ตั้งค่าไว้ (เช่น 1. ดอกเบี้ย -> 2. กู้ฉุกเฉิน -> 3. กู้สามัญ -> 4. หุ้น)
*   **Overpayment**: หากรับมาเกิน ระบบจะเพิกเฉย ไม่บันทึกเครดิต ให้เคลียร์กันเองนอกระบบ

## 12. Year-End Engine

*   **วันที่ทำงาน**: 30 ตุลาคม (ล็อกตายตัว)
*   **ลำดับขั้น**:
    1.  คำนวณดอกเบี้ย ปันผล เฉลี่ยคืน
    2.  ตัดยอด Life Support ด้วยปันผล
    3.  โอนปันผลคนไม่มีสิทธิ์เข้าทุนดำเนินการ
    4.  โอนปันผลเข้าหุ้น (ไม่เกินลิมิต) / จ่ายเงินสด
    5.  ล็อกปีงบประมาณเก่า (ห้าม Recalculate เด็ดขาด)
    6.  สร้างปีงบประมาณใหม่ และยกยอดหุ้น/หนี้

## 13. Audit Engine & 14. Backup Strategy

*   **Audit Log**: เมื่อ Admin แก้ไขข้อมูลย้อนหลัง (ซึ่งถูกจำกัดสิทธิ์ขั้นสูงสุด) ต้องใส่ รหัสยืนยัน และ เหตุผล ระบบจะบันทึก JSON state เก่าและใหม่ พร้อม IP
*   **Soft Delete**: ใช้ `deleted_at` เสมอ ห้าม `DELETE` จริงใน Database
*   **Backup Policy**: 
    *   Daily Cron Backup (Database Dump)
    *   Pre-Dividend Backup (ทำก่อนรัน Year-End Engine 1 วัน)
    *   Manual Trigger (กดผ่านเมนู Backend)

## 15. API Design (ตัวอย่าง)

*   `GET /api/billings?status=draft` - ดึงข้อมูลบิลร่าง
*   `POST /api/billings/:id/issue` - อนุมัติและล็อกใบเรียกเก็บ
*   `POST /api/reconciliations` - ส่งข้อมูลโรงเรียนที่ส่งเงินขาด
*   `POST /api/members/:id/resign` - คำนวณเงินคืนและลาออก (Validate หนี้ = 0)
*   `POST /api/year-end/calculate` - สั่งรันคำนวณปันผล (Preview)

## 17. จุดเสี่ยงทางการเงินและวิธีป้องกัน

1.  **Rounding Error (ทศนิยมไหล)**:
    *   **วิธีป้องกัน**: จัดการ Data Type ใน DB เป็น `DECIMAL(12,2)` หรือใช้การเก็บเป็นจำนวนเต็ม (สตางค์) และแปลงเป็นบาทที่ Frontend เสมอ
2.  **แก้ไขบิลที่ส่งไปแล้ว (Issued)**:
    *   **วิธีป้องกัน**: ล็อก State ที่ระดับ API และ Database หาก `status = 'issued'` จะ Reject ทุก `PUT/PATCH` requests ที่เกี่ยวกับจำนวนเงิน
3.  **การเปิดสัญญาซ้อน**:
    *   **วิธีป้องกัน**: Loan Engine ต้องตรวจสอบสัญญาเดิมที่ `status = 'active'` บังคับใช้ Flow Refinance เท่านั้น
4.  **เงินปันผลผิดพลาดจากการรันซ้ำ**:
    *   **วิธีป้องกัน**: Year-End Engine ใช้งานกลไก "Lock Status" หาก `year_status = 'locked'` ปุ่มรันปันผลจะถูก Disable ทั้งหน้าจอและ API ห้าม Recalculate เด็ดขาด
5.  **รับเงินเกินแล้วยอดหนี้ติดลบ**:
    *   **วิธีป้องกัน**: Billing/Reconciliation Engine จะแคปยอดชำระสูงสุดไว้เท่ากับยอดใบเรียกเก็บ หากใส่ยอดเกิน API จะ throw Error หรือบันทึกเฉพาะยอดพอดีบิล ส่วนที่เกินจะไม่ถูกนำเข้าระบบ
