# คู่มือใช้งานเว็บ Waste Simulator (ฉบับผู้ใช้)

> เว็บ: `http://127.0.0.1:4180/` (preview) · Live: https://waste-simulator.pheuangvichithkeokisith.workers.dev/
> โมเดลหลัก: `v2.2.0` (IPCC 2019 Closed-Loop Physics) · พื้นที่: นครหลวงเวียงจันทน์ 3,920 km²
> เอกสารนี้สรุป "เว็บนี้คืออะไร ใช้ยังไง ดูตัวเลขตรงไหน" สำหรับผู้ใช้ทั่วไป/ผู้พรีเซนต์

---

## 0. TL;DR — เว็บนี้ตอบคำถามเดียว

**"ถ้าเลือกนโยบายขยะแบบนี้ เวียงจันทน์จะปล่อยก๊าซเรือนกระจก ฝุ่น และทำให้หลุม KM32 ล้นมากแค่ไหน ภายในปี 2040"**

ทุกหน้าคือการตอบคำถามนี้ในมุมต่าง ๆ กัน — ไม่ใช่พยากรณ์จุดเดียว แต่ใช้ **เทียบทิศทางนโยบาย** (Conditional Scenario Explorer, Global MedAPE ~42.88%)

---

## 1. เริ่มใช้ใน 3 นาที

1. **Overview** → ดูการ์ด 5 ใบ (5 นโยบาย) คลิกดูตัวเลข 2040 GHG
2. **เลื่อน slider ปี** (แถบล่าง 2025–2040) → ดู GHG / KM32 / ฝุ่น เปลี่ยนตามปี
3. **Policy Lab** → ลากสไลเดอร์ (เก็บขยะ/รีไซเคิล/ดัก LFG ฯลฯ) → KPI ขวาเปลี่ยนสด
4. **Scenario Matrix** → เทียบทุกนโยบายในตารางเดียว
5. ถ้าต้องพรีเซนต์: **Overview → Policy Lab → Scenario Matrix** ก็พอ

---

## 2. แผนที่เว็บ (9 หน้า / 3 กลุ่ม)

```
1. Core Workspace — ดูภาพรวม / เล่นนโยบาย
   Overview · Spatial Explorer · Policy Lab

2. Environmental Models — เจาะลึกโมเดล
   GHG Trajectory · Landfill & Mass Flow · Air Quality (PM2.5)

3. Benchmarking & Rigor — เทียบโลก / ตรวจความน่าเชื่อถือ
   Cross-Regional · Scenario Matrix · Methodology
```

---

## 3. แต่ละหน้าคืออะไร

### 3.1 Overview — สรุปสำหรับผู้บริหาร
- **ตอบ:** ถ้าเลือกนโยบายนี้ ปี 2035/2040 จะเป็นยังไง
- **ดู:**
  - การ์ด 5 scenario (2040 GHG): BAU **403.4** · PWMP No LFG **480.1** · PWMP +50% LFG **419.2** · Integrated Policy **334.0** · Zero-Overflow **266.6** kt CO₂e/yr
  - กราฟ 15 ปี (2025–2040) + ช่วง 90% PI
  - 3 การ์ดของปีที่เลือก: GHG Drivers · Waste Fate (KM32 % full) · Air Quality

### 3.2 Spatial Explorer — แผนที่โครงสร้างพื้นฐาน
- **ตอบ:** ขยะ/มลพิษอยู่ตรงไหนในเวียงจันทน์
- **ดู:** แผนที่ 6 จุด (KM32, Saysettha MRF, Organics Hub, Transfer Depot, Peri-Urban Burn Zone, Mekong AQ Monitor) + สถานะ KM32 (Critical / เหลือ 0 kt / inflow / overflow)

### 3.3 Policy Lab — ห้องทดลองนโยบาย (ละเอียดสุด)
- **ตอบ:** ปรับมาตรการแต่ละอย่างแล้วผลเปลี่ยนเท่าไร
- **ดู:**
  - Mass Balance bar: Diverted / WtE / Sanitary / KM32 Dump / Uncollected-Burned (รวม 100%)
  - สไลเดอร์ 3 หมวด: Collection & Open Burning · Source Diversion · Landfill & LFG
  - 4 การ์ด: BAU · PWMP (No LFG) · Zero-Overflow Action · Custom Policy Lab
  - KPI: Year-15 (2040) GHG intensity, KM32 countdown, cumulative avoided, PM₂.₅ dry peak
  - 5 แท็บ: 15-Year Emissions / KM32 & Mass Flow / PM2.5 & Seasonality / 126-Country Benchmark / Scientific Audit
