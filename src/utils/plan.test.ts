import { describe, expect, test } from 'vitest';
import {
  addItem,
  bindFocus,
  newPlan,
  rollOver,
  toggleItem,
  type Plan,
} from './plan';

const TODAY = '2026-11-29';

describe('newPlan', () => {
  test('空计划按日期创建', () => {
    const plan = newPlan(TODAY);
    expect(plan.date).toBe(TODAY);
    expect(plan.items).toEqual([]);
  });
});

describe('rollOver', () => {
  test('昨天的计划今天打开自动清空（FR-8 生命周期）', () => {
    const yesterday: Plan = {
      date: '2026-11-28',
      items: [{ id: 'p1', text: '改简历', done: true, focusMin: 25 }],
    };
    const plan = rollOver(yesterday, TODAY);
    expect(plan.date).toBe(TODAY);
    expect(plan.items).toEqual([]);
  });

  test('今天的计划原样保留', () => {
    const today: Plan = {
      date: TODAY,
      items: [{ id: 'p1', text: '写周报', done: false, focusMin: 0 }],
    };
    expect(rollOver(today, TODAY)).toBe(today);
  });
});

describe('addItem', () => {
  test('添加条目，文本去空白', () => {
    const plan = addItem(newPlan(TODAY), '  回邮件  ');
    expect(plan.items).toHaveLength(1);
    expect(plan.items[0].text).toBe('回邮件');
    expect(plan.items[0].done).toBe(false);
    expect(plan.items[0].focusMin).toBe(0);
  });

  test('空白文本不添加', () => {
    expect(addItem(newPlan(TODAY), '   ').items).toHaveLength(0);
  });

  test('第 4 条给出软限制警告但仍然添加（规格：提示不阻止）', () => {
    let plan = newPlan(TODAY);
    plan = addItem(plan, '一');
    plan = addItem(plan, '二');
    plan = addItem(plan, '三');
    const result = addItem(plan, '四');
    expect(result.warn).toBe(true);
    expect(result.items).toHaveLength(4);
  });

  test('前 3 条无警告', () => {
    const result = addItem(newPlan(TODAY), '一');
    expect(result.warn).toBeUndefined();
  });
});

describe('toggleItem', () => {
  test('切换完成状态', () => {
    let plan = addItem(newPlan(TODAY), '写周报');
    plan = toggleItem(plan, plan.items[0].id);
    expect(plan.items[0].done).toBe(true);
    plan = toggleItem(plan, plan.items[0].id);
    expect(plan.items[0].done).toBe(false);
  });
});

describe('bindFocus', () => {
  test('番茄完成把专注分钟累计到任务（E-FR8-2）', () => {
    let plan = addItem(newPlan(TODAY), '改简历');
    const id = plan.items[0].id;
    plan = bindFocus(plan, id, 25);
    plan = bindFocus(plan, id, 25);
    expect(plan.items[0].focusMin).toBe(50);
  });

  test('未知任务 id 原样返回', () => {
    const plan = newPlan(TODAY);
    expect(bindFocus(plan, 'nope', 25).items).toHaveLength(0);
  });
});
