export type AboutSection = {
  id: string;
  title: string;
  paragraphs: string[];
  link?: { label: string; href: string };
};

export const aboutContent = {
  introduction: '我是 Claran，一名在学 Go 和后端开发的学生。我真正喜欢的事情是记录：记录代码、感想，也记录生活。',
  sections: [
    {
      id: 'about-me',
      title: '关于我',
      paragraphs: [
        '我是 Claran，一名在学 Go 和后端开发的学生。',
        '我真正喜欢的事情是记录：记录一切，无论是代码、感想，还是生活。写着写着，就把一段时间留了下来。',
        '小镇里的每栋房子代表一篇笔记，楼层越多，说明我在一个主题上停留得越久。',
      ],
    },
    {
      id: 'about-town',
      title: '这座小镇',
      paragraphs: [
        '这座小镇就是博客的地图：一栋楼是一篇文章，楼层多少对应篇幅长短，街区对应分类和标签。',
        '可以拖动、缩放，沿着路走，看看最近写下的东西；点开任意一栋楼，就能进入那篇笔记。',
        '友邻聚落和中心地标把不同入口放在同一张地图上，短日记则沿镇外道路排成一条公告栏。',
      ],
    },
    {
      id: 'about-now',
      title: '最近在做什么',
      paragraphs: [
        '在复习底层：操作系统、计算机网络、数据库，把以前跳过的部分一点点补回来。',
        '同时在补八股、整理面试题，做开源项目，准备投简历找实习。',
        '小镇会继续增加新的建筑，但它们应该先是“可读的空间”，然后才是装饰。',
      ],
    },
  ] satisfies AboutSection[],
};
