import { describe, expect, it } from 'vitest';
import { classify } from '../src/classify';
import { shouldCollectGitHub } from '../src/collector';
import { parseDouyinIngest } from '../src/adapters/douyin';
import { parseGitHubTrending } from '../src/adapters/github';
import { parseIthomeRank, parseIthomeRss } from '../src/adapters/ithome';
import { normalizeKey, parseHeatText, stripHtml } from '../src/util';

describe('classify', () => {
  it('按优先级归类', () => {
    expect(classify('宇树科技发布新人形机器人')).toBe('embodied');
    expect(classify('小米汽车 SU7 开启预售')).toBe('auto');
    expect(classify('DeepSeek 将向普通用户收费')).toBe('ai');
    expect(classify('华为发布新款鸿蒙手机')).toBe('tech');
    expect(classify('冬至四不做五不吃')).toBe('general');
  });

  it('ASCII 关键词做整词匹配，不误伤 AirPods 等词', () => {
    expect(classify('AirPods Pro 3 拆解')).toBe('general');
    expect(classify('全新 AI 眼镜发布')).toBe('ai');
  });
});

describe('util', () => {
  it('normalizeKey 忽略标点与空白', () => {
    expect(normalizeKey('#冬至 快乐#！')).toBe(normalizeKey('冬至快乐'));
    expect(normalizeKey('DeepSeek将向普通用户收费')).toBe(normalizeKey('DeepSeek 将向普通用户收费，'));
  });

  it('parseHeatText 解析热度文本', () => {
    expect(parseHeatText('473 万热度')).toBe(4_730_000);
    expect(parseHeatText('1.2 亿')).toBe(120_000_000);
    expect(parseHeatText('12,345')).toBe(12_345);
    expect(parseHeatText(null)).toBeNull();
  });

  it('stripHtml 处理转义后的 HTML', () => {
    expect(stripHtml('&lt;p data-vmark="x"&gt;IT之家 &lt;strong&gt;消息&lt;/strong&gt;&lt;/p&gt;')).toBe('IT之家 消息');
  });
});

describe('github daily schedule', () => {
  it('只在距今北京时间 00:00 触发，其他时间不抓', () => {
    expect(shouldCollectGitHub(new Date('2026-12-22T15:59:59Z'), null)).toBe(false); // 23:59 CST
    expect(shouldCollectGitHub(new Date('2026-12-22T16:00:00Z'), null)).toBe(true); // 00:00 CST
    expect(shouldCollectGitHub(new Date('2026-12-22T17:00:00Z'), null)).toBe(false); // 01:00 CST
    expect(shouldCollectGitHub(new Date('2026-12-22T00:00:00Z'), null)).toBe(false); // 08:00 CST
  });

  it('当天 00:xx 失败后每 10 分钟重试，成功后停止', () => {
    const yesterdaySuccess = { lastSuccessAt: '2026-12-21T16:00:05Z' };
    expect(shouldCollectGitHub(new Date('2026-12-22T16:10:00Z'), yesterdaySuccess)).toBe(true);
    expect(shouldCollectGitHub(new Date('2026-12-22T16:20:00Z'), null)).toBe(true);
    expect(shouldCollectGitHub(new Date('2026-12-22T16:15:00Z'), yesterdaySuccess)).toBe(false); // 非整十不重试
    const todaySuccess = { lastSuccessAt: '2026-12-22T16:10:04Z' };
    expect(shouldCollectGitHub(new Date('2026-12-22T16:20:00Z'), todaySuccess)).toBe(false);
  });
});

describe('github trending parser', () => {
  const html = `
  <article class="Box-row">
    <h2 class="h3 lh-condensed"><a href="/acme/rocket" data-view-component="true" class="Link">acme / rocket</a></h2>
    <p class="col-9 color-fg-muted my-1 pr-4">An AI agent framework</p>
    <span itemprop="programmingLanguage">TypeScript</span>
    <a href="/acme/rocket/stargazers">12,345</a>
    <span class="d-inline-block float-sm-right"> 1,926 stars today </span>
  </article>
  <article class="Box-row">
    <h2><a href="/bob/tool">bob/tool</a></h2>
    <span itemprop="programmingLanguage">Rust</span>
    <span class="d-inline-block float-sm-right"> 88 stars today </span>
  </article>`;

  it('解析仓库名、语言、今日 star 与描述', () => {
    const items = parseGitHubTrending(html);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: 'acme/rocket',
      url: 'https://github.com/acme/rocket',
      rank: 1,
      heat: 1926,
      label: 'TypeScript',
    });
    expect(items[0].summary).toContain('今日 +1926 star');
    expect(items[0].summary).toContain('An AI agent framework');
    expect(items[1]).toMatchObject({ title: 'bob/tool', rank: 2, heat: 88, summary: 'Rust · 今日 +88 star' });
  });
});

