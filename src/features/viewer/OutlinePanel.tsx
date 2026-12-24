import type { OutlineNode } from '../../core/book/types';
import { useT } from '../../shared/i18n';
import { useViewer } from './store';

export function OutlinePanel() {
  const t = useT();
  const outline = useViewer((s) => s.outline);
  if (outline.length === 0) return <p className="panel-note">{t('outlineEmpty')}</p>;
  return <OutlineList nodes={outline} />;
}

function OutlineList({ nodes }: { nodes: OutlineNode[] }) {
  const goTo = useViewer((s) => s.goTo);
  return (
    <ul className="nav-list">
      {nodes.map((node, i) => (
        <li key={i}>
          <button
            type="button"
            disabled={node.page === null}
            onClick={() => node.page !== null && goTo(node.page)}
          >
            <span>{node.title}</span>
            {node.page !== null && <span className="nav-page">{node.page + 1}</span>}
          </button>
          {node.children.length > 0 && <OutlineList nodes={node.children} />}
        </li>
      ))}
    </ul>
  );
}
