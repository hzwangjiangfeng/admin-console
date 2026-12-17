import { useEffect, useEffectEvent, useRef } from 'react';
import {
  BarChart,
  LineChart,
  PieChart,
  type BarSeriesOption,
  type LineSeriesOption,
  type PieSeriesOption,
} from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  type GridComponentOption,
  type LegendComponentOption,
  type TooltipComponentOption,
} from 'echarts/components';
import {
  init,
  use as registerCharts,
  type ComposeOption,
  type EChartsType,
  type ECElementEvent,
} from 'echarts/core';
import { useNavigate } from 'react-router';
import { articleMonthRange } from '../../utils/articles/calendar';
import { CanvasRenderer } from 'echarts/renderers';
import { ARTICLE_STATUS_LABELS } from '../../constants/articleStatuses';
import ChannelQueryError from '../../components/channels/ChannelQueryError';
import type { useChannelListQuery } from '../../hooks/channels/useChannelQueries';
import type { ArticleStats } from '../../types/articles';
import { useTheme } from '../../hooks/useTheme';
import styles from './DashboardPage.module.css';

// 注册 ECharts 组件
registerCharts([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer,
]);
// 定义 ECharts 配置项类型：ComposeOption 是 ECharts 提供的类型工具，用于组合多个组件的配置项类型
type ChartOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | GridComponentOption
  | LegendComponentOption
  | TooltipComponentOption
>;

const STATUS_COLORS = {
  dark: {
    pending_review: '#87b5ff',
    rejected: '#ff9191',
    published: '#5dd5a8',
    draft: '#a5b6cf',
    archived: '#f5ae61',
  },
  light: {
    pending_review: '#366ed1',
    rejected: '#bf3636',
    published: '#15805c',
    draft: '#61748f',
    archived: '#d68426',
  },
} as const;

// 判断点击事件是否为可钻取的数据项：必须是系列数据项，且数值大于 0
function isDrillDownItem(event: ECElementEvent) {
  return event.componentType === 'series' && typeof event.value === 'number' && event.value > 0;
}

function describeCounts(items: { name: string; value: number }[]) {
  return items.map(({ name, value }) => `${name} ${value} 篇`).join('，');
}

function Chart({
  title, // 图表名称
  description, // 图表的数据文字描述，不会显示在页面上
  option, // ECharts 的绘图配置，用于告诉 ECharts 应该画什么、在哪里画、使用什么颜色以及如何交互
  onChartClick, // 图表点击事件的回调函数，参数为点击的数据项的索引
}: {
  title: string;
  description: string;
  option: ChartOption;
  onChartClick?: (index: number) => void;
}) {
  // 最终主题模式
  const { resolvedTheme } = useTheme();
  // 保存图表容器的 DOM 引用，对应后面的 <div ref={container} />
  const container = useRef<HTMLDivElement>(null);
  // 保存 ECharts 图表实例的引用，对应后面的 instance.current = chart 和 instance.current?.setOption(option)
  const instance = useRef<EChartsType>(null);

  const handleClick = useEffectEvent((event: ECElementEvent) => {
    // 只有点击了可钻取的数据项，才会触发 onChartClick 回调函数
    if (isDrillDownItem(event)) onChartClick?.(event.dataIndex);
  });

  // 初始化、缩放尺寸和销毁图表
  // 为什么要把 init() 放在 useEffect 里面？ECharts 初始化必须依赖真实的 DOM 节点，需要等 React 完成 DOM 提交
  useEffect(() => {
    const element = container.current;
    // 如果容器 DOM 元素不存在，则不创建图表实例
    if (!element) return;
    // 初始化图表实例，并将其保存到 instance.current 中，以便后续更新配置
    const chart = init(element);
    instance.current = chart;
    // 鼠标悬浮时，切换鼠标样式为手型，表示可以点击钻取
    chart.on('mouseover', (event: ECElementEvent) => {
      element.classList.toggle(styles.clickable, isDrillDownItem(event));
    });
    // 鼠标移出时，恢复鼠标样式为默认
    chart.on('mouseout', () => element.classList.remove(styles.clickable));
    // 监听图表点击事件
    chart.on('click', handleClick);

    // 使用 ResizeObserver（浏览器原生 API）监听容器尺寸变化，自动调整图表大小
    const observer = new ResizeObserver(() => {
      if (!chart.isDisposed()) chart.resize();
    });
    observer.observe(element);

    // 清理函数
    return () => {
      observer.disconnect();
      chart.off('click', handleClick);
      chart.dispose();
      instance.current = null;
    };
  }, []); // 只在组件挂载和卸载时执行一次

  // 当 option 发生变化时，更新图表配置
  useEffect(() => {
    instance.current?.setOption({ ...option, backgroundColor: 'transparent' });
  }, [option]);

  // 当 resolvedTheme 发生变化时，更新图表主题
  useEffect(() => {
    const chart = instance.current;
    if (!chart) return;
    chart.setTheme(resolvedTheme === 'dark' ? 'dark' : 'default');
    // 读取浏览器解析后的强调色，供 ECharts 绘制柱子和折线。
    chart.setOption({ color: [getComputedStyle(chart.getDom()).color] });
  }, [resolvedTheme]);

  return (
    <div
      ref={container}
      className={styles.chart}
      role="img"
      aria-label={`${title}。${description}`}
    />
  );
}

