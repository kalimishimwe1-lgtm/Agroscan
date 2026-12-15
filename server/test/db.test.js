import test from 'node:test';
import assert from 'node:assert/strict';
import {bindParameters} from '../src/db.js';

test('PostgreSQL binding numbers placeholders without changing quoted question marks',()=>{
  assert.equal(bindParameters("SELECT '?' AS marker FROM scans WHERE id=? AND label=\"?\" AND user_id=?"),
    "SELECT '?' AS marker FROM scans WHERE id=$1 AND label=\"?\" AND user_id=$2");
});
