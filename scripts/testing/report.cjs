// Build documentation from executed runner results, never from an assumed pass list.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const parser = require(path.join(root, 'client/node_modules/@babel/parser'));
const cache = new Map();
function testsIn(filename) {
  if (cache.has(filename)) return cache.get(filename);
  const source = fs.readFileSync(filename, 'utf8');
  const ast = parser.parse(source, { sourceType: 'unambiguous', plugins: ['jsx'] });
  const entries = [];
  function base(node) {
    if (!node) return '';
    if (node.type === 'Identifier') return node.name;
    return base(node.callee || node.object);
  }
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression' && ['test', 'it'].includes(base(node.callee))) {
      const title = node.arguments[0];
      const fn = node.arguments.find(arg => ['ArrowFunctionExpression', 'FunctionExpression'].includes(arg.type));
      if (title?.type === 'StringLiteral' && fn?.body) {
        const assertions = [];
        function collect(n) {
          if (!n || typeof n !== 'object') return;
          if (n.type === 'ExpressionStatement' && base(n.expression) === 'expect') {
            assertions.push(source.slice(n.start, n.end)); return;
          }
          for (const value of Object.values(n)) if (Array.isArray(value)) value.forEach(collect); else if (value && typeof value === 'object') collect(value);
        }
        collect(fn.body);
        const statements = fn.body.body || [fn.body];
        const actions = statements.filter(n => !(n.type === 'ExpressionStatement' && base(n.expression) === 'expect')).map(n => source.slice(n.start, n.end));
        entries.push({ title: title.value, line: node.loc.start.line, assertions, actions });
      }
    }
    for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') walk(value);
  }
  walk(ast); cache.set(filename, entries); return entries;
}
const rows = [];
const modules = [];
let index = 0;
for (const side of ['frontend', 'backend']) {
  const result = JSON.parse(fs.readFileSync(path.join(root, `docs/${side}-test-results.json`), 'utf8'));
  for (const suite of result.testResults) {
    const filename = suite.name;
    const relative = path.relative(root, filename).replaceAll('\\', '/');
    const entries = testsIn(filename);
    const counts = { passed: 0, failed: 0, unexecuted: 0 };
    for (const test of suite.assertionResults) {
      const entry = entries.find(e => e.line === test.location?.line) || entries.find(e => e.title === test.title.trim()) || entries.find(e => {
        const pattern = e.title.split(/%[sdifjoOp#]/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
        return new RegExp(`^${pattern}$`).test(test.title);
      });
      const status = test.status === 'passed' ? 'Pass' : test.status === 'failed' ? 'Fail' : `Unexecuted (${test.status})`;
      counts[status === 'Pass' ? 'passed' : status === 'Fail' ? 'failed' : 'unexecuted']++;
      const source = `${relative}${entry ? ':' + entry.line : ''}`;
      rows.push({
        'Module name': `${side} / ${path.basename(filename, '.test.js')}`,
        'Test case ID': `${side === 'frontend' ? 'FE' : 'BE'}-${String(++index).padStart(3, '0')}`,
        'Test case title': test.fullName || test.title,
        'Test steps': `1. Run suite setup and isolated mocks. 2. Execute scenario: ${test.title}.\n${entry?.actions.join('\n') || `See executable scenario in ${source}.`}`,
        'Expected result': `${test.title}.\n${entry?.assertions.join('\n') || `All assertions in ${source} succeed.`}`,
        'Actual result': status === 'Pass' ? `Executed; all assertions passed (${test.duration ?? 'unreported'} ms).` : (test.failureMessages || []).join('\n') || `Runner status: ${test.status}; no passing result recorded.`,
        'Pass/Fail status': status,
        'Test source': source,
      });
    }
    modules.push({ module: `${side} / ${path.basename(filename, '.test.js')}`, ...counts });
  }
}
const columns = Object.keys(rows[0]);
const csv = value => '"' + String(value).replaceAll('"', '""') + '"';
fs.writeFileSync(path.join(root, 'docs/TEST_CASE_RESULTS.csv'), '\uFEFF' + [columns.map(csv).join(','), ...rows.map(row => columns.map(c => csv(row[c])).join(','))].join('\r\n'));
const safe = value => String(value).replaceAll('|', '\\|').replaceAll('\r', '').replaceAll('\n', '<br>');
const totals = { passed: rows.filter(r => r['Pass/Fail status'] === 'Pass').length, failed: rows.filter(r => r['Pass/Fail status'] === 'Fail').length, unexecuted: rows.filter(r => r['Pass/Fail status'].startsWith('Unexecuted')).length };
const content = [
  '# Automated test results', '',
  'Generated from frontend Vitest and backend Jest JSON results. Test steps and expected assertions are extracted from the executable test source; parameter values appear in each executed title. Shared beforeEach/beforeAll fixtures also apply. These are automated component/API/unit tests, not a live-browser or production-database acceptance run.', '',
  `Total: **${totals.passed} passed, ${totals.failed} failed, ${totals.unexecuted} unexecuted**.`, '',
  '| Module | Passed | Failed | Unexecuted |', '| --- | ---: | ---: | ---: |',
  ...modules.map(m => `| ${m.module} | ${m.passed} | ${m.failed} | ${m.unexecuted} |`), '',
  '## Instructor test-case table', '',
  'The instructor template was not present in the repository. The requested columns are supplied below and in TEST_CASE_RESULTS.csv for copying into the existing template. IDs identify this report snapshot.', '',
  '| ' + columns.join(' | ') + ' |', '| ' + columns.map(() => '---').join(' | ') + ' |',
  ...rows.map(row => '| ' + columns.map(c => safe(row[c])).join(' | ') + ' |'), '',
];
fs.writeFileSync(path.join(root, 'docs/TEST_CASE_RESULTS.md'), content.join('\n'));
console.log(JSON.stringify({ ...totals, cases: rows.length, unmapped: rows.filter(r => !/:\d+$/.test(r['Test source'])).map(r => r['Test case title']), modules }, null, 2));
