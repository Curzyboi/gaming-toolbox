# Automatic deployment

The Refresh and deploy Gaming Toolbox workflow fetches both official feeds hourly at minute 17 UTC, validates them and publishes a GitHub Pages artifact. It also runs on relevant pushes to main. Feed JSON is generated in the artifact and is not committed to the repository.

## Setup

1. In Settings → Pages → Build and deployment, set Source to GitHub Actions.
2. In Actions, run Refresh and deploy Gaming Toolbox on main to verify the first deployment.
3. Restrict the github-pages environment to main where available.

The build uses read-only repository access, pins actions to commit SHAs, and publishes only an allowlist of files. The deploy job alone receives Pages and OIDC permissions. No personal access token is needed. If either feed fails validation or cannot be fetched, the deployment stops and the previous site stays live. Check the workflow logs for details.

GitHub can delay scheduled runs. Review pinned action versions periodically.
