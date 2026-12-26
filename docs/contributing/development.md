# Development

For detailed contributing guidelines, refer to [CONTRIBUTING.md](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/blob/main/CONTRIBUTING.md).

## Environment Setup

Follow these steps to set up your development environment for contributing to this project:

### Using the VS Code Dev Container

This method sets up a Docker container with all required tools and dependencies.

1. Fork the [Node-RED Home Assistant repository](https://github.com/zachowj/node-red-contrib-home-assistant-websocket).

2. Clone your forked repository:

   ```sh
   git clone https://github.com/<GITHUB_USER_NAME>/node-red-contrib-home-assistant-websocket
   ```

3. Open the project in VS Code.

4. Install the [Remote - Containers](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers) extension.

5. Click the green button in the lower-left corner labeled "Reopen in Container."

6. Wait for the container to build and start.

7. Open a terminal in VS Code and run `pnpm dev` to start the development server.

### Local Setup

1. **Fork the Repository:**
   - Begin by forking the [Node-RED Home Assistant repository](https://github.com/zachowj/node-red-contrib-home-assistant-websocket) to your GitHub account.

1. **Clone Your Forked Repository:**
   - Clone the forked repository to your local machine:

     ```bash
     git clone https://github.com/<GITHUB_USER_NAME>/node-red-contrib-home-assistant-websocket
     ```

1. **Navigate to the Project Directory:**
   - Change to the project’s root directory:

     ```bash
     cd node-red-contrib-home-assistant-websocket
     ```

1. **Setup the Environment:**
   - You can either run the setup script or manually configure the environment:

   **Option A: Run the Setup Script**
   - Execute the provided setup script to automate the environment configuration:

     ```bash
     ./scripts/setup.sh
     ```

   **Option B: Manual Setup**
   - Alternatively, you can manually create a `.node-red` directory and link `pnpm`:

     ```bash
     mkdir .node-red
     corepack enable && corepack enable pnpm
     pnpm link --dir .node-red
     ```

1. **Start Node-RED:**
   - Launch Node-RED in development mode:

     ```bash
     pnpm dev
     ```

### Accessing the Development Server

After running `pnpm dev`, Node-RED will be available on ports 1880 and 3000. Access the development server at:

- [http://localhost:1880](http://localhost:1880)
- [http://localhost:3000](http://localhost:3000)

Port 3000 includes browser-sync, which will automatically reload the browser when changes are made to the editor source code.

### Linting

This project uses [ESLint](https://eslint.org/) and [Prettier](https://prettier.io/) for code linting and formatting. Run the following command to lint the code:

```sh
pnpm lint
```

### Testing

To run the tests, use:

```sh
pnpm test
```

### Editor components

To move a node editor onto the Lit components, follow [Converting a node editor to lib components](./editor-components.md).

### Checking against Home Assistant

The action node builds each field's value from the selector Home Assistant describes. To check that Home Assistant accepts those values, run:

```sh
pnpm check:ha
```

It needs only Docker and `pnpm install`. It never touches your own Home Assistant: it starts a throwaway container and removes it afterwards. A run takes about 5 minutes, plus the image download the first time.

It runs two layers: `selector` validates every field of every shipped action with Home Assistant's selectors, and `service` calls the actions of the running container. The service layer also sends a media value without its content type, and to a media field that takes several, that value in a list and a list of two.

| Option                                 | Effect                                                    |
| -------------------------------------- | --------------------------------------------------------- |
| `--latest`                             | Use the latest Home Assistant release, not the pinned one |
| `--layer selector` / `--layer service` | Run one layer, not both                                   |
| `--wrong-sample <selector kind>`       | Send a wrong value, to see that the check fails           |

The check fails on a rejected value, and on an action the service layer didn't reach that isn't listed in `scripts/check-ha/unreached.ts`, for example because a new release added it or an integration stopped registering its actions. If the difference is Home Assistant's and expected, list it with a reason in `scripts/check-ha/exceptions.ts`. If the check's own sample value is wrong or a required field is undeclared, fix `scripts/check-ha/field-samples.ts`.

A [weekly CI job](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/actions/workflows/check-ha.yml) runs `pnpm check:ha --latest`; it can also be started by hand. It does not run on pull requests.

### Benchmarks

To run the state-map benchmarks, use:

```sh
pnpm bench:states
```

They time the state map on its own. To measure the CPU that Node-RED spends on state updates before and after a change, use:

```sh
pnpm profile:states                 # origin/main and the working tree
pnpm profile:states main pr/2499    # main and a pull request
```

For each git ref it starts Node-RED with that ref's server code and connects it to a fake Home Assistant, which sends every ref the same state changes. It does this with the global context store off and on. It fails if a ref drops or batches entity updates.

| Column                                         | Measured                                                                                                                                                          |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `process CPU`, `CPU range`                     | The whole Node-RED process, without the profiler running: median, lowest and highest run                                                                          |
| `main thread busy`, `GC`, `busy ms per change` | From a CPU profile taken after that                                                                                                                               |
| `state updates`                                | From the same profile: time in the library's `applyUpdates` (`processEvent` up to 9.9.0), with the listeners it calls. In 9.10.0 the listeners run outside of it. |

- Run it with nothing else busy on the machine, and compare refs only within one run: the numbers depend on the hardware.
- `--entities` sets the size of the state map; 100 of the entities change, in turn. `--rate`, `--seconds` and `--runs` change the load. Raise `--runs` when the CPU ranges of two refs overlap.
- Each ref runs with the `home-assistant-js-websocket` version in its lockfile. An installed release can have a newer one.
- `pr/<number>` runs that pull request's code on your machine, so read its diff first.
- The profiles are saved in `test-results/state-profiles/`.