- **หมายเหตุ:** หน้านี้ใช้หน่วย **t CO₂e/km²/yr** (intensity) ต่างจากหน้าอื่นที่เป็น kt/ปี (ยอดรวม)

### 3.4 GHG Trajectory — ก๊าซเรือนกระจก 15 ปี
- **ตอบ:** GHG มาจากไหน แยกตามหมวด IPCC
- **ดู:** กราฟ 2025–2040 + แยก 4.A Landfill CH₄ · 4.B Compost/AD · 4.C Open Burning/WtE + Memo Biogenic CO₂ + Policy Reference Points + Sensitivity (OAT Tornado / Monte Carlo PRCC)

### 3.5 Landfill & Mass Flow — ความจุ KM32 + เส้นทางขยะ
- **ตอบ:** ขยะทั้งหมดไปไหน และ KM32 รับได้อีกแค่ไหน
- **ดู:** ถังความจุ KM32 (capacity / fill % / remaining / overflow) · กราฟ Remaining vs Overflow · Sankey mass flow · ตาราง 2-Tier Denominator (เทียบ 2035 กับ BAU Year 0)

### 3.6 Air Quality (PM₂.₅) — ฝุ่นจากขยะ
- **ตอบ:** ขยะทำให้ฝุ่นเพิ่มเท่าไร
- **ดู:**
  - Track A — Emission Loading: PM₂.₅ / PM₁₀ / Black Carbon / CO (t/yr) + EF range
  - Track B — Box Model: Dry-season peak ΔC / Annual ΔC (µg/m³) — เป็น screening level ไม่ใช่ค่าสถานีวัด

### 3.7 Cross-Regional — เทียบ 126 ประเทศ + 10 เมือง
- **ตอบ:** เวียงจันทน์/ลาว อยู่ตรงไหนของโลก
- **ดู:** แผนที่ 126 ประเทศ · Lao PDR model vs EDGAR (0.907×) · Zero-fit validation (R² 0.7776, r 0.887, MedAPE 42.88%) · ranking 11 indicators · ตารางเทียบเมือง
- **เส้นอ้างอิง:** Early Warning 17.12 · Tipping Point 29.40 t CO₂e/km²/yr

### 3.8 Scenario Matrix — ตารางเทียบทุกนโยบาย
- **ตอบ:** ทุกนโยบายเทียบกันแล้วต่างกันเท่าไร
- **ดู:** ตาราง v2.2.0 (2030/2040 GHG · 15-Yr Net GHG vs BAU · 2040 Diversion · KM32 Breach · PM₂.₅) + PWMP Decision Pair (อธิบาย MCF Trap) + v1.7 benchmark (แยกจาก v2.2.0) + Artifact Calibration Audit

### 3.9 Methodology — สมการและที่มาของตัวเลข
- **ตอบ:** ตัวเลขคำนวณมายังไง น่าเชื่อถือแค่ไหน
- **ดู:** Mass Balance Invariant · IPCC FOD & GWP100 · PM₂.₅ 2 tracks · Baseline & Scope Reconciliation · Four-model comparison · validation tables · references

---

## 4. แถบควบคุมที่ใช้ทุกหน้า

| ส่วน | ใช้ทำอะไร |
|---|---|
| **แถบบน** | สลับพื้นที่ `3,920 km²` ↔ `348 km²` ↔ `Global Aggregate`, สลับภาษา LA/EN/TH, Export, Inspector, Quick Jump (`Ctrl/⌘ + K`) |
| **Inspector (ขวา)** | ปรับพารามิเตอร์สด (ประชากร, พื้นที่, สัดส่วนขยะ, ปี) ด้วย stepper +/− |
| **แถบล่าง** | slider ปี 2025–2040 + ตัวเลขสรุปของปีนั้น |

---

## 5. Scenario 5 แบบ (ชื่อใช้เหมือนกันทุกหน้า)

| ชื่อ | คืออะไร | 2040 GHG (kt) | KM32 ล้นปี |
|---|---|---|---|
| **BAU 2025** | ไม่ทำอะไรเพิ่ม | 403.4 | 2031 |
| **PWMP (No LFG)** | ขยายหลุม sanitary แต่ไม่ดักก๊าซ → MCF Trap | 480.1 | 2035 |
| **PWMP + 50% LFG** | ขยายหลุม + ดักก๊าซ 50% + ปิดหลุมเดิม | 419.2 | — |
| **Integrated Policy** | เก็บ 80% + ปุ๋ย/AD 35% + เผา 10% + LFG | 334.0 | — |
| **Zero-Overflow Action** | คัดแยกสูง + WtE + LFG + Phase-2 2.2 Mt | 266.6 | ไม่ล้น |

