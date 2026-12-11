# openhost for VS Code

Browse and operate your openhost instances from the VS Code sidebar.

## Features

- **Instances view.** Every instance you connect shows its projects, environments and services, with deploy status, plus its remote servers. The view refreshes on its own while it is visible (`openhost.refreshInterval`).
- **Lifecycle actions.** Deploy, redeploy, start, stop and reload any application, compose stack or database from its context menu.
- **Live deployment logs.** Deploying an application or compose stack streams the build log into an output channel until it finishes. *Show Deployment Logs* replays any earlier deployment.
- **Container logs.** *Show Container Logs* fetches the latest lines (`openhost.logTail`) from a running service.
- **Environment variables.** *Edit Environment Variables* opens a service's variables as a `.env` file. Saving writes them back; redeploy to apply them.
- **Open in Console** jumps to the same project, environment or service in the web console.

## Connecting an instance

1. In the openhost console, open **Settings > Profile > API Keys** and create a key.
2. In VS Code, open the openhost view in the activity bar and choose **Add Instance**.
3. Enter the console URL and paste the key.

The key is kept in VS Code's secret storage (your OS keychain), never in settings files. It acts with the permissions of the user who created it, so a member with limited project access only sees those projects here.

## Development

```sh
pnpm install
pnpm --filter openhost-vscode watch
```

Open `apps/vscode` in VS Code and press F5 to start an Extension Development Host.

```sh
pnpm --filter openhost-vscode typecheck
pnpm --filter openhost-vscode package   # builds openhost-vscode-<version>.vsix
```

The extension only talks to the public REST API (`/api/<router>.<procedure>` with an `x-api-key` header) and the `/listen-deployment` websocket, so it works against any openhost version that exposes them.
