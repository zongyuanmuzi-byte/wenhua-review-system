import type React from "react";
import type { ReviewIssue } from "../types/review";

interface HighlightedArticleProps {
  text: string;
  issues: ReviewIssue[];
  selectedIssueId: string | null;
  acceptedIssueIds: Set<string>;
  onSelectIssue: (issueId: string) => void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  onScroll?: React.UIEventHandler<HTMLDivElement>;
}

export default function HighlightedArticle({
  text,
  issues,
  selectedIssueId,
  acceptedIssueIds,
  onSelectIssue,
  containerRef,
  onScroll,
}: HighlightedArticleProps) {
  const segments: React.ReactNode[] = [];
  let cursor = 0;

  for (const issue of issues) {
    if (issue.start_index > cursor) {
      segments.push(<span key={`text-${cursor}`}>{text.slice(cursor, issue.start_index)}</span>);
    }

    segments.push(
      <span
        key={issue.id}
        id={`highlight-${issue.id}`}
        className={[
          "highlight",
          `highlight-${issue.type}`,
          `highlight-severity-${issue.severity}`,
          `highlight-source-${issue.source}`,
          `highlight-action-${issue.action_type}`,
          issue.id === selectedIssueId ? "selected" : "",
          acceptedIssueIds.has(issue.id) ? "accepted" : "",
        ].join(" ")}
        role="button"
        tabIndex={0}
        onClick={() => onSelectIssue(issue.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") onSelectIssue(issue.id);
        }}
        title={`${issue.label}: ${issue.suggestion}`}
      >
        {text.slice(issue.start_index, issue.end_index)}
      </span>,
    );
    cursor = issue.end_index;
  }

  if (cursor < text.length) {
    segments.push(<span key={`text-${cursor}`}>{text.slice(cursor)}</span>);
  }

  return (
    <div ref={containerRef} className="highlighted-article" onScroll={onScroll}>
      {text ? segments : <p className="empty-text">点击“开始审校”后，这里会显示带标注的文章。</p>}
    </div>
  );
}
