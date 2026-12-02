# Container image

Every successful nightly run on `main` (after the export step has committed any new data) builds a small image with the whole site baked in: the UI, `api/v1/*.json`, the generated Terraform for every vendor and the export code. It is published to GHCR for `linux/amd64` and `linux/arm64`:

```text
ghcr.io/erikgraa/azure-local-endpoints:latest        newest build
ghcr.io/erikgraa/azure-local-endpoints:0.9.0         newest build of tool version 0.9.0 (from package.json; data stays fresh)
ghcr.io/erikgraa/azure-local-endpoints:0.9           newest build of any 0.9.x version
ghcr.io/erikgraa/azure-local-endpoints:nightly       newest scheduled (nightly) build
ghcr.io/erikgraa/azure-local-endpoints:2026-11-03    the nightly build of that day (UTC)
ghcr.io/erikgraa/azure-local-endpoints:sha-abc1234   the exact commit
```

Version tags move to each new build of that version, so a pinned `0.9.0` still gets current endpoint data. Use a date or `sha-*` tag for a fixed snapshot.

```powershell
docker run -d --name azure-local-endpoints -p 8080:8080 ghcr.io/erikgraa/azure-local-endpoints:latest
# or with Podman (same flags)
podman run -d --name azure-local-endpoints -p 8080:8080 ghcr.io/erikgraa/azure-local-endpoints:latest
# open http://localhost:8080 (API: /api/v1/index.json, Terraform: /terraform/)
```

- **Non-root, no runtime network:** it is `nginx-unprivileged` (uid 101, port 8080). Nothing is fetched at runtime, so it works in air-gapped networks: pull the image once and move it with `docker save` / `docker load` (or `podman save` / `podman load`, or `skopeo copy`), then run it anywhere. The page only links out to Microsoft's documentation.
- **Podman:** the image is a standard OCI image with fully qualified base images, so it needs no Docker-only features. It runs rootless: port 8080 is above 1024, there are no volumes, and the container needs no extra capabilities. Use `-p 127.0.0.1:8080:8080` to keep it local, add `--restart=always` or a Quadlet/systemd unit to keep it running, and add `:Z` (SELinux relabelling) only if you bind-mount your own files, for example a custom `nginx.conf` at `/etc/nginx/conf.d/default.conf`. Podman builds the OCI format by default, which drops the `HEALTHCHECK` instruction; use `podman build --format docker` to keep it, or pass `--health-cmd 'wget -q -O /dev/null http://127.0.0.1:8080/healthz'` to `podman run`.
- **Data freshness:** the UI shows "Data last updated" and "fetched" for the selected scope, and the generated Terraform and JSON carry the same dates. The image labels `org.opencontainers.image.created` (build time), `org.opencontainers.image.revision` (commit) and `dev.graa.azure-local-endpoints.data-updated` (newest data date) show it without starting the container: `docker inspect --format '{{json .Config.Labels}}' <image>`. Pull a newer tag to refresh; running containers never change.
- **Health and caching:** `GET /healthz` returns `ok` (used by the Docker `HEALTHCHECK`). Files are served with `Cache-Control: no-cache` (clients revalidate with ETag), icons for a day, and CORS is open for the public API and Terraform files.
- **Build it yourself:** `docker build -t azure-local-endpoints .` or `podman build --format docker -t azure-local-endpoints .` (add `--build-arg AZL_OFFLINE=1` to skip the Terraform Registry lookup of provider versions). Pull requests that touch the image run a build and smoke test (`scripts/smoke-test-image.sh`, which also works locally with `CONTAINER_ENGINE=podman`).
- **Retention:** after each successful publish a `prune` job (`scripts/prune-ghcr.js`; logic and tests in `src/retention.js` and `test/retention.test.js`) removes old versions. Builds run for the nightly schedule, manual runs and merges that change the site, data, code or image tooling (docs-only merges are skipped). Dated (`YYYY-MM-DD`) and `sha-*` versions are kept for 30 days. A version is always kept if it carries `latest`, `nightly` or any other tag (release tags such as `v1.2.3`, and anything unrecognised, are protected). GHCR deletes whole versions, so the untagged child manifests and attestations of every retained multi-arch index are kept too. If the package listing, a version's tags or a manifest cannot be fully resolved, the job deletes nothing and fails. It runs with `contents: read` and `packages: write` only. Preview locally with `GITHUB_TOKEN=<token with read:packages> node scripts/prune-ghcr.js` (a dry run unless `--apply` is passed).
- **One-time setting:** a new GHCR package is private by default; make it public under the package settings (Package settings → Change visibility) if you want anonymous pulls. The package must also grant this repository Actions access (Package settings → Manage Actions access, role Write), otherwise the prune job gets HTTP 403.
