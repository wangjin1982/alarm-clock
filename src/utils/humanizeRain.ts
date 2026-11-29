// 逐小时降水 → 人话提示（FR-3）。
// findRainSegments / humanizeRain / detectNewRainSegment 均为纯函数，vitest 覆盖。

export interface HourPoint {
  /** 本地时间毫秒时间戳（取整到小时均可） */
  time: number;
  /** 降水概率 0-100 */
  precip: number;
}

export interface RainSegment {
  /** 雨段起始小时（第一滴雨的那一小时） */
  startTime: number;
  /** 第一个干燥小时（即"转阴"的时刻）；贯穿预报窗口时为 null */
  endTime: number | null;
  peakPrecip: number;
}

const RAIN_THRESHOLD = 50;
const MIN_SEGMENT_HOURS = 2;

export function findRainSegments(hourly: HourPoint[]): RainSegment[] {
  const segments: RainSegment[] = [];
  let startIdx = -1;
  let peak = 0;

  const closeSegment = (endIdx: number) => {
    if (startIdx >= 0 && endIdx - startIdx >= MIN_SEGMENT_HOURS) {
      segments.push({
        startTime: hourly[startIdx].time,
        endTime: endIdx < hourly.length ? hourly[endIdx].time : null,
        peakPrecip: peak,
      });
    }
    startIdx = -1;
    peak = 0;
  };

  hourly.forEach((point, idx) => {
    if (point.precip >= RAIN_THRESHOLD) {
      if (startIdx < 0) {
        startIdx = idx;
        peak = point.precip;
      } else {
        peak = Math.max(peak, point.precip);
      }
    } else {
      closeSegment(idx);
    }
  });
  closeSegment(hourly.length);

  return segments;
}

function hourLabel(ts: number): string {
  return `${new Date(ts).getHours()} 点`;
}

/** 相对 now 的小时偏移（四舍五入，至少 0） */
function relHours(ts: number, now: number): number {
  return Math.max(0, Math.round((ts - now) / 3600_000));
}

export function humanizeRain(hourly: HourPoint[], now: number): string {
  const segments = findRainSegments(hourly);

  if (segments.length === 0) {
    const maxPrecip = hourly.reduce((max, p) => Math.max(max, p.precip), 0);
    const span = hourly.length > 1
      ? Math.max(1, Math.round((hourly[hourly.length - 1].time - hourly[0].time) / 3600_000))
      : 5;
    return `未来 ${span} 小时无明显降雨（最高降水概率 ${maxPrecip}%）`;
  }

  const first = segments[0];
  const startRel = relHours(first.startTime, now);
  const startText = startRel <= 0
    ? `现在可能正在下雨（${first.peakPrecip}%）`
    : `${startRel} 小时后（${hourLabel(first.startTime)}）可能下雨（${first.peakPrecip}%）`;

  if (first.endTime === null) {
    return `${startText}，且会持续一段时间，记得带伞`;
  }

  return `${startText}，约 ${relHours(first.endTime, now)} 小时后（${hourLabel(first.endTime)}）转阴`;
}

/**
 * 下雨临近通知（FR-3 增强）：雨段起始在 horizonHours 视野内、且不是上次已提醒的
 * 同一场雨（按起始时刻去重）时，返回该雨段起始时刻；否则 null。
 */
export function detectNewRainSegment(
  prevNotifiedStart: number | null,
  hourly: HourPoint[],
  now: number,
  horizonHours = 2,
): number | null {
  const segment = findRainSegments(hourly)[0];
  if (!segment) {
    return null;
  }

  if (prevNotifiedStart === segment.startTime) {
    return null;
  }

  const startRel = segment.startTime - now;
  if (startRel > horizonHours * 3600_000) {
    return null;
  }

  return segment.startTime;
}
