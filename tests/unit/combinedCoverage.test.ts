import { describe, expect, it } from 'vitest'
import { combinedReport, mergeLines } from '../../scripts/combined-coverage'

const unit = `SF:src\\shared.ts
DA:1,3
DA:2,0
LF:2
LH:1
end_of_record
SF:src/untested.ts
DA:1,0
LF:1
LH:0
end_of_record`

const browser = `SF:src/shared.ts
DA:1,5
DA:2,1
DA:3,0
LF:3
LH:2
end_of_record`

describe('combined line coverage', () => {
  it('counts shared lines once and keeps uncovered files and browser-only lines', () => {
    const files = mergeLines(unit.replaceAll('\n', '\r\n'), unit, browser)
    expect(files.size).toBe(2)
    expect(files.get('src/shared.ts')).toEqual(
      new Map([
        [1, 5],
        [2, 1],
        [3, 0],
      ]),
    )
    expect(files.get('src/untested.ts')).toEqual(new Map([[1, 0]]))
    const report = combinedReport(files)
    expect(report.summary).toContain('50.00% (2/4)')
    expect(report.lcov).toContain('LF:3\nLH:2\nend_of_record')
    expect(report.passed).toBe(false)
  })

  it('counts integration hits once and passes when all three suites cover the file', () => {
    const first = 'SF:src/a.ts\nDA:1,1\nDA:2,0\nLF:2\nLH:1\nend_of_record'
    const second = 'SF:src/a.ts\nDA:1,0\nDA:2,1\nLF:2\nLH:1\nend_of_record'
    const third = 'SF:src/a.ts\nDA:1,1\nDA:3,1\nLF:2\nLH:2\nend_of_record'
    const report = combinedReport(mergeLines(first, second, third))
    expect(report.summary).toContain('100.00% (3/3)')
    expect(report.passed).toBe(true)
  })

  it('rejects missing hits, truncated records and incorrect line totals', () => {
    expect(() => mergeLines('', unit, browser)).toThrow(/unit/)
    expect(() => mergeLines(unit, '', browser)).toThrow(/integration/)
    expect(() => mergeLines(unit, unit, '')).toThrow(/browser/)
    expect(() =>
      mergeLines(unit, unit, browser.replace('end_of_record', '')),
    ).toThrow(/Incomplete/)
    expect(() =>
      mergeLines(unit.replace('LF:2', 'LF:3'), unit, browser),
    ).toThrow(/Invalid/)
    expect(() =>
      mergeLines(unit, unit, browser.replace('LH:2', 'LH:1')),
    ).toThrow(/Invalid/)
  })
})
