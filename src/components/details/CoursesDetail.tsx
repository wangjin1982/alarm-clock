import { useMemo, useState } from 'react';
import { CalendarDays, Clock, MapPin, Pencil, Trash2, X } from 'lucide-react';
import { courseEndTarget, matchToday, sortToday, type Course } from '../../utils/courses';

// 课程表详情（右侧大面板）：今天时间线 + 本周概览 + 增改删表单。
// 状态在 App（useCourses 已提升），本组件纯展示+操作转发。

interface CoursesDetailProps {
  courses: Course[];
  add: (input: Omit<Course, 'id'>) => string[] | null;
  update: (id: string, input: Omit<Course, 'id'>) => string[] | null;
  remove: (id: string) => void;
  onStartCountdown: (label: string, targetTs: number) => void;
}

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

interface FormState {
  editingId: string | null;
  kind: 'weekly' | 'once';
  name: string;
  weekday: number[];
  date: string;
  start: string;
  end: string;
  place: string;
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
}

const EMPTY_FORM: FormState = {
  editingId: null,
  kind: 'once',
  name: '',
  weekday: [],
  date: todayKey(),
  start: '17:00',
  end: '18:00',
  place: '',
};

const ERROR_LABELS: Record<string, string> = {
  // 保留编码顺序

  name: '请填写课程名称',
  weekday: '请选择上课日',
  timeFormat: '时间格式应为 HH:MM',
  dateFormat: '请选择上课日期',
  endBeforeStart: '结束时间需晚于开始时间',
};

