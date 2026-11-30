# UTAS Muscat bilingual intent training

This is an offline supervised classification pipeline for **AI-Based Chatbot for Student Support**. The live advisor and its Dataset 2 retrieval continue to run independently.

## Graduation project training milestones

An actually trained and independently evaluated bilingual NLP classifier is a required final project deliverable. The current milestone is collection and validation readiness. Training begins when approved, authentic questions pass validation in both languages.

The first training milestone covers `course_registration` and `academic_support`. Collect 80 training questions and 20 independent evaluation questions using the workflow below. Once the data pass validation, fit the offline pilot and retain its model and evaluation report. Pilot metrics apply to its two selected intents.

For the final project, expand collection and independent evaluation to cover these student needs using the same pipeline:

| Student need | Existing label and labeling boundary |
| --- | --- |
| GPA improvement | `gpa_cgpa` for GPA targets, improvement scenarios and GPA calculations |
| Failed courses | `failed_courses` for failures, repeats and recovery after a failed course |
| Academic advising | `academic_support` for contacting an advisor or requesting human help |
| Course registration | `course_registration` for enrolment, add/drop and section availability |
| Graduation | `graduation_requirements` for degree completion and award eligibility |
| Personalized academic support | `recommendations` for tailored study or course advice and `academic_support` for requests to speak with someone. Resolve ambiguous requests during annotation. |

Track coverage by intent and language before expanding the trained label set. For each run, record the chosen labels, freeze the independent evaluation set before fitting, and save the trained model with accuracy, precision, recall, F1 and the confusion matrix. Reserve a fresh independent final holdout if pilot results inform changes to labels or model settings. Personalized academic support is an intent to recognize from question wording. Student-specific calculations, data access and answers remain with the chatbot's existing response workflow.

## Data inspection and evaluation status

| Source inspected | Finding | Training use |
| --- | --- | --- |
| `server/chatbot-knowledge/academic_knowledge.json` | 34 official-source knowledge records and zero labeled student questions | Retrieval evidence |
| `server/advisor/training.json` | 102 legacy English example phrases with intent keys and no student provenance | Excluded |
| `server/advisor/evaluation.json` | 120 English phrases documented as developer-authored | Excluded |
| `server/dataset/` | Synthetic student records and related academic data | Excluded |

**Authentic labeled examples available in the inspected project: zero.** No authentic corpus was used to fit a model. Final accuracy, precision, recall, F1 and confusion matrix are unavailable. The separately documented synthetic pilot has its own local artifact and evaluation and remains eligible only for development shadow mode.

With the current material, the chatbot can continue using rules and official knowledge retrieval. Supervised Arabic–English classification becomes feasible once both splits have approved real questions. Word and character TF-IDF with logistic regression is a practical first baseline. It can be compared with a linear SVM or multilingual embeddings using development data once enough questions are available. A bilingual benchmark is required before reporting accuracy for any of these approaches.

## Files

| File | Role |
| --- | --- |
| `corpus.py` | Intent vocabulary, schema, provenance declaration, language checks, split isolation and pilot coverage checks |
| `text_processing.py` | Shared Unicode normalization and word tokenization. Arabic letters, English words, digits and course-code separators remain available as features |
| `train.py` | Fits TF-IDF and class-balanced logistic regression using training rows only. Evaluates on the supplied holdout and compares with a train-only majority-class baseline |
| `predict.py` | Loads a trusted trained artifact for local inference and returns a task intent or null when the input has no learned features |
| `requirements.txt` | Scikit-learn version for the training environment |
| `.gitignore` | Keeps local corpus files, environments and model artifacts outside version control |

## Authentic data needed

### Manual collection for the two-intent pilot

The header-only CSVs in `templates/` are the collection, training and independent evaluation templates. Copy them into the git-ignored `data/` directory using the commands below. Enter authentic, human-authored UTAS Muscat questions in `data/collection.csv`, then copy approved rows into `data/train.csv` or `data/evaluation.csv`. Save as CSV UTF-8 with comma delimiters. If using a spreadsheet editor, import the columns as text to preserve wording and codes.

| Intent | Language | Training | Independent evaluation |
| --- | --- | ---: | ---: |
| `course_registration` | Arabic (`ar`) | 20 | 5 |
| `course_registration` | English (`en`) | 20 | 5 |
| `academic_support` | Arabic (`ar`) | 20 | 5 |
| `academic_support` | English (`en`) | 20 | 5 |
| **Total** | | **80** | **20** |

