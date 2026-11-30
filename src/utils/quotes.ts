// 激励金句（积极心理学倾向）：按"日期键"确定性轮换，每天一句。
// 天气详情面板右下角展示。纯函数，vitest 覆盖（quotes.test.ts）。

export interface Quote {
  text: string;
  author: string;
}

export const QUOTES: Quote[] = [
  { text: '幸福不是运气，而是一种可以练习的能力。', author: '马丁·塞利格曼（积极心理学之父）' },
  { text: '真正的幸福来源于发现并发挥自己的优势与美德。', author: '马丁·塞利格曼' },
  { text: '乐观是通往成就的桥梁。', author: '马丁·塞利格曼' },
  { text: '幸福是一种能力，而不是一种状态。', author: '泰勒·本-沙哈尔（哈佛幸福课）' },
  { text: '允许自己做一个普通人，才能成为更好的人。', author: '泰勒·本-沙哈尔' },
  { text: '快乐是可以练习的技能。', author: '索尼娅·柳博米尔斯基' },
  { text: '内心的力量来自一次次小的胜利。', author: '阿尔伯特·班杜拉（自我效能理论）' },
  { text: '心若改变，你的态度跟着改变；态度改变，你的习惯跟着改变。', author: '威廉·詹姆斯' },
  { text: '行动是治愈恐惧的良药。', author: '威廉·詹姆斯' },
  { text: '那些杀不死我的，使我更强大。', author: '尼采' },
  { text: '每一个不曾起舞的日子，都是对生命的辜负。', author: '尼采' },
  { text: '人可以被毁灭，但不能被打败。', author: '海明威' },
  { text: '世界上只有一种真正的英雄主义，就是认清生活的真相后依然热爱生活。', author: '罗曼·罗兰' },
  { text: '竹杖芒鞋轻胜马，谁怕？一蓑烟雨任平生。', author: '苏轼' },
  { text: '休对故人思故国，且将新火试新茶。诗酒趁年华。', author: '苏轼' },
  { text: '莫听穿林打叶声，何妨吟啸且徐行。', author: '苏轼' },
  { text: '精诚所至，金石为开。', author: '《后汉书》' },
  { text: '千磨万击还坚劲，任尔东西南北风。', author: '郑燮（郑板桥）' },
  { text: '长风破浪会有时，直挂云帆济沧海。', author: '李白' },
  { text: '你的时间有限，不要活在别人的人生里。', author: '史蒂夫·乔布斯' },
  { text: '乐观者在灾难中看到机会，悲观者在机会中看到灾难。', author: '英国谚语' },
  { text: '你不必等到完美才开始，开始本身就是一种完美。', author: '佚名' },
  { text: '每天进步一点点，日积月累就是巨大的飞跃。', author: '佚名' },
  { text: '把注意力放在你能改变的事情上。', author: '史蒂芬·柯维（高效能七习惯）' },
];

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function pickQuote(dateKey: string): Quote {
  return QUOTES[hashString(dateKey) % QUOTES.length];
}
