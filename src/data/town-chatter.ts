/**
 * Zero-maintenance dual-layer citizen chatter dictionary.
 * Layer 1: Hand-crafted witty one-liners for all published posts (<= 28 CJK chars).
 * Layer 2: Automatic natural fallback template for any future articles.
 */

export const POST_CHATTER: Record<string, string> = {
  // Go 语言基础
  'go-basic': '写完第一个 Go 程序，指针和切片总算不打架啦。',
  'go-usually': '标准库宝藏真多，常用包翻一遍省写好多代码！',
  'go-interface': '鸭子类型太妙了，悄悄实现接口不用打招呼～',

  // Go 并发
  'go-goroutine': '开十万协程轻轻松松，channel 别忘关！',
  'go-goroutine-pool': '自己手搓了个协程池，并发再高也不怕爆内存啦。',

  // Go Web 入门 & 进阶
  'go-gin': '用 Gin 搭完第一个接口，JSON 跑通那一刻超爽！',
  'go-hertz': '听说隔壁换上了 Hertz，路由快得像一阵风～',
  'go-jwt': 'JWT 签完发给客户端，无状态鉴权轻巧又利落。',
  'go-APIgateway': '所有请求先过网关这道门，反向代理稳稳守着呢。',

  // Go 数据与存储
  'go-sql': 'GORM 配 MySQL，索引建好查询立刻飞起来！',
  'go-redis': '缓存击穿雪崩别来沾边，Redis 正在努力顶住！',
  'go-minio': '大文件统统丢给 MinIO，对象存储整整齐齐。',

  // Go 工程实践 & 日志可观测
  'go-test': '单测全绿才敢下班，表驱动测试真顺手呀！',
  'go-error': '错误一层层 wrap 上来，排障一眼就能定位根因。',
  'go-Newfunc': '依赖注入配好接口，项目目录一下子清爽了！',
  'go-viper-zap': 'Viper 管配置 Zap 打日志，结构化排障真香。',
  'go-observability': '链路指标日志三件套，分布式黑盒终于透亮啦！',

  // Go 微服务 & 分布式
  'go-kitex': 'gRPC 加 Kitex，微服务之间传话又快又稳～',
  'go-etcd': '服务一上线就去 etcd 报到，谁都别想走丢！',
  'go-microservice-strategy': '熔断限流降级全备齐，高并发来了也不慌。',
  'go-MQ': '削峰填谷靠 Kafka，异步解耦让系统喘口气！',
  'go-DataConsistency': '分布式事务环环相扣，最终一致才是定心丸。',

  // Go 项目与架构
  'go-user-demo': '注册登录从零串通，第一个完整后端 Demo 落地！',
  'claran-cloud-disk': '分片秒传配对象存储，自制网盘后端太有成就感！',
  'go-DDD': '领域模型一充血，复杂业务逻辑终于各归其位啦。',

  // Agent 与 RAG
  'go-Agent': '用 Eino 搭出 Agent，大模型开始干活啦！',
  'go-rag1': '检索增强一接上，知识库问答再也不瞎编了～',
  'go-AIM': 'AIM 项目从头复盘完，踩过的坑都变成了经验值！',

  // 工具 & 底层 & 其他语言
  'go-email': '给 Go 服务装上发信功能，验证码叮咚送达！',
  docker: '镜像一打处处能跑，再也不说「我本地没问题」啦。',
  linux: '终端配好 WSL2，敲几行命令行效率翻倍！',
  CO: '从门电路一路看到流水线，计算机底层真迷人呀。',
  'java-basic': '换个语法换种视角，Java 基础也来温习一遍～',
  'java-class': '封装继承多态复习完，面向对象思路更清晰了！',

  // 成长随笔与生活
  diary1: '刚迈进大学校门，技术社团的灯光真让人心动。',
  diary2: '从今天起，立志成为一名踏实写代码的 Gopher！',
  diary3: '慢慢熟悉了大学节奏，泡图书馆写码真惬意～',
  diary4: '第一个期中来啦，一边复习一边在心里打气！',
  diary5: '偶尔偷懒喘口气，歇完明天继续元气开工！',
  diary6: '同届大佬们太卷啦，得赶紧加把劲追上去呀！',
  diary7: '期末月冲刺中，咖啡和笔记一个都不能少～',
  diary8: '虽然偶尔焦虑，但每天多学一点就在向前走！',
  diary9: '回头看看走过的路，抖擞精神继续重整旗鼓！',
  'summary-2026': '2026 收官啦：新家梦中情房、四次远行，还有一路进化的 AI！',
  term1: '大一上学期收官啦，满满都是成长的脚印呢。',
  'text-basic-m': '期末重点梳理完毕，考前翻一遍心里踏实多啦！',
};

