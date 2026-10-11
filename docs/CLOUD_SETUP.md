# Codex Cloud

The repository must be private. Do not push `.env`, keys, generated bundles,
browser profiles or user data. Local-mode setup needs no Supabase secrets.

1. In ChatGPT choose Work in → Cloud → Select environment → Create environment.
2. Connect the private GitHub repository and select a Node 22 environment.
3. Use `bash scripts/cloud-setup.sh` as setup/verification command. Allow npm
   dependency downloads and Playwright Chromium installation during setup.
4. Inspect the setup logs and test results. PostgreSQL isolation tests are a
   separate check requiring PostgreSQL binaries; a successful web setup does
   not imply Supabase has been verified.
5. Publish the **Codex environment** in ChatGPT. This does not deploy the app.
6. On mobile select the environment in Codex Cloud, when available for your
   account/workspace, and request changes and tests.

Creation and Publish happen in the user's ChatGPT UI; this repository contains
the setup script but does not claim an environment was created or published.

Official instructions: [Cloud](https://learn.chatgpt.com/docs/cloud) and
[Cloud environments](https://learn.chatgpt.com/docs/environments/cloud-environments).