describe('ithome parsers', () => {
  it('只取日榜区块，忽略顶部 tab 导航与周榜', () => {
    const html = `
      <div class="swiper-slide" data-rank-type="day-rank">日榜</div>
      <div class="swiper-slide" data-rank-type="week-rank">周榜</div>
      <div class="rank-name" data-rank-type="day-rank">日榜</div>
      <div class="rank-box">
        <div class="placeholder" data-news-id="1">
          <a href="https://m.ithome.com/html/1001.htm" role="option">
            <div class="plc-image"><span class="rank-num">1</span></div>
            <div class="plc-con"><p class="plc-title">DeepSeek 将首次向普通用户收费</p></div>
          </a>
        </div>
        <div class="placeholder" data-news-id="2">
          <a href="https://m.ithome.com/html/1002.htm" role="option">
            <div class="plc-image"><span class="rank-num">2</span></div>
            <div class="plc-con"><p class="plc-title">某款新车开启预订</p></div>
          </a>
        </div>
      </div>
      <div class="rank-name" data-rank-type="week-rank">周榜</div>
      <div class="rank-box">
        <a href="https://m.ithome.com/html/2001.htm" role="option">
          <span class="rank-num">1</span><p class="plc-title">周榜条目</p>
        </a>
      </div>`;
    const items = parseIthomeRank(html);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ title: 'DeepSeek 将首次向普通用户收费', rank: 1, url: 'https://m.ithome.com/html/1001.htm' });
    expect(items[1]).toMatchObject({ title: '某款新车开启预订', rank: 2 });
  });

  it('解析 RSS，并还原转义 HTML 摘要', () => {
    const xml = `<rss><channel>
      <item>
        <title><![CDATA[英伟达发布新一代 GPU]]></title>
        <link>https://www.ithome.com/0/001.htm</link>
        <description>&lt;p&gt;IT之家消息，&lt;strong&gt;英伟达&lt;/strong&gt;今日发布。&lt;/p&gt;</description>
        <pubDate>Tue, 22 Dec 2026 01:06:57 GMT</pubDate>
      </item>
      <item>
        <title>重复条目</title>
        <link>https://www.ithome.com/0/001.htm</link>
        <pubDate>Tue, 22 Dec 2026 01:00:00 GMT</pubDate>
      </item>
    </channel></rss>`;
    const items = parseIthomeRss(xml);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('英伟达发布新一代 GPU');
    expect(items[0].summary).toContain('IT之家消息');
    expect(items[0].summary).toContain('英伟达');
    expect(items[0].summary).not.toContain('<');
    expect(items[0].publishedAt).toBe('2026-12-22T01:06:57.000Z');
  });
});

describe('douyin ingest payload', () => {
  it('校验并标准化', () => {
    const { items } = parseDouyinIngest(
      { items: [{ title: '  #冬至#  ', heat: '123456', rank: 1 }, { title: 'DeepSeek 收费', heat: 99 }] },
      '2026-12-22T00:00:00.000Z',
    );
    expect(items[0]).toMatchObject({ title: '冬至', heat: 123456, rank: 1 });
    expect(items[0].url).toContain('douyin.com/search/');
    expect(items[1].rank).toBe(2);
  });

  it('非法 payload 直接报错', () => {
    expect(() => parseDouyinIngest({ items: [] }, '2026-12-22T00:00:00.000Z')).toThrow();
    expect(() => parseDouyinIngest({ items: [{ title: '' }] }, '2026-12-22T00:00:00.000Z')).toThrow();
    expect(() => parseDouyinIngest({ items: [{ heat: 1 }] }, '2026-12-22T00:00:00.000Z')).toThrow();
    expect(() => parseDouyinIngest(null, '2026-12-22T00:00:00.000Z')).toThrow();
  });
});