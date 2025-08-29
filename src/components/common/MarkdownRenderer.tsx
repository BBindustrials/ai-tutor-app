import React, { useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import TeX from '@matejmazur/react-katex';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import Chart from 'chart.js/auto';
import he from 'he';
import 'katex/dist/katex.min.css';
import '../../styles/components/MarkdownRenderer.css';

interface MarkdownRendererProps {
  content: string;
}

const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const chartRefs = useRef<Map<string, HTMLCanvasElement>>(new Map());
  let chartCounter = 0;

  // Function to validate and clean LaTeX expressions
  const cleanLaTeX = (expression: string): string => {
    return expression
      .replace(/\\([()[\]{}])/g, '$1')
      .replace(/\\ /g, ' ')
      .trim();
  };

  // Parse chart data from code block
  const parseChartData = (code: string) => {
    try {
      return JSON.parse(code);
    } catch (error) {
      console.warn('Failed to parse chart data:', code, error);
      return null;
    }
  };

  // Preprocess content
  const preprocessContent = (content: string): string => {
    let processed = he.decode(content);
    processed = processed.replace(/(\*\*|<\/?strong>)([^ ])/, '$1 $2');
    processed = processed.replace(/(\*|_<\/?em>)([^ ])/, '$1 $2');
    processed = processed.replace(/style="[^"]*"/g, '');
    return processed;
  };

  // Custom math block
  const MathBlock: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
    const raw = String(children ?? '').trim();
    try {
      const cleanedValue = cleanLaTeX(raw);
      return <TeX math={cleanedValue} block />;
    } catch (error) {
      console.warn('Failed to render math block:', raw, error);
      return (
        <div className="math-error">
          <div className="math-error-text">Math rendering error:</div>
          <code>{raw}</code>
        </div>
      );
    }
  };

  // Custom inline math
  const InlineMath: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
    const raw = String(children ?? '').trim();
    try {
      const cleanedValue = cleanLaTeX(raw);
      return <TeX math={cleanedValue} />;
    } catch (error) {
      console.warn('Failed to render inline math:', raw, error);
      return (
        <span className="math-error-inline">
          <span className="math-error-text">Math error: </span>
          <code>{raw}</code>
        </span>
      );
    }
  };

  // Custom code block
  const CodeBlock = ({ inline, className, children, ...props }: any) => {
    const match = /language-(\w+)/.exec(className || '');
    const language = match ? match[1] : '';

    if (!inline && language === 'chart') {
      const chartId = `chart-${chartCounter++}`;
      return (
        <div className="chart-container">
          <canvas
            ref={(el) => {
              if (el) chartRefs.current.set(chartId, el);
            }}
            className="chart-canvas"
            aria-label="Chart generated from Markdown"
          ></canvas>
        </div>
      );
    }

    if (!inline && language) {
      return (
        <SyntaxHighlighter
          style={vscDarkPlus}
          language={language}
          PreTag="div"
          className="code-block"
          {...props}
        >
          {String(children).replace(/\n$/, '')}
        </SyntaxHighlighter>
      );
    }

    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  };

  // ✅ Patched components (children optional)
  const Emphasis: React.FC<{ children?: React.ReactNode }> = ({ children }) => <em>{children}</em>;
  const Strong: React.FC<{ children?: React.ReactNode }> = ({ children }) => <strong>{children}</strong>;
  const TableHeader: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
    <th className="table-header">{children}</th>
  );

  // Render charts
  useEffect(() => {
    chartRefs.current.forEach((canvas, chartId) => {
      const codeBlock = content.match(/```chart\n([\s\S]*?)\n```/);
      if (codeBlock && codeBlock[1]) {
        const chartData = parseChartData(codeBlock[1]);
        if (chartData && canvas) {
          new Chart(canvas, {
            type: chartData.type,
            data: chartData.data,
            options: {
              responsive: true,
              plugins: {
                legend: {
                  display: chartData.options?.legend?.display ?? true,
                  position: chartData.options?.legend?.position ?? 'top',
                  labels: {
                    font: { family: "'Times New Roman', serif", size: 14 },
                    color: '#000000',
                  },
                },
                title: {
                  display: !!chartData.options?.title?.text,
                  text: chartData.options?.title?.text ?? '',
                  font: {
                    family: "'Times New Roman', serif",
                    size: 16,
                    weight: 'bold',
                  },
                  color: '#000000',
                },
              },
              scales: chartData.options?.scales ?? {
                x: {
                  ticks: { color: '#000000', font: { family: "'Times New Roman', serif" } },
                  grid: { color: '#e0e6ed' },
                },
                y: {
                  ticks: { color: '#000000', font: { family: "'Times New Roman', serif" } },
                  grid: { color: '#e0e6ed' },
                },
              },
              animation: { duration: 1000, easing: 'easeOutCubic' },
            },
          });
        }
      }
    });

    return () => {
      chartRefs.current.forEach((canvas) => {
        const chart = Chart.getChart(canvas);
        if (chart) chart.destroy();
      });
      chartRefs.current.clear();
    };
  }, [content]);

  const components = {
    code: CodeBlock,
    math: MathBlock,
    inlineMath: InlineMath,
    em: Emphasis,
    strong: Strong,
    th: TableHeader,
  };

  return (
    <div className="markdown-content">
      <ReactMarkdown
        components={components}
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[rehypeKatex, rehypeRaw]}
      >
        {preprocessContent(content)}
      </ReactMarkdown>
    </div>
  );
};

export default MarkdownRenderer;
