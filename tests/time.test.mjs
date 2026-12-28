import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseFlexibleTime } from '../src/utils/time.ts'

test('ISO timestamps retain their offsets and milliseconds', () => {
  const expected = Date.UTC(2026, 11, 26, 10, 30, 0, 123)
  for (const text of [
    '2026-12-26T10:30:00.123Z',
    '2026-12-26T10:30:00.123+00:00',
    '2026-12-26T18:30:00.123+08:00',
    '2026-12-26T05:00:00.123-05:30',
  ]) {
    assert.equal(parseFlexibleTime(text), expected, text)
  }
  assert.equal(parseFlexibleTime('2026-12-26T10:30:00.000Z'), Date.UTC(2026, 11, 26, 10, 30))
  assert.equal(parseFlexibleTime('2026-12-26T00:15:00+08:00'), Date.UTC(2026, 11, 25, 16, 15))
})

test('timestamps without offsets retain local time', () => {
  const expected = new Date(2026, 11, 26, 19, 30).getTime()
  for (const text of ['2026/12/26 下午7:30:00', '2026-12-26 19:30:00', '2026-12-26T19:30:00']) {
    assert.equal(parseFlexibleTime(text), expected, text)
  }
  assert.equal(parseFlexibleTime('2026-12-26'), new Date(2026, 11, 26).getTime())
})
