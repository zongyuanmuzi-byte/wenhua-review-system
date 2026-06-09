import type { ReviewIssue } from "../types/review";

interface IssueListProps {
  issues: ReviewIssue[];
  selectedIssueId: string | null;
  acceptedIssueIds: Set<string>;
  isBusy: boolean;
  onSelectIssue: (issueId: string) => void;
  onToggleAcceptIssue: (issueId: string) => void;
  onAcceptAllIssues: () => void;
  onDeleteIssue: (issueId: string) => void;
}

const SEVERITY_LABEL: Record<ReviewIssue["severity"], string> = {
  high: "高风险",
  medium: "中风险",
  low: "低风险",
};

const SOURCE_LABEL: Record<ReviewIssue["source"], string> = {
  rule: "规则",
  llm: "AI",
  manual: "人工",
};

export default function IssueList({
  issues,
  selectedIssueId,
  acceptedIssueIds,
  isBusy,
  onSelectIssue,
  onToggleAcceptIssue,
  onAcceptAllIssues,
  onDeleteIssue,
}: IssueListProps) {
  const autoFixCount = issues.filter((issue) => issue.action_type === "auto_fix").length;
  const manualReviewCount = issues.length - autoFixCount;
  const acceptedAutoFixCount = issues.filter(
    (issue) => issue.action_type === "auto_fix" && acceptedIssueIds.has(issue.id),
  ).length;

  if (issues.length === 0) {
    return <div className="empty-state">未发现明显问题，可继续人工复核。</div>;
  }

  return (
    <>
      <div className="issue-list-toolbar">
        <div className="issue-counts">
          <span>可自动修改：{autoFixCount}</span>
          <span>需要人工确认：{manualReviewCount}</span>
          <span>已加入一键修改：{acceptedAutoFixCount}</span>
        </div>
        <button type="button" onClick={onAcceptAllIssues} disabled={isBusy || autoFixCount === 0}>
          全选可自动修改
        </button>
      </div>

      <div className="issue-list">
        {issues.map((issue) => {
          const isAutoFix = issue.action_type === "auto_fix";
          const accepted = isAutoFix && acceptedIssueIds.has(issue.id);
          const replacement = issue.replacement?.trim();

          return (
            <article
              key={issue.id}
              id={`card-${issue.id}`}
              className={[
                "issue-card",
                issue.id === selectedIssueId ? "selected" : "",
                accepted ? "accepted" : "",
                isAutoFix ? "auto-fix-card" : "manual-review-card",
              ].join(" ")}
              onClick={() => onSelectIssue(issue.id)}
            >
              <div className="issue-card-top">
                <span className={`type-pill type-${issue.type}`}>{issue.label}</span>
                <div className="issue-badges">
                  <span className={`action-badge action-${issue.action_type}`}>
                    {isAutoFix ? "可自动修改" : "需要人工确认"}
                  </span>
                  <span className={`source source-${issue.source}`}>{SOURCE_LABEL[issue.source]}</span>
                  <span className={`severity severity-${issue.severity}`}>{SEVERITY_LABEL[issue.severity]}</span>
                </div>
              </div>

              <dl>
                <dt>命中内容</dt>
                <dd className="original-hit">{issue.original}</dd>
                <dt>可替换为</dt>
                <dd>{replacement || "无直接替换文本，仅作人工参考。"}</dd>
                <dt>问题说明</dt>
                <dd>{issue.explanation}</dd>
                <dt>修改建议</dt>
                <dd>{issue.suggestion}</dd>
                <dt>检测来源</dt>
                <dd>{SOURCE_LABEL[issue.source]}</dd>
              </dl>

              {!isAutoFix ? (
                <p className="manual-review-note">
                  此类问题涉及事实、语气、合规或不确定判断，系统不会自动修改，请人工核查后处理。
                </p>
              ) : null}

              <div className="issue-actions">
                {isAutoFix ? (
                  <button
                    className={`accept-button ${accepted ? "accepted" : ""}`}
                    type="button"
                    disabled={isBusy}
                    onClick={(event) => {
                      event.stopPropagation();
                      onToggleAcceptIssue(issue.id);
                    }}
                  >
                    {accepted ? "已加入一键修改" : "加入一键修改"}
                  </button>
                ) : (
                  <button className="manual-review-button" type="button" disabled>
                    需要人工确认
                  </button>
                )}
                <button
                  className="delete-issue-button"
                  type="button"
                  disabled={isBusy}
                  onClick={(event) => {
                    event.stopPropagation();
                    onDeleteIssue(issue.id);
                  }}
                >
                  删除卡片
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
