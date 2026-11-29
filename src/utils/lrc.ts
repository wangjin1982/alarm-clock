// LRC 歌词解析（FR-7 歌词皮肤用）。纯函数，vitest 覆盖（lrc.test.ts）。

export interface LyricLine {
  /** 秒（含毫秒小数） */
  time: number;
  text: string;
}

const TIME_TAG = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

/** 解析 LRC 文本：支持一行多时间戳；忽略元数据标签（[ar:]/[ti:] 等）与空行 */
export function parseLrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];

  for (const rawLine of raw.split(/\r?\n/)) {
    TIME_TAG.lastIndex = 0;
    const stamps: number[] = [];
    let match: RegExpExecArray | null;

    while ((match = TIME_TAG.exec(rawLine)) !== null) {
      const min = Number(match[1]);
      const sec = Number(match[2]);
      const fracRaw = match[3] ?? '0';
      // [00:12] → 0；[00:12.5] → 500ms；[00:12.50] → 500ms；[00:12.500] → 500ms
      const frac = Number(fracRaw) / 10 ** fracRaw.length;
      stamps.push(min * 60 + sec + frac);
    }

    if (stamps.length === 0) {
      continue; // 无时间戳 = 元数据或空行
    }

    const text = rawLine.replace(TIME_TAG, '').trim();
    if (!text) {
      continue;
    }

    for (const time of stamps) {
      lines.push({ time, text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

/** 当前应显示的行下标（时间 ≤ t 的最后一行）；无命中/空歌词返回 -1 */
export function currentLineIndex(lines: LyricLine[], t: number): number {
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= t) {
      idx = i;
    } else {
      break;
    }
  }
  return idx;
}
