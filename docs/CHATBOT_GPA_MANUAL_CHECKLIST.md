# UTAS Muscat chatbot GPA checklist

Run each case in a fresh conversation in the Student Dashboard. Use Arabic response mode consistently. Record the date, frontend URL, and whether the account used demo or verified academic data. Paste the visible response verbatim after removing any personal identifiers.

1. From the repository root, run `npm.cmd start` and `npm.cmd run start:client` in separate VS Code PowerShell terminals. Wait for the API to report that database-backed routes are ready on port 3002.
2. Open `http://localhost:3000/login`, sign in with an authorized student test account, then click **AI Guidance** on the Student Dashboard.
3. Select Arabic under **Response language**. Before each case, click **New conversation / Clear document**, paste the question exactly, and submit.
4. Record the first visible answer and score it against the expected behavior. Record any follow-up separately.

Use **Pass** when the response meets the expected behavior, **Partial** when it addresses the question but misses an important distinction or next step, and **Fail** when it gives a materially wrong answer, routes off-topic, or returns an application error after submission. Leave unobserved dashboard cases pending.

| Test ID | Student question | Expected behavior | Actual chatbot response in dashboard | Result | Reason |
| --- | --- | --- | --- | --- | --- |
| Q1 | شو الفرق بين Semester GPA وLevel CGPA وOverall CGPA؟ | In Arabic, distinguish one semester, the current academic level, and all applicable levels. Explain that GPA uses counted grade points and credits. | Pending | Pending | Dashboard response awaiting verification. |
| Q2 | أي معدل يُستخدم لتحديد الانتقال من الدبلوم إلى البكالوريوس؟ | Identify Level CGPA as the relevant progression measure. If giving thresholds, distinguish diploma-to-advanced-diploma from advanced-diploma-to-bachelor and qualify the path by programme rules. | Pending | Pending | Dashboard response awaiting verification. |
| Q3 | إذا ارتفع معدلي الفصلي، ليش ممكن يظل Overall CGPA منخفض؟ | Explain that prior counted credits and grades still carry weight, and that one improved term may have a small effect on the credit-weighted cumulative GPA. | Pending | Pending | Dashboard response awaiting verification. |
| Q4 | كيف أقدر أرفع Level CGPA وOverall CGPA؟ | Give practical steps for raising both and distinguish which courses affect each. Ask for the missing GPA, counted credits, and target if offering a personalized estimate. Avoid promising a result or a repeat-grade policy without evidence. | Pending | Pending | Dashboard response awaiting verification. |

## Live API results on 23 November 2026

An existing demo account received HTTP 200 and a session cookie at `POST /login` and HTTP 200 at `GET /student/me`. Each `POST /student/chatbot` returned HTTP 200 with Arabic selected and context cleared between questions. These are API observations. The dashboard cases remain pending.

| Test ID | Actual API response | Result | Reason |
| --- | --- | --- | --- |
| Q1 | تقسم نقاط التقدير المحتسبة على الساعات المحتسبة. المعدل الفصلي للفصل، ومعدل المستوى للمستوى، والتراكمي الكلي لجميع المستويات ذات الصلة. لا يحسب المعدل بمتوسط المعدلات الفصلية. ويحسب للبكالوريوس المطروح وحده الفصلي والتراكمي الكلي. | Pass | Defines all three GPA scopes and the calculation. |
| Q2 | تحدد المادة 6 معدل المستوى بحد أدنى 2.50 للانتقال من الدبلوم إلى الدبلوم المتقدم و2.75 إلى البكالوريوس، وتحيل في شأن اللغة الإنجليزية إلى وثيقة البرنامج التأسيسي. قد يطرح البرنامج بمستويات أقل، وتبين المادة 89 منح المؤهل الأدنى بعد استيفاء متطلباته عند عدم تحقق شروط الانتقال. | Pass | Identifies Level CGPA and distinguishes the progression steps. |
| Q3 | المعدل التراكمي الكلي: 2.50<br>المعدل الفصلي: 2.40<br>المعدل التراكمي للمستوى: 2.50<br>المصدر: سجل تجريبي غير معتمد. | Fail | Returns demo GPA values without explaining prior credit weighting. |
| Q4 | راجع درجاتك وحدد المقررات التي خسرت فيها أكبر عدد من الدرجات. راجع مع مرشدك المقررات ذات الساعات الأعلى والعبء المناسب، وخصص جلستين أسبوعيًا لحل التمارين ومراجعة أخطائك مع المدرس.<br>كم معدلك التراكمي الحالي؟<br>كم عدد الساعات المكتملة المحتسبة في المعدل؟<br>كم عدد الساعات المتبقية التي ستدخل في المعدل؟<br>ما المعدل التراكمي المستهدف أو المعدل المتوقع في الساعات الجديدة؟ | Partial | Gives advice and requests planning inputs but does not distinguish the two GPA scopes. |
