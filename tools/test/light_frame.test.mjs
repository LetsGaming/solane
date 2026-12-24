import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findBinary, packTree, preprocess } from '../check_glsl.mjs';

let bin;
try { bin = findBinary(); } catch { /* no glslang on this machine */ }

const STAGES = { '.vsh': 'vert', '.fsh': 'frag', '.gsh': 'geom', '.csh': 'comp', '.glsl': 'frag' };

// Flat varyings have no default: a program that reads one which its vertex stage does not write gets undefined values.
test('every program that reads the per frame lighting values has a vertex stage that writes them', { skip: !bin }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'light-frame-'));
  try {
    const tree = packTree('deferred');
    const expanded = rel => {
      const file = path.join(tmp, 'program.glsl');
      fs.writeFileSync(file, preprocess(rel, tree).source);
      const r = spawnSync(bin, ['-E', '-S', STAGES[path.extname(rel)], file], { encoding: 'utf8', maxBuffer: 1 << 26 });
      assert.equal(r.status, 0, `${rel}: ${r.stdout}${r.stderr}`);
      return r.stdout;
    };
    const programs = [...tree.keys()].filter(rel => /^world-?\d\/([^/]+\.[fc]sh|voxy_[a-z]+\.glsl)$/.test(rel));
    const readers = [];
    for (const rel of programs) {
      const names = [...expanded(rel).matchAll(/\bflat\s+in\s+vec4\s+(lf_\w+)\s*;/g)].map(m => m[1]);
      if (!names.length) continue;
      readers.push(rel);
      const vsh = rel.replace(/\.fsh$/, '.vsh');
      assert.ok(vsh !== rel && tree.has(vsh), `${rel} has no vertex stage to write ${names.join(', ')}`);
      const vertex = expanded(vsh);
      for (const name of names) {
        assert.match(vertex, new RegExp(`\\bflat\\s+out\\s+vec4\\s+${name}\\s*;`), `${vsh} does not declare ${name}`);
        assert.match(vertex, new RegExp(`\\b${name}\\s*=[^=]`), `${vsh} does not write ${name}`);
      }
    }
    assert.ok(readers.includes('world0/deferred2.fsh'), 'the lighting pass no longer reads the per frame values');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
