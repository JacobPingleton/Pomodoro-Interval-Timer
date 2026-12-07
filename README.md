# Interval

Interval is an interactive Pomodoro prototype for planning tasks, focusing in timed sessions, and reviweing progress.

## Open the prototype

Extract the ZIP and open **Interval_Final_Standalone.html** in Chrome or Edge. Create a local account with fictional information or choose **Open demo workspace** for sample data. The browser stores accounts and workspace information locally. Password recovery is a simulated flow, with no email delivery or cross-device synchronization.

## Focus music

On the timer screen, choose **Add Spotify playlist**, paste a playlist sharing link, and select **Save playlist**. **Open in Spotify** opens a new tab and leaves the timer running. Spotify handles playback and account sign-in. Use **Change playlist** to edit or remove the saved link.

## Build, run and test the source

The project uses HTML, CSS and JavaScript. Building and testing require Node.js 22 or later with npm. No third-party packages, environment variables, or external database are required.

From the source folder:

```sh
npm test
npm run build
```

The build writes the normal website and the one-file version to `dist/`. To run the normal website with Python 3 on Windows, you use `py -m http.server 8000 --directory dist`, then open http://localhost:8000. On macOS or Linux use `python3 -m http.server 8000 --directory dist`.

## Install on Windows

Open the [live Interval app](https://jacobpingleton.github.io/Pomodoro-Interval-Timer/) in Edge and choose the install option in the address bar or under **Apps**. Open the app online at least once to cache the interface. The timer, tasks, and locally stored account still work offline. Opening Spotify and playing music require an internet connection.

To prepare a Microsoft Store package, reserve a PWA name in Partner Center, enter the live URL into [PWABuilder](https://www.pwabuilder.com/), and use the product identity fields from Partner Center when packaging for Windows. Test the package before submitting it for certification.

## Code map

| File | Responsibility |
|---|---|
| `index.html` and `style.css` | Page shell, visual styles and responsive layout |
| `app.js` | Screen rendering, navigation, forms, and interaction handlers |
| `core.js` | Timer calculations and input validation |
| `storage.js` | Browser storage loading and saving |
| `build.cjs` | Generates the standalone file and copies static hosting assets |
| `tests/` | Automated unit and integration tests |
| `.github/workflows/ci.yml` | Builds and runs tests on pushes and pull requests once added to the team repository |

See [Design notes](docs/Design_Notes.md) for design decisions and test coverage. The final release tag, published URL, team roles and contribution links belong to the team's GitHub submission. AI assistance was used to revise this prototype and draft the tests and documentation. Team members should review and explain the code in their own words.
