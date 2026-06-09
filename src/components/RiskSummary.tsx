import type { ReviewSummary } from "../types/review";

interface RiskSummaryProps {
  summary: ReviewSummary;
}

export default function RiskSummary({ summary }: RiskSummaryProps) {
  return (
    <div className="risk-summary" aria-label="审校摘要">
      <div>
        <span>共发现</span>
        <strong>{summary.total}</strong>
        <span>个问题</span>
      </div>
      <div>
        <span>高风险</span>
        <strong>{summary.high}</strong>
      </div>
      <div>
        <span>中风险</span>
        <strong>{summary.medium}</strong>
      </div>
      <div>
        <span>低风险</span>
        <strong>{summary.low}</strong>
      </div>
    </div>
  );
}
