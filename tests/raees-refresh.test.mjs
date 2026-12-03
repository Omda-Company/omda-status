// زرار «تحديث أرقام اليوم»: قواعد البدء والحالة. التشغيل: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { COOLDOWN_MIN, DAILY_CAP, cairoDay, decide, dispatchInputs, refreshState } from '../src/lib/raees-refresh.ts'

// 2026-12-03 4:00 العصر بتوقيت القاهرة = 14:00 UTC
const NOW = new Date('2026-12-03T14:00:00Z')
const run = (minsAgo, o = {}) => ({
  id: Math.round(Math.random() * 1e9), status: 'completed', conclusion: 'success', event: 'workflow_dispatch',
  created_at: new Date(NOW.getTime() - minsAgo * 60_000).toISOString(), ...o,
})

test('اليوم بتوقيت القاهرة مش UTC', () => {
  assert.equal(cairoDay(new Date('2026-12-03T23:30:00Z')), '2026-12-04') // 1:30 بعد نص الليل في القاهرة
  assert.equal(cairoDay(NOW), '2026-12-03')
})

test('أول ضغطة في اليوم بتبدأ سحبة اليوم بس', () => {
  assert.deepEqual(decide([], NOW), { state: 'go', day: '2026-12-03' })
  assert.deepEqual(dispatchInputs('2026-12-03'), { job: 'manual', date_from: '2026-12-03', date_to: '2026-12-03', only: 'orders,sales_lines' })
})

test('لو فيه سحبة شغالة أو مستنية (حتى المجدولة) ما نبدأش تانية', () => {
  for (const status of ['in_progress', 'queued', 'pending', 'waiting', 'requested']) {
    assert.equal(decide([run(1, { status, conclusion: null, event: 'schedule' })], NOW).state, 'running', status)
  }
})

test('المدة بين ضغطتين', () => {
  const d = decide([run(COOLDOWN_MIN - 1)], NOW)
  assert.equal(d.state, 'cooldown')
  assert.equal(d.retryAt, new Date(NOW.getTime() + 60_000).toISOString())
  assert.equal(decide([run(COOLDOWN_MIN)], NOW).state, 'go')
})

test('السحب المجدول ما بيتعدّش في الحد ولا في المدة', () => {
  assert.equal(decide([run(2, { event: 'schedule' })], NOW).state, 'go')
})

test('حد اليوم، وضغطات امبارح ما بتتعدّش', () => {
  const today = Array.from({ length: DAILY_CAP }, (_, i) => run(30 + i * 30))
  assert.equal(decide(today, NOW).state, 'cap')
  const yesterday = Array.from({ length: DAILY_CAP }, (_, i) => run(17 * 60 + i))   // قبل نص الليل بتوقيت القاهرة
  assert.equal(decide(yesterday, NOW).state, 'go')
})

test('الحالة وهو مستني', () => {
  const since = NOW.getTime() - 20_000
  assert.equal(refreshState([], NOW, since), 'running')                              // لسه ما ظهرتش في GitHub
  assert.equal(refreshState([], new Date(since + 120_000), since), 'failed')          // ما ظهرتش خالص
  assert.equal(refreshState([run(0.2, { status: 'in_progress', conclusion: null })], NOW, since), 'running')
  assert.equal(refreshState([run(0.2)], NOW, since), 'done')
  assert.equal(refreshState([run(0.2, { conclusion: 'failure' })], NOW, since), 'failed')
  assert.equal(refreshState([run(30)], NOW, since), 'running')                       // القديمة مش بتاعتنا
  assert.equal(refreshState([run(30)], NOW), 'idle')
})
