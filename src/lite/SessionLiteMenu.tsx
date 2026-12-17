/**
 * Octop Lite 增强：会话操作菜单（置顶/移动到分组/归档）。
 * 最近会话、分组区、已归档与专家记录里的会话共用同一菜单构造，
 * 样式走 antd Dropdown，与官方 … 菜单一致。
 */
import { Dropdown, Modal, Input } from "antd";
import type { MenuProps } from "antd";
import { useState } from "react";
import {
  createGroup,
  deleteGroup,
  moveSessionToGroup,
  setSessionArchived,
  useSessionGroups,
  GROUP_COLORS,
  type SessionRef,
} from "./sessionGroups";
import styles from "./lite.module.less";

export function useLiteMenuItems(
  ref: SessionRef,
  options: {
    pinned?: boolean;
    onPin?: (pinned: boolean) => void;
    requestNewGroup: () => void;
  },
): MenuProps["items"] {
  const state = useSessionGroups();
  const meta = state.sessions[ref.sessionId];
  const items: MenuProps["items"] = [];
  if (options.onPin) {
    items.push({
      key: "lite-pin",
      label: options.pinned ? "📌 取消置顶" : "📌 置顶",
      onClick: ({ domEvent }) => {
        domEvent.stopPropagation();
        options.onPin?.(!options.pinned);
      },
    });
  }
  items.push({
    key: "lite-group",
    label: "移动到分组",
    children: [
      ...state.groups.map((g) => ({
        key: `lite-group-${g.id}`,
        label: (
          <span>
            <span
              className={styles.groupDot}
              style={{ background: g.color }}
            />
            {g.name}
            {meta?.groupId === g.id ? " ✓" : ""}
          </span>
        ),
        onClick: ({ domEvent }: { domEvent: { stopPropagation(): void } }) => {
          domEvent.stopPropagation();
          moveSessionToGroup(ref, g.id);
        },
      })),
      ...(meta?.groupId
        ? [
            {
              key: "lite-group-none",
              label: "移出分组",
              onClick: ({ domEvent }: { domEvent: { stopPropagation(): void } }) => {
                domEvent.stopPropagation();
                moveSessionToGroup(ref, null);
              },
            },
          ]
        : []),
      {
        key: "lite-group-new",
        label: "＋ 新建分组…",
        onClick: ({ domEvent }: { domEvent: { stopPropagation(): void } }) => {
          domEvent.stopPropagation();
          options.requestNewGroup();
        },
      },
    ],
  });
  items.push({
    key: "lite-archive",
    label: meta?.archived ? "取消归档" : "归档",
    onClick: ({ domEvent }) => {
      domEvent.stopPropagation();
      setSessionArchived(ref, !meta?.archived);
    },
  });
  return items;
}

/** 新建分组弹窗（名称 + 颜色），创建后把会话移入。 */
export function NewGroupModal({
  openRef,
  onClose,
}: {
  openRef: SessionRef | null;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(GROUP_COLORS[0]);
  return (
    <Modal
      open={openRef != null}
      title="新建分组"
      okText="创建并移入"
      cancelText="取消"
      onCancel={onClose}
      onOk={() => {
        if (!openRef) return;
        const group = createGroup(name, color);
        moveSessionToGroup(openRef, group.id);
        setName("");
        onClose();
      }}
      destroyOnHidden
    >
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="分组名称，如：工作 / 生活 / 待跟进"
        maxLength={20}
        autoFocus
      />
      <div className={styles.groupColorRow}>
        {GROUP_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`颜色 ${c}`}
            className={styles.groupColorBtn}
            style={{
              background: c,
              outline: color === c ? "2px solid var(--fn-text-primary)" : "none",
            }}
            onClick={() => setColor(c)}
          />
        ))}
      </div>
    </Modal>
  );
}

/** 最近会话/分组区行尾的 … 按钮（hover 显现）。 */
export function SessionLiteMenuButton({
  sessionRef,
  pinned,
  onPin,
}: {
  sessionRef: SessionRef;
  pinned?: boolean;
  onPin?: (pinned: boolean) => void;
}) {
  const [newGroupRef, setNewGroupRef] = useState<SessionRef | null>(null);
  const items = useLiteMenuItems(sessionRef, {
    pinned,
    onPin,
    requestNewGroup: () => setNewGroupRef(sessionRef),
  });
  return (
    <>
      <Dropdown menu={{ items }} trigger={["click"]} placement="bottomRight">
        <button
          type="button"
          className={styles.rowMoreBtn}
          aria-label="会话操作"
          onClick={(e) => e.stopPropagation()}
        >
          ···
        </button>
      </Dropdown>
      <NewGroupModal
        openRef={newGroupRef}
        onClose={() => setNewGroupRef(null)}
      />
    </>
  );
}

export { deleteGroup };
