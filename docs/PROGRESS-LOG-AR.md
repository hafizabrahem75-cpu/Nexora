# سجل تقدم نيكسورا — 2026-12-28

## القرارات الثابتة
- لا استضافة الآن؛ الأولوية إصلاح المشكلات والتبعيات وإكمال الميزات والأمان، ثم APK.
- الاستضافة المفضلة لاحقاً: حلول مجانية قدر الإمكان.
- الذكاء الاصطناعي: Hybrid؛ مفتاح Groq يبقى سرياً على الخادم فقط.
- GitHub هو مصدر الحقيقة، والعمل على فرع منفصل دون تعديل main.
- اتباع ترتيب التنفيذ في `NEXORA_MASTER_PLAN_AR.md` حرفياً.
- لا تُعلّم أي ميزة «جاهزة» إلا بعد اختبار فعلي موثق.

## ترتيب التنفيذ المعتمد
1. تثبيت خط الأساس وإصلاح فحص TypeScript.
2. توافق حزم Expo SDK 54 وتحديث lockfile.
3. اختبارات الوظائف الموجودة.
4. إكمال تجربة المجتمع.
5. المجموعات والقنوات والمجتمعات والاجتماعات.
6. السوق والاكتشاف.
7. الذكاء الاصطناعي Hybrid.
8. الأمان والخصوصية الشاملان.
9. إزالة الاعتماد على Replit (دون نقل استضافة الآن).
10. بناء APK واختباره وتسليمه.

## آخر تقدم موثق
### CI run 52177927164 — فشل جزئي
- Checkout وNode 22.24.0 وpnpm 10.28.1 نجحت.
- `pnpm install --frozen-lockfile` نجح وثبت 1120 حزمة.
- فحص المكتبات المشتركة والخادم والهاتف والـ scripts اجتاز.
- فشل `artifacts/mockup-sandbox` فقط في:
  - `src/components/ui/calendar.tsx:132`
  - `src/components/ui/spinner.tsx:7`
- رمز الخطأ TS2322: تعارض تعريفات `React.Ref` بين نسختين من `@types/react`.
- السبب المحدد من manifest/workspace/lockfile: catalog يطلب أنواع React 19.2.x بينما تطبيق الهاتف يطلب 19.1.x؛ lockfile يحتوي النسختين.
- أضيف تشخيص تفصيلي في `docs/PHASE-1-EXPO-COMPATIBILITY.md`.

## الحالة
- المهمة 1: قيد التنفيذ؛ سبب فشل typecheck معروف ومحدد، لكن الإصلاح لم ينفذ بعد.
- المهمة 2: لم تبدأ.
- المهام 3–10: لم تبدأ حسب الترتيب.
- APK: لم يُبنَ ولم يُختبر.

## الخطوة التالية
توحيد أنواع React/React DOM على إصدارات متوافقة مع React 19.1 وRN 0.81 وExpo 54، ثم توليد pnpm-lock.yaml بأداة pnpm فعلية وتشغيل CI مجدداً. لا تعدل lockfile يدوياً ولا تغيّر ملفات التطبيق لمعالجة تعارض التبعيات.

### تدقيق توافق Expo الإضافي — 2026-12-28
- تمت مراجعة artifacts/mobile/package.json ومقارنته بملف Expo الرسمي packages/expo/bundledNativeModules.json على فرع sdk-54.
- تأكد وجود خمس حزم بإصدارات SDK 56 داخل تطبيق SDK 54: expo-contacts، expo-crypto، expo-local-authentication، expo-notifications، expo-secure-store.
- وثّقت الإصدارات الرسمية المقابلة لـ SDK 54 في docs/PHASE-1-EXPO-COMPATIBILITY.md.
- لم تُعدّل manifests أو lockfile بعد؛ لا يمكن توليد lockfile صحيح دون pnpm فعلي. المرحلة 1 ما زالت قيد التنفيذ، والمرحلة 2 لم تبدأ.
### نتيجة CI 52178834713
- فشل فحص Workspace typecheck بعد نجاح تثبيت 1120 حزمة.
- نجحت فحوص المكتبات والخادم والهاتف والسكربتات؛ فشل mockup-sandbox فقط في calendar.tsx:132 وspinner.tsx:7 بسبب React.Ref type duplication.
- فحص lockfile أكد @types/react 19.2.14 / @types/react-dom 19.2.3 في mockup-sandbox مقابل خط 19.1 في mobile وReact Native. السبب المرجح المؤكد بالملفات هو اختلاف نسخ تعريفات React داخل workspace.
- الإجراء التالي: توحيد types على خط 19.1، توليد lockfile فعلياً بـ pnpm، ثم frozen install + typecheck. لم يُعلن الإصلاح جاهزاً.

### محاولة إصلاح تلقائية — 2026-12-28
- تم توحيد @types/react و@types/react-dom في catalog على سلسلة 19.1 المتوافقة مع React 19.1 / RN 0.81 / Expo 54.
- تطبيق الهاتف أصبح يستخدم catalog المشترك لتعريفات React.
- تمت مواءمة خمس حزم Expo من SDK 56 إلى إصدارات SDK 54 الرسمية.
- أضيف GitHub Actions workflow لتوليد pnpm-lock.yaml تلقائياً باستخدام pnpm 10.28.1 ثم حفظه في فرع التدقيق.
- تشغيل CI رقم 180 قيد التنفيذ، وworkflow تحديث lockfile رقم 2 في قائمة الانتظار. الحالة النهائية غير معروفة بعد.