| CSV column | What to enter |
| --- | --- |
| `id` | Unique opaque question ID |
| `text` | Original wording, including dialect, spelling and punctuation, after privacy review |
| `language` | `ar` for Arabic or `en` for English. Use `mixed` for natural code-switching and keep those rows outside the initial 100-question target. A course code alone does not make an Arabic question mixed. |
| `intent` | `course_registration` for enrolling, add/drop, seats or registration procedure. Use `academic_support` for contacting an advisor or requesting human academic help. Label the student's main goal. |
| `group_id` | Opaque ID shared by related rows from the same student or session and by translations or near-duplicates of the same question. Merge groups when a row links them. |
| `source` | Non-identifying code for the approved collection channel |
| `source_ref` | Unique opaque reference to the original question in the restricted provenance register |
| `consent_ref` | Opaque reference to the consent or authorization record covering training and evaluation |
| `review` | Enter `approved_authentic_deidentified` after authenticity, permission and privacy review |

1. Collect questions students actually asked through an approved channel. Record the permission to use them for training and evaluation in a restricted register. Keep names, student numbers, contact details and consent documents outside the CSVs. If de-identification would change the intent or require rewriting the question, omit it.
2. Have two people label the intent and language independently, then resolve disagreements before exporting. Hold ambiguous, multi-intent and out-of-scope questions for separate review. Use original questions only. Exclude invented examples, generated variants and translated copies.
3. Remove duplicates before splitting. Target **80 training questions and 20 independent evaluation questions**, with 20 training and 5 evaluation questions for each combination of intent and language. Use one question per independent group to meet that target. If keeping multiple questions from a group, keep them in the same split and count the group once toward each applicable coverage minimum. Freeze the evaluation split before fitting or tuning.
4. Run validation. It checks review declarations, expected labels, script compatibility, independent-group counts by intent and language, duplicate IDs, source references and normalized text, shared groups and strong cross-split text similarity. Review consent, intent, dialect, paraphrases and translations manually. Script checks and text similarity cannot verify those decisions.

### Run the CSV pilot in VS Code

From the repository root, open a PowerShell terminal. Run the setup block once to initialize the local copies. Keep your filled files under `data/`.

```powershell
cd ai-training
New-Item -ItemType Directory -Force data | Out-Null
foreach ($name in 'collection', 'train', 'evaluation') {
    if (-not (Test-Path "data/$name.csv")) {
        Copy-Item "templates/$name.csv" "data/$name.csv"
    }
}
python -m venv .venv
```

After filling and reviewing both splits, run validation. This step uses the Python standard library.

```powershell
.\.venv\Scripts\python.exe train.py --train data/train.csv --evaluation data/evaluation.csv --intents course_registration academic_support --validate-only
```

