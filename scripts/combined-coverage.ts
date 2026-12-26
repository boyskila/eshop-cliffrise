import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { posix } from 'node:path'

const minimumLines = 85
type Lines = Map<number, number>
type Coverage = Map<string, Lines>

const countHits = (lines: Lines) =>
  [...lines.values()].filter((hits) => hits > 0).length

// All suites emit project-relative LCOV with LF/LH totals per file.
// Check each record before merging so a broken input can't shrink the denominator.
export function mergeLines(unit: string, integration: string, browser: string) {
  const files: Coverage = new Map()
  for (const [suite, input] of Object.entries({ unit, integration, browser })) {
    let hits = 0
    const records = input.trim().split(/^end_of_record\r?$/m)
    if (records.pop()?.trim())
      throw new Error(`Incomplete ${suite} LCOV report`)
    for (const record of records) {
      const source = record.match(/^SF:(.+)$/m)?.[1] ?? ''
      const file = posix.normalize(source.replaceAll('\\', '/'))
      const lines: Lines = new Map()
      for (const [, line, count] of record.matchAll(/^DA:(\d+),(\d+)$/gm)) {
        lines.set(Number(line), Number(count))
      }
      const covered = countHits(lines)
      if (
        !file.startsWith('src/') ||
        lines.has(0) ||
        lines.size !== Number(record.match(/^LF:(\d+)$/m)?.[1]) ||
        covered !== Number(record.match(/^LH:(\d+)$/m)?.[1])
      ) {
        throw new Error(`Invalid ${suite} LCOV record for ${source}`)
      }
      hits += covered
      const merged = files.get(file) ?? new Map<number, number>()
      for (const [line, count] of lines) {
        merged.set(line, Math.max(merged.get(line) ?? 0, count))
      }
      files.set(file, merged)
    }
    if (!hits) throw new Error(`No covered lines in ${suite} LCOV report`)
  }
  return files
}

export function combinedReport(files: Coverage) {
  const lcov: string[] = []
  const rows: string[] = []
  let total = 0
  let covered = 0
  for (const [file, lines] of [...files].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const hit = countHits(lines)
    total += lines.size
    covered += hit
    const missing: number[] = []
    lcov.push('TN:', `SF:${file}`)
    for (const [line, count] of [...lines].sort(([a], [b]) => a - b)) {
      lcov.push(`DA:${line},${count}`)
      if (!count) missing.push(line)
    }
    lcov.push(`LF:${lines.size}`, `LH:${hit}`, 'end_of_record')
    const name = file.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    rows.push(
      `<tr><td>${name}</td><td>${hit} / ${lines.size}</td><td>${missing.join(', ')}</td></tr>`,
    )
  }
  const passed = covered * 100 >= minimumLines * total
  const summary = `Combined line coverage ${((covered / total) * 100).toFixed(2)}% (${covered}/${total}). Minimum ${minimumLines}%. ${passed ? 'Passed' : 'Failed'}.`
  const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Combined line coverage</title>
<style>body{font:16px system-ui;margin:2rem}table{border-collapse:collapse}th,td{text-align:left;padding:.6rem;border-bottom:1px solid #ccc;vertical-align:top}td:nth-child(2){white-space:nowrap}</style>
<h1>Unit, integration and browser tests</h1><p>${summary}</p>
<table><thead><tr><th>Source file</th><th>Lines covered</th><th>Uncovered lines</th></tr></thead>
<tbody>${rows.join('\n')}</tbody></table></html>`
  return { summary, passed, html, lcov: lcov.join('\n') + '\n' }
}

if (import.meta.main) {
  const files = mergeLines(
    readFileSync('coverage/unit/lcov.info', 'utf8'),
    readFileSync('coverage/integration/lcov.info', 'utf8'),
    readFileSync('coverage/lcov.info', 'utf8'),
  )
  const report = combinedReport(files)
  mkdirSync('coverage/combined', { recursive: true })
  writeFileSync('coverage/combined/index.html', report.html)
  writeFileSync('coverage/combined/lcov.info', report.lcov)
  console.log(report.summary)
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.summary + '\n')
  }
  if (!report.passed) process.exitCode = 1
}
