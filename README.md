# SAMAR OS — نظام الإدارة المؤسسية لمنظمة ثمر للبيئة والتنمية

**SAMAR Organization for Environment & Development — Enterprise Management System**

منصة إدارة مؤسسية متكاملة (PWA) تدعم العربية (RTL) والإنجليزية (LTR)، مبنية وفق بنية معيارية (Modular Architecture) باستخدام **React.js + Ant Design + Express.js + Sequelize + PostgreSQL**.

---

## الوحدات الرئيسية (System Modules)

1. **لوحة التحكم الرئيسية (Dashboard)** — مؤشرات الأداء المؤسسي والرسوم البيانية حسب صلاحيات المستخدم.
2. **الموارد البشرية (HR Management)** — الموظفون، العقود، الإجازات مع دورة الاعتماد، الحضور والانصراف، تقييم الأداء، التدريب، والخدمة الذاتية للموظفين.
3. **البرامج والمشاريع (Programs & Projects)** — البرامج، المشاريع، الأنشطة، المخاطر، وحساب نسب الإنجاز.
4. **الإدارة المالية (Financial Management)** — الموازنات وبنودها، الإيرادات والمصروفات، المدفوعات، السلف، مع تطبيق **فصل المهام (Segregation of Duties)**.
5. **المشتريات (Procurement)** — الموردون، طلبات الشراء، عروض الأسعار، أوامر الشراء، الاستلام والفواتير.
6. **المخازن والأصول (Inventory & Assets)** — الأصناف، حركات المخزون الذرية، تنبيهات حد الطلب، سجل الأصول والعهدة والصيانة.
7. **الشركاء والمانحون (Partners & Donors)** — الجهات المانحة، الشركاء، الاتفاقيات ومواعيد التقارير.
8. **الوثائق والأرشيف (Document Management)** — رفع الملفات، إدارة الإصدارات، مستويات السرية (Clearance Levels)، المراسلات.
9. **المتابعة والتقييم والمساءلة والتعلم (MEAL)** — مؤشرات الأداء، النتائج والتحقق، خطط المتابعة، الزيارات الميدانية، التقييمات.
10. **الحماية والشكاوى (PSEA & Safeguarding)** — وحدة معزولة تماماً بتشفير **AES-256-GCM** لهوية المشتكي وتفاصيل الشكوى، مع نموذج بلاغ عام مجهول الهوية (`/report-concern`) وإحصائيات غير كاشفة للهوية.
11. **الاجتماعات والقرارات (Meetings & Decisions)** — الجدولة، جدول الأعمال والمحاضر، القرارات وتحويلها إلى مهام.
12. **المهام والإشعارات (Tasks & Notifications)** — إدارة المهام، الإشعارات الفورية، والتذكيرات التلقائية.
13. **التقارير والتصدير (Reporting System)** — 13 تقريراً إدارياً ومالياً وتشغيلياً وإحصائياً مع التصدير إلى **Excel (XLSX)** و**PDF**.
14. **الأمان والصلاحيات (RBAC & Audit Logs)** — 12 دوراً افتراضياً، نطاق بيانات متعدد المستويات (`all` / `office` / `department` / `own`)، سجل تدقيق شامل، وعزل صلاحيات PSEA عن مسؤول النظام التقني.

---

## التشغيل المحلي (Local Development)

### المتطلبات
- **Node.js 20+** (لا يلزم تثبيت PostgreSQL محلياً — يتضمن المشروع `embedded-postgres` للتشغيل السريع).

### الخطوات

```bash
# 1. تثبيت الحزم
npm install

# 2. تشغيل قاعدة بيانات PostgreSQL المحلية (في نافذة طرفية مستقلة)
npm run db:local

# 3. تشغيل Migrations والبيانات الأولية (في نافذة طرفية أخرى)
npm run db:migrate
npm run db:seed

# 4. تشغيل الخادم والواجهة معاً
npm run dev
```

- **الواجهة الأمامية (Frontend):** `http://localhost:5173`
- **واجهة البرمجة (Backend API):** `http://localhost:4000/api/health`
- **بوابة الشكاوى العامة:** `http://localhost:5173/report-concern`

### حسابات التجربة (بيئة التطوير فقط)

| الدور | البريد الإلكتروني | كلمة المرور |
|---|---|---|
| مسؤول النظام (System Admin) | `admin@samar.org` | `Admin@Samar2026` |
| المدير التنفيذي (Executive Director) | `ed@samar.org` | `Samar@2026` |
| مدير البرامج والمشاريع | `programs@samar.org` | `Samar@2026` |
| المدير المالي | `finance@samar.org` | `Samar@2026` |
| مدير الموارد البشرية | `hr@samar.org` | `Samar@2026` |
| مدير العمليات | `ops@samar.org` | `Samar@2026` |
| مسؤول الحماية وPSEA | `psea@samar.org` | `Samar@2026` |
| موظف (الخدمة الذاتية) | `employee@samar.org` | `Samar@2026` |

---

## الاختبارات (Testing)

```bash
npm test
```

تشمل الاختبارات الآلية: المصادقة وقفل الحساب وتدوير الجلسات، صلاحيات RBAC ونطاق المكتب وإخفاء الرواتب، دورة الاعتماد المالية وفصل المهام والمخزون، وعزل وتشفير وحدة PSEA.

---

## النشر على Railway (Production Deployment)

1. أنشئ مشروعاً جديداً على **Railway** وأضف خدمة **PostgreSQL**.
2. أضف خدمة **Backend** مرتبطة بمستودع GitHub:
   - Root Directory: `backend`
   - Start Command: `npm run start:prod` (يشغّل `db:migrate` تلقائياً ثم يبدأ الخادم).
   - المتغيرات المطلوبة: `NODE_ENV=production`, `DATABASE_URL` (من خدمة PostgreSQL), `DB_SSL=true`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATA_ENCRYPTION_KEY`, `CORS_ORIGINS`.
   - بعد أول نشر، نفّذ البذور الأولية مرة واحدة مع تعيين `SEED_ADMIN_EMAIL` و`SEED_ADMIN_PASSWORD`:
     ```bash
     npx sequelize-cli db:seed --seed 20261222000001-roles-permissions.js
     npx sequelize-cli db:seed --seed 20261222000002-admin-user.js
     ```
3. أضف خدمة **Frontend** مرتبطة بنفس المستودع:
   - Root Directory: `frontend`
   - Build Command: `npm run build`
   - Start Command: `npm start`
   - المتغيرات المطلوبة: `NODE_ENV=production`, `BACKEND_URL` (رابط خدمة Backend الداخلية أو العامة).
