# Nexora — Project Status & Roadmap

> Living handoff document. Update this file after each verified development milestone.
> Last reviewed: 2026-11-17
> Repository: https://github.com/hafizabrahem75-cpu/Nexora
> Branch: main
> Reviewed source commit: f6847213b813e61f2b9a4996dd6c993403c3ad17
> Commit message: Community V4 - Image Support Phase 1
> Important: This review inspects committed source and repository structure. It does NOT prove runtime behavior, production security, or successful device/build tests.

## 1. Project architecture observed

- Mobile app: Expo 54 / React Native 0.81 / TypeScript under `artifacts/mobile`.
- API: Express 5 / TypeScript under `artifacts/api-server`.
- Database: PostgreSQL with Drizzle ORM under `lib/db`.
- Real-time layer: WebSocket manager in `artifacts/api-server/src/lib/wsManager.ts`.
- Workspace: pnpm monorepo with root workspace configuration.
- Mobile routes observed: login, signup, email verification, forgot password, home, profile, community, search, friends, followers/following, conversations/chat, goals, tasks, notes, notifications, settings, admin, Nexora AI and video import.
- API route modules observed: auth, users, friends, follows, community, conversations, goals, tasks, notes, notifications, support, admin and health.

## 2. Implemented foundations found in source

### Accounts and profiles
- Registration/login/logout/current-user flows exist.
- Password hashing uses bcrypt in the authentication route.
- Username and profile-related fields exist.
- Email verification and password-reset token tables and route/UI paths exist.
- Session records and authentication middleware exist.

### Social graph
- Friend request and friendship schema/routes exist.
- Follow schema/routes exist.
- User search and profile routes exist.
- Followers/following screens exist in the mobile app.

### Community
- Post, comment and like schema/routes exist.
- Community feed and following feed functionality was previously implemented.
- Save-post and report-post tables/routes exist.
- Likes list endpoint/UI sheet exists.
- Image upload support exists through a post_images table and community image endpoints.
- Image upload implementation was reported in the Phase 1 checkpoint to validate file signatures/types, enforce a 5 MB decoded-size limit, apply per-user rate limiting, and link uploaded images to posts. Runtime verification is still required.

### Messaging and notifications
- One-to-one conversations, participants and messages have database schemas and API routes.
- WebSocket manager exists for real-time events.
- Notifications schema, routes and mobile context/screen exist.

### Productivity
- Goals, tasks and notes have database schemas, API routes and mobile screens.
- Reminder picker and notification utilities exist.
- App-lock context and lock-screen component exist.

### Administration and support
- Admin API and mobile screen exist.
- Support submission schema, route and screen integration exist.

## 3. Security and production blockers observed or requiring immediate verification

These findings are based on inspected source at the reviewed commit, not a penetration test.

1. Session token storage: the session implementation was observed storing a raw token value in the database. Recommended remediation: generate high-entropy tokens, store only a cryptographic hash, compare hashes on requests, rotate/revoke sessions safely, and migrate existing sessions.
2. Email verification: registration currently assigns `emailVerified: true` rather than requiring successful verification. Email verification must be enforced before production account activation.
3. Email delivery: `artifacts/api-server/src/lib/email.ts` is a development/logging implementation, not a verified production email provider integration.
4. Profile and messaging privacy: privacy preference fields exist, but inspected user/conversation route paths did not demonstrate comprehensive enforcement. Add centralized authorization checks and negative tests for private profiles and messaging restrictions.
5. Account deletion: inspected delete-account route did not require current-password reauthentication. Add reauthentication and consider a confirmation/retention policy.
6. Admin access: `requireAdmin.ts` relies on a shared `DEVELOPER_SECRET` header. Replace with an owner-only admin identity/role, strong reauthentication, least privilege, audit logs, rate limits and secret rotation. Never embed admin secrets in the mobile app.
7. Reset and verification tokens: verify hashing at rest, expiry, one-time use, attempt limits, invalidation and non-enumerating responses.
8. Mobile token storage: verify whether the app uses platform secure storage for authentication tokens; do not assume AsyncStorage is suitable for secrets.
9. Authorization: systematically test ownership checks for posts, images, messages, goals, tasks, notes, reports and admin endpoints.
10. Upload safety: validate actual file bytes, size, ownership, storage isolation, access controls and image processing. Do not trust client-provided MIME types or filenames.
11. Operational security: production HTTPS, secure headers, strict CORS origins, rate limiting, structured redacted logs, secret management, backups and dependency updates remain to be verified.