---

## 6. คำศัพท์ที่ต้องรู้

| คำ | ความหมาย |
|---|---|
| **BAU** | Business As Usual — ไม่ทำอะไรเพิ่ม (ฐานเปรียบเทียบ) |
| **PWMP** | World Bank Plastics & Waste Management Project — โครงการขยายหลุม KM32 ระยะ 2 |
| **KM32** | หลุมฝังกลบหลักของเวียงจันทน์ (เขตไซทะนี) ความจุฐาน 1.05 Mt |
| **MCF Trap** | ขยายหลุมเป็น sanitary (MCF 1.0) แต่ไม่ดัก LFG → มีเทนพุ่ง |
| **kt CO₂e/yr** | กิโลตัน CO₂ เทียบเท่า/ปี = ยอดรวมต่อปี |
| **t CO₂e/km²/yr** | ตันต่อ km² ต่อปี = ความเข้มข้นต่อพื้นที่ (ใช้เทียบข้ามประเทศ) |
| **ΔC (µg/m³)** | ฝุ่นที่เพิ่มขึ้นจากขยะ (screening box model) |
| **P05–P95 / 90% PI** | ช่วงความไม่แน่นอนจาก Monte Carlo |
| **4.A / 4.B / 4.C** | IPCC Waste: หลุมฝังกลบ / บำบัดชีวภาพ / เผากลางแจ้ง |
| **Zero-fit** | โมเดลฟิสิกส์ไม่ fit กับ EDGAR — ใช้ตรวจสอบเท่านั้น |

---

## 7. ทำไมตัวเลขดูขัดกัน (ไม่ใช่บั๊ก)

| สาเหตุ | คำอธิบาย |
|---|---|
| **หน่วยต่างกัน** | `kt CO₂e/yr` = ยอดรวมต่อปี · `t CO₂e/km²/yr` = ต่อพื้นที่ |
| **ปีต่างกัน** | Overview/แผนที่ default **2035** · Policy Lab ใช้ **Year-15 = 2040** |
| **2 โมเดล** | `v2.2.0` (ฟิสิกส์, Field 2024 1,167 t/d) กับ `v1.7` (ML, WB 2015 637 t/d) — **ห้ามปนกัน** |
| **Phase-2 ต่างตาม scenario** | PWMP 1.50 Mt → 2.55 Mt · Zero-Overflow 2.20 Mt → 3.25 Mt |
| **MC median vs deterministic** | Methodology 401.2 vs Overview 403.4 — ต่างเล็กน้อยจากวิธีสรุป |

---

## 8. ข้อควรระวังที่ตัวเว็บเตือนเอง

1. **PM₂.₅ เป็น screening-level** — ไม่ใช่ค่าสถานีวัด AQI จริง
2. **เป็น Conditional Scenario Explorer** — ใช้เทียบทิศทาง ไม่ใช่พยากรณ์จุดเดียว (MedAPE ~42.88%)
3. **ตัด 4.D Wastewater ออก** — นับเฉพาะขยะมูลฝอย 4.A–4.C
4. **EDGAR เป็นค่าระดับประเทศ** — ไม่ใช่ urban Vientiane โดยตรง
5. **Lao per-capita #126 (0.1447)** เป็น national rural-weighted ไม่ใช่ urban Vientiane (~1.13)

---

## 9. Workflow แนะนำตามเป้าหมาย

| อยากทำอะไร | ไปที่ |
|---|---|
| ดูว่าอนาคตจะเป็นยังไง | Overview |
| หานโยบายที่ดีที่สุด | Policy Lab → Scenario Matrix |
| เข้าใจปัญหา KM32 | Landfill & Mass Flow |
| อธิบายให้คนอื่นฟัง | Overview + Methodology |
| ตรวจความน่าเชื่อถือ | Cross-Regional + Methodology |
| ปรับสมมติฐานเอง | Policy Lab (สไลเดอร์) หรือ Inspector |

---

## 10. เอกสารที่เกี่ยวข้อง (สำหรับ developer)

- `web-simulator/DESIGN_SYSTEM.md` — design system / โทนสี / layout
- `web-simulator/WEB_HANDOFF_SPEC.md` — schema, client math engine, parity fixtures
- `MODEL_CARD.md` — data & model card (v1.7)
- `README.md` — ภาพรวมโปรเจกต์ + verified results
- `docs/PROGRESS.md` — สถานะงานและ metrics
