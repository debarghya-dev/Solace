import { Fragment } from "react";

function renderInlineBold(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#1C2421]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export function FormattedText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 0);

  return (
    <div className={`space-y-3 leading-relaxed ${className}`}>
      {blocks.map((block, bIdx) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        const isBulletList = lines.every(
          (l) => l.startsWith("• ") || l.startsWith("- ")
        );
        if (isBulletList) {
          return (
            <ul key={bIdx} className="space-y-1.5 pl-1">
              {lines.map((line, lIdx) => (
                <li key={lIdx} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3B6E5C]"
                  />
                  <span>{renderInlineBold(line.replace(/^[•-]\s+/, ""))}</span>
                </li>
              ))}
            </ul>
          );
        }

        // Mixed intro line + bullets
        const hasBullets = lines.some(
          (l) => l.startsWith("• ") || l.startsWith("- ")
        );
        if (hasBullets) {
          return (
            <div key={bIdx} className="space-y-1.5">
              {lines.map((line, lIdx) =>
                line.startsWith("• ") || line.startsWith("- ") ? (
                  <div key={lIdx} className="flex items-start gap-2.5 pl-1">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3B6E5C]"
                    />
                    <span>{renderInlineBold(line.replace(/^[•-]\s+/, ""))}</span>
                  </div>
                ) : (
                  <p key={lIdx}>{renderInlineBold(line)}</p>
                )
              )}
            </div>
          );
        }

        return <p key={bIdx}>{renderInlineBold(block)}</p>;
      })}
    </div>
  );
}
