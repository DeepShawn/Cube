import React, { useId, useLayoutEffect, useRef, useState } from "react";
import "@material/web/labs/gb/components/button/md-gb-button.js";
import "@material/web/labs/gb/components/card/md-gb-card.js";
import "@material/web/labs/gb/components/switch/md-gb-switch.js";
import "@material/web/labs/gb/components/iconbutton/md-gb-icon-button.js";
import "@material/web/labs/gb/components/radio/md-gb-radio.js";
import "@material/web/labs/segmentedbutton/outlined-segmented-button.js";
import "@material/web/labs/segmentedbuttonset/outlined-segmented-button-set.js";
import "@material/web/dialog/dialog.js";
import "@material/web/select/outlined-select.js";
import "@material/web/select/select-option.js";
import "@material/web/slider/slider.js";
import "@material/web/tabs/primary-tab.js";
import "@material/web/tabs/tabs.js";
import "@material/web/textfield/outlined-text-field.js";
import "./material-controls.css";

// Material components dispatch DOM events from their custom-element hosts.
function useControlEvent(type, listener) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const control = ref.current;
    control.addEventListener(type, listener);
    return () => control.removeEventListener(type, listener);
  }, [type, listener]);
  return ref;
}

const interactiveSelector = [
  "button", "input", "textarea", "select", "a[href]", "dialog", "summary",
  "[contenteditable]:not([contenteditable=false])",
  "[role=radio]", "[role=tab]", "[role=button]", "[role=combobox]", "[role=switch]",
  "md-tabs", "md-gb-button", "md-outlined-select", "md-outlined-text-field",
  "md-gb-switch", "md-gb-radio", "md-gb-icon-button", "md-outlined-segmented-button", "md-dialog", "md-slider",
].join(",");

export function isShortcutControl(event) {
  return event.defaultPrevented || (event.composedPath?.() ?? [event.target])
    .some(node => node?.matches?.(interactiveSelector));
}

export function Card({ children, className = "", role, "aria-label": label, ...props }) {
  return <md-gb-card color="filled" className={`cube-card ${className}`} {...props}>
    {role || label
      ? <div className="card-semantics" role={role} aria-label={label}>{children}</div>
      : children}
  </md-gb-card>;
}

export function Disclosure({ title, children, className }) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  return <Card className={className}>
    <Button aria-controls={panelId} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {title}
    </Button>
    <div id={panelId} hidden={!expanded}>{expanded && children}</div>
  </Card>;
}

export function Tabs({ options, value, onValueChange, ...props }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const tabs = ref.current;
    tabs.activeTabIndex = options.findIndex(item => item.value === value);
    function selectTab() {
      const tab = options[tabs.activeTabIndex];
      if (tab && tab.value !== value) onValueChange(tab.value);
    }
    tabs.addEventListener("change", selectTab);
    return () => tabs.removeEventListener("change", selectTab);
  }, [options, value, onValueChange]);
  return <md-tabs role="tablist" {...props} ref={ref}>
    {options.map(item => <md-primary-tab key={item.value} role="tab" aria-selected={String(item.value === value)}>
      {item.icon && <span slot="icon" aria-hidden="true">{item.icon}</span>}
      {item.label}
    </md-primary-tab>)}
  </md-tabs>;
}

function shiftSegment(event) {
  const buttons = Array.from(event.currentTarget.children).filter(item => !item.disabled);
  const index = buttons.indexOf(event.target);
  if (index < 0) return;
  const last = buttons.length - 1;
  let next;
  switch (event.key) {
    case "ArrowLeft": case "ArrowUp": next = index === 0 ? last : index - 1; break;
    case "ArrowRight": case "ArrowDown": next = index === last ? 0 : index + 1; break;
    case "Home": next = 0; break;
    case "End": next = last; break;
    default: return;
  }
  event.preventDefault();
  const button = buttons[next].shadowRoot.querySelector("button");
  button.focus();
  button.click();
}

export function Segments({ options, value, onValueChange, className = "", ...props }) {
  const ref = useControlEvent("segmented-button-set-selection", event => {
    if (event.detail.selected) onValueChange(options[event.detail.index].value);
  });
  return <md-outlined-segmented-button-set ref={ref} className={`material-segments ${className}`}
    onKeyDown={shiftSegment} {...props}>
    {options.map(item => <md-outlined-segmented-button key={item.value} label={item.label}
      selected={item.value === value} disabled={item.disabled}
      tabIndex={item.value === value ? undefined : -1}/>)}
  </md-outlined-segmented-button-set>;
}

