// Prunes old versions of the GHCR package according to src/retention.js.
// Usage: node scripts/prune-ghcr.js [--apply]   (dry run unless --apply)
// Env: GITHUB_TOKEN (packages: write), GITHUB_REPOSITORY_OWNER, PACKAGE (default azure-local-endpoints), OWNER_TYPE (users|orgs, default users)
import { planRetention, RetentionError } from '../src/retention.js';

const apply = process.argv.includes('--apply');
const token = process.env.GITHUB_TOKEN;
const owner = process.env.GITHUB_REPOSITORY_OWNER ?? 'erikgraa';
const pkg = process.env.PACKAGE ?? 'azure-local-endpoints';
const ownerType = process.env.OWNER_TYPE ?? 'users';
if (!token) {
  console.error('GITHUB_TOKEN is required');
  process.exit(1);
}

const api = async (path, init = {}) => {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (!res.ok) throw new RetentionError(`${init.method ?? 'GET'} ${path} failed: HTTP ${res.status}`);
  return res;
};

async function listVersions() {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await api(`/${ownerType}/${owner}/packages/container/${pkg}/versions?per_page=100&page=${page}`);
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

let registryToken;
async function getChildren(digest) {
  registryToken ??= (
    await (
      await fetch(`https://ghcr.io/token?scope=repository:${owner}/${pkg}:pull`, {
        headers: { Authorization: `Basic ${Buffer.from(`${owner}:${token}`).toString('base64')}` },
      })
    ).json()
  ).token;
  if (!registryToken) throw new Error('could not obtain a registry token');
  const res = await fetch(`https://ghcr.io/v2/${owner}/${pkg}/manifests/${digest}`, {
    headers: {
      Authorization: `Bearer ${registryToken}`,
      Accept: 'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json',
    },
  });
  if (!res.ok) throw new Error(`manifest fetch HTTP ${res.status}`);
  const doc = await res.json();
  return Array.isArray(doc.manifests) ? doc.manifests.map((m) => m.digest) : [];
}

try {
  const { keep, remove } = await planRetention(await listVersions(), { getChildren });
  console.log(`${keep.length} version(s) kept, ${remove.length} eligible for removal (${apply ? 'applying' : 'dry run'})`);
  for (const { version, reason } of keep) console.log(`keep   ${version.name.slice(0, 19)} [${version.metadata.container.tags.join(', ') || 'untagged'}] ${reason}`);
  for (const { version, reason } of remove) {
    console.log(`remove ${version.name.slice(0, 19)} [${version.metadata.container.tags.join(', ') || 'untagged'}] ${reason}`);
    if (apply) await api(`/${ownerType}/${owner}/packages/container/${pkg}/versions/${version.id}`, { method: 'DELETE' });
  }
} catch (err) {
  if (err instanceof RetentionError) console.error(`Retention aborted, nothing deleted: ${err.message}`);
  else console.error(err);
  process.exit(1);
}
