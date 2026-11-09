// OPTIONAL importer of SYNTHETIC records ONLY. Uses the project's existing mongoose dependency.
// Run from the project server/ folder with --dry-run (default) or --apply.
// Example: node /path/to/utas_demo_dataset/seed_demo_collections.js --apply
const fs = require('fs');
const path = require('path');
const apply = process.argv.includes('--apply');
if (!apply) {
  console.log('DRY RUN — no MongoDB writes. Review README and use --apply to import DEMO collections only.');
  process.exit(0);
}
try {require('dotenv').config({path: path.resolve(process.cwd(), '.env')});} catch (_) {}
const mongoose = require(path.resolve(process.cwd(), 'node_modules', 'mongoose'));
const uri = process.env.MONGO_URI;
if (!uri) {console.error('MONGO_URI not set in server/.env');process.exit(1);}
const name = (() => {try{return new URL(uri).pathname.replace(/^\//,'');}catch{return '';}})();
if (name !== 'Student') {console.error('Refusing write: expected database named Student; got '+name);process.exit(1);}
const mapping = {
  'demo_departments':['departments.json','departmentId'],
  'demo_majors':['majors.json','majorId'],
  'demo_courses':['courses.json','courseCode'],
  'demo_study_plans':['study_plans.json','planId'],
  'demo_students':['students.json','studentId'],
  'demo_academic_records':['academic_records.json','studentId'],
  'demo_transcripts':['transcripts.json',null]
};
(async () => {
  await mongoose.connect(uri);
  for (const [coll,[fn,key]] of Object.entries(mapping)) {
    const rows=JSON.parse(fs.readFileSync(path.join(__dirname,fn),'utf8'));
    if (rows.some(r=>r.isDemo!==true)) throw new Error('Refusing non-demo record in '+fn);
    const collection=mongoose.connection.db.collection(coll);
    // Re-import is idempotent using stable synthetic natural keys.
    const ops=rows.map(r=>{
      const filter=key?{[key]:r[key]}:{studentId:r.studentId,courseCode:r.courseCode};
      return {updateOne:{filter,update:{$set:r},upsert:true}};
    });
    if (ops.length) await collection.bulkWrite(ops,{ordered:false});
    console.log(`Imported/updated ${rows.length} DEMO records in ${coll}`);
  }
  await mongoose.disconnect();
})().catch(e=>{console.error('Demo import failed:',e.message);process.exit(1);});