export function ColorPalette({ options, value, onValueChange }) {
  const name = useId();
  const ref = useControlEvent("change", event => onValueChange(event.target.value));
  return <div className="color-palette" role="radiogroup" aria-label="选择贴纸颜色" ref={ref}>
    {options.map(item => <label key={item.value}>
      <md-gb-radio name={name} value={item.value} role="radio" checked={item.value === value}
        aria-checked={String(item.value === value)} aria-label={[item.label, item.count].join(" ").trim()}/>
      <i aria-hidden="true" style={{background: item.color}}/>{item.label}
      {item.count !== undefined && <small>{item.count}</small>}
    </label>)}
  </div>;
}

export function Button({ children, className = "", type = "button",
  "aria-expanded": expanded, "aria-current": current, "aria-controls": controls, ...props }) {
  const ref = useRef(null);
  // Material delegates focus to the actual button. Forward the step and the
  // cross-root disclosure relationship, which are not in its ARIA template.
  useLayoutEffect(() => {
    if (!current && !controls) return;
    const host = ref.current;
    let active = true;
    let button;
    host.updateComplete.then(() => {
      if (!active) return;
      button = host.shadowRoot.querySelector('[part="btn"]');
      if (current) button.ariaCurrent = current;
      if (controls && "ariaControlsElements" in button) {
        const panel = host.getRootNode().getElementById(controls);
        if (panel) button.ariaControlsElements = [panel];
      }
    });
    return () => {
      active = false;
      if (button && current) button.removeAttribute("aria-current");
      if (button && controls && "ariaControlsElements" in button) button.ariaControlsElements = null;
    };
  }, [current, controls]);
  const classes = className.split(/\s+/);
  let color = "outlined";
  if (classes.includes("primary") || classes.includes("danger")) color = "filled";
  else if (classes.includes("turn-key") || current) color = "tonal";
  else if (classes.includes("text-button")) color = "text";
  return <md-gb-button ref={ref} type={type} color={color} square={classes.includes("turn-key")}
    size="sm" className={`action ${className}`} data-current={current}
    aria-expanded={expanded === undefined ? undefined : String(expanded)} {...props}>{children}</md-gb-button>;
}

export function Sticker({ children, className = "", ...props }) {
  return <md-gb-button type="button" color="text" size="xs" square
    className={`sticker ${className}`} {...props}>{children}</md-gb-button>;
}

export function IconButton(props) {
  return <md-gb-icon-button type="button" color="outlined" size="sm" {...props}/>;
}

export function Select({ items, value, onValueChange, className = "", ...props }) {
  const ref = useControlEvent("change", event => onValueChange(event.currentTarget.value));
  return <md-outlined-select ref={ref} menuPositioning="popover"
    className={`material-select ${className}`} value={value} {...props}>
    {items.map(item => <md-select-option key={item.value} value={item.value}
      selected={item.value === value} disabled={item.disabled}>
      <span slot="headline">{item.label}</span>
    </md-select-option>)}
  </md-outlined-select>;
}

export function Input({ value, onValueChange, className = "", size, children, ...props }) {
  const ref = useControlEvent("input", event => onValueChange(event.currentTarget.value));
  return <md-outlined-text-field ref={ref} value={value}
    className={`material-field ${size === "sm" ? "field-small" : ""} ${className}`} {...props}>
    {children}
  </md-outlined-text-field>;
}

export function SearchField(props) {
  return <Input type="search" {...props}>
    <svg slot="leading-icon" width="24" height="24" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>
    </svg>
  </Input>;
}

export function Switch({ checked, onCheckedChange, ...props }) {
  const ref = useControlEvent("change", event => onCheckedChange(event.currentTarget.selected));
  return <md-gb-switch ref={ref} selected={checked} {...props}/>;
}

export function Slider({ value, onValueChange, ...props }) {
  const ref = useControlEvent("input", event => onValueChange(event.currentTarget.value));
  return <md-slider ref={ref} value={value} {...props}/>;
}

export function Modal({ open, title, onOpenChange, closeButton = true, footer, children }) {
  const ref = useControlEvent("closed", () => onOpenChange(false));
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    return () => {
      queueMicrotask(() => {
        if (trigger?.isConnected) trigger.focus();
      });
    };
  }, []);
  return <md-dialog ref={ref} open={open} aria-label={title}>
    <div slot="headline">{title}</div>
    <div slot="content">{children}</div>
    <div slot="actions">{closeButton && <Button onClick={() => onOpenChange(false)}>关闭</Button>}{footer}</div>
  </md-dialog>;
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