## 4. Functionality to complete or verify

### Community
- Multi-image posts and video upload/playback.
- Hashtags, mentions, post search and discovery/trending.
- Cursor pagination for feeds and engagement lists.
- Moderation queue and admin report review.
- Block/mute controls and visibility enforcement.
- Verify comment editing/deletion and complete moderation behavior.

### Messaging
- Read receipts and typing indicators.
- Group conversations.
- Message edit/delete and search.
- Media/file attachments.
- Push notifications and robust reconnect/offline behavior.
- Verify WebSocket authentication, authorization and multi-instance scaling.

### Productivity
- Verify subtasks, recurring tasks, recurring goals, calendar views and collaboration.
- Improve notes formatting, organization, search and sharing.
- Verify reminder delivery when app is backgrounded or terminated.

### AI
- Replace mock/template behavior with a real server-side AI integration.
- Implement goal analysis and actionable plans.
- Implement actual video content analysis/transcription and extraction of goals/tasks.
- Keep provider API keys on the server; add quotas, abuse controls, privacy disclosures and cost limits.
- Verify in-chat assistant and smart-reply behavior is not mock-only.

### Notifications
- Configure real push delivery (Android and iOS as applicable).
- Add notification preferences, deep links, delivery/retry handling and device-token lifecycle.

### Design and accessibility
- Review every screen for visual consistency, Arabic-first RTL correctness, responsive layouts, loading/empty/error states and accessibility.
- User's target is a polished premium interface; code presence alone does not establish design completion.

## 5. Replit independence / deployment work

Repository still contains Replit-specific artifacts/configuration such as `.replit`, `replit.nix`, `replit.md`, and artifact metadata. The mobile build script and API configuration must be inspected and refactored to use explicit environment configuration rather than Replit-only host assumptions.

Required work:
- Define separate development, staging and production environment variables.
- Set a configurable API base URL and WebSocket URL; remove hardcoded Replit assumptions.
- Choose a hosting provider for the API and managed PostgreSQL, with a free-tier/cost review before adoption.
- Choose object storage for user uploads.
- Configure migrations, backups, health checks, logs and monitoring.
- Configure Expo/EAS or another supported Android build path and signing credentials.
- Test a release APK on a physical Android device against the production-like API.
- GitHub stores source and history; GitHub alone does not run the API/database or build/test an APK.

## 6. Repository hygiene

The reviewed tree contains generated build output, source maps, TypeScript build metadata and a zip archive. Review what should be tracked; normally keep source/config/lockfiles and exclude reproducible build output, temporary artifacts, local secrets and large generated archives where appropriate. Before deleting anything, verify whether deployment or release workflows depend on it.

## 7. Recommended order of work

1. Create a clean reproducible local development workflow independent of Replit, without changing app behavior.
2. Add automated tests around authentication, authorization, privacy and core API behavior.
3. Harden authentication/session lifecycle and secure mobile token storage.
4. Enforce email verification and implement production email delivery.
5. Enforce profile, messaging and resource ownership/privacy rules; require reauthentication for sensitive actions.
6. Replace shared-secret admin access with owner-only role-based access and audit logging.
7. Complete community media, moderation, pagination and discovery.
8. Complete messaging features and push notifications.
9. Complete goals/tasks/notes and reliable reminders.
10. Implement real AI workflows with server-side secrets and cost controls.
11. Polish all mobile screens and RTL behavior.
12. Deploy backend/database/storage, run security and functional tests, then build/sign/release the APK.

