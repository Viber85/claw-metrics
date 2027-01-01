import {FiSliders} from "react-icons/fi";
import {SessionDiagnostics} from "./SessionDiagnostics";
import {GeneratedFrames} from "./GeneratedFrames";
import {
  ButtonItem,
  Field,
  PanelSectionRow,
} from "@decky/ui";
import { FaSlidersH, FaDownload, FaCopy } from "react-icons/fa";

import * as Core from "../controller";

const { AccordionCard, ControlGroup } = Core;

/** Standalone advanced presentation; all mutable state is owned by the Decky controller. */
export function AdvancedCard({vm}:{vm:Core.ClawController}) {
  const { info, installedVersion, installedIdentity, installedVersionError, advancedPanel, toggleAdvancedPanel, showTechnical, setShowTechnical, rendererStatus, tdpStatus, rendererBusy, updateBusy, updateStatus, updateFallback, migrationRequired, updateCopyStatus, copyUpdateUrl, checkGithubRelease, verifyTdp, verifyRenderer, openSection, toggleSection, ready, refresh, copyLaunchCommand } = vm;
  return (
<AccordionCard id="advanced" title="Advanced" subtitle={installedVersion?"v"+installedVersion:""}
          icon={<FiSliders />} open={openSection === "advanced"} onToggle={() => toggleSection("advanced")}>
          <ControlGroup title="Updates" summary="Installed version · GitHub releases"
            open={advancedPanel==="updates"} onToggle={()=>toggleAdvancedPanel("updates")}>
            <PanelSectionRow><Field label="Installed version"
              description={installedVersion
                ? "BetterOverlay "+installedVersion
                : installedVersionError || (ready?"Reading installed package…":"Waiting for backend connection…")} /></PanelSectionRow>
        <PanelSectionRow><Field label="GitHub updates"
          description="Check for releases and confirm installation through Decky Loader." /></PanelSectionRow>
        {installedIdentity==="Claw Metrics" && <PanelSectionRow><Field label="Rename to BetterOverlay"
          description="This compatibility build still appears as Claw Metrics in Decky. Check for updates to get the renamed package; the one-time transfer preserves saved designs and settings." /></PanelSectionRow>}
        <PanelSectionRow><ButtonItem disabled={!ready || updateBusy}
          layout="below" onClick={()=>{ void checkGithubRelease(); }}>
          <FaDownload style={{marginRight:8}} />
          {updateBusy ? "Checking GitHub…" : "Check for updates"}
        </ButtonItem></PanelSectionRow>
        <PanelSectionRow><Field label="Update status" description={updateStatus} /></PanelSectionRow>
        {updateFallback && <>
          {migrationRequired && <PanelSectionRow><Field label="One-time rename"
            description="Close any running game. Copy the download URL first. Uninstall Claw Metrics in Decky Settings → Plugins, then install BetterOverlay from the URL in Developer settings. Keep ~/.config/ClawMetrics and your launch options unchanged." /></PanelSectionRow>}
          <PanelSectionRow><Field label="Manual install via Decky Settings → Developer"
            description={updateFallback} /></PanelSectionRow>
          <PanelSectionRow><ButtonItem layout="below" onClick={()=>{void copyUpdateUrl();}}>
            <FaCopy style={{marginRight:8}}/> Copy download URL
          </ButtonItem></PanelSectionRow>
          {updateCopyStatus && <PanelSectionRow><Field label="Clipboard" description={updateCopyStatus}/></PanelSectionRow>}
        </>}

          </ControlGroup>
          <ControlGroup title="Generated Frames" summary="Automatic FG source detection · optional telemetry"
            open={advancedPanel==="framegen"} onToggle={()=>toggleAdvancedPanel("framegen")}>
            <GeneratedFrames ready={ready} launchOption={info?.short_launch_option}/>
          </ControlGroup>
          <ControlGroup title="Diagnostics" summary="Session recorder · TDP · renderer"
            open={advancedPanel==="diagnostics"} onToggle={()=>toggleAdvancedPanel("diagnostics")}>
            <PanelSectionRow><Field label="Connection & save status" description={vm.status}/></PanelSectionRow>
            <PanelSectionRow><Field label="Game configuration" description={info?.config_readable?"Configuration is ready for games.":"Configuration is unavailable or still loading."}/></PanelSectionRow>

        <SessionDiagnostics ready={ready}/>
        <PanelSectionRow><Field label="TDP limit (read-only)" description="Read-only TDP limit from the active profile. Panel de Control still manages TDP." /></PanelSectionRow>
        <PanelSectionRow><ButtonItem disabled={!ready} layout="below" onClick={() => { void verifyTdp(); }}>
          Check TDP sensor
        </ButtonItem></PanelSectionRow>
        <PanelSectionRow><Field label="TDP diagnostic source" description={tdpStatus} /></PanelSectionRow>
        {info?.layout_spacing_supported && <PanelSectionRow>
          <ButtonItem layout="below" disabled={rendererBusy} onClick={() => { void verifyRenderer(); }}>
            Check game renderer
          </ButtonItem>
        </PanelSectionRow>}
        {info?.layout_spacing_supported && <PanelSectionRow>
          <Field label="Loaded renderer library" description={rendererStatus} />
        </PanelSectionRow>}

          {showTechnical && <>
          <PanelSectionRow><Field label="Configuration path" description={info?.config_path ?? "Not loaded"} /></PanelSectionRow>
          <PanelSectionRow><Field label="TDP" description={info?.tdp_note ?? "TDP -- · no verified reading."} /></PanelSectionRow>
          <PanelSectionRow><Field label="DRAW" description={info?.power_note ?? "Reading depends on the battery sensor."} /></PanelSectionRow>
          </>}
          <PanelSectionRow><ButtonItem layout="below" disabled={!ready} onClick={() => { void refresh(); }}>Refresh status</ButtonItem></PanelSectionRow>

          <PanelSectionRow><ButtonItem layout="below"
            onClick={()=>setShowTechnical(!showTechnical)}>
            {showTechnical?"Hide technical details":"Show technical details"}
          </ButtonItem></PanelSectionRow>
          </ControlGroup>
          <ControlGroup title="Backup launch commands" summary="Only for troubleshooting"
            open={advancedPanel==="backup"} onToggle={()=>toggleAdvancedPanel("backup")}>

          <PanelSectionRow><Field label="Extended Vulkan command (backup)"
            description={info?.experimental_launch_option ?? "Unavailable"} /></PanelSectionRow>
          <PanelSectionRow><ButtonItem disabled={!info?.experimental_launch_option} layout="below"
            onClick={()=>{ void copyLaunchCommand(true); }}>
            <FaCopy style={{marginRight:8}}/> Copy extended Vulkan command
          </ButtonItem></PanelSectionRow>
          <PanelSectionRow><Field label="Stock MangoHud (without BetterOverlay renderer)"
            description={info?.launch_option ?? "Unavailable"} /></PanelSectionRow>
          <PanelSectionRow><ButtonItem disabled={!info?.launch_option} layout="below"
            onClick={()=>{ void copyLaunchCommand(); }}>
            <FaCopy style={{marginRight:8}}/> Copy stock launch command
          </ButtonItem></PanelSectionRow>


          </ControlGroup>
        </AccordionCard>
  );
}
