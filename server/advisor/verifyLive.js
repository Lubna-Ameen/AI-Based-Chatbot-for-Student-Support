// Repeatable localhost-only verification using an existing demo credential.
// Never imports, seeds, resets credentials, or writes academic records.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {parseCsv} = require('../scripts/importDemoDataset');
const {ENGINE} = require('./respond');
async function verifyLive() {
  const root = path.resolve(__dirname,'../..');
  const transcripts = require('../dataset/transcripts.json');
  const failed = transcripts.find(item => item.courseName === 'Database Systems' && item.status === 'Failed');
  const [, ...rows] = parseCsv(fs.readFileSync(path.join(root,'server/database/demo_credentials.csv'),'utf8'));
  const credential = rows.find(row => row[0] === failed?.studentId);
  if (!credential) throw new Error('An existing demo account with a failed Database Systems result is required. No accounts were created.');
  const base = 'http://localhost:3002';
  const login = await fetch(base + '/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:credential[1],password:credential[2]}),signal:AbortSignal.timeout(15000)});
  if (!login.ok) throw new Error(`Existing demo login failed (HTTP ${login.status}); credentials were not changed.`);
  const cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
  const headers = {'Content-Type':'application/json',Cookie:cookie};
  const request = async (route, options = {}) => {
    const response = await fetch(base + route,{headers,...options,signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error(`Verification failed at ${route} (HTTP ${response.status}).`);
    return response.json();
  };
  const digest = record => crypto.createHash('sha256').update(JSON.stringify(record)).digest('hex');
  try {
    const before = await request('/student/me');
    if (before.student.provenance.kind !== 'demo') throw new Error('Expected a synthetic demo record; refusing to test a real student record.');
    const questions = ['I failed Database Systems','Will this delay my graduation?','What should I do next semester?','SQL joins and normalization confuse me'];
    const answers = [];
    for (const question of questions) {
      const result = await request('/student/chatbot',{method:'POST',body:JSON.stringify({question})});
      if (result.engine !== ENGINE || /No AI provider/i.test(result.answer || '')) throw new Error('A stale backend is serving the chatbot. Restart the API from this workspace.');
      if (!result.analysis?.courses.some(course => course.courseCode === failed.courseCode)) throw new Error('The conversation lost its authenticated Database Systems course focus.');
      answers.push({question,engine:result.engine,analysis:result.analysis,answer:result.answer});
    }
    const after = await request('/student/me');
    if (digest(before.student.academicRecord) !== digest(after.student.academicRecord)) throw new Error('Academic record changed during verification.');
    const report = {demoStudentId:credential[0],engine:ENGINE,loginVerified:true,academicRecordUnchanged:true,credentialChanges:0,academicWrites:0,answers};
    fs.writeFileSync(path.join(root,'docs/ADVISOR_LIVE_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');
    return {demoStudentId:report.demoStudentId,engine:report.engine,loginVerified:true,academicRecordUnchanged:true,conversationTurns:answers.length,providerFallbackReturned:false};
  } finally {await fetch(base + '/student/auth/logout',{method:'POST',headers:{Cookie:cookie},signal:AbortSignal.timeout(10000)});}
}
if (require.main === module) verifyLive().then(result => console.log(JSON.stringify(result,null,2))).catch(error => {console.error(error.message);process.exitCode=1;});
module.exports = {verifyLive};