## 8. Verification status and limits

- Confirmed from repository: branch `main` points to commit `f6847213b813e61f2b9a4996dd6c993403c3ad17`.
- Confirmed from source tree: the app, API, DB schema, route modules and screens listed above exist.
- Not verified by this static review: successful clean install/build, database migration on a fresh database, live API behavior, device UX, push delivery, production hosting, penetration test, or release APK.
- Historical audit: `AUDIT.md` contains an earlier review dated 2026-06-17 and must be treated as historical context, not current test evidence.
- Do not assign a single completion percentage until a repeatable test matrix has been run.

## 9. Working rules

- GitHub `main` is the canonical source of truth.
- Make one scoped change at a time; use a feature branch for risky work.
- Inspect current code before editing; do not assume old audit findings are still current.
- Add tests with each security-sensitive change.
- Review diffs before merging to `main`.
- Update this file only with verified outcomes, and record commit hashes for completed milestones.
- Never commit secrets, production credentials, private keys, signing files or real user data.


## تحديث الاستئناف — 2026-12-30

- فرع العمل المعتمد: `audit/phase-1-baseline`؛ لا تغييرات على `main`.
- آخر أساس API مؤكد: `2dbc3f68024c46738a8a07d3f80855174c056352`، ونجح CI رقم 52632870641 (فحص أنواع مساحة العمل + توافق Expo 54 + اختبارات API مع PostgreSQL مؤقت). الرابط: https://github.com/hafizabrahem75-cpu/Nexora/actions/runs/52632870641
- تدقيق واجهة الردود كشف أن API كان يدعم `parentCommentId` لكن `CommentsSheet` لم يعرض الردود أو يرسل معرّف التعليق الأصلي. لذلك لم تكن الميزة مكتملة على الهاتف.
- أضيفت واجهة الردود المتفرعة في `artifacts/mobile/components/CommentsSheet.tsx`: إظهار الردود تحت التعليق الأصلي، زر رد، سياق الرد في حقل الكتابة، وإرسال `parentCommentId` إلى API.
- Commit واجهة الهاتف: `8645f1794a3f7c03b9d0ba5345469a008c32289b`. **لم يتم بعد تأكيد CI لهذا الالتزام**؛ لا تعتبر واجهة الردود مكتملة نهائياً حتى ينجح CI وتُراجع حالات الرد والفشل والتزامن.
- بقايا Replit مؤكدة في `artifacts/mobile/package.json` (أمر dev يعتمد على REPL env vars) و`artifacts/mobile/app.json` (origin لـ replit.com)، إضافة إلى ملفات جذرية مثل `.replit` و`replit.md` و`replit.nix` وملفات artifact metadata. إزالة هذه الآثار تبقى ضمن المرحلة التاسعة، ولا تُحذف قبل مراجعة الاعتماد.
- لا يوجد `eas.json` في جذر تطبيق الهاتف حالياً حسب فحص شجرة المسار؛ إعداد APK مؤجل حتى يكون API قابلاً للوصول من الهاتف. الخادم غير منشور ولا يوجد عنوان API عام معتمد.
- لا تزال هناك عناصر من المرحلة الرابعة لم تُنفذ/تُتحقق: إعجاب التعليقات، تحرير/حذف التعليقات، ترقيم صفحات الخلاصة، الوسائط المتعددة/الفيديو، إدارة البلاغات والحظر والكتم، واختبارات واجهة المجتمع.

