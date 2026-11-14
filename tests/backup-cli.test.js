import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const run=args=>spawnSync(process.execPath,['scripts/database-backup.mjs',...args],{encoding:'utf8',env:{...process.env,DATABASE_URL:'',DATABASE_SSL_CA:''}});
test('recovery CLI rejects malformed backups before connecting and never echoes arguments',()=>{
 const privateArgument='postgresql://private-user:private-password@private-host/db',invalid=run([privateArgument]);assert.equal(invalid.status,1);assert(!invalid.stderr.includes(privateArgument));assert(invalid.stderr.includes('INVALID_ARGUMENTS'));
 const dir=mkdtempSync(join(tmpdir(),'betclica-backup-cli-')),file=join(dir,'invalid.json');
 try{for(const contents of ['null','{}','[1]','{"format":"private-content"}']){writeFileSync(file,contents);const result=run(['restore',file,'--apply']);assert.equal(result.status,1);assert(result.stderr.includes('INVALID_BACKUP'));assert(!result.stderr.includes('private-content'));}}finally{rmSync(dir,{recursive:true,force:true});}
 assert(run(['restore']).stderr.includes('BACKUP_FILE_REQUIRED'));assert(run(['backup','--apply']).stderr.includes('INVALID_ARGUMENTS'));
});
