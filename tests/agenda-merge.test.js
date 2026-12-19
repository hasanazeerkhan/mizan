import { describe, it, expect } from 'vitest';
import { mergeDay } from '../src/apps/tasks/agenda.js';

const t = (id, o = {}) => ({ id, status: 'todo', due: '2026-12-17', ...o });
const a = (id, time) => ({ id, ...(time ? { time } : {}) });
const order = (rows) => rows.map((r) => (r.task ? r.task.id : 'ag:' + r.agenda.id));

describe('mergeDay', () => {
  it('puts the 8 am booking among timed tasks, after overdue, before untimed', () => {
    const tasks = [t('late', { due: '2026-12-15' }), t('t7', { time: '07:30' }), t('t9', { time: '09:00' }), t('plain'), t('done', { status: 'done', time: '06:00' })];
    expect(order(mergeDay(tasks, [a('book', '08:00'), a('vaccine')], '2026-12-17')))
      .toEqual(['late', 't7', 'ag:book', 't9', 'plain', 'done', 'ag:vaccine']);
  });
  it('with no tasks the timed rows come first', () => {
    expect(order(mergeDay([], [a('x'), a('book', '08:00')], '2026-12-17'))).toEqual(['ag:book', 'ag:x']);
  });
});