export default function DashboardCharts({
  stats,
  channels,
}: {
  stats: ArticleStats;
  channels: ReturnType<typeof useChannelListQuery>;
}) {
  const { resolvedTheme } = useTheme();

  /* 数据转换 */
  // 转换文章状态数据
  const statuses = (['published', 'draft', 'pending_review', 'rejected', 'archived'] as const).map(
    (status) => ({
      name: ARTICLE_STATUS_LABELS[status],
      value: stats[status],
      href: `/admin/articles?status=${status}`,
      itemStyle: { color: STATUS_COLORS[resolvedTheme][status] },
    }),
  );
  // 转换频道数据
  const countsByChannel = new Map(
    stats.byChannel.map(({ channelId, count }) => [channelId, count]),
  );
  const channelSeries = channels.data?.map(({ id, name, articleCount }) => ({
    name,
    value: countsByChannel.get(id) ?? articleCount,
    href: `/admin/articles?channelId=${id}`,
  }));
  // 转换月份数据
  const months = stats.createdByMonth.map(({ month, count }) => ({
    name: month,
    value: count,
    href: `/admin/articles?${new URLSearchParams(articleMonthRange(month))}`,
  }));
  // 判断最近 12 个月是否有新增文章
  const hasRecentCreations = months.some(({ value }) => value > 0);

  const navigate = useNavigate();

  /* 渲染图表 */
  return (
    <div className={styles.charts}>
      {/* 状态分布环形图：展示各状态的占比 */}
      <section className={styles.panel} aria-labelledby="article-status-chart">
        <h2 id="article-status-chart">文章状态分布</h2>
        {stats.total === 0 ? (
          <p className={styles.chartEmpty}>暂无文章</p>
        ) : (
          <>
            <p className={styles.caption}>点击扇区查看文章明细</p>
            <Chart
              onChartClick={(index) => void navigate(statuses[index].href)}
              title="文章状态分布"
              description={describeCounts(statuses)}
              option={{
                // 鼠标悬浮提示框，由鼠标指向某个数据项时触发
                // 自定义提示内容：{b} 表示数据项名称（data[i].name），{c} 表示数据项数值（data[i].value），{d} 表示数据项百分比（ECharts 内部计算）
                tooltip: { trigger: 'item', formatter: '{b}：{c} 篇（{d}%）' },
                // 图例，bottom: 0 将图例放在底部，selectedMode: false 禁止通过点击图例隐藏某个状态的数据，保证图表始终展示完整的状态分布
                legend: { bottom: 0, selectedMode: false },
                // 图表的数据系列
                series: [
                  {
                    type: 'pie', // 饼图
                    radius: ['48%', '72%'], // 内半径和外半径，形成环形图
                    center: ['50%', '44%'], // 圆心位置
                    label: { show: false }, // 不显示数据标签
                    data: statuses, // 数据项数组
                  },
                ],
              }}
            />
          </>
        )}
      </section>

      {/* 频道数量柱状图：每个柱子对应一个频道的文章总数 */}
      <section className={styles.panel} aria-labelledby="article-channel-chart">
        <h2 id="article-channel-chart">各频道文章数量</h2>
        <ChannelQueryError query={channels} />
        {channels.isPending && <p role="status">加载频道…</p>}
        {channelSeries &&
          (stats.total === 0 || channelSeries.length === 0 ? (
            <p className={styles.chartEmpty}>暂无文章</p>
          ) : (
            <>
              <p className={styles.caption}>点击柱子查看文章明细</p>
              <Chart
                onChartClick={(index) => void navigate(channelSeries[index].href)}
                title="各频道文章数量"
                description={describeCounts(channelSeries)}
                option={{
                  // 图表的内边距，避免图表内容被遮挡
                  grid: { top: 24, bottom: 30, left: 42, right: 16 },
                  // 鼠标悬浮提示框，按坐标轴触发悬浮提示
                  tooltip: { trigger: 'axis' },
                  // X 轴为类目轴，数据为各频道名称
                  xAxis: { type: 'category', data: channelSeries.map(({ name }) => name) },
                  // Y 轴为数值轴，最小间隔为 1
                  yAxis: { type: 'value', minInterval: 1 },
                  // 图表的数据系列
                  series: [
                    {
                      name: '文章数', // 系列名称
                      type: 'bar', // 柱状图
                      data: channelSeries, // 数据项数组，每个数据项对应一个频道的文章数量
                      barMaxWidth: 42, // 柱子最大宽度
                      label: { show: true, position: 'top' }, // 显示柱子顶部的数值标签
                      itemStyle: { borderRadius: [5, 5, 0, 0] }, // 柱子圆角
                    },
                  ],
                }}
              />
            </>
          ))}
      </section>

      {/* 新增趋势折线图：按北京时间展示最近 12 个自然月的新增量 */}
      <section className={`${styles.panel} ${styles.trend}`} aria-labelledby="article-trend-chart">
        <h2 id="article-trend-chart">文章新增趋势</h2>
        <p className={styles.caption}>最近 12 个月 · 按北京时间统计</p>
        {hasRecentCreations ? (
          <>
            <p className={styles.caption}>点击数据点查看文章明细</p>
            <Chart
              onChartClick={(index) => void navigate(months[index].href)}
              title="文章新增趋势"
              description={describeCounts(months)}
              option={{
                // 图表的内边距，避免图表内容被遮挡
                grid: { top: 22, bottom: 36, left: 42, right: 30 },
                // 鼠标悬浮提示框，按坐标轴触发悬浮提示
                tooltip: { trigger: 'axis' },
                // X 轴为类目轴，数据为各月份名称
                xAxis: { type: 'category', data: months.map(({ name }) => name) },
                // Y 轴为数值轴，最小间隔为 1
                yAxis: { type: 'value', minInterval: 1 },
                // 图表的数据系列
                series: [
                  {
                    name: '新增文章', // 系列名称
                    type: 'line', // 折线图
                    symbolSize: 9,
                    showAllSymbol: true,
                    data: months, // 数据项数组，每个数据项对应一个月份的新增文章数量
                    areaStyle: { opacity: 0.09 }, // 区域填充样式，形成面积图
                  },
                ],
              }}
            />
          </>
        ) : (
          <p className={styles.chartEmpty}>最近 12 个月暂无新增文章</p>
        )}
      </section>
    </div>
  );
}