export function CoursesDetail({ courses, add, update, remove, onStartCountdown }: CoursesDetailProps) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);

  const now = Date.now();
  const todayCourses = useMemo(
    () => sortToday(courses.filter(c => matchToday(c, new Date(now)))),
    [courses, now],
  );
  const nextCourse = todayCourses.find(c => courseEndTarget(c, now) !== null);
  const weekly = useMemo(
    () =>
      WEEKDAY_ORDER.map(wd => ({
        wd,
        list: sortToday(courses.filter(c => c.weekday.includes(wd))),
      })),
    [courses],
  );

  const submit = () => {
    const input = {
      name: form.name,
      weekday: form.kind === 'weekly' ? form.weekday : [],
      date: form.kind === 'once' ? form.date : undefined,
      start: form.start,
      end: form.end,
      place: form.place.trim(),
    };
    const errs = form.editingId ? update(form.editingId, input) : add(input);
    if (errs) {
      setErrors(errs);
      return;
    }
    setForm(EMPTY_FORM);
    setErrors([]);
    setShowForm(false);
  };

  const startEdit = (course: Course) => {
    setForm({
      editingId: course.id,
      kind: course.date ? 'once' : 'weekly',
      name: course.name,
      weekday: course.date ? [] : [...course.weekday],
      date: course.date ?? todayKey(),
      start: course.start,
      end: course.end,
      place: course.place ?? '',
    });
    setErrors([]);
    setShowForm(true);
  };

  const toggleWeekday = (wd: number) => {
    setForm(prev => ({
      ...prev,
      weekday: prev.weekday.includes(wd)
        ? prev.weekday.filter(w => w !== wd)
        : [...prev.weekday, wd],
    }));
  };

  const renderRow = (course: Course) => {
    const target = courseEndTarget(course, now);
    return (
      <div key={course.id} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2.5">
        <Clock size={14} className="shrink-0 text-tomato" />
        <span className="shrink-0 text-sm tabular-nums text-slate-400">
          {course.start}–{course.end}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{course.name}</div>
          {course.place && (
            <div className="flex items-center gap-0.5 text-[11px] text-slate-500">
              <MapPin size={10} className="shrink-0" />
              <span className="truncate">{course.place}</span>
            </div>
          )}
        </div>
        <button
          onClick={() => target && onStartCountdown(course.name, target)}
          disabled={!target}
          className="shrink-0 rounded-lg bg-tomato/15 px-2.5 py-1.5 text-[11px] font-medium text-tomato transition-colors hover:bg-tomato/25 disabled:opacity-35"
          title={target ? '倒计时到下课' : '该课程今天已结束'}
        >
          ⏱ 下课倒计时
        </button>
        <button
          onClick={() => startEdit(course)}
          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10"
          title="编辑"
        >
          <Pencil size={13} />
        </button>
        <button
          onClick={() => remove(course.id)}
          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10"
          title="删除"
        >
          <Trash2 size={13} />
        </button>
      </div>
    );
  };

  return (
    <div className="glass-panel flex min-w-0 flex-1 flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-slate-200">
          <CalendarDays size={20} className="text-tomato" />
          <span className="font-medium">课程表</span>
          <span className="text-xs text-slate-500">
            {todayCourses.length === 0
              ? '今天没有课'
              : nextCourse
                ? `下一节 ${nextCourse.start} ${nextCourse.name}`
                : `今天 ${todayCourses.length} 门课 · 已全部结束`}
          </span>
        </div>
        <button
          onClick={() => {
            setForm(EMPTY_FORM);
            setErrors([]);
            setShowForm(prev => !prev);
          }}
          className="rounded-lg bg-white/10 p-2 text-slate-300 transition-colors hover:bg-white/20"
          title={showForm ? '收起表单' : '新增课程'}
        >
          {showForm ? <X size={14} /> : '+'}
        </button>
      </div>

      <div className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {showForm && (
          <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
            <input
              type="text"
              value={form.name}
              onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
              placeholder="课程名称，如：钢琴课"
              maxLength={20}
              className="w-full rounded-lg bg-white/10 px-3 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
            />
            <div className="flex gap-1">
              <button
                onClick={() => setForm(p => ({ ...p, kind: p.kind === 'weekly' ? 'once' : 'weekly', weekday: p.kind === 'weekly' ? [] : p.weekday, date: p.kind === 'weekly' ? todayKey() : p.date }))}
                className={`mr-1 rounded-lg px-3 py-1.5 text-xs transition-colors ${
                  form.kind === 'once' ? 'bg-tomato/25 text-tomato' : 'bg-white/10 text-slate-400'
                }`}
              >
                {form.kind === 'once' ? '单次 · 选日期' : '每周 · 选星期'}
              </button>
              {form.kind === 'weekly' && WEEKDAY_LABELS.map((label, wd) => (
                <button
                  key={wd}
                  onClick={() => toggleWeekday(wd)}
                  className={`flex-1 rounded-lg py-1.5 text-xs transition-colors ${
                    form.weekday.includes(wd)
                      ? 'bg-tomato/25 text-tomato'
                      : 'bg-white/10 text-slate-400 hover:bg-white/20'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {form.kind === 'once' && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">日期</span>
                <input
                  type="date"
                  value={form.date}
                  onChange={e => setForm(prev => ({ ...prev, date: e.target.value }))}
                  className="flex-1 rounded-lg bg-white/10 px-2 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-tomato/50"
                />
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={form.start}
                onChange={e => setForm(prev => ({ ...prev, start: e.target.value }))}
                className="flex-1 rounded-lg bg-white/10 px-2 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-tomato/50"
              />
              <span className="text-slate-500">–</span>
              <input
                type="time"
                value={form.end}
                onChange={e => setForm(prev => ({ ...prev, end: e.target.value }))}
                className="flex-1 rounded-lg bg-white/10 px-2 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-tomato/50"
              />
              <input
                type="text"
                value={form.place}
                onChange={e => setForm(prev => ({ ...prev, place: e.target.value }))}
                placeholder="地点（可选）"
                maxLength={20}
                className="flex-1 rounded-lg bg-white/10 px-2 py-2 text-xs placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
              />
            </div>
            {errors.length > 0 && (
              <p className="text-[11px] text-tomato">
                {errors.map(code => ERROR_LABELS[code] ?? code).join('；')}
              </p>
            )}
            <div className="flex gap-2">
              <button
                onClick={submit}
                className="flex-1 rounded-lg bg-gradient-to-r from-tomato to-tomato-dark py-2 text-sm font-medium text-white shadow-lg transition-all hover:opacity-90 active:scale-95"
              >
                {form.editingId ? '保存修改' : '添加课程'}
              </button>
              <button
                onClick={() => {
                  setShowForm(false);
                  setErrors([]);
                }}
                className="rounded-lg bg-white/10 px-4 text-sm text-slate-300 transition-colors hover:bg-white/20"
              >
                取消
              </button>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">今天</p>
          {todayCourses.length === 0 ? (
            <p className="rounded-xl bg-white/5 px-3 py-3 text-sm text-slate-500">
              今天没有课
            </p>
          ) : (
            todayCourses.map(renderRow)
          )}
        </div>

        <div className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">本周</p>
          {weekly.filter(({ list }) => list.length > 0).length === 0 ? (
            <p className="rounded-xl bg-white/5 px-3 py-3 text-sm text-slate-500">
              暂无课程
            </p>
          ) : (
            weekly
              .filter(({ list }) => list.length > 0)
              .map(({ wd, list }) => (
                <div key={wd} className="flex items-start gap-3 rounded-xl px-3 py-2">
                  <span className="mt-0.5 w-9 shrink-0 text-sm text-slate-400">周{WEEKDAY_LABELS[wd]}</span>
                  <div className="min-w-0 flex-1 space-y-1">
                    {list.map(c => (
                      <div key={c.id} className="flex items-center gap-2 text-sm">
                        <span className="shrink-0 tabular-nums text-slate-400">{c.start}</span>
                        <span className="truncate">{c.name}</span>
                        {matchToday(c, new Date(now)) && (
                          <span className="shrink-0 rounded bg-tomato/15 px-1 text-[10px] text-tomato">今天</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))
          )}
        </div>
      </div>
    </div>
  );
}
