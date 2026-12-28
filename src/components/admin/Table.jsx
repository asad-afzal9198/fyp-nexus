import clsx from "clsx";

// Simple responsive table: scrolls sideways on small screens
export function Table({ head, children, minWidth = 720 }) {
  return (
    <div className="scroll-hint scrollbar-thin relative overflow-x-auto">
      <table className="w-full text-left text-sm" style={{ minWidth }}>
        <thead>
          <tr className="border-b border-line bg-forest-mist/35 text-[12.5px] text-ink-2">
            {head.map((h, i) => (
              <th key={i} className={clsx("whitespace-nowrap py-2.5 font-medium", i === 0 ? "pl-5 pr-3" : i === head.length - 1 ? "pl-3 pr-5" : "px-3")}>
                {h || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

// One table cell
export function Td({ children, className, first, last }) {
  return <td className={clsx("py-3 align-middle", first ? "pl-5 pr-3" : last ? "pl-3 pr-5" : "px-3", className)}>{children}</td>;
}

// One table row
export const Tr = ({ children, className }) => <tr className={clsx("border-b border-line/70 transition-colors last:border-0 hover:bg-forest-mist/25", className)}>{children}</tr>;
