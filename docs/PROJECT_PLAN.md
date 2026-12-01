# Master Plan & Specification: Cross-Regional Waste Density & Waste-Sector Emission Simulator

## 1. สิ่งที่เราจะทำ (Project Scope & Core Logic)

สร้างระบบ **Data Science Pipeline + Interactive Web Simulator** สำหรับโปรเจกต์แข่งขันศูนย์ SIC ประจำปี 2026 หัวข้อ *"Innovation for Better Society"* (ส่งงาน **04/12/2026**, นำเสนอ **09/12/2026** ความยาว 10 นาที + ถาม-ตอบ 5 นาที) โดยต้องตอบโจทย์เนื้อหาบังคับครบ 4 ส่วน คือ ความสำคัญของปัญหา, แหล่งข้อมูล, วิธีดำเนินการ และผลลัพธ์ของโครงการ

**แกนหลักของระบบ (Core Analytical Flow):**

1. **Baseline Model:** เริ่มจากค่าคงที่การสร้างขยะต่อคน ($c$) ขยายสเกลตามความหนาแน่นประชากรต่อพื้นที่ ($D_{\text{pop}}$), อัตราการจัดเก็บขยะ ($r_{\text{collect}}$) และอัตราการเติบโตตามเวลา ($g$) เพื่อหาอัตราขยะสะสมสุทธิต่อพื้นที่
2. **Cross-Regional Benchmarking:** ดึงข้อมูลจริงจากประเทศ/ภูมิภาคเด่นทั่วโลกมาทำ **K-Means Clustering ($k=3$)** โดยใช้ตัวแปร **ความหนาแน่นขยะ + สัดส่วนวิธีจัดการขยะ (% เผากลางแจ้ง / กองทิ้ง / ฝังกลบ / รีไซเคิล) + มลพิษทางอากาศจากภาคขยะโดยตรง** เพื่อสร้างไม้บรรทัด 3 กลุ่ม (ต้นแบบ / ค่ากลางอาเซียน / วิกฤต) และกำหนดเส้น **Tipping Point**
3. **Statistical Modeling & Validation:** เทรนโมเดลถดถอย (Regression) จากข้อมูลจริงเพื่อหาความสัมพันธ์และน้ำหนักปัจจัย (Feature Importance) แล้วทดสอบความแม่นยำเทียบกับข้อมูลจริงของ สปป.ลาว
4. **3-Level Scenario Simulation:** จำลองแนวโน้ม 10–15 ปีข้างหน้าใน 3 กรณี (**น้อยกว่าเกณฑ์ / ค่ากลาง / มากกว่าเกณฑ์**) เพื่อตอบชัดๆ ว่าถ้าสภาพยังเป็นแบบนี้ อีกกี่ปีจะแตะจุดวิกฤตและส่งผลกระทบต่ออากาศระดับไหน

---

## 2. สิ่งที่เราอยากได้ (Target Deliverables)

แยกผลลัพธ์ออกเป็น 3 ก้อนชัดเจน เพื่อให้ Agent รู้ขอบเขตงานที่ต้องส่งมอบจริง:

