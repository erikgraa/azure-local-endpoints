// Retention policy for the GHCR container package. Pure logic: callers supply package versions and a way to
// resolve the child manifests of a version, so the policy can be tested and dry-run without network access.

export const RETAIN_DAYS = 30;

const DATE_TAG = /^\d{4}-\d{2}-\d{2}$/;
const SHA_TAG = /^sha-[0-9a-f]{7,40}$/;
const CURRENT_TAGS = new Set(['latest', 'nightly']);

export class RetentionError extends Error {}

// Only dated and commit tags are ephemeral. Anything else (release tags, unknown tags) is protected.
export function classifyTag(tag) {
  if (CURRENT_TAGS.has(tag)) return 'current';
  if (DATE_TAG.test(tag) || SHA_TAG.test(tag)) return 'ephemeral';
  return 'protected';
}

function tagsOf(version) {
  const tags = version?.metadata?.container?.tags;
  if (!Array.isArray(tags)) throw new RetentionError(`Version ${version?.id} has no tag information; refusing to continue`);
  return tags;
}

/**
 * @param {Array<{id:number,name:string,created_at:string,metadata:{container:{tags:string[]}}}>} versions
 * @param {{now?:Date,retainDays?:number,getChildren:(digest:string)=>Promise<string[]>}} options
 * @returns {Promise<{keep:Array,remove:Array}>} each entry is { version, reason }
 * Throws RetentionError (and so deletes nothing) whenever the picture is incomplete.
 */
export async function planRetention(versions, { now = new Date(), retainDays = RETAIN_DAYS, getChildren } = {}) {
  if (!Array.isArray(versions) || versions.length === 0) throw new RetentionError('No package versions listed; refusing to continue');
  if (typeof getChildren !== 'function') throw new RetentionError('getChildren is required');

  const cutoff = now.getTime() - retainDays * 86_400_000;
  const byDigest = new Map();
  for (const v of versions) {
    if (!v?.name || !v.name.startsWith('sha256:')) throw new RetentionError(`Version ${v?.id} has no digest; refusing to continue`);
    byDigest.set(v.name, v);
  }

  const info = new Map();
  let hasLatest = false;
  for (const v of versions) {
    const created = Date.parse(v.created_at);
    if (Number.isNaN(created)) throw new RetentionError(`Version ${v.id} has no valid creation date; refusing to continue`);
    const kinds = tagsOf(v).map(classifyTag);
    if (tagsOf(v).includes('latest')) hasLatest = true;
    let reason = null;
    if (kinds.includes('current')) reason = 'carries latest/nightly';
    else if (kinds.includes('protected')) reason = 'carries a non-ephemeral tag';
    else if (created >= cutoff) reason = `newer than ${retainDays} days`;
    info.set(v.name, { version: v, reason, tagged: kinds.length > 0 });
  }
  // The newest image must always be present; if it is not, the listing is incomplete or something is badly wrong.
  if (!hasLatest) throw new RetentionError('No version carries the latest tag; listing looks incomplete, refusing to continue');

  // Everything reachable from a retained version (child images, attestations, nested indexes) is retained too.
  const queue = [...info.values()].filter((i) => i.reason).map((i) => i.version.name);
  const seen = new Set(queue);
  while (queue.length) {
    const digest = queue.pop();
    let children;
    try {
      children = await getChildren(digest);
    } catch (err) {
      throw new RetentionError(`Could not resolve children of ${digest}: ${err.message}`);
    }
    if (!Array.isArray(children)) throw new RetentionError(`Invalid children for ${digest}`);
    for (const child of children) {
      if (!byDigest.has(child)) throw new RetentionError(`${digest} references ${child}, which is not in the package listing; refusing to continue`);
      const entry = info.get(child);
      if (!entry.reason) entry.reason = `referenced by ${digest}`;
      if (!seen.has(child)) {
        seen.add(child);
        queue.push(child);
      }
    }
  }

  const keep = [];
  const remove = [];
  for (const { version, reason, tagged } of info.values()) {
    if (reason) keep.push({ version, reason });
    else remove.push({ version, reason: tagged ? `ephemeral tags older than ${retainDays} days` : `untagged, unreferenced, older than ${retainDays} days` });
  }
  return { keep, remove };
}