### الترتيب التنفيذي الثابت
1. تثبيت واجهة الردود والتحقق من CI واختبار API/UI (قيد التحقق).
2. إكمال ميزات المجتمع المتبقية ذات الأولوية واختبارها.
3. المجموعات والقنوات والمجتمعات والاجتماعات.
4. السوق والاكتشاف.
5. الذكاء الاصطناعي Hybrid من الخادم مع حماية الأسرار والحصص.
6. الأمان والخصوصية الشاملان.
7. إزالة اعتماد Replit دون نقل الاستضافة الآن.
8. إعداد API قابل للوصول (عند قرار الاستضافة) ثم إعداد EAS وبناء APK نظيف واختباره على جهاز فعلي.

ملاحظة: هذا التحديث لا يغيّر مراحل المستخدم المعتمدة؛ يعيد فقط تفصيل بوابة التحقق داخل المرحلة الرابعة ويثبت أن الردود كانت ناقصة في الواجهة قبل الالتزام أعلاه.


## استكمال واجهة الردود — 2026-12-30 (مراجعة ثانية)

- تمت مراجعة تدفق إرسال التعليق والرد بعد إضافة واجهة الردود.
- تحسين الحماية: لا يسمح الإرسال عند غياب المستخدم الحالي، ولا يظهر زر الرد على تعليق متفائل لم يؤكد الخادم إنشاءه بعد.
- تحسين التزامن: عند وصول استجابة POST وحدث WebSocket بترتيب مختلف، تتم إزالة النسخ المكررة باستخدام معرّف التعليق الفعلي، ثم يستبدل الصف المتفائل بالتعليق المؤكد.
- يتم مسح سياق الرد بعد نجاح إرسال الرد فقط، كما تتم إعادة تهيئة سياق الرد عند تبديل المنشور.
- التزام المراجعة والإصلاح: `17aad5f03fa690c1bef0e6ad2f63b74df01f8b38`.
- التحقق: TypeScript/CI لهذا الالتزام لم يُؤكد بعد. نتيجة CI الناجحة رقم 52640012381 تخص التزام توثيق سابق وتحتوي فحوص مساحة العمل وتوافق Expo واختبارات API؛ لا تُستخدم دليلاً على التعديل الأحدث.
- حالة الردود: API لديه دعم parentCommentId واختبارات تحقق سابقة، وواجهة الهاتف أضيفت ثم حُسنت؛ تبقى بوابة التحقق CI على أحدث الالتزامات ومراجعة اختبار تفاعلي فعلي على الهاتف قبل إغلاقها.


## متابعة عمق الردود المتفرعة — 2026-12-30

- أثناء مراجعة الواجهة والخادم، ظهر اختلاف: واجهة الهاتف تعرض مستوى واحداً من الردود فقط، بينما API كان يسمح بالرد على رد سابق (عمق غير محدود عملياً). هذا قد ينشئ ردوداً لا تظهر للمستخدم.
- تم توحيد السلوك على مستوى واحد: API يرفض الرد على ردٍّ (400) مع رسالة عربية، مع استمرار السماح بالرد على تعليق أصلي تابع للمنشور نفسه.
- أضيف اختبار تكاملي يثبت رفض الرد على رد، بالإضافة إلى اختبارات الرد الصحيح ورفض parent من منشور آخر.
- commits: API `ee85c4d49edf830aaf9ac16f552d9b6e8f3a2c51`؛ اختبار `3ce2dbf9c74a1c3176c0908e2c783f093af5873e`.
- CI على commit API رقم 52641536192 كان قيد التشغيل عند آخر فحص؛ وظيفة API بدأت، لكن Workspace typecheck أظهر حالة setup node ملغاة/غير مكتملة. لا نعلن نجاحاً قبل نتيجة نهائية واضحة على أحدث commit.
- حالة المرحلة: الردود المتفرعة موحّدة منطقياً بين UI وAPI، لكنها تبقى قيد التحقق الآلي والاختبار الفعلي للهاتف.


## إضافة حذف التعليقات والردود — 2027-01-01