| ก้อนงาน (Module) | สิ่งที่ต้องได้จริง (Deliverables) | รายละเอียดฟังก์ชัน / เกณฑ์ความสมบูรณ์ |
| --- | --- | --- |
| **1. `ds-pipeline/`** *(Python)* | - สคริปต์ดึง/คลีน/เชื่อมข้อมูล (`01_prepare_data.py`)<br>- สคริปต์เทรนโมเดล & Clustering (`02_train_and_export.py`)<br>- ไฟล์ `clean_merged_dataset.csv`<br>- ไฟล์ **`model_artifacts.json`** | - ใช้ข้อมูลจริงจาก World Bank + EDGAR เท่านั้น<br>- รันซ้ำได้ 100% (Reproducible, ล็อก `random_state=42`)<br>- ส่งออกค่า Metrics ($R^2$, RMSE, MAPE), Cluster Centroids, Feature Weights, Tipping Point และผล Validation ของลาว |
| **2. `web-simulator/`** *(React + TS + Vite + Tailwind)* | เว็บแอป Interactive Simulator พร้อม Deploy บน Vercel / Cloudflare (รันฝั่ง Client 100% จาก `model_artifacts.json`) | ครบ 4 หน้าจอ/ส่วนหลัก:<br>1. **Cluster Benchmark Plot:** กราฟ 3 กลุ่มประเทศ + ปักหมุดลาวและคู่เทียบอาเซียน<br>2. **3-Level Trajectory Chart:** กราฟเส้น 3 สี (Low/Mid/High) + เส้นแดง Tipping Point + ตัวเลขนับถอยหลัง (Years to Tipping Point)<br>3. **Interactive Policy Sliders:** ปรับความหนาแน่นประชากร, % เก็บขยะ, % เผากลางแจ้ง แล้วกราฟอัปเดตเรียลไทม์<br>4. **Model Transparency Drawer:** ตารางเทียบโมเดล, $R^2$/RMSE/MAPE และกราฟ Feature Importance |
| **3. `presentation-assets/`** | ไฟล์รูปกราฟความละเอียดสูง (PNG/SVG) + ตารางสรุปตัวเลขจริง (`summary_report.md`) | เอาไว้ดึงไปวางลงสไลด์ 10 หน้าได้ทันที โดยตัวเลขในสไลด์กับในเว็บ Simulator ต้องตรงกัน 100% |

---

## 3. แผนลงมือทำทีละเฟส (Phased Execution Plan for Agent)

ให้ Agent รันทีละเฟสตามลำดับ **ห้ามข้ามไปสร้าง UI ก่อนผ่าน Phase 1 (Data Gate)**

### Phase 1: Data Acquisition & Scale Gate (ทำก่อนสุด — ห้ามข้าม)

* **สิ่งที่ต้องทำ:**
  1. ดึงชุดข้อมูลเปิดจริง 3 แหล่งมาวางใน `ds-pipeline/data/raw/`:
     * **World Bank — *What a Waste 2.0*** (country-level และ/หรือ city-level): ขยะต่อคนต่อวัน, อัตราการเก็บขยะ, สัดส่วนวิธีจัดการขยะ (% open burn, % open dump, % landfill, % recycle)
     * **World Bank Open Data:** ความหนาแน่นประชากร ($\text{คน}/\text{กม.}^2$), อัตราการเติบโตของประชากรเมือง
     * **EDGAR (EU Atmospheric Research):** การปล่อยมลพิษและก๊าซเรือนกระจกแยกเฉพาะ **Waste Sector** ($CH_4$, $CO_2e$, หรือ $PM_{2.5}$ จากการเผาขยะ)
  2. เขียนสคริปต์ตรวจสอบการเชื่อมตาราง (Join ด้วย `ISO3` หรือชื่อเมือง) รายงานจำนวนแถวที่รอด, เปอร์เซ็นต์ Missing ของแต่ละคอลัมน์ และตรวจว่าข้อมูลของ **ลาว + คู่เทียบ (ไทย, เวียดนาม, อินโดนีเซีย, อินเดีย, ญี่ปุ่น, สิงคโปร์)** อยู่ครบหรือไม่

* **เกณฑ์ผ่าน (Gate Check):** ต้องสรุปและล็อก **1 สเกลหลัก** (City-level หรือ Country-level) + คอลัมน์ที่มีข้อมูลครบเกิน 65% + ตัวแปรเป้าหมาย $y$ ที่ชัดเจน ก่อนเดินหน้าต่อ

### Phase 2: Data Cleaning, EDA & Modeling

