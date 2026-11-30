// 农历行（时钟日期下方）：节日 > 节气 > 农历干支日。基于 lunar-javascript（六爷，社区标准实现）。
import { Lunar } from 'lunar-javascript';

export function lunarLine(date: Date): string {
  const lunar = Lunar.fromDate(date);

  const solarFestivals = lunar.getSolar().getFestivals();
  const lunarFestivals = lunar.getFestivals();
  const festival = [...solarFestivals, ...lunarFestivals][0];

  const term = lunar.getJieQi();
  const monthName = lunar.getMonthInChinese();
  // 初一显示整月名（"腊月"而非"腊月初一"）
  const dateText = lunar.getDay() === 1 ? `${monthName}月` : `${monthName}月${lunar.getDayInChinese()}`;

  if (festival) {
    return `${festival} · ${dateText}`;
  }
  if (term) {
    return `${term} · ${dateText}`;
  }
  return dateText;
}
