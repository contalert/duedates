# Contributing to duedates

Thanks for helping! Bug reports, edge cases from real systems and small, focused pull requests are all welcome.

## Reporting a bug

Open an issue with the smallest input that shows the problem: the rule or calendar, the date, what you got and what you expected. Deadline bugs are almost always about one specific date, so that is usually all we need.

Security issues go through [private reporting](SECURITY.md), not public issues.

## Development

Requires Node.js 20 or later.

```sh
npm install
npm test               # unit and property-based tests
npm run coverage       # tests with a coverage report (CI fails below the thresholds)
npm run typecheck
npm run build
npm run examples       # builds, then runs the offline examples (Node.js 23.6+)
```

The API documentation site has its own folder, because TypeDoc needs an older TypeScript than the library:

```sh
cd website
npm install
npm run build          # writes website/dist
```

## Ground rules

- **Zero runtime dependencies.** Development tools are fine; anything that ships to users is not.
- **Dates stay `YYYY-MM-DD` strings.** No `Date` objects in date math, so no time zone or DST can move a deadline.
- **No bundled holiday data.** Holidays come from the user, as a list or a function.
- **Invalid input throws a `RangeError`** with a message that says what was expected.
- **Every change comes with tests.** For date logic, add a property to `test/properties.test.ts` when an invariant applies, not just a single example.
- **Public API changes** update the README and the `Unreleased` section of the CHANGELOG.

## Commits and pull requests

- One topic per pull request. Write commit messages in the imperative, e.g. "Add weekly rule with interval".
- CI runs typecheck, tests with coverage, the build and the examples on Node.js 20, 22 and 24, and checks the npm package contents.

## Releases

Maintainers release from GitHub Actions through npm trusted publishing, with provenance, and approve each release with two-factor authentication. Once a release is live on npm, they run the Docs workflow to update the [documentation site](https://contalert.github.io/duedates/).
