import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Publishes dist/solane-<version>.zip to Modrinth as a new version, with the CHANGELOG.md section as its changelog.
//   MODRINTH_TOKEN=... MODRINTH_PROJECT_ID=... node tools/publish_modrinth.mjs --version 1.2.0 [--dry-run]
// Game versions, loaders and dependencies come from modrinth.json. --dry-run prints the request data and sends nothing.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.modrinth.com/v2';
const USER_AGENT = 'LetsGaming/solane release workflow';
const VERSION_TYPES = ['release', 'beta', 'alpha'];

export function changelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex(l => l === `## ${version}` || l.startsWith(`## ${version} `));
  if (start < 0) throw new Error(`CHANGELOG.md has no section for ${version}`);
  const next = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  const body = lines.slice(start + 1, next < 0 ? lines.length : next).join('\n').trim();
  if (!body) throw new Error(`the section for ${version} is empty`);
  return body;
}

export function checkConfig(config) {
  const list = (key, values) => {
    if (!Array.isArray(values) || !values.length || values.some(v => typeof v !== 'string' || !v)) throw new Error(`modrinth.json: ${key} must be a list of strings`);
  };
  list('gameVersions', config.gameVersions);
  list('loaders', config.loaders);
  if (!VERSION_TYPES.includes(config.versionType)) throw new Error(`modrinth.json: versionType must be one of ${VERSION_TYPES.join(', ')}`);
  for (const d of config.dependencies ?? []) {
    if (!d.project_id || !['required', 'optional', 'incompatible', 'embedded'].includes(d.dependency_type)) throw new Error('modrinth.json: a dependency needs project_id and a valid dependency_type');
  }
  return config;
}

export function versionData({ version, changelog, config, projectId }) {
  checkConfig(config);
  if (!projectId) throw new Error('MODRINTH_PROJECT_ID is empty');
  return {
    name: `Solane ${version}`,
    version_number: version,
    changelog,
    dependencies: config.dependencies ?? [],
    game_versions: config.gameVersions,
    version_type: config.versionType,
    loaders: config.loaders,
    featured: false,
    project_id: projectId,
    file_parts: ['file'],
    primary_file: 'file',
  };
}

async function publish({ data, zip, token }) {
  const form = new FormData();
  form.append('data', JSON.stringify(data));
  form.append('file', new Blob([fs.readFileSync(zip)], { type: 'application/zip' }), path.basename(zip));
  const res = await fetch(`${API}/version`, { method: 'POST', headers: { Authorization: token, 'User-Agent': USER_AGENT }, body: form });
  const text = await res.text();
  if (!res.ok) throw new Error(`Modrinth answered ${res.status}: ${text.slice(0, 400)}`);
  return JSON.parse(text);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = key => (process.argv.includes(key) ? process.argv[process.argv.indexOf(key) + 1] : undefined);
  const version = arg('--version');
  if (!version) {
    console.error('usage: node tools/publish_modrinth.mjs --version <x.y.z> [--dry-run]');
    process.exit(2);
  }
  try {
    const config = JSON.parse(fs.readFileSync(path.join(root, 'modrinth.json'), 'utf8'));
    const changelog = changelogSection(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), version);
    const zip = path.join(root, 'dist', `solane-${version}.zip`);
    if (!fs.existsSync(zip)) throw new Error(`${zip} does not exist`);
    const data = versionData({ version, changelog, config, projectId: process.env.MODRINTH_PROJECT_ID ?? (process.argv.includes('--dry-run') ? 'DRY_RUN' : '') });
    if (process.argv.includes('--dry-run')) {
      console.log(JSON.stringify(data, null, 2));
    } else {
      if (!process.env.MODRINTH_TOKEN) throw new Error('MODRINTH_TOKEN is empty');
      const created = await publish({ data, zip, token: process.env.MODRINTH_TOKEN });
      console.log(`published ${created.version_number} as version ${created.id}`);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
