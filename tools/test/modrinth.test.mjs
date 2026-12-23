import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { changelogSection, checkConfig, versionData } from '../publish_modrinth.mjs';

const root = path.resolve(import.meta.dirname, '..', '..');

const LOG = `# Changelog

## [Unreleased]

## [1.2.0] - 2030-01-02

### Highlights
- A new thing.

### Fixed
- A detail.

## [1.1.0] - 2029-01-01

### Highlights
- An old thing.
`;

const CONFIG = { gameVersions: ['26.4'], loaders: ['iris'], versionType: 'release', dependencies: [{ project_id: 'YL57xq9U', dependency_type: 'required' }] };

test('the changelog of a version is its whole section without the title', () => {
  const body = changelogSection(LOG, '1.2.0');
  assert.equal(body, '### Highlights\n- A new thing.\n\n### Fixed\n- A detail.');
  assert.throws(() => changelogSection(LOG, '9.9.9'), /no section for 9\.9\.9/);
  assert.throws(() => changelogSection(LOG, 'Unreleased'), /is empty/);
});

test('the request data names the version, the file part and the project', () => {
  const data = versionData({ version: '1.2.0', changelog: 'x', config: CONFIG, projectId: 'abc' });
  assert.equal(data.name, 'Solane 1.2.0');
  assert.equal(data.version_number, '1.2.0');
  assert.deepEqual(data.file_parts, ['file']);
  assert.equal(data.primary_file, 'file');
  assert.equal(data.project_id, 'abc');
  assert.equal(data.featured, false);
  assert.throws(() => versionData({ version: '1.2.0', changelog: 'x', config: CONFIG, projectId: '' }), /MODRINTH_PROJECT_ID/);
});

test('a bad config is an error', () => {
  assert.throws(() => checkConfig({ ...CONFIG, gameVersions: [] }), /gameVersions/);
  assert.throws(() => checkConfig({ ...CONFIG, loaders: [''] }), /loaders/);
  assert.throws(() => checkConfig({ ...CONFIG, versionType: 'stable' }), /versionType/);
  assert.throws(() => checkConfig({ ...CONFIG, dependencies: [{ project_id: 'a', dependency_type: 'maybe' }] }), /dependency/);
});

test('the modrinth.json of the repository is valid and lists only the shader loader Iris', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'modrinth.json'), 'utf8'));
  checkConfig(config);
  assert.deepEqual(config.loaders, ['iris']);
});
