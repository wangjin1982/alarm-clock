// lunar-javascript 无官方类型；仅声明本项目用到的最小 API 面。
declare module 'lunar-javascript' {
  export interface LunarObj {
    getMonthInChinese(): string;
    getDayInChinese(): string;
    getDay(): number;
    getJieQi(): string;
    getFestivals(): string[];
    getSolar(): SolarObj;
  }
  export interface SolarObj {
    getFestivals(): string[];
  }
  export const Lunar: {
    fromDate(date: Date): LunarObj;
  };
  export const Solar: {
    fromDate(date: Date): SolarObj;
  };
}
