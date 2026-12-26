---
name: cliffrise-testing
description: Use for cliffrise-eshop feature work, bug fixes, test reviews, Playwright and Vitest coverage analysis, and CI coverage policy. Prefer behavioral tests and progressively target 100% combined source-line coverage.
---

# CliffRise testing

Read project instructions, package scripts, test fixtures and CI configuration. Identify the changed customer or API behavior and the most costly failure before choosing tests. Respect review-only requests. Change CI only when in scope.

## Choose a test

- Prefer Playwright browser tests for customer journeys. Use Playwright API tests when the contract is visible through HTTP. Use Vitest for dense combinations, boundary values, controlled failures or time-dependent rules. Reuse existing tools and avoid duplicate scenarios unless they protect distinct risks.
- For each bug fix, reproduce the failure with a regression test before applying the fix when feasible. For features, cover success and meaningful failure paths.
- Assert observable outcomes. For example, replay a payment event and verify one paid order and one inventory deduction, even if both requests return success. Use isolated fixtures and test payment environments. Never use live payments or customer data.
- Prefer stable locators and deterministic setup. Mock external boundaries sparingly. Never mock the behavior under test or add assertion-free tests for coverage.

## Evaluate coverage

1. Run focused tests first. For full verification, use the project's CI commands for both suites. Label partial runs and missing reports explicitly.
2. Combine only source lines. Map both reports to the same revision and original file paths. Count a line once if either suite hits it. Use a consistent executable-line inventory including unvisited production files. Never average percentages. Flag missing suites or broken source maps before accepting totals.
3. Report branches, functions and statements separately per suite. Inspect critical branches in pricing, discounts, stock, checkout and payment retries even when every line runs.
4. Aim for 100% combined line coverage. When implementing CI policy, start with a reproducible full baseline on the trusted base branch. Require passing suites and complete reports. Reject regressions. Raise the floor only after verified gains on the default branch. Require all new executable lines to be covered unless explicitly approved. Report changed-line gaps separately.
5. Explain uncovered lines and identify missing scenarios or unreachable code. Never lower thresholds, remove defensive behavior, weaken assertions or add exclusions to pass CI. Obtain explicit approval for any coverage exclusion.

Summarize behavior verified, commands run, failures, combined coverage versus baseline, uncovered lines and remaining risk. Never claim a gate passed without evidence.
