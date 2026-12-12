'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { inspect } = require('./server');
try {
  const req = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
  if (fs.statSync(req.path).size > 2000000) throw Error('2 MB 이하 파일을 선택하세요.');
  const args = {...req, file:path.basename(req.path), data:fs.readFileSync(req.path).toString('base64')};
  const result = inspect(args);
  console.log(JSON.stringify({result}));
} catch (err) { console.log(JSON.stringify({error:err.message})); process.exitCode=1; }
