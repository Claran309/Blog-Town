import type { TownCompanionId } from './town-layout';

export type TownCompanionMeta = {
  id: TownCompanionId;
  name: string;
  houseName: string;
  accent: string;
  quotes: readonly string[];
};

export const townCompanions: readonly TownCompanionMeta[] = [
  {
    id: 'bailongniang',
    name: '白龙娘',
    houseName: '白龙娘的龙窝',
    accent: '#8b74d6',
    quotes: [
      '好耶，本龙的小窝今天也有客人来逛啦！尾巴忍不住晃了两下。',
      '门口的花刚浇过水，屋里收着一路攒下的想法和笔记，慢慢看，不用急。',
      '风吹过河岸的时候最适合发会儿呆，想聊点认真的，我也会好好听着。',
      '其实把今天做成的一小步记下来，回头看就已经走了很远啦。',
      '天黑了窗边这盏暖灯也不会熄，逛累了就先在门口歇一会儿吧。',
    ],
  },
  {
    id: 'jiqimao',
    name: '极其猫',
    houseName: '极其猫的星空工坊',
    accent: '#6366f1',
    quotes: [
      '好耶！欢迎光临本喵的星空工坊喵～屋顶那颗四芒星正在替整座小镇捕捉极其闪亮的灵光呢！',
      '这里的终端、齿轮和着色器都在极其卖力地发光喵！不过先说好，可不许趁本喵打盹偷偷改配置呀。',
      '欸嘿，能把奇思妙想一砖一瓦敲成真家伙，果然是这世上极其极其痛快的事喵！',
      '要是撞见一只躲在角落里的漏网 Bug，别客气，喊本喵拎着扳手冲过去把它修得服服帖帖喵！',
      '星辉洒满河岸的时候，本喵就在门口晃着尾巴等下一个好点子落下来喵～',
    ],
  },
  {
    id: 'dafeiyu',
    name: '大肥鱼',
    houseName: '大肥鱼的水族小窝',
    accent: '#0ea5e9',
    quotes: [
      '哼，总算顺着河岸逛到这儿啦？本鱼门口这池子天天咕噜冒泡，比主城清净多了。',
      '看代码和看水底一样，绕弯子没用，直奔症结才痛快——有意思的东西直接拿来聊。',
      '别光站着看泡泡，往里凑凑呀，本鱼又不会把你拉下水，嘿嘿。',
      '有些问题想太久反而糊涂，先动手试一把，水花溅起来答案自己就浮上来了，鲸~',
      '屋里透着蓝光，外面吹着河风，这地段本鱼挑得不错吧？',
    ],
  },
];

export const getTownCompanion = (id: string): TownCompanionMeta | undefined => {
  const normalized = id.startsWith('companion:') ? id.slice('companion:'.length) : id;
  return townCompanions.find((companion) => companion.id === normalized);
};