* **สิ่งที่ต้องทำ:**
  1. คลีนข้อมูล จัดการ Outliers และแปลงหน่วยทั้งหมดให้อยู่บนฐานพื้นที่เดียวกัน (เช่น $\text{kg}/\text{km}^2/\text{day}$ และ $\text{ton } CO_2e/\text{km}^2/\text{year}$)
  2. รัน **K-Means Clustering ($k=3$)** เช็ก Silhouette Score และป้ายชื่อกลุ่ม: `Low Emission (Best-Case)`, `Moderate (Regional Peers)`, `High Emission (Critical)`
  3. กำหนดค่า **Tipping Point (Empirical Critical Benchmark)** จากเกณฑ์สถิติของกลุ่ม Critical *(แผนตั้งต้นเสนอ 25th pct; เวอร์ชันใช้งานจริงล็อกที่ **Cluster 2 Median = `29.398 t CO2e/km2/yr`** เป็น Critical Benchmark และ **25th pct = `17.122`** เป็น Early Warning)*
  4. เทรนและเทียบ 3 โมเดลที่เหมาะกับขนาดข้อมูล ($N \approx 60\text{–}150$): **Linear Regression**, **Ridge Regression**, และ **Shallow Random Forest (`max_depth=3..4`)** ด้วย **5-Fold Cross-Validation**
  5. ทำ Validation เทียบค่าทำนายของโมเดลกับข้อมูลจริงของลาว คำนวณ % Error
  6. Export ผลทั้งหมดออกมาเป็น `web-simulator/src/data/model_artifacts.json` และเซฟกราฟ EDA/Modeling ลง `presentation-assets/`

* **เกณฑ์ผ่าน:** โมเดลอธิบายความแปรปรวนได้สมเหตุสมผล (ไม่ Overfit), กราฟ Feature Importance มีความหมายเชิงวิทยาศาสตร์ และ `model_artifacts.json` ผ่านการตรวจสอบโครงสร้าง

### Phase 3: Simulation Engine & Web UI Build

* **สิ่งที่ต้องทำ:**
  1. ขึ้นโปรเจกต์ `web-simulator/` ด้วย React + TypeScript + Vite + Tailwind CSS + Recharts (หรือ Plotly/ECharts)
  2. เขียน `src/engine/simulator.ts` ที่นำ `coefficients` / สูตรฐานจาก `model_artifacts.json` มาคำนวณกราฟคาดการณ์ 3 ระดับ (**Low / Median / High**) ไปข้างหน้า 15 ปี พร้อมคำนวณ `yearsToTippingPoint`
  3. สร้าง UI ครบทั้ง 4 ส่วนตามตาราง Deliverables พร้อม Preset ปุ่มกดสลับดูพื้นที่ตัวอย่าง (เช่น *Laos Baseline*, *Vientiane Urban Stress*, *ASEAN Median*, *Best-Practice Policy*)
  4. รองรับการแสดงผลทั้งจอโน้ตบุ๊กและจอโปรเจกเตอร์ (ฟอนต์คม อ่านง่ายบนเวที) และสลับภาษา UI (ไทย/ลาว/อังกฤษ หรือ อังกฤษคลีนๆ) ตามที่ต้องการ

* **เกณฑ์ผ่าน:** `npm run build` ผ่านไม่มี TypeScript error, เลื่อน Slider แล้วกราฟและตัวเลขนับถอยหลังเปลี่ยนทันที และตัวเลขกรณี Baseline ในเว็บตรงกับผลใน Python 100%

### Phase 4: QA, Verification & Deployment

* **สิ่งที่ต้องทำ:**
  1. เขียน Unit Test สั้นๆ เช็กความตรงกันของคณิตศาสตร์ระหว่าง Python กับ `simulator.ts`
  2. Deploy เว็บขึ้น Vercel หรือ Cloudflare Pages พร้อมเช็กให้แน่ใจว่า **รันแบบ Offline / Localhost ได้ 100%** (เผื่อเน็ตหน้างานคณะวิทย์หรือห้าง Parkson มีปัญหา)
  3. Generate `presentation-assets/summary_report.md` สรุปตัวเลขจริงทุกจุดเพื่อเอาไปใส่สไลด์ 10 หน้า

---

## 4. Data Contract: โครงสร้าง `model_artifacts.json` (สะพานเชื่อม Python $\rightarrow$ React)

