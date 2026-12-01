# Changelog

The version lives in `package.json` and is shown in the web UI header, `api/v1/index.json` and `node src/cli.js --version`. The endpoint data is refreshed nightly and is dated separately.

## 0.9.0

- Redesigned web UI: filters, endpoints and a live export pane side by side, light and dark themes.
- Arc gateway switch shows only the endpoints that still need a direct firewall rule.
- Per-port filters and a port column in the endpoint list.
- Export pane can be resized (drag the edge, double-click to reset) and offers Terraform, host list, CSV and JSON.
- Tool version shown in the UI, the API index and the CLI (`--version`).
- Existing share links keep working.
