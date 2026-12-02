import { useEffect, useRef } from 'react';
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
import { init, use as registerCharts, type ComposeOption, type EChartsType } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { ARTICLE_STATUS_LABELS } from '../../constants/articleStatuses';
import { getChannelName } from '../../constants/channels';
import type { ArticleStats } from '../../types/articles';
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

const STATUS_COLORS = { published: '#15805c', draft: '#61748f', archived: '#d68426' } as const;

function Chart({
  title, // 图表名称
  description, // 图表的数据文字描述，不会显示在页面上
  option, // ECharts 的绘图配置
}: {
  title: string;
  description: string;
  option: ChartOption;
}) {
  // 保存图表容器的 DOM 引用，对应后面的 <div ref={container} />
  const container = useRef<HTMLDivElement>(null);
  // 保存 ECharts 创建的图表实例引用，对应后面的 instance.current = chart 和 instance.current?.setOption(option)
  const instance = useRef<EChartsType>(null);

  // 创建、监听容器尺寸和销毁图表
  // 为什么要把 init() 放在 useEffect 里面？ECharts 初始化必须依赖真实的 DOM 节点，需要等 React 完成 DOM 提交
  useEffect(() => {
    const element = container.current;
    // 如果容器 DOM 元素不存在，则不创建图表实例
    if (!element) return;
    // 初始化图表实例，并将其保存到 instance.current 中，以便后续更新配置
    const chart = init(element);
    instance.current = chart;

    // 使用 ResizeObserver（浏览器原生 API）监听容器尺寸变化，自动调整图表大小
    const observer = new ResizeObserver(() => {
      if (!chart.isDisposed()) chart.resize();
    });
    observer.observe(element);

    // 清理函数：在组件卸载时销毁图表实例和取消监听
    return () => {
      observer.disconnect();
      chart.dispose();
      instance.current = null;
    };
  }, []); // 只在组件挂载和卸载时执行一次

  // 当 option 发生变化时，更新图表配置
  useEffect(() => {
    instance.current?.setOption(option);
  }, [option]);

  return (
    <div
      ref={container}
      className={styles.chart}
      role="img"
      aria-label={`${title}。${description}`}
    />
  );
}

function describeCounts(items: { name: string; value: number }[]) {
  return items.map(({ name, value }) => `${name} ${value} 篇`).join('，');
}

export default function DashboardCharts({ stats }: { stats: ArticleStats }) {
  /* 数据转换 */
  // 转换文章状态数据
  const statuses = (['published', 'draft', 'archived'] as const).map((status) => ({
    name: ARTICLE_STATUS_LABELS[status],
    value: stats[status],
    itemStyle: { color: STATUS_COLORS[status] },
  }));
  // 转换频道数据
  const channels = stats.byChannel.map(({ channelId, count }) => ({
    name: getChannelName(channelId),
    value: count,
  }));
  // 转换月份数据
  const months = stats.createdByMonth.map(({ month, count }) => ({ name: month, value: count }));
  // 判断最近 12 个月是否有新增文章
  const hasRecentCreations = months.some(({ value }) => value > 0);

  /* 渲染图表 */
  return (
    <div className={styles.charts}>
      {/* 状态分布环形图：展示已发布、草稿和已下架各自的占比 */}
      <section className={styles.panel} aria-labelledby="article-status-chart">
        <h2 id="article-status-chart">文章状态分布</h2>
        {stats.total === 0 ? (
          <p className={styles.chartEmpty}>暂无文章</p>
        ) : (
          <Chart
            title="文章状态分布"
            description={describeCounts(statuses)}
            option={{
              tooltip: { trigger: 'item', formatter: '{b}：{c} 篇（{d}%）' },
              legend: { bottom: 0, selectedMode: false },
              series: [
                {
                  type: 'pie',
                  radius: ['48%', '72%'],
                  center: ['50%', '44%'],
                  label: { show: false },
                  data: statuses,
                },
              ],
            }}
          />
        )}
      </section>

      {/* 频道数量柱状图：每个柱子对应一个频道的文章总数 */}
      <section className={styles.panel} aria-labelledby="article-channel-chart">
        <h2 id="article-channel-chart">各频道文章数量</h2>
        {stats.total === 0 ? (
          <p className={styles.chartEmpty}>暂无文章</p>
        ) : (
          <Chart
            title="各频道文章数量"
            description={describeCounts(channels)}
            option={{
              grid: { top: 24, bottom: 30, left: 42, right: 16 },
              tooltip: { trigger: 'axis' },
              xAxis: { type: 'category', data: channels.map(({ name }) => name) },
              yAxis: { type: 'value', minInterval: 1 },
              series: [
                {
                  name: '文章数',
                  type: 'bar',
                  data: channels.map(({ value }) => value),
                  barMaxWidth: 42,
                  label: { show: true, position: 'top' },
                  itemStyle: { color: '#2563eb', borderRadius: [5, 5, 0, 0] },
                },
              ],
            }}
          />
        )}
      </section>

      {/* 新增趋势折线图：按北京时间展示最近 12 个自然月的新增量 */}
      <section className={`${styles.panel} ${styles.trend}`} aria-labelledby="article-trend-chart">
        <h2 id="article-trend-chart">文章新增趋势</h2>
        <p className={styles.caption}>最近 12 个月 · 按北京时间统计</p>
        {hasRecentCreations ? (
          <Chart
            title="文章新增趋势"
            description={describeCounts(months)}
            option={{
              grid: { top: 22, bottom: 36, left: 42, right: 30 },
              tooltip: { trigger: 'axis' },
              xAxis: { type: 'category', data: months.map(({ name }) => name) },
              yAxis: { type: 'value', minInterval: 1 },
              series: [
                {
                  name: '新增文章',
                  type: 'line',
                  data: months.map(({ value }) => value),
                  itemStyle: { color: '#2563eb' },
                  areaStyle: { opacity: 0.09 },
                },
              ],
            }}
          />
        ) : (
          <p className={styles.chartEmpty}>最近 12 个月暂无新增文章</p>
        )}
      </section>
    </div>
  );
}
