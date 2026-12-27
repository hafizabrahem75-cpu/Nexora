# إصلاح توافق أنواع React في مساحة العمل

## التشخيص المؤكد من GitHub Actions
Workflow run: 52177927164
Job: 161348299795
النتيجة: فشل خطوة `pnpm run typecheck` فقط.

نجحت الخطوات التالية:
- Checkout
- Node.js 22.24.0
- pnpm 10.28.1
- `pnpm install --frozen-lockfile` (1120 حزمة، وملف القفل متوافق)

الأخطاء المحصورة في:
- `artifacts/mockup-sandbox/src/components/ui/calendar.tsx:132`
- `artifacts/mockup-sandbox/src/components/ui/spinner.tsx:7`

رسالة TypeScript هي TS2322، وتوضح أن نوع React.Ref مصدره نسخة مختلفة من `@types/react` عن النوع المتوقع، مع اختلاف تعريف `VoidOrUndefinedOnly`.

## السبب الجذري المدعوم بالملفات
- `pnpm-workspace.yaml` يحدد catalog: `@types/react: ^19.2.0` و`@types/react-dom: ^19.2.0`.
- `artifacts/mobile/package.json` يحدد `@types/react: ~19.1.10` و`@types/react-dom: ~19.1.7`.
- سجل lockfile يحتوي فعلياً على أنواع React 19.1.17 المستخدمة في تطبيق الهاتف، وكذلك 19.2.x المستخدمة في mockup-sandbox ومكتبات Radix.
- بالتالي يجمع mockup-sandbox بين تعريفات React متكررة وغير متطابقة، وهذا يفسر خطأ Ref الذي يظهر في مكوني التقويم والتحميل.

## الإصلاح المقترح — لم ينفذ بعد
توحيد نسخ أنواع React على نسخة واحدة متوافقة مع React 19.1 / React Native 0.81 / Expo SDK 54 في كل workspace، ثم توليد lockfile بأداة pnpm نفسها. يجب اختيار النسخة النهائية عبر التحقق من peer dependencies وعدم فرض نسخة غير متوافقة على مكتبات الويب.

## لماذا لم نعدل manifest أو lockfile الآن؟
GitHub file editor لا يشغل pnpm ولا يستطيع توليد lockfile بصورة موثوقة. تعديل catalog فقط سيجعل `pnpm install --frozen-lockfile` يفشل لأن lockfile سيصبح قديماً. لا نعدل lockfile يدوياً ولا نعتبر الإصلاح ناجحاً قبل توليده واختباره في بيئة Node/pnpm حقيقية.

## نتيجة المرحلة حتى الآن
- التثبيت: ناجح.
- typecheck للمكتبات المشتركة: اجتاز.
- typecheck للخادم: اجتاز.
- typecheck للـ scripts: اجتاز.
- typecheck للهاتف: اجتاز.
- typecheck للـ mockup-sandbox: فشل بالخطأين أعلاه.
- بناء Android: لم يُختبر.
