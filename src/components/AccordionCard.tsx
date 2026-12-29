import {useState,type ReactNode} from "react";
import {DialogButton} from "@decky/ui";
import {FaChevronDown,FaChevronRight} from "react-icons/fa";

export type SectionKey = "overlay" | "layout" | "metrics" | "colors" | "activation" | "advanced";
export type AccordionCardProps = {
  id: SectionKey;
  title: string;
  subtitle: string;
  icon: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
};

export function AccordionCard({id, title, subtitle, icon, open, onToggle, children}: AccordionCardProps) {
  const [focused, setFocused] = useState(false);
  const active = open || focused;
  return (
    <div data-section={id} data-selected={open ? "true" : "false"}
      data-focused={focused ? "true" : "false"} className="cm-section">
      <div className="claw-accordion-header"
        onFocusCapture={()=>setFocused(true)} onBlurCapture={()=>setFocused(false)}>
        <DialogButton onClick={onToggle} aria-expanded={open}>
          <span className="claw-accordion-icon" data-active={active}>{icon}</span>
          <strong>{title}</strong>
          <small>{subtitle}</small>
          {open ? <FaChevronDown /> : <FaChevronRight />}
        </DialogButton>
      </div>
      {open && <div className="cm-drawer">{children}</div>}
    </div>
  );
}
