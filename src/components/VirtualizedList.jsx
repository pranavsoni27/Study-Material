import React, { memo, useState } from "react";

function VirtualizedList({ items, renderItem, rowHeight = 44, height = 440, className = "" }) {
  const [scrollTop, setScrollTop] = useState(0);
  const visibleCount = Math.ceil(height / rowHeight) + 8;
  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - 4);
  const last = Math.min(items.length, first + visibleCount);

  return (
    <div
      className={`virtual-list ${className}`}
      style={{ height: Math.min(height, items.length * rowHeight) }}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      role="list"
    >
      <div className="virtual-list-spacer" style={{ height: items.length * rowHeight }}>
        {items.slice(first, last).map((item, offset) => {
          const index = first + offset;
          return (
            <div
              className="virtual-list-row"
              key={item.id ?? item.index ?? index}
              role="listitem"
              style={{ height: rowHeight, transform: `translateY(${index * rowHeight}px)` }}
            >
              {renderItem(item, index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default memo(VirtualizedList);
