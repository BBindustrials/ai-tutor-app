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
import { cleanLaTeX, containsLaTeX } from '../../utils/mathUtils';
import '../../styles/components/MarkdownRenderer.css';

interface MarkdownRendererProps {
  content: string;
}

const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const chartRefs = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const chartCounter = useRef(0);

  // Parse chart data from code block
  const parseChartData = (code: string) => {
    try {
      return JSON.parse(code);
    } catch (error) {
      console.warn('Failed to parse chart data:', code, error);
      return null;
    }
  };

  // Preprocess content to decode HTML entities without affecting LaTeX
  const preprocessContent = (content: string): string => {
    // Decode HTML entities, but preserve LaTeX delimiters
    let processed = content;
    // Protect LaTeX delimiters ($ and $$) during HTML decoding
    processed = processed.replace(/\$\$([^$]+)\$\$/g, (match) => `{{BLOCK_MATH:${btoa(match)}}}`);
    processed = processed.replace(/\$([^$]+)\$/g, (match) => `{{INLINE_MATH:${btoa(match)}}}`);
    processed = he.decode(processed);
    // Restore LaTeX delimiters
    processed = processed.replace(/{{BLOCK_MATH:([^}]+)}}/g, (_, encoded) => atob(encoded));
    processed = processed.replace(/{{INLINE_MATH:([^}]+)}}/g, (_, encoded) => atob(encoded));
    // Remove style attributes that might interfere with rendering
    processed = processed.replace(/style="[^"]*"/g, '');
    return processed;
  };

  // Custom math block with better error handling
  const MathBlock: React.FC<{ value?: string }> = ({ value }) => {
    const raw = String(value ?? '').trim();
    
    if (!raw) {
      return <div className="math-error">Empty math block</div>;
    }

    try {
      const cleanedValue = cleanLaTeX(raw);
      return <TeX math={cleanedValue} block errorColor="#cc0000" />;
    } catch (error) {
      console.warn('Failed to render math block:', raw, error);
      return (
        <div className="math-error">
          <div className="math-error-text">Math rendering error:</div>
          <code>{raw}</code>
          <div className="error-details">Error: {(error as Error).message}</div>
        </div>
      );
    }
  };

  // Custom inline math with better error handling
  const InlineMath: React.FC<{ value?: string }> = ({ value }) => {
    const raw = String(value ?? '').trim();
    
    if (!raw) {
      return <span className="math-error-inline">Empty math expression</span>;
    }

    try {
      const cleanedValue = cleanLaTeX(raw);
      return <TeX math={cleanedValue} errorColor="#cc0000" />;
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
      const chartId = `chart-${chartCounter.current++}`;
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

  // Custom components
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