<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="site/favicon-dark.svg">
    <img src="site/favicon-light.svg" alt="Azure Local Endpoints icon" width="96" height="96">
  </picture>
</p>

# Azure Local Endpoints

[![Version](https://img.shields.io/github/package-json/v/erikgraa/azure-local-endpoints?label=version&color=8b5cf6)](CHANGELOG.md)
[![Nightly](https://github.com/erikgraa/azure-local-endpoints/actions/workflows/update.yml/badge.svg)](https://github.com/erikgraa/azure-local-endpoints/actions/workflows/update.yml)
[![License: MIT](https://img.shields.io/github/license/erikgraa/azure-local-endpoints)](LICENSE)
[![Demo](https://img.shields.io/badge/demo-endpoints.azl.graa.dev-0ea5e9)](https://endpoints.azl.graa.dev)

Browse the firewall endpoints Azure Local requires, per region or OEM vendor, and generate Terraform for your firewall from your selection.

![Azure Local Endpoints, dark theme](docs/screenshots/overview-dark.png)

> [!WARNING]
> **Unofficial community tool.** Not affiliated with or endorsed by Microsoft. Data is parsed from Microsoft's [Azure Local firewall requirements](https://learn.microsoft.com/en-us/azure/azure-local/concepts/firewall-requirements) and [AzureStack-Tools](https://github.com/Azure/AzureStack-Tools/tree/master/HCI); other services may need more endpoints. Always verify generated rules before deploying. The [demo site](https://endpoints.azl.graa.dev) has no availability guarantee; host your own copy for production.

## Features

- **Web UI:** filter by stage, port and component, hide what the Arc gateway proxies, and share a link to your selection.
- **Terraform** for Palo Alto, Cisco FMC, VMware NSX, Fortinet and Check Point, plus host list, CSV and JSON exports.
- **Static JSON API**, a **CLI** and a **container image** that works air-gapped.
- Data and site are rebuilt nightly.

| Arc gateway on, Fortinet output | Light theme, OEM scope |
| --- | --- |
| ![Arc gateway view](docs/screenshots/arc-gateway-fortinet.png) | ![Light theme](docs/screenshots/overview-light.png) |

## Quick start

**Container:**

```powershell
docker run -d -p 8080:8080 ghcr.io/erikgraa/azure-local-endpoints:latest   # or podman
# open http://localhost:8080
```

**CLI** (Node.js 20+, no dependencies):

```powershell
node src/cli.js scopes
node src/cli.js list westeurope --port 443
node src/cli.js generate paloalto westeurope -o out
node src/cli.js --version
```

**API:**

```text
https://endpoints.azl.graa.dev/api/v1/index.json
https://endpoints.azl.graa.dev/api/v1/region/westeurope.json
https://endpoints.azl.graa.dev/terraform/paloalto/region-westeurope.tf
```

**Your own copy:** fork the repository and let the nightly workflow run. To refresh the JSON locally, run `. .\scripts\Export-AzureLocalEndpoints.ps1; Export-AzureLocalEndpoints`.

## Coverage

- **Regions:** eastus, westeurope, australiaeast, canadacentral, indiacentral, southeastasia, japaneast, southcentralus, usgovvirginia, usgovarizona
- **OEM vendors:** dataon, dell, hpe, hitachi, lenovo

Per-scope data dates are shown in the UI and in [`api/v1/index.json`](https://endpoints.azl.graa.dev/api/v1/index.json).

## Development

```powershell
npm test                     # unit tests
npm run build                # builds ./dist; AZL_OFFLINE=1 skips the provider registry lookup
npm run validate:terraform   # terraform fmt + validate on the generated files
```

More detail:

- [Terraform generation, provider versions and adding a vendor](docs/terraform.md)
- [Container image: tags, Podman, air-gapped use and retention](docs/container.md)
- Use cases: [blog post](https://blog.graa.dev/AzureLocal-Endpoints)

## Version

**0.9.0.** See the [changelog](CHANGELOG.md). The tool version is shown in the UI header, in `api/v1/index.json` and by `--version`.

Contributions are welcome.
