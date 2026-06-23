# OPS — DeepResearch Operations

Build, packaging, CI/CD, and deployment for all three layers.

## Stack
- **Docker** — one image per service (client, server, engine).
- **GitHub Actions** — CI/CD: lint → test → build → push images → deploy.
- **Azure AKS** — Kubernetes target for the container images.

## Layout (TODO: finalize once scaffolded)
```
OPS/
├── docker/         # Dockerfiles per service
├── .github/        # GitHub Actions workflows (or repo-root .github/)
└── k8s/            # AKS manifests / Helm charts
```

## Pipeline
On push: GitHub Actions runs tests and lint, builds Docker images, pushes them to
the registry, and rolls out to Azure AKS.

See the [global CLAUDE.md](../CLAUDE.md) for the overall architecture.