export function chatterForPost(post: {
  id: string;
  title: string;
  category: string;
  wordCount?: number;
}): string {
  const curated = POST_CHATTER[post.id];
  if (curated) return curated;

  const cleanTitle = post.title.replace(/^[^：:]+[：:]\s*/, '').trim() || post.title.trim();
  const shortTitle = cleanTitle.length > 14 ? `${cleanTitle.slice(0, 13)}…` : cleanTitle;
  const words = post.wordCount ?? 0;
  if (words >= 5000) {
    return `《${shortTitle}》这篇长文干货满满，值得细读！`;
  }
  if (post.category) {
    return `刚翻完${post.category}区的《${shortTitle}》，很有启发～`;
  }
  return `路过《${shortTitle}》，进去逛逛说不定有新收获！`;
}

export const CHAT_DUETS: readonly [string, string][] = [
  ['今天风车转得好轻快呀～', '风大正好给微服务散散热！'],
  ['你刚从哪栋楼出来呀？', '刚看完协程池，脑子转得飞快！'],
  ['听说河边新开了三座伙伴小屋？', '对呀，晚上点灯以后超好看的！'],
  ['今天打算先逛 Go 区还是 Agent 区？', '先去风车广场看一眼镇志碑吧～'],
  ['刚写完一段接口测试全绿了！', '厉害厉害，请喝广场咖啡馆的拿铁！'],
  ['你觉得 Redis 难还是分布式事务难？', '先把缓存雪崩防住再说哈哈～'],
  ['这季小镇的景色真舒服呀。', '再过一会儿晚上灯亮起来更温馨！'],
  ['刚遇到邮差往东边友邻聚落跑呢！', '他又去送新文章的明信片啦～'],
  ['听说广场边上的石碑记着建镇故事？', '嗯，连馆藏总字数都刻在上面呢！'],
  ['2026 年终总结上线啦，居然写了五条主线！', '听说从音律联觉一路写到了新家梦中情房呢～'],
  ['听说镇长这一年跑通了多 Agent 编排？', '对呀，还顺路打卡了青甘、六盘水和北京呢！'],
  ['写完代码出来散散步真解压～', '小心别撞到巡逻的守卫大叔啦！'],
];

export const POKE_LINES: readonly string[] = [
  '嗨～欢迎来积木小镇逛逛！',
  '戳我干嘛呀，今天也要开心写码喔～',
  '你好呀旅人！每栋房子里都藏着一篇文章呢。',
  '要不要沿着导览线逛一圈小镇？',
  '风车广场风景不错吧，慢慢逛不着急～',
  '嘘——晚上河边和路灯亮起来超治愈的！',
];

export const HOP_LINES: readonly string[] = [
  '哇！连戳三次触发开心二连跳啦！',
  '嘿咻嘿咻！被你逗得原地起飞啦～',
  '好耶！送你一份小镇隐藏的好心情！',
  '叮咚！发现一枚超有活力的镇民彩蛋！',
];

export const GUARD_CHASE_LINE = '!';

export const THIEF_ESCAPE_LINES: readonly string[] = [
  '糟了，被守卫发现啦！',
  '风紧扯呼，溜之大吉～',
  '借过借过，我只是路过看书的！',
];

export const POSTMAN_LINES: readonly string[] = [
  '刚给友邻聚落送完一封信！',
  '风车广场的来信到啦～',
  '带着新文章的明信片去东边聚落串门！',
  '友邻小屋的回信都装在邮包里啦！',
];