```json
{
  "meta": {
    "scale": "country_or_city",
    "sample_size": 0,
    "target_metric": "waste_sector_co2e_per_km2_yr",
    "target_unit": "tons CO2e / km2 / year",
    "generated_at": "2026-11-27T00:00:00Z"
  },
  "model_comparison": [
    { "name": "LinearRegression", "cv_r2": 0.0, "cv_rmse": 0.0, "cv_mape": 0.0 },
    { "name": "Ridge", "cv_r2": 0.0, "cv_rmse": 0.0, "cv_mape": 0.0 },
    { "name": "RandomForestShallow", "cv_r2": 0.0, "cv_rmse": 0.0, "cv_mape": 0.0 }
  ],
  "selected_model": {
    "name": "Ridge",
    "intercept": 0.0,
    "scaler_mean": {},
    "scaler_std": {},
    "coefficients": {
      "waste_density_kg_km2_day": 0.0,
      "pct_open_burn": 0.0,
      "pct_open_dump": 0.0,
      "collection_rate": 0.0
    },
    "feature_importance": [
      { "feature": "pct_open_burn", "weight": 0.0, "label": "Open Burning (%)" }
    ]
  },
  "benchmarks": {
    "tipping_point_value": 0.0,
    "tipping_point_definition": "Median (50th pct) of High-Emission Cluster (Cluster 2 = 29.398; Early Warning P25 = 17.122) — updated from initial P25 draft",
    "clusters": [
      { "id": 0, "label": "Low Emission (Best-Case)", "color": "#10b981", "centroid": {} },
      { "id": 1, "label": "Moderate (Regional Peers)", "color": "#f59e0b", "centroid": {} },
      { "id": 2, "label": "High Emission (Critical)", "color": "#ef4444", "centroid": {} }
    ],
    "countries": [
      {
        "iso3": "LAO",
        "name": "Laos",
        "cluster_id": 1,
        "waste_density": 0.0,
        "pct_open_burn": 0.0,
        "collection_rate": 0.0,
        "actual_emission": 0.0,
        "predicted_emission": 0.0
      }
    ]
  },
  "scenarios_presets": {
    "low": { "label": "Low (Policy Action)", "growth_rate": 0.015, "collection_rate": 0.85, "pct_open_burn": 0.05 },
    "mid": { "label": "Median (Regional BAU)", "growth_rate": 0.025, "collection_rate": 0.55, "pct_open_burn": 0.25 },
    "high": { "label": "High (Stress Test)", "growth_rate": 0.04, "collection_rate": 0.35, "pct_open_burn": 0.45 }
  }
}
```

---

## 5. กฎเหล็กที่ต้องกำกับ Agent (Non-Negotiable Guardrails)

* **ห้ามสร้างข้อมูลปลอม (No Synthetic/Mock Data):** ห้าม Agent แอบสร้างตัวเลขสุ่มหรือ Mock Dataset ขึ้นมาเทรนโมเดลเด็ดขาด ถ้าดึงไฟล์จาก World Bank / EDGAR อัตโนมัติไม่ได้ ให้ Agent หยุดและแจ้งลิงก์ให้คุณดาวน์โหลดไฟล์ CSV จริงมาวางใน `data/raw/`
* **ห้ามใช้ค่าฝุ่นรวมทั้งเมือง (No Ambient Air Confounding):** ตัวแปรเป้าหมาย $y$ ต้องมาจาก **ภาคขยะโดยตรง (Waste Sector Emissions)** หรือสูตร Emission Factor เฉพาะการเผา/กองขยะเท่านั้น ห้ามดึงค่า $PM_{2.5}$ รวมของทั้งเมืองมาเทรนตรงๆ
* **ห้าม Overfit โมเดลบนข้อมูลขนาดเล็ก:** หากหลัง Merge แล้วเหลือข้อมูล $N < 200$ แถว ห้ามใช้ XGBoost / Deep Learning ที่ซับซ้อน ให้ยึด Linear / Ridge / Shallow Random Forest และรายงานผลจาก Cross-Validation เสมอ
* **ห้ามสับสนสเกล (Strict Scale Consistency):** ทุกหน่วยต้องแปลงเป็นต่อพื้นที่ ($\text{km}^2$) หรือระบุสเกลชัดเจน ห้ามเอาค่าเฉลี่ยทั้งประเทศลาวไปเรียกเป็น "ความหนาแน่นระดับหมู่บ้าน"
* **Web Simulator ต้องทำงานได้แม้ไม่มีอินเทอร์เน็ต:** ห้ามผูกการคำนวณหน้าเว็บไว้กับ Backend API ที่เสี่ยงล่มตอนพรีเซนต์ ให้รันคำนวณฝั่ง Client จาก `model_artifacts.json` โดยตรง