After validation passes, install the model dependencies and run training from the same directory.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe train.py --train data/train.csv --evaluation data/evaluation.csv --intents course_registration academic_support --output artifacts/pilot-001
```

A successful run saves `intent_model.joblib` and `evaluation.json` together. The report contains accuracy, precision, recall, F1, support, a confusion matrix and per-language results. Use a fresh output directory for a new run. The pilot measures only the two selected intents and is offline. The three templates contain zero question rows, and no training or evaluation has been performed.

Training and held-out evaluation run in the same command. To read the saved metrics, run:

```powershell
Get-Content -Raw -Encoding UTF8 artifacts/pilot-001/evaluation.json
```

Use `evaluation.accuracy` for accuracy and `evaluation.classification` for per-intent precision, recall, F1 and support, plus macro and weighted averages. In `evaluation.confusion_matrix`, rows are true labels and columns are predicted labels in `label_order`. Inspect `by_language` for Arabic and English separately and compare with `baseline_most_frequent`. The validator enforces minimum group counts, so review the printed counts to confirm the intended balance.

### JSONL inputs and broader intent coverage

Collect authorized, de-identified questions originally asked by UTAS Muscat students. Use approved advising logs or opt-in collection. Preserve original English, Modern Standard Arabic, Omani Arabic and code-switching. Redact direct identifiers while preserving public course codes. Have reviewers independently label intent and adjudicate ambiguous cases. Use a single primary intent per row for this model; keep unresolved multi-intent queries for separate review.

Export two UTF-8 JSON Lines files, one object per actual question, with these string fields:

| Field | Value |
| --- | --- |
| `id` | Stable unique opaque question ID |
| `text` | Original student wording after privacy review |
| `intent` | Label defined in `corpus.py` |
| `language` | `en`, `ar`, or `mixed`. Arabic questions containing an isolated course code can use `ar` |
| `group_id` | Opaque split group shared by questions from the same student or session and by cross-language translations, paraphrases or re-exports of the same question. Merge linked groups transitively before splitting |
| `source_ref` | Unique opaque reference to the approved original utterance, traceable by authorized reviewers outside the corpus |
| `review` | `approved_authentic_deidentified` following source and privacy review |

The pipeline checks the review declaration and common identifier patterns. Collection approval, authenticity, complete de-identification and semantic grouping require human review. The code rejects cross-split shared groups and repeated source references, IDs, normalized text and strongly similar cross-split text. Lexical similarity can catch close rewordings but cannot establish that translations, unrelated-looking paraphrases or questions from the same student are isolated.

For the default 15 intents, the configurable scope starts at **600 training rows and 150 evaluation rows**. For every included intent, provide at least 20 independent groups in each of English and Arabic for training and at least five in each for evaluation. Those floors are pilot gates, and five held-out groups per language per intent are too few for a strong production claim. Include separately labeled naturally mixed questions in both splits to evaluate code-switching. Include real unsupported questions with `out_of_scope` as an additional label before using the model for rejection. Holdouts should reflect intake, academic level, departments and real question distributions. Avoid tuning on the evaluation set. If tuning is needed, take a separate group-isolated development split from training.

## VS Code commands

Open the project in VS Code with CPython 3.12 or 3.13 available. In a PowerShell terminal:

```powershell
cd ai-training
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe train.py --train data/train.jsonl --evaluation data/evaluation.jsonl --validate-only
.\.venv\Scripts\python.exe train.py --train data/train.jsonl --evaluation data/evaluation.jsonl --output artifacts/run-001
```

Supply both reviewed input files before running validation or training. The validator runs without scikit-learn. To scope a pilot, pass the same `--intents` list in both commands. Choose a new output directory for each run. Successful training saves `intent_model.joblib` and `evaluation.json` together. The report includes accuracy, per-intent precision, recall, F1 and support, macro and weighted averages, language breakdowns when examples exist, and a confusion matrix whose rows are true labels and columns are predictions. It also records input hashes, the seed and dependency versions. To reproduce a run, keep the same inputs, package versions and interpreter.

## Integration boundary

### Development shadow mode

The existing synthetic pilot can observe authenticated chatbot requests in a local development server. Set both variables before starting the backend:

```powershell
$env:NODE_ENV = 'development'
$env:NLP_SYNTHETIC_SHADOW = 'true'
npm.cmd start
```

The server reads `artifacts/synthetic-pilot-003/intent_model.joblib` under `ai-training/` and uses the local `.venv` interpreter by default. Set `NLP_SHADOW_PYTHON` to a trusted interpreter path if the dependencies are installed elsewhere. Install the pinned requirements and ensure the development server account can read the artifact. Use only the trusted local synthetic model. Joblib artifacts can execute code on load.

The observer runs asynchronously after routing. It records the label, uncalibrated model probability when supported, and a diagnostic status. It sends only the question text to a local Python subprocess, without records, session data or document text. Logs omit question text, student identifiers and raw worker errors. Crisis responses are excluded. One active prediction is allowed at a time and overlapping requests are skipped. A subprocess can take up to 30 seconds before timing out. A no-feature input, missing artifact, worker failure, unsupported existing route, or score below 0.65 has its own diagnostic status. The route check and threshold are development heuristics. They do not validate out-of-scope detection.

Unset `NLP_SYNTHETIC_SHADOW` or set it to `false` to disable observation. The observer is disabled outside explicit development mode. The diagnostic never selects a route or changes any response. The synthetic holdout results and shadow execution are technical evidence. Real student validation is still required for model acceptance.

`predict.py --model artifacts/run-001/intent_model.joblib` accepts a UTF-8 JSON object with a `question` string on standard input. Add `--confidence` to request the classifier score. Review performance by language and intent, validate abstention on separate development examples, and map approved intent labels to existing advisor handlers before considering any routing change.

Intent training learns to map student questions to labels. Dataset 2 retrieval finds official evidence at answer time, including Arabic and English evidence and citations. The classifier does not supply university policies, read academic records, select a response language or compose a response. Integrate it as an optional intent signal and leave language selection, retrieval and evidence citation with the existing chatbot.

References: [TF-IDF](https://scikit-learn.org/stable/modules/generated/sklearn.feature_extraction.text.TfidfVectorizer.html), [logistic regression](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LogisticRegression.html), and [classification reports](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.classification_report.html).
