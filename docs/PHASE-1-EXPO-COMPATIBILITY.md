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

## تدقيق إضافي لحزم Expo SDK 54 — 2026-12-28
تمت مقارنة manifest الهاتف مباشرة مع قائمة Expo الرسمية للحزم المضمنة في فرع SDK 54 (packages/expo/bundledNativeModules.json في مستودع expo/expo، ref: sdk-54).

الحزم التالية في artifacts/mobile/package.json ليست متوافقة مع خط SDK 54 الحالي، لأنها محددة على إصدارات SDK 56:

| الحزمة | الموجود حالياً | إصدار SDK 54 الموصى به رسمياً |
|---|---:|---:|
| expo-contacts | ^56.0.7 | ~15.0.11 |
| expo-crypto | ^56.0.4 | ~15.0.9 |
| expo-local-authentication | ^56.0.4 | ~17.0.9 |
| expo-notifications | ^56.0.15 | ~0.32.17 |
| expo-secure-store | ^56.0.4 | ~15.0.8 |

هذه قيم قائمة SDK 54 الرسمية التي تم جلبها من ملف Expo نفسه، وليست تخميناً من رقم الإصدار. بقية إصدارات Expo الظاهرة في manifest تمت مقارنتها مبدئياً؛ يجب تشغيل pnpm exec expo install --check بعد معالجة lockfile للتحقق الشامل.

## قرار التنفيذ
- لا نغيّر package manifests قبل وجود pnpm فعلي لتوليد pnpm-lock.yaml ثم التحقق عبر pnpm install --frozen-lockfile.
- بعد توحيد تعريفات React على خط React 19.1 المتوافق مع SDK 54، يجب فحص peers للحزم الويب وإعادة التوليد ثم تشغيل typecheck وExpo install check.
- لا نحدّث React/React Native أو Expo إلى SDK أحدث؛ خط المشروع المعتمد حالياً Expo 54 / React Native 0.81.5 / React 19.1.0.
## نتيجة فحص CI بعد التدقيق — 2026-12-28
- Run 52178834713 انتهى بالفشل. رابط التشغيل: https://github.com/hafizabrahem75-cpu/Nexora/actions/runs/52178834713
- pnpm install --frozen-lockfile نجح، وفحوص typecheck:libs وapi-server وmobile وscripts نجحت.
- الفشل الوحيد المسجل في artifacts/mockup-sandbox عند calendar.tsx:132 وspinner.tsx:7، والخطأ TS2322 في React.Ref مع تعريف VoidOrUndefinedOnly متكرر.
- أثبت فحص pnpm-lock.yaml أن mockup-sandbox يسحب @types/react 19.2.14 و@types/react-dom 19.2.3، بينما mobile مثبت على @types/react ~19.1.10 و@types/react-dom ~19.1.7، وحزم React Native في lockfile مربوطة بتعريفات React 19.1.17. كما أن catalog في pnpm-workspace.yaml يستخدم ^19.2.0 لكلا حزمتي types. هذا اختلاف مثبت في lockfile يفسر تضارب Ref.

## الإصلاح المطلوب — لم ينفذ بعد
- توحيد @types/react و@types/react-dom في catalog وعلى مستوى workspace إلى سلسلة 19.1 المتوافقة مع React 19.1.0 وExpo SDK 54 / RN 0.81.5، ثم إعادة توليد pnpm-lock.yaml باستخدام pnpm 10.28.1 (ممنوع تحرير lockfile يدوياً).
- يجب الحفاظ على التوافق مع peer dependencies لحزم Radix وreact-day-picker وVite قبل اعتماد النسخ النهائية.
- بعد تحديث lockfile، إعادة تشغيل pnpm install --frozen-lockfile ثم pnpm run typecheck. لا يعتبر الإصلاح ناجحاً حتى ينجح CI.
- لم يتم تعديل calendar.tsx أو spinner.tsx لأنهما موضع ظهور التعارض لا مصدره.

## تنفيذ إصلاح التبعيات آلياً — 2026-12-28
- تم تعديل catalog في pnpm-workspace.yaml لتوحيد @types/react على ~19.1.17 و@types/react-dom على ~19.1.7، وإزالة اختلاف catalog بين تطبيق الهاتف وmockup-sandbox.
- تم تحويل تطبيق الهاتف لاستخدام catalog نفسه لتعريفات React بدلاً من نطاق مستقل.
- تمت مواءمة حزم Expo التي كانت على SDK 56 مع إصدارات SDK 54 الرسمية: expo-contacts ~15.0.11، expo-crypto ~15.0.9، expo-local-authentication ~17.0.9، expo-notifications ~0.32.17، expo-secure-store ~15.0.8.
- أضيف workflow باسم refresh-lockfile.yml ليشغل pnpm 10.28.1 على GitHub Actions ويعيد توليد pnpm-lock.yaml ثم يحفظ التغيير على فرع العمل. هذا يحل عائق عدم وجود طرفية محلية دون مطالبة المستخدم بتشغيل الأوامر.
- التغييرات محفوظة على audit/phase-1-baseline فقط. لم يتم تعديل main.
- التحقق النهائي ما زال جارياً؛ يجب انتظار lockfile workflow ثم CI. لا تعتبر المرحلة 1 منتهية قبل نجاح frozen install وtypecheck وExpo install check.
