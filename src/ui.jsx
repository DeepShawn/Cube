import React from "react";
import { GlassButton } from "../vendor/liquid-glass/src/components/liquid-glass/glass-button";
import {
  Glass,
  SegmentedControl,
  TabBar,
} from "../vendor/liquid-ui/src/index.ts";
export {
  Glass,
  Select,
  Input,
  Switch,
  Slider,
  SearchField,
  Modal,
  SegmentedControl,
} from "../vendor/liquid-ui/src/index.ts";

export function GlassCard({ children, ...props }) {
  return (
    <Glass variant="regular" {...props}>
      {children}
    </Glass>
  );
}

export function Disclosure({ title, children, className }) {
  const [expanded, setExpanded] = React.useState(false);
  const panelId = React.useId();
  return (
    <GlassCard className={className}>
      <Button aria-controls={panelId} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {title}
      </Button>
      <div id={panelId} hidden={!expanded}>{expanded && children}</div>
    </GlassCard>
  );
}

export function GlassTabs({ options, ...props }) {
  return <TabBar items={options} {...props} />;
}

export function Segments({ options, ...props }) {
  return <SegmentedControl items={options} {...props} />;
}

export function Button({ children, className = "", ...props }) {
  return (
    <GlassButton
      className={"action " + className}
      size="sm"
      tempo="quick"
      pull={false}
      {...props}
    >
      {children}
    </GlassButton>
  );
}
export const FACE_NAMES = {
  U: "上 · 白",
  R: "右 · 红",
  F: "前 · 绿",
  D: "下 · 黄",
  L: "左 · 橙",
  B: "后 · 蓝",
};
export const FACE_COLORS = {
  U: "#f5f2e5",
  R: "#df5247",
  F: "#399575",
  D: "#f0c54b",
  L: "#ea8849",
  B: "#5389ca",
};