- أضيف مسار API موثق ومحمي لحذف التعليق بواسطة صاحبه فقط: `DELETE /community/comments/:id`.
- حذف التعليق الأصلي يحذف ردوده التابعة أيضاً، وتُحدّث قيمة `commentsCount` بعدد السجلات المحذوفة، مع بث حدث WebSocket لتحديث واجهات المشاهدين.
- أضيفت واجهة حذف في الهاتف لصاحب التعليق/الرد فقط، مع تأكيد قبل الحذف ورسالة فشل واضحة وتحديث لحظي عند استقبال حدث الحذف.
- أضيف اختبار تكاملي لرفض حذف غير المالك (403)، وحذف المالك (200)، وحذف الردود التابعة، وتحديث العداد.
- Commits: API `0d93afe7a954e5169487df21bb04b0b4fb68ac50`; tests `102d6e874b59c33a1c279339029b9ffcd8602921`; mobile UI `83373d4883e2f62e3188d61f2e0fda0be0be39c2`.
- CI run 53081624225 أُنشئ لاختبار التعديل، لكن حالة API integration job كانت cancelled عند آخر فحص بسبب إلغاء/استبدال تشغيل؛ لا تعتبر الميزة مختبرة بنجاح حتى تشغيل نهائي أخضر.
- حدود التنفيذ الحالي: لا توجد بعد واجهة تحرير التعليق أو إعجاب التعليقات؛ حذف تعليق المستخدم نفسه فقط، ولا يسمح بحذف تعليقات الآخرين من الواجهة. حذف المنشور/الإدارة يخضع لمسارات منفصلة.


## إعجابات التعليقات والردود — 2027-01-01

- أضيف جدول Drizzle `post_comment_likes` بمفتاح أساسي مركب (user_id, comment_id) ومفاتيح خارجية مع حذف متسلسل عند حذف المستخدم أو التعليق.
- تم تصدير المخطط من `lib/db/src/schema/index.ts` كي يشمله تطبيق المخطط واختبارات PostgreSQL.
- أضيفت واجهتا API المحميتان: `POST /community/comments/:id/like` و`DELETE /community/comments/:id/like` مع منع التكرار، التحقق من وجود التعليق، وإرسال حدث WebSocket لعداد الإعجابات.
- أصبحت قائمة التعليقات تعيد `likesCount` و`likedByMe`، وأضيفت أزرار إعجاب للتعليق الأصلي والرد في الهاتف مع تحديث متفائل وتراجع عند الفشل.
- أضيف حدث WebSocket `post_comment_like_updated` إلى اتحاد الأنواع ومعالج واجهة التعليقات.
- اختبارات تكامل جديدة تغطي المستخدم غير الموثق (401)، الإعجاب، تكرار الإعجاب دون مضاعفة العدد، إعجاب الرد، قراءة الحالة، وإلغاء الإعجاب.
- Commits: schema `c18d37636a7a85c255338b02115a2b2207bb0dd2`; schema export `83fa5b9ea2e3750af5e4e9590d8fe1ed4164ba7a`; API `074361c7190acbc50fee4f8945dc0fd3afa5800b`; mobile `8bd551c15467c0d05d2c14bab6b98b26a014099f`; WS types `bedd73f7e2dc701bb1b3479b6544b833ab2ce58a`; tests `d3b7366cfda19b11784a2cba919122622a686cfd`.
- CI run `53085360672` أُنشئ للالتزام الأحدث عند آخر فحص، لكن وظائفه لم تبدأ خطوات الفحص الفعلية بعد بسبب إلغاء/استبدال تشغيل سابق؛ لا تعتبر هذه الإضافة ناجحة آلياً حتى نتيجة نهائية خضراء على HEAD.
- تحرير التعليقات ما زال غير منفذ. اختبار واجهة الهاتف على جهاز فعلي ما زال مؤجلاً إلى مرحلة التحقق العملي، ولا يغني عنه نجاح TypeScript/API.
